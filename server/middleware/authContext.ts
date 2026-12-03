import type { NextFunction, Request, Response } from 'express';
import { fromNodeHeaders } from 'better-auth/node';
import { auth, verifyBetterAuthJwt } from '../auth';
import { db } from '../db';
import { parseJsonArray } from '../dbAdapter';
import { canAccessAdminArea } from '../policies';
import type { RoleCode } from '../../src/shared/types';

export interface AuthenticatedPrincipal {
  userId: number;
  authUserId: string;
  name: string;
  email: string;
  phone: string | null;
  roleCode: RoleCode;
  roleName: string;
  permissions: string[];
  mediaPartnerIds: number[];
  authMethod: 'session' | 'jwt_jwks';
}

declare global {
  namespace Express {
    interface Request {
      principal?: AuthenticatedPrincipal;
    }
  }
}

export function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

export async function loadPrincipalByAuthUserId(
  authUserId: string,
  authMethod: 'session' | 'jwt_jwks'
): Promise<{ principal?: AuthenticatedPrincipal; inactive?: boolean }> {
  const row = await db.queryOne<{
    id: number;
    auth_user_id: string;
    name: string;
    email: string;
    phone: string | null;
    is_active: number;
    role_code: RoleCode;
    role_name: string;
    permissions_json: unknown;
  }>(
    `
    SELECT u.id, u.auth_user_id, u.name, u.email, u.phone, u.is_active,
           r.code as role_code, r.name as role_name, r.permissions_json
    FROM users u
    JOIN roles r ON r.id = u.role_id
    WHERE u.auth_user_id = ?
    `,
    [authUserId]
  );

  if (!row) return {};
  if (Number(row.is_active) !== 1) return { inactive: true };

  const mpRows = await db.queryAll<{ media_partner_id: number }>(
    'SELECT media_partner_id FROM media_partner_users WHERE user_id = ?',
    [Number(row.id)]
  );

  return {
    principal: {
      userId: Number(row.id),
      authUserId: row.auth_user_id,
      name: row.name,
      email: row.email,
      phone: row.phone,
      roleCode: row.role_code,
      roleName: row.role_name,
      permissions: parseJsonArray(row.permissions_json),
      mediaPartnerIds: mpRows.map((m) => Number(m.media_partner_id)),
      authMethod,
    },
  };
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    let authUserId: string | null = null;
    let authMethod: 'session' | 'jwt_jwks' = 'session';

    const jwtHeader = req.headers['x-better-auth-jwt'];
    const authHeader = req.headers.authorization;
    const candidateJwt =
      typeof jwtHeader === 'string' && jwtHeader.trim().length > 0
        ? jwtHeader.trim()
        : typeof authHeader === 'string' &&
            authHeader.startsWith('Bearer ') &&
            authHeader.slice(7).split('.').length === 3
          ? authHeader.slice(7).trim()
          : null;

    if (candidateJwt) {
      const verified = await verifyBetterAuthJwt(candidateJwt);
      if (verified) {
        authUserId = verified.sub;
        authMethod = 'jwt_jwks';
      }
    }

    if (!authUserId) {
      const session = await auth.api.getSession({
        headers: fromNodeHeaders(req.headers),
      });
      if (session?.user?.id) {
        authUserId = session.user.id;
        authMethod = 'session';
      }
    }

    if (!authUserId) {
      res.status(401).json({ error: 'Sesi tidak ditemukan atau telah berakhir. Silakan masuk kembali.' });
      return;
    }

    const resolved = await loadPrincipalByAuthUserId(authUserId, authMethod);
    if (resolved.inactive) {
      res.status(403).json({
        error: 'Akun Anda sedang dinonaktifkan oleh pengelola Diskominfosantik Kota Palu.',
      });
      return;
    }
    if (!resolved.principal) {
      res.status(403).json({
        error: 'Identitas akun belum dipetakan pada sistem internal Portal Media Partner.',
      });
      return;
    }

    req.principal = resolved.principal;
    next();
  } catch {
    res.status(401).json({ error: 'Verifikasi autentikasi gagal.' });
  }
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    let authUserId: string | null = null;
    let authMethod: 'session' | 'jwt_jwks' = 'session';

    const jwtHeader = req.headers['x-better-auth-jwt'];
    const authHeader = req.headers.authorization;
    const candidateJwt =
      typeof jwtHeader === 'string' && jwtHeader.trim().length > 0
        ? jwtHeader.trim()
        : typeof authHeader === 'string' &&
            authHeader.startsWith('Bearer ') &&
            authHeader.slice(7).split('.').length === 3
          ? authHeader.slice(7).trim()
          : null;

    if (candidateJwt) {
      const verified = await verifyBetterAuthJwt(candidateJwt);
      if (verified) {
        authUserId = verified.sub;
        authMethod = 'jwt_jwks';
      }
    }

    if (!authUserId) {
      const session = await auth.api.getSession({
        headers: fromNodeHeaders(req.headers),
      });
      if (session?.user?.id) {
        authUserId = session.user.id;
        authMethod = 'session';
      }
    }

    if (authUserId) {
      const resolved = await loadPrincipalByAuthUserId(authUserId, authMethod);
      if (resolved.principal) {
        req.principal = resolved.principal;
      }
    }
  } catch {
    // Ignore unauthenticated session lookup error
  }
  next();
}

export function requireAdminArea(req: Request, res: Response, next: NextFunction): void {
  if (!req.principal || !canAccessAdminArea(req.principal.roleCode)) {
    res.status(403).json({ error: 'Akses ditolak. Halaman ini khusus pengelola Diskominfosantik.' });
    return;
  }
  next();
}

export function requireRoles(...roles: RoleCode[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.principal || !roles.includes(req.principal.roleCode)) {
      res.status(403).json({
        error: 'Anda tidak memiliki kewenangan untuk melakukan tindakan ini.',
      });
      return;
    }
    next();
  };
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(windowMs: number, maxRequests: number, keyPrefix: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const key = `${keyPrefix}:${getClientIp(req)}`;
    const entry = rateBuckets.get(key);
    if (!entry || now > entry.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (entry.count >= maxRequests) {
      res.status(429).json({
        error: 'Terlalu banyak permintaan dalam waktu singkat. Silakan coba beberapa saat lagi.',
      });
      return;
    }
    entry.count += 1;
    next();
  };
}

export function verifyMutationOrigin(req: Request, res: Response, next: NextFunction): void {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }
  if (req.headers.authorization || req.headers['x-requested-with'] === 'XMLHttpRequest') {
    next();
    return;
  }
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        next();
        return;
      }
    } catch {
      // fall through
    }
    res.status(403).json({ error: 'Permintaan lintas origin tidak diizinkan.' });
    return;
  }
  next();
}
