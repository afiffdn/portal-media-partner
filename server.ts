import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { toNodeHandler } from 'better-auth/node';
import {
  auth,
  checkAuthDatabaseHealth,
  closeAuthDatabase,
  ensureAuthMigrations,
} from './server/auth';
import {
  ACTIVE_DB_DRIVER,
  checkBusinessDatabaseHealth,
  closeBusinessDatabase,
  initializeBusinessDatabase,
  writeActivityLog,
} from './server/db';
import { bootstrapFromEnvIfConfigured, v1Router } from './server/routes/v1';
import { getClientIp, rateLimit } from './server/middleware/authContext';

async function startServer() {
  await ensureAuthMigrations();
  await initializeBusinessDatabase();
  await bootstrapFromEnvIfConfigured();

  const app = express();
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.set('trust proxy', 1);

  // Security headers (keeping iframe preview compatible without X-Frame-Options)
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // Strict CORS allowlist (never wildcard on authenticated routes)
  const allowedOrigins = new Set(
    [
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      process.env.APP_URL || '',
      process.env.BETTER_AUTH_URL || '',
      ...(process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()) : []),
    ].filter(Boolean)
  );

  app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Requested-With, X-Better-Auth-JWT'
      );
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });

  // Block public self-registration on Better Auth — accounts must be provisioned by Admin or one-time bootstrap
  app.post('/api/auth/sign-up/email', (_req: Request, res: Response) => {
    res.status(403).json({
      error:
        'Pendaftaran akun publik dinonaktifkan. Pembuatan akun hanya dapat dilakukan oleh pengelola Diskominfosantik Kota Palu.',
    });
  });

  // Rate-limit authentication endpoints
  app.use('/api/auth/sign-in', rateLimit(60_000, 15, 'auth-signin'));

  // Audit sign-in / sign-out lifecycle without storing credentials
  app.use('/api/auth', (req: Request, res: Response, next: NextFunction) => {
    if (req.method === 'POST' && (req.path === '/sign-in/email' || req.path === '/sign-out')) {
      res.on('finish', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          void writeActivityLog({
            action: req.path === '/sign-in/email' ? 'auth.login' : 'auth.logout',
            entityType: 'session',
            summary:
              req.path === '/sign-in/email'
                ? 'Pengguna berhasil masuk melalui Better Auth.'
                : 'Pengguna keluar dan mencabut sesi Better Auth.',
            ipAddress: getClientIp(req),
          }).catch(() => {});
        }
      });
    }
    next();
  });

  // Mount Better Auth handler BEFORE express.json()
  app.all('/api/auth/*', toNodeHandler(auth));

  // Parse JSON for business API routes
  app.use(express.json({ limit: '2mb' }));

  // Mount /api/v1 business API
  app.use('/api/v1', v1Router);

  // Health endpoint for Docker HEALTHCHECK and Diskominfo monitoring (non-sensitive)
  app.get('/api/health', async (_req: Request, res: Response) => {
    const [authOk, businessOk] = await Promise.all([
      checkAuthDatabaseHealth(),
      checkBusinessDatabaseHealth(),
    ]);
    const healthy = authOk && businessOk;

    res.status(healthy ? 200 : 503).json({
      status: healthy ? 'ok' : 'degraded',
      service: 'portal-media-partner-kota-palu',
      database: {
        driver: ACTIVE_DB_DRIVER,
        auth: authOk ? 'connected' : 'error',
        business: businessOk ? 'connected' : 'error',
      },
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });

  // Ensure unmatched /api/* routes return JSON 404 instead of SPA HTML
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });

  // Vite dev middleware or production static assets
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        immutable: true,
        maxAge: '1y',
      })
    );
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Global error handler — never expose stack trace in production
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    if (!isProd) {
      console.error('[server error]', err.message);
    }
    res.status(500).json({
      error: isProd
        ? 'Terjadi kesalahan internal pada server.'
        : err.message || 'Terjadi kesalahan internal pada server.',
    });
  });

  // Ensure private storage is NEVER inside public/
  const publicDir = path.resolve(process.cwd(), 'public');
  if (fs.existsSync(path.join(publicDir, 'lpj'))) {
    console.warn('Peringatan keamanan: folder public/lpj tidak boleh digunakan untuk dokumen privat.');
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Portal Media Partner Kota Palu berjalan pada http://0.0.0.0:${PORT} (database: ${ACTIVE_DB_DRIVER})`
    );
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Menerima sinyal ${signal}, menutup server dan pool database dengan aman...`);

    const forceTimer = setTimeout(() => {
      void Promise.allSettled([closeBusinessDatabase(), closeAuthDatabase()]).finally(() => {
        process.exit(1);
      });
    }, 10_000);
    forceTimer.unref();

    server.close(() => {
      void Promise.allSettled([closeBusinessDatabase(), closeAuthDatabase()]).finally(() => {
        clearTimeout(forceTimer);
        process.exit(0);
      });
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((err) => {
  console.error('Gagal menjalankan server:', err);
  process.exit(1);
});
