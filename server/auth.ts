import crypto from 'node:crypto';
import { betterAuth } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';
import { bearer, jwt } from 'better-auth/plugins';
import { createLocalJWKSet, jwtVerify } from 'jose';
import { ACTIVE_DB_DRIVER, AUTH_DB_PATH } from './db';
import {
  createMysqlPromisePool,
  getMysqlConfigFromEnv,
  MySqlDbClient,
  SqliteDbClient,
  type DbClient,
} from './dbAdapter';

let authDbClient: DbClient;
let sqliteAuthClient: SqliteDbClient | null = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let betterAuthDatabaseOption: any;

if (ACTIVE_DB_DRIVER === 'mysql') {
  const cfg = getMysqlConfigFromEnv('auth');
  const pool = createMysqlPromisePool(cfg);
  authDbClient = new MySqlDbClient(pool);
  // mysql2/promise Pool exposes both .getConnection and .pool (callback Pool) for Kysely MysqlDialect
  betterAuthDatabaseOption = pool;
} else {
  sqliteAuthClient = new SqliteDbClient(AUTH_DB_PATH);
  authDbClient = sqliteAuthClient;
  betterAuthDatabaseOption = sqliteAuthClient.sqlite;
}

export const authDb: DbClient = authDbClient;

export function getSqliteAuthClient(): SqliteDbClient | null {
  return sqliteAuthClient;
}

function resolveAuthSecret(): string {
  const envSecret = process.env.BETTER_AUTH_SECRET?.trim();
  if (envSecret && envSecret.length >= 32) {
    return envSecret;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'BETTER_AUTH_SECRET wajib diisi minimal 32 karakter acak pada environment produksi (.env / Docker) sebelum menjalankan server.'
    );
  }
  // Ephemeral in-memory secret for local development/preview only (never written to disk).
  return crypto.randomBytes(32).toString('hex');
}

const resolvedSecret = resolveAuthSecret();

const stripTrailingSlash = (url: string) => url.trim().replace(/\/+$/, '');
const baseURL = stripTrailingSlash(
  process.env.BETTER_AUTH_URL || process.env.APP_URL || 'http://localhost:3000'
);
const isHttpsOrigin = baseURL.startsWith('https://');

const trustedOrigins = Array.from(
  new Set(
    [
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      baseURL,
      process.env.APP_URL ? stripTrailingSlash(process.env.APP_URL) : '',
      ...(process.env.ALLOWED_ORIGINS
        ? process.env.ALLOWED_ORIGINS.split(',').map((s) => stripTrailingSlash(s))
        : []),
    ].filter(Boolean)
  )
);

export const JWT_ISSUER = baseURL;
export const JWT_AUDIENCE = 'portal-media-partner-kota-palu-api';

export const auth = betterAuth({
  database: betterAuthDatabaseOption,
  secret: resolvedSecret,
  baseURL,
  trustedOrigins,
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
    minPasswordLength: 10,
    maxPasswordLength: 128,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 days
    updateAge: 60 * 60 * 24, // refresh sliding window daily
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 30,
  },
  advanced: {
    useSecureCookies: isHttpsOrigin,
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: isHttpsOrigin ? 'none' : 'lax',
      secure: isHttpsOrigin,
      path: '/',
    },
  },
  plugins: [
    bearer(),
    jwt({
      jwks: {
        keyPairConfig: {
          alg: 'EdDSA',
          crv: 'Ed25519',
        },
      },
      jwt: {
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
        expirationTime: '15m',
      },
    }),
  ],
});

/**
 * Run Better Auth's official programmatic migration engine against the isolated auth DB (MySQL or SQLite).
 */
export async function ensureAuthMigrations(): Promise<void> {
  const { runMigrations } = await getMigrations(auth.options);
  await runMigrations();
}

// JWKS cache for verifying external Better Auth JWTs on the /api/v1 boundary
let jwksCache: { keys: Record<string, unknown>[]; fetchedAt: number } | null = null;
const JWKS_CACHE_TTL_MS = 5 * 60 * 1000;

async function loadJwksKeys(forceRefresh = false): Promise<Record<string, unknown>[]> {
  const now = Date.now();
  if (!forceRefresh && jwksCache && now - jwksCache.fetchedAt < JWKS_CACHE_TTL_MS) {
    return jwksCache.keys;
  }
  const rows = await authDb.queryAll<{ id: string; publicKey: string }>(
    'SELECT id, publicKey FROM `jwks` WHERE expiresAt IS NULL OR expiresAt > CURRENT_TIMESTAMP'
  );

  const keys = rows.map((row) => {
    const parsed = JSON.parse(row.publicKey) as Record<string, unknown>;
    return { ...parsed, kid: row.id };
  });

  jwksCache = { keys, fetchedAt: now };
  return keys;
}

export async function verifyBetterAuthJwt(
  token: string
): Promise<{ sub: string; email?: string } | null> {
  const tryVerify = async (forceRefresh: boolean) => {
    const keys = await loadJwksKeys(forceRefresh);
    if (keys.length === 0) return null;
    const jwks = createLocalJWKSet({ keys });
    const { payload } = await jwtVerify(token, jwks, {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      algorithms: ['EdDSA', 'RS256'],
    });
    if (!payload.sub || typeof payload.sub !== 'string') {
      return null;
    }
    return {
      sub: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : undefined,
    };
  };

  try {
    return await tryVerify(false);
  } catch {
    try {
      return await tryVerify(true);
    } catch {
      return null;
    }
  }
}

export async function getAuthDatabaseStats(): Promise<{ usersCount: number; jwksCount: number }> {
  const u = await authDb.queryOne<{ c: number }>('SELECT COUNT(*) as c FROM `user`');
  const j = await authDb.queryOne<{ c: number }>('SELECT COUNT(*) as c FROM `jwks`');
  return {
    usersCount: Number(u?.c ?? 0),
    jwksCount: Number(j?.c ?? 0),
  };
}

export async function revokeUserSessions(authUserId: string): Promise<void> {
  await authDb.execute('DELETE FROM `session` WHERE `userId` = ?', [authUserId]);
}

export async function checkAuthDatabaseHealth(): Promise<boolean> {
  return authDb.ping();
}

export async function closeAuthDatabase(): Promise<void> {
  await authDb.close();
}
