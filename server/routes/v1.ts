import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { auth, getAuthDatabaseStats, revokeUserSessions } from '../auth';
import {
  createNotification,
  db,
  LPJ_STORAGE_ROOT,
  writeActivityLog,
} from '../db';
import { parseJsonArray, toSqlDate, toSqlDateTime } from '../dbAdapter';
import {
  canAccessMediaPartnerResource,
  canApproveEntireSubmission,
  canApproveOrRejectLpj,
  canAssignRole,
  canEditSubmissionDocuments,
  canGrantLatePermission,
  canInspectOrNoteLpj,
  canManageCategories,
  canManageLpjPeriods,
  canManageMediaPartners,
  canManageSettings,
  canManageUsers,
  canViewAllAuditLogs,
  evaluateSubmissionEligibility,
  resolvePrivateFilePath,
  slugify,
  validateUploadedFile,
} from '../policies';
import {
  getClientIp,
  optionalAuth,
  rateLimit,
  requireAdminArea,
  requireAuth,
  requireRoles,
  verifyMutationOrigin,
} from '../middleware/authContext';
import type { ItemStatus, PeriodStatus, RoleCode, SubmissionStatus } from '../../src/shared/types';

export const v1Router = express.Router();

v1Router.use(verifyMutationOrigin);

function asyncRoute(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    void handler(req, res, next).catch(next);
  };
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    files: 10,
    fileSize: 25 * 1024 * 1024, // hard ceiling; actual policy checked per requirement
  },
});

async function getSystemSetting(key: string, fallback: string): Promise<string> {
  const row = await db.queryOne<{ value: string }>(
    'SELECT value FROM settings WHERE `key` = ?',
    [key]
  );
  return row?.value ?? fallback;
}

async function getPartnerCategories(partnerId: number) {
  const rows = await db.queryAll<Record<string, unknown>>(
    `
    SELECT c.id, c.name, c.slug, c.description, c.is_active
    FROM categories c
    JOIN category_media_partner cmp ON cmp.category_id = c.id
    WHERE cmp.media_partner_id = ?
    ORDER BY c.name ASC
    `,
    [partnerId]
  );
  return rows.map((c) => ({
    ...c,
    is_active: Boolean(c.is_active),
  }));
}

async function enrichMediaPartner(row: Record<string, unknown>) {
  const id = Number(row.id);
  const [linked, categories] = await Promise.all([
    db.queryOne<{ c: number }>(
      'SELECT COUNT(*) as c FROM media_partner_users WHERE media_partner_id = ?',
      [id]
    ),
    getPartnerCategories(id),
  ]);
  return {
    ...row,
    is_active: Boolean(row.is_active),
    categories,
    linked_users_count: Number(linked?.c ?? 0),
  };
}

async function ensureSubmissionInitialized(
  periodId: number,
  mediaPartnerId: number
): Promise<number> {
  const existing = await db.queryOne<{ id: number }>(
    'SELECT id FROM lpj_submissions WHERE lpj_period_id = ? AND media_partner_id = ?',
    [periodId, mediaPartnerId]
  );

  let submissionId: number;
  if (existing) {
    submissionId = Number(existing.id);
  } else {
    const res = await db.execute(
      `INSERT INTO lpj_submissions (lpj_period_id, media_partner_id, status) VALUES (?, ?, 'draft')`,
      [periodId, mediaPartnerId]
    );
    submissionId = res.lastInsertId;
  }

  const reqs = await db.queryAll<{ id: number }>(
    'SELECT id FROM lpj_period_requirements WHERE lpj_period_id = ? AND is_active = 1 ORDER BY sort_order ASC, id ASC',
    [periodId]
  );

  for (const r of reqs) {
    await db.execute(
      `INSERT OR IGNORE INTO lpj_submission_items (lpj_submission_id, lpj_period_requirement_id, status, current_version_number)
       VALUES (?, ?, 'pending', 0)`,
      [submissionId, Number(r.id)]
    );
  }

  return submissionId;
}

async function buildSubmissionDetail(submissionId: number) {
  const sub = await db.queryOne<Record<string, unknown>>(
    `
    SELECT s.*,
           p.name as period_name, p.status as period_status, p.submission_deadline_at,
           p.submission_start_at, p.report_start_date, p.report_end_date,
           mp.name as media_partner_name, mp.slug as media_partner_slug,
           pm.late_permission_granted, pm.late_permission_reason, pm.extended_deadline_at,
           su.name as submitted_by_name, ru.name as reviewed_by_name
    FROM lpj_submissions s
    JOIN lpj_periods p ON p.id = s.lpj_period_id
    JOIN media_partners mp ON mp.id = s.media_partner_id
    LEFT JOIN lpj_period_media pm ON pm.lpj_period_id = s.lpj_period_id AND pm.media_partner_id = s.media_partner_id
    LEFT JOIN users su ON su.id = s.submitted_by
    LEFT JOIN users ru ON ru.id = s.reviewed_by
    WHERE s.id = ?
    `,
    [submissionId]
  );

  if (!sub) return null;

  const itemRows = await db.queryAll<Record<string, unknown>>(
    `
    SELECT i.*,
           r.name as requirement_name, r.description as requirement_description,
           r.is_required, r.allowed_extensions, r.max_size_mb
    FROM lpj_submission_items i
    JOIN lpj_period_requirements r ON r.id = i.lpj_period_requirement_id
    WHERE i.lpj_submission_id = ?
    ORDER BY r.sort_order ASC, r.id ASC
    `,
    [submissionId]
  );

  const items = await Promise.all(
    itemRows.map(async (item) => {
      const versionRows = await db.queryAll<Record<string, unknown>>(
        `
        SELECT v.*, COALESCE(u.name, 'Pengguna') as uploaded_by_name
        FROM lpj_submission_item_versions v
        LEFT JOIN users u ON u.id = v.uploaded_by
        WHERE v.lpj_submission_item_id = ?
        ORDER BY v.version_number DESC
        `,
        [Number(item.id)]
      );

      const versions = await Promise.all(
        versionRows.map(async (ver) => {
          const files = await db.queryAll<Record<string, unknown>>(
            `
            SELECT f.id, f.original_filename, f.mime_type, f.file_extension,
                   f.file_size_bytes, f.sha256_hash, f.created_at,
                   COALESCE(u.name, 'Pengguna') as uploaded_by_name
            FROM lpj_files f
            LEFT JOIN users u ON u.id = f.uploaded_by
            WHERE f.lpj_submission_item_version_id = ?
            ORDER BY f.id ASC
            `,
            [Number(ver.id)]
          );
          return {
            ...ver,
            files,
          };
        })
      );

      return {
        ...item,
        is_required: Boolean(item.is_required),
        versions,
      } as Record<string, unknown> & {
        id: number;
        requirement_name: string;
        status: ItemStatus;
        is_required: boolean;
        current_version_number: number;
        versions: unknown[];
      };
    })
  );

  const reviews = await db.queryAll<Record<string, unknown>>(
    `
    SELECT rv.id, rv.lpj_submission_item_id, rv.decision, rv.notes, rv.created_at,
           COALESCE(u.name, 'Verifikator') as reviewer_name,
           COALESCE(ro.name, 'Admin') as reviewer_role,
           req.name as requirement_name
    FROM lpj_reviews rv
    LEFT JOIN users u ON u.id = rv.reviewer_id
    LEFT JOIN roles ro ON ro.id = u.role_id
    LEFT JOIN lpj_submission_items si ON si.id = rv.lpj_submission_item_id
    LEFT JOIN lpj_period_requirements req ON req.id = si.lpj_period_requirement_id
    WHERE rv.lpj_submission_id = ?
    ORDER BY rv.created_at DESC, rv.id DESC
    `,
    [submissionId]
  );

  const requiredItems = items.filter((i) => i.is_required);
  const requiredUploaded = requiredItems.filter(
    (i) => Number(i.current_version_number) > 0
  ).length;
  const requiredApproved = requiredItems.filter((i) => i.status === 'approved').length;

  return {
    ...sub,
    status: sub.status as SubmissionStatus,
    media_partner_id: Number(sub.media_partner_id),
    media_partner_name: String(sub.media_partner_name),
    period_name: String(sub.period_name),
    late_permission_granted: Boolean(sub.late_permission_granted),
    required_total: requiredItems.length,
    required_uploaded: requiredUploaded,
    required_approved: requiredApproved,
    items,
    reviews,
  };
}

// ============================================================================
// 1. AUTHENTICATION & FIRST-RUN BOOTSTRAP
// ============================================================================

async function createProvisionedUser(params: {
  name: string;
  email: string;
  password: string;
  phone?: string | null;
  roleCode: RoleCode;
  mediaPartnerIds?: number[];
  positionTitle?: string | null;
}) {
  const roleRow = await db.queryOne<{ id: number }>(
    'SELECT id FROM roles WHERE code = ?',
    [params.roleCode]
  );
  if (!roleRow) {
    throw new Error('Role tidak ditemukan.');
  }

  const normalizedEmail = params.email.trim().toLowerCase();
  const existingBiz = await db.queryOne<{ id: number }>(
    'SELECT id FROM users WHERE email = ?',
    [normalizedEmail]
  );
  if (existingBiz) {
    throw new Error(`Email ${normalizedEmail} sudah terdaftar.`);
  }

  const signUpRes = await auth.api.signUpEmail({
    body: {
      name: params.name.trim(),
      email: normalizedEmail,
      password: params.password,
    },
  });

  if (!signUpRes?.user?.id) {
    throw new Error('Gagal membuat identitas pada layanan Better Auth.');
  }

  const insertBiz = await db.execute(
    `INSERT INTO users (auth_user_id, role_id, name, email, phone, is_active)
     VALUES (?, ?, ?, ?, ?, 1)`,
    [signUpRes.user.id, Number(roleRow.id), params.name.trim(), normalizedEmail, params.phone || null]
  );

  const userId = insertBiz.lastInsertId;

  if (params.mediaPartnerIds && params.mediaPartnerIds.length > 0) {
    for (const mpId of params.mediaPartnerIds) {
      await db.execute(
        `INSERT OR IGNORE INTO media_partner_users (media_partner_id, user_id, position_title, is_primary_contact)
         VALUES (?, ?, ?, 1)`,
        [mpId, userId, params.positionTitle || 'Penanggung Jawab Redaksi']
      );
    }
  }

  return { userId, authUserId: signUpRes.user.id, email: normalizedEmail };
}

export async function bootstrapFromEnvIfConfigured(): Promise<void> {
  const envPwd = process.env.INITIAL_ADMIN_PASSWORD;
  if (!envPwd || envPwd.length < 10) return;

  const superAdminExists = await db.queryOne<{ c: number }>(
    `SELECT COUNT(*) as c FROM users u JOIN roles r ON r.id = u.role_id WHERE r.code = 'super_admin'`
  );
  if (Number(superAdminExists?.c ?? 0) > 0) return;

  const email = process.env.INITIAL_ADMIN_EMAIL || 'superadmin@palukota.go.id';
  try {
    await createProvisionedUser({
      name: 'Super Admin Diskominfosantik',
      email,
      password: envPwd,
      roleCode: 'super_admin',
    });
    await writeActivityLog({
      actorEmail: email,
      actorRole: 'super_admin',
      action: 'system.bootstrap_env',
      entityType: 'user',
      summary: 'Akun Super Admin awal diinisialisasi dari variabel lingkungan server.',
    });
  } catch {
    // Already exists or ignored safely
  }
}

v1Router.get(
  '/auth/bootstrap-status',
  asyncRoute(async (_req: Request, res: Response) => {
    const [superAdminRow, authStats] = await Promise.all([
      db.queryOne<{ c: number }>(
        `SELECT COUNT(*) as c FROM users u JOIN roles r ON r.id = u.role_id WHERE r.code = 'super_admin'`
      ),
      getAuthDatabaseStats(),
    ]);
    res.json({
      needs_bootstrap: Number(superAdminRow?.c ?? 0) === 0,
      auth_users_count: authStats.usersCount,
      jwks_ready: authStats.jwksCount > 0,
      env_admin_configured: Boolean(
        process.env.INITIAL_ADMIN_PASSWORD && process.env.INITIAL_ADMIN_PASSWORD.length >= 10
      ),
    });
  })
);

const bootstrapSchema = z.object({
  name: z.string().trim().min(3, 'Nama minimal 3 karakter').max(120),
  email: z.string().trim().email('Format email tidak valid').max(160),
  password: z.string().min(10, 'Kata sandi minimal 10 karakter').max(128),
  include_role_accounts: z.boolean().optional().default(true),
});

v1Router.post(
  '/auth/bootstrap',
  rateLimit(60_000, 10, 'bootstrap'),
  asyncRoute(async (req: Request, res: Response) => {
    try {
      const superAdminRow = await db.queryOne<{ c: number }>(
        `SELECT COUNT(*) as c FROM users u JOIN roles r ON r.id = u.role_id WHERE r.code = 'super_admin'`
      );

      if (Number(superAdminRow?.c ?? 0) > 0) {
        res.status(403).json({
          error:
            'Aktivasi awal sudah selesai dan terkunci permanen. Silakan masuk melalui formulir login.',
        });
        return;
      }

      const parsed = bootstrapSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(422).json({
          error: parsed.error.issues[0]?.message || 'Data aktivasi tidak valid.',
        });
        return;
      }

      const { name, email, password, include_role_accounts } = parsed.data;
      const createdAccounts: Array<{ email: string; role: RoleCode; label: string }> = [];

      const superUser = await createProvisionedUser({
        name,
        email,
        password,
        phone: '(0451) 421111',
        roleCode: 'super_admin',
      });
      createdAccounts.push({
        email: superUser.email,
        role: 'super_admin',
        label: 'Super Admin',
      });

      if (include_role_accounts) {
        const firstPartners = await db.queryAll<{ id: number; name: string }>(
          'SELECT id, name FROM media_partners WHERE is_active = 1 ORDER BY id ASC LIMIT 2'
        );

        const extraSeeds: Array<{
          name: string;
          email: string;
          role: RoleCode;
          label: string;
          mpIds?: number[];
        }> = [
          {
            name: 'Admin Bidang PIKP',
            email: 'admin.pikp@palukota.go.id',
            role: 'admin',
            label: 'Admin PIKP',
          },
          {
            name: 'Operator Verifikator PIKP',
            email: 'operator.pikp@palukota.go.id',
            role: 'operator',
            label: 'Operator Verifikator',
          },
          ...(firstPartners[0]
            ? [
                {
                  name: `Admin Redaksi ${firstPartners[0].name}`,
                  email: 'redaksi.mercusuar@media-palu.id',
                  role: 'media_partner' as RoleCode,
                  label: `Media Partner (${firstPartners[0].name})`,
                  mpIds: [Number(firstPartners[0].id)],
                },
              ]
            : []),
          ...(firstPartners[1]
            ? [
                {
                  name: `Admin Redaksi ${firstPartners[1].name}`,
                  email: 'sekretariat.radar@media-palu.id',
                  role: 'media_partner' as RoleCode,
                  label: `Media Partner (${firstPartners[1].name})`,
                  mpIds: [Number(firstPartners[1].id)],
                },
              ]
            : []),
        ];

        for (const seed of extraSeeds) {
          if (seed.email.toLowerCase() === superUser.email) continue;
          const acc = await createProvisionedUser({
            name: seed.name,
            email: seed.email,
            password,
            roleCode: seed.role,
            mediaPartnerIds: seed.mpIds,
          });
          createdAccounts.push({ email: acc.email, role: seed.role, label: seed.label });

          if (seed.role === 'media_partner') {
            await createNotification({
              userId: acc.userId,
              title: 'Periode LPJ Publikasi Desember 2026 Dibuka',
              message:
                'Silakan lengkapi dan unggah dokumen persyaratan LPJ sebelum batas waktu pengumpulan 15 Januari 2027.',
              category: 'lpj',
              linkUrl: '/media/lpj-periods/1',
            });
          }
        }
      }

      await writeActivityLog({
        userId: superUser.userId,
        actorEmail: superUser.email,
        actorRole: 'super_admin',
        action: 'system.bootstrap_claimed',
        entityType: 'user',
        entityId: superUser.userId,
        summary: `Aktivasi awal Super Admin selesai (${createdAccounts.length} akun dibuat).`,
        metadata: { accounts_count: createdAccounts.length },
        ipAddress: getClientIp(req),
      });

      res.status(201).json({
        message:
          'Aktivasi akun pengelola berhasil. Silakan masuk menggunakan email dan kata sandi yang baru ditetapkan.',
        accounts: createdAccounts,
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Gagal menyelesaikan aktivasi awal.',
      });
    }
  })
);

async function buildAuthMePayload(p: NonNullable<Request['principal']>) {
  await db.execute('UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?', [p.userId]);

  const [rawMediaPartners, userRow, unreadCount] = await Promise.all([
    db.queryAll<Record<string, unknown>>(
      `
      SELECT mp.id, mp.name, mp.slug, mp.is_active, mpu.position_title, mpu.is_primary_contact
      FROM media_partner_users mpu
      JOIN media_partners mp ON mp.id = mpu.media_partner_id
      WHERE mpu.user_id = ? AND mp.deleted_at IS NULL
      ORDER BY mpu.is_primary_contact DESC, mp.name ASC
      `,
      [p.userId]
    ),
    db.queryOne<{ last_login_at: string | null; created_at: string }>(
      'SELECT last_login_at, created_at FROM users WHERE id = ?',
      [p.userId]
    ),
    db.queryOne<{ c: number }>(
      'SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND is_read = 0',
      [p.userId]
    ),
  ]);

  const mediaPartners = rawMediaPartners.map((m) => ({
    ...m,
    is_active: Boolean(m.is_active),
    is_primary_contact: Boolean(m.is_primary_contact),
  }));

  return {
    authenticated: true,
    user: {
      id: p.userId,
      auth_user_id: p.authUserId,
      name: p.name,
      email: p.email,
      phone: p.phone,
      is_active: true,
      role_code: p.roleCode,
      role_name: p.roleName,
      permissions: p.permissions,
      media_partners: mediaPartners,
      last_login_at: userRow?.last_login_at || null,
      created_at: userRow?.created_at || new Date().toISOString(),
    },
    auth_method: p.authMethod,
    unread_notifications: Number(unreadCount?.c ?? 0),
  };
}

v1Router.get(
  '/auth/session',
  optionalAuth,
  asyncRoute(async (req: Request, res: Response) => {
    if (!req.principal) {
      res.json({
        authenticated: false,
        user: null,
        auth_method: null,
        unread_notifications: 0,
      });
      return;
    }
    res.json(await buildAuthMePayload(req.principal));
  })
);

v1Router.get(
  '/auth/me',
  requireAuth,
  asyncRoute(async (req: Request, res: Response) => {
    res.json(await buildAuthMePayload(req.principal!));
  })
);

// ============================================================================
// 2. PUBLIC ENDPOINTS (NO LOGIN REQUIRED — STRICTLY ACTIVE MEDIA PARTNERS ONLY)
// ============================================================================

v1Router.get(
  '/public/statistics',
  asyncRoute(async (_req: Request, res: Response) => {
    const [
      activePartners,
      totalCategories,
      openPeriods,
      verifiedSubmissions,
      breakdown,
      announcement,
      instansiNama,
      bidangNama,
    ] = await Promise.all([
      db.queryOne<{ c: number }>(
        'SELECT COUNT(*) as c FROM media_partners WHERE is_active = 1 AND deleted_at IS NULL'
      ),
      db.queryOne<{ c: number }>('SELECT COUNT(*) as c FROM categories WHERE is_active = 1'),
      db.queryOne<{ c: number }>(`SELECT COUNT(*) as c FROM lpj_periods WHERE status = 'open'`),
      db.queryOne<{ c: number }>(`SELECT COUNT(*) as c FROM lpj_submissions WHERE status = 'approved'`),
      db.queryAll<Record<string, unknown>>(
        `
        SELECT c.name, c.slug, COUNT(mp.id) as count
        FROM categories c
        LEFT JOIN category_media_partner cmp ON cmp.category_id = c.id
        LEFT JOIN media_partners mp ON mp.id = cmp.media_partner_id AND mp.is_active = 1 AND mp.deleted_at IS NULL
        WHERE c.is_active = 1
        GROUP BY c.id, c.name, c.slug
        ORDER BY count DESC, c.name ASC
        `
      ),
      getSystemSetting('portal_announcement', ''),
      getSystemSetting(
        'instansi_nama',
        'Dinas Komunikasi, Informatika, Persandian dan Statistik Kota Palu'
      ),
      getSystemSetting(
        'bidang_nama',
        'Bidang Pengelolaan Informasi dan Komunikasi Publik (PIKP)'
      ),
    ]);

    res.json({
      active_media_partners: Number(activePartners?.c ?? 0),
      total_categories: Number(totalCategories?.c ?? 0),
      open_lpj_periods: Number(openPeriods?.c ?? 0),
      verified_submissions_total: Number(verifiedSubmissions?.c ?? 0),
      categories_breakdown: breakdown.map((b) => ({ ...b, count: Number(b.count ?? 0) })),
      announcement,
      instansi_nama: instansiNama,
      bidang_nama: bidangNama,
    });
  })
);

v1Router.get(
  '/public/categories',
  asyncRoute(async (_req: Request, res: Response) => {
    const rows = await db.queryAll<Record<string, unknown>>(
      `
      SELECT c.id, c.name, c.slug, c.description, c.is_active,
             COUNT(mp.id) as active_media_count
      FROM categories c
      LEFT JOIN category_media_partner cmp ON cmp.category_id = c.id
      LEFT JOIN media_partners mp ON mp.id = cmp.media_partner_id AND mp.is_active = 1 AND mp.deleted_at IS NULL
      WHERE c.is_active = 1
      GROUP BY c.id, c.name, c.slug, c.description, c.is_active
      ORDER BY c.name ASC
      `
    );

    res.json({
      data: rows.map((r) => ({
        ...r,
        is_active: Boolean(r.is_active),
        active_media_count: Number(r.active_media_count ?? 0),
      })),
    });
  })
);

v1Router.get(
  '/public/media-partners',
  asyncRoute(async (req: Request, res: Response) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const categorySlug = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const perPage = Math.min(50, Math.max(1, Number(req.query.per_page) || 12));
    const offset = (page - 1) * perPage;

    const conditions = ['mp.is_active = 1', 'mp.deleted_at IS NULL'];
    const params: Array<string | number> = [];

    let joinClause = '';
    if (categorySlug && categorySlug !== 'all') {
      joinClause = `
        JOIN category_media_partner cmp ON cmp.media_partner_id = mp.id
        JOIN categories c ON c.id = cmp.category_id
      `;
      conditions.push('c.slug = ?');
      params.push(categorySlug);
    }

    if (search) {
      conditions.push('(mp.name LIKE ? OR mp.description LIKE ? OR mp.address LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }

    const whereSql = conditions.join(' AND ');
    const countRow = await db.queryOne<{ total: number }>(
      `SELECT COUNT(DISTINCT mp.id) as total FROM media_partners mp ${joinClause} WHERE ${whereSql}`,
      params
    );

    const rows = await db.queryAll<Record<string, unknown>>(
      `
      SELECT DISTINCT mp.id, mp.name, mp.slug, mp.logo_monogram, mp.logo_url,
             mp.description, mp.website_url, mp.email, mp.phone, mp.address,
             mp.is_active, mp.created_at, mp.updated_at
      FROM media_partners mp
      ${joinClause}
      WHERE ${whereSql}
      ORDER BY mp.name ASC
      LIMIT ? OFFSET ?
      `,
      [...params, perPage, offset]
    );

    const total = Number(countRow?.total ?? 0);
    const data = await Promise.all(
      rows.map(async (r) => ({
        ...r,
        is_active: true,
        categories: await getPartnerCategories(Number(r.id)),
      }))
    );

    res.json({
      data,
      meta: {
        page,
        per_page: perPage,
        total,
        total_pages: Math.max(1, Math.ceil(total / perPage)),
      },
    });
  })
);

v1Router.get(
  '/public/media-partners/:slug',
  asyncRoute(async (req: Request, res: Response) => {
    const slug = String(req.params.slug || '').trim();
    const row = await db.queryOne<Record<string, unknown>>(
      `
      SELECT id, name, slug, logo_monogram, logo_url, description, website_url,
             email, phone, address, is_active, created_at, updated_at
      FROM media_partners
      WHERE slug = ? AND is_active = 1 AND deleted_at IS NULL
      `,
      [slug]
    );

    if (!row) {
      res.status(404).json({ error: 'Media Partner tidak ditemukan atau sudah tidak aktif.' });
      return;
    }

    res.json({
      data: {
        ...row,
        is_active: true,
        categories: await getPartnerCategories(Number(row.id)),
      },
    });
  })
);

// ============================================================================
// 3. ADMIN ENDPOINTS (/api/v1/admin/*)
// ============================================================================

v1Router.get(
  '/admin/dashboard',
  requireAuth,
  requireAdminArea,
  asyncRoute(async (_req: Request, res: Response) => {
    const [
      activeMedia,
      inactiveMedia,
      activePeriods,
      pendingReview,
      revisionRequired,
      approvedTotal,
      totalUsers,
      recentSubmissions,
      recentLogs,
      periodsOverview,
    ] = await Promise.all([
      db.queryOne<{ c: number }>(
        'SELECT COUNT(*) as c FROM media_partners WHERE is_active = 1 AND deleted_at IS NULL'
      ),
      db.queryOne<{ c: number }>(
        'SELECT COUNT(*) as c FROM media_partners WHERE is_active = 0 AND deleted_at IS NULL'
      ),
      db.queryOne<{ c: number }>(`SELECT COUNT(*) as c FROM lpj_periods WHERE status = 'open'`),
      db.queryOne<{ c: number }>(
        `SELECT COUNT(*) as c FROM lpj_submissions WHERE status IN ('submitted', 'under_review')`
      ),
      db.queryOne<{ c: number }>(
        `SELECT COUNT(*) as c FROM lpj_submissions WHERE status = 'revision_required'`
      ),
      db.queryOne<{ c: number }>(
        `SELECT COUNT(*) as c FROM lpj_submissions WHERE status = 'approved'`
      ),
      db.queryOne<{ c: number }>('SELECT COUNT(*) as c FROM users WHERE is_active = 1'),
      db.queryAll(
        `
        SELECT s.id, s.status, s.submitted_at, s.updated_at,
               p.name as period_name, p.submission_deadline_at,
               mp.name as media_partner_name
        FROM lpj_submissions s
        JOIN lpj_periods p ON p.id = s.lpj_period_id
        JOIN media_partners mp ON mp.id = s.media_partner_id
        ORDER BY s.updated_at DESC
        LIMIT 8
        `
      ),
      db.queryAll(
        `SELECT id, actor_email, actor_role, action, entity_type, summary, created_at
         FROM activity_logs ORDER BY id DESC LIMIT 10`
      ),
      db.queryAll(
        `
        SELECT p.id, p.name, p.period_type, p.status, p.submission_deadline_at,
               (SELECT COUNT(*) FROM lpj_period_media pm WHERE pm.lpj_period_id = p.id) as target_count,
               (SELECT COUNT(*) FROM lpj_submissions s WHERE s.lpj_period_id = p.id AND s.status IN ('submitted', 'under_review', 'approved', 'revision_required')) as submitted_count,
               (SELECT COUNT(*) FROM lpj_submissions s WHERE s.lpj_period_id = p.id AND s.status = 'approved') as approved_count
        FROM lpj_periods p
        ORDER BY p.id DESC
        LIMIT 5
        `
      ),
    ]);

    res.json({
      stats: {
        active_media_partners: Number(activeMedia?.c ?? 0),
        inactive_media_partners: Number(inactiveMedia?.c ?? 0),
        open_lpj_periods: Number(activePeriods?.c ?? 0),
        pending_review_submissions: Number(pendingReview?.c ?? 0),
        revision_required_submissions: Number(revisionRequired?.c ?? 0),
        approved_submissions: Number(approvedTotal?.c ?? 0),
        active_users: Number(totalUsers?.c ?? 0),
      },
      periods_overview: periodsOverview,
      recent_submissions: recentSubmissions,
      recent_activity: recentLogs,
    });
  })
);

// Admin Media Partners
v1Router.get(
  '/admin/media-partners',
  requireAuth,
  requireAdminArea,
  asyncRoute(async (req: Request, res: Response) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : 'all';
    const conditions = ['mp.deleted_at IS NULL'];
    const params: Array<string | number> = [];

    if (search) {
      conditions.push('(mp.name LIKE ? OR mp.email LIKE ? OR mp.slug LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    if (status === 'active') conditions.push('mp.is_active = 1');
    if (status === 'inactive') conditions.push('mp.is_active = 0');

    const rows = await db.queryAll<Record<string, unknown>>(
      `
      SELECT mp.*, cu.name as created_by_name, uu.name as updated_by_name
      FROM media_partners mp
      LEFT JOIN users cu ON cu.id = mp.created_by
      LEFT JOIN users uu ON uu.id = mp.updated_by
      WHERE ${conditions.join(' AND ')}
      ORDER BY mp.is_active DESC, mp.name ASC
      `,
      params
    );

    res.json({ data: await Promise.all(rows.map(enrichMediaPartner)) });
  })
);

const mediaPartnerCreateSchema = z.object({
  name: z.string().trim().min(3, 'Nama media minimal 3 karakter').max(150),
  description: z.string().trim().min(10, 'Deskripsi minimal 10 karakter').max(1500),
  website_url: z.string().trim().url('URL website resmi harus valid (awali https://)'),
  email: z.string().trim().email('Email resmi media tidak valid'),
  phone: z.string().trim().min(6, 'Nomor telepon minimal 6 karakter').max(40),
  address: z.string().trim().min(8, 'Alamat kantor minimal 8 karakter').max(400),
  is_active: z.boolean().optional().default(true),
  category_ids: z.array(z.number().int().positive()).min(1, 'Pilih minimal 1 kategori media'),
});

v1Router.post(
  '/admin/media-partners',
  requireAuth,
  requireAdminArea,
  asyncRoute(async (req: Request, res: Response) => {
    const p = req.principal!;
    if (!canManageMediaPartners(p.roleCode)) {
      res.status(403).json({
        error: 'Hanya Super Admin atau Admin yang dapat menambah Media Partner.',
      });
      return;
    }

    const parsed = mediaPartnerCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({
        error: parsed.error.issues[0]?.message || 'Data Media Partner tidak valid.',
      });
      return;
    }

    const d = parsed.data;
    if (!d.website_url.startsWith('http://') && !d.website_url.startsWith('https://')) {
      res.status(422).json({ error: 'URL website harus menggunakan protokol http:// atau https://.' });
      return;
    }

    const baseSlug = slugify(d.name);
    let slug = baseSlug;
    let suffix = 2;
    while (await db.queryOne('SELECT id FROM media_partners WHERE slug = ?', [slug])) {
      slug = `${baseSlug}-${suffix++}`;
    }

    const monogram = d.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join('');

    const result = await db.execute(
      `
      INSERT INTO media_partners (
        name, slug, logo_monogram, description, website_url, email, phone, address, is_active, created_by, updated_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        d.name,
        slug,
        monogram || 'MP',
        d.description,
        d.website_url,
        d.email,
        d.phone,
        d.address,
        d.is_active ? 1 : 0,
        p.userId,
        p.userId,
      ]
    );

    const mpId = result.lastInsertId;
    for (const catId of d.category_ids) {
      await db.execute(
        'INSERT OR IGNORE INTO category_media_partner (category_id, media_partner_id) VALUES (?, ?)',
        [catId, mpId]
      );
    }

    await writeActivityLog({
      userId: p.userId,
      actorEmail: p.email,
      actorRole: p.roleCode,
      action: 'media_partner.create',
      entityType: 'media_partner',
      entityId: mpId,
      summary: `Menambahkan Media Partner "${d.name}" (${d.is_active ? 'Aktif' : 'Nonaktif'}).`,
      ipAddress: getClientIp(req),
    });

    const created = (await db.queryOne<Record<string, unknown>>(
      'SELECT * FROM media_partners WHERE id = ?',
      [mpId]
    ))!;
    res.status(201).json({ data: await enrichMediaPartner(created) });
  })
);

v1Router.get(
  '/admin/media-partners/:id',
  requireAuth,
  requireAdminArea,
  asyncRoute(async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const row = await db.queryOne<Record<string, unknown>>(
      `
      SELECT mp.*, cu.name as created_by_name, uu.name as updated_by_name
      FROM media_partners mp
      LEFT JOIN users cu ON cu.id = mp.created_by
      LEFT JOIN users uu ON uu.id = mp.updated_by
      WHERE mp.id = ? AND mp.deleted_at IS NULL
      `,
      [id]
    );

    if (!row) {
      res.status(404).json({ error: 'Media Partner tidak ditemukan.' });
      return;
    }

    const [enriched, linkedUsers, submissions] = await Promise.all([
      enrichMediaPartner(row),
      db.queryAll(
        `
        SELECT u.id, u.name, u.email, u.is_active, r.name as role_name, mpu.position_title, mpu.is_primary_contact
        FROM media_partner_users mpu
        JOIN users u ON u.id = mpu.user_id
        JOIN roles r ON r.id = u.role_id
        WHERE mpu.media_partner_id = ?
        ORDER BY mpu.is_primary_contact DESC, u.name ASC
        `,
        [id]
      ),
      db.queryAll(
        `
        SELECT s.id, s.status, s.submitted_at, s.reviewed_at, p.id as lpj_period_id, p.name as period_name, p.status as period_status
        FROM lpj_submissions s
        JOIN lpj_periods p ON p.id = s.lpj_period_id
        WHERE s.media_partner_id = ?
        ORDER BY s.id DESC
        `,
        [id]
      ),
    ]);

    res.json({
      data: {
        ...enriched,
        linked_users: linkedUsers,
        submissions,
      },
    });
  })
);

const mediaPartnerUpdateSchema = z.object({
  name: z.string().trim().min(3).max(150).optional(),
  description: z.string().trim().min(10).max(1500).optional(),
  website_url: z.string().trim().url().optional(),
  email: z.string().trim().email().optional(),
  phone: z.string().trim().min(6).max(40).optional(),
  address: z.string().trim().min(8).max(400).optional(),
  is_active: z.boolean().optional(),
  category_ids: z.array(z.number().int().positive()).min(1).optional(),
});

v1Router.patch(
  '/admin/media-partners/:id',
  requireAuth,
  requireAdminArea,
  asyncRoute(async (req: Request, res: Response) => {
    const p = req.principal!;
    if (!canManageMediaPartners(p.roleCode)) {
      res.status(403).json({
        error: 'Hanya Super Admin atau Admin yang dapat mengubah data Media Partner.',
      });
      return;
    }
    const id = Number(req.params.id);
    const existing = await db.queryOne<Record<string, unknown>>(
      'SELECT * FROM media_partners WHERE id = ? AND deleted_at IS NULL',
      [id]
    );
    if (!existing) {
      res.status(404).json({ error: 'Media Partner tidak ditemukan.' });
      return;
    }

    const parsed = mediaPartnerUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({
        error: parsed.error.issues[0]?.message || 'Data pembaruan tidak valid.',
      });
      return;
    }

    const d = parsed.data;
    if (d.website_url && !d.website_url.startsWith('http://') && !d.website_url.startsWith('https://')) {
      res.status(422).json({ error: 'URL website harus menggunakan http:// atau https://.' });
      return;
    }

    const nextName = d.name ?? String(existing.name);
    const nextActive = d.is_active !== undefined ? (d.is_active ? 1 : 0) : Number(existing.is_active);

    await db.execute(
      `
      UPDATE media_partners
      SET name = ?, description = ?, website_url = ?, email = ?, phone = ?, address = ?,
          is_active = ?, updated_by = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
      `,
      [
        nextName,
        d.description ?? String(existing.description),
        d.website_url ?? String(existing.website_url),
        d.email ?? String(existing.email),
        d.phone ?? String(existing.phone),
        d.address ?? String(existing.address),
        nextActive,
        p.userId,
        id,
      ]
    );

    if (d.category_ids) {
      await db.execute('DELETE FROM category_media_partner WHERE media_partner_id = ?', [id]);
      for (const catId of d.category_ids) {
        await db.execute(
          'INSERT OR IGNORE INTO category_media_partner (category_id, media_partner_id) VALUES (?, ?)',
          [catId, id]
        );
      }
    }

    await writeActivityLog({
      userId: p.userId,
      actorEmail: p.email,
      actorRole: p.roleCode,
      action: 'media_partner.update',
      entityType: 'media_partner',
      entityId: id,
      summary: `Memperbarui data Media Partner "${nextName}" (status: ${nextActive ? 'Aktif' : 'Nonaktif'}).`,
      ipAddress: getClientIp(req),
    });

    const updated = (await db.queryOne<Record<string, unknown>>(
      'SELECT * FROM media_partners WHERE id = ?',
      [id]
    ))!;
    res.json({ data: await enrichMediaPartner(updated) });
  })
);

// Admin Categories
v1Router.get(
  '/admin/categories',
  requireAuth,
  requireAdminArea,
  asyncRoute(async (_req: Request, res: Response) => {
    const rows = await db.queryAll<Record<string, unknown>>(
      `
      SELECT c.id, c.name, c.slug, c.description, c.is_active, c.created_at, c.updated_at,
             COUNT(cmp.media_partner_id) as active_media_count
      FROM categories c
      LEFT JOIN category_media_partner cmp ON cmp.category_id = c.id
      GROUP BY c.id, c.name, c.slug, c.description, c.is_active, c.created_at, c.updated_at
      ORDER BY c.name ASC
      `
    );
    res.json({
      data: rows.map((r) => ({
        ...r,
        is_active: Boolean(r.is_active),
        active_media_count: Number(r.active_media_count ?? 0),
      })),
    });
  })
);

const categorySchema = z.object({
  name: z.string().trim().min(2, 'Nama kategori minimal 2 karakter').max(80),
  description: z.string().trim().max(300).optional().default(''),
  is_active: z.boolean().optional().default(true),
});

v1Router.post(
  '/admin/categories',
  requireAuth,
  requireAdminArea,
  asyncRoute(async (req: Request, res: Response) => {
    const p = req.principal!;
    if (!canManageCategories(p.roleCode)) {
      res.status(403).json({ error: 'Hanya Super Admin atau Admin yang dapat menambah kategori.' });
      return;
    }
    const parsed = categorySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ error: parsed.error.issues[0]?.message || 'Data kategori tidak valid.' });
      return;
    }
    const slug = slugify(parsed.data.name);
    try {
      const resIns = await db.execute(
        'INSERT INTO categories (name, slug, description, is_active) VALUES (?, ?, ?, ?)',
        [parsed.data.name, slug, parsed.data.description, parsed.data.is_active ? 1 : 0]
      );
      const id = resIns.lastInsertId;
      await writeActivityLog({
        userId: p.userId,
        actorEmail: p.email,
        actorRole: p.roleCode,
        action: 'category.create',
        entityType: 'category',
        entityId: id,
        summary: `Menambahkan kategori media "${parsed.data.name}".`,
        ipAddress: getClientIp(req),
      });
      const row = (await db.queryOne<Record<string, unknown>>(
        'SELECT * FROM categories WHERE id = ?',
        [id]
      ))!;
      res.status(201).json({ data: { ...row, is_active: Boolean(row.is_active) } });
    } catch {
      res.status(409).json({ error: 'Kategori dengan nama tersebut sudah ada.' });
    }
  })
);

v1Router.patch(
  '/admin/categories/:id',
  requireAuth,
  requireAdminArea,
  asyncRoute(async (req: Request, res: Response) => {
    const p = req.principal!;
    if (!canManageCategories(p.roleCode)) {
      res.status(403).json({ error: 'Hanya Super Admin atau Admin yang dapat mengubah kategori.' });
      return;
    }
    const id = Number(req.params.id);
    const existing = await db.queryOne<Record<string, unknown>>(
      'SELECT * FROM categories WHERE id = ?',
      [id]
    );
    if (!existing) {
      res.status(404).json({ error: 'Kategori tidak ditemukan.' });
      return;
    }
    const parsed = categorySchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ error: parsed.error.issues[0]?.message || 'Data kategori tidak valid.' });
      return;
    }
    const name = parsed.data.name ?? String(existing.name);
    const description = parsed.data.description ?? String(existing.description);
    const isActive =
      parsed.data.is_active !== undefined ? (parsed.data.is_active ? 1 : 0) : Number(existing.is_active);

    await db.execute(
      'UPDATE categories SET name = ?, description = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [name, description, isActive, id]
    );

    await writeActivityLog({
      userId: p.userId,
      actorEmail: p.email,
      actorRole: p.roleCode,
      action: 'category.update',
      entityType: 'category',
      entityId: id,
      summary: `Memperbarui kategori "${name}".`,
      ipAddress: getClientIp(req),
    });
    const row = (await db.queryOne<Record<string, unknown>>(
      'SELECT * FROM categories WHERE id = ?',
      [id]
    ))!;
    res.json({ data: { ...row, is_active: Boolean(row.is_active) } });
  })
);

// Admin Users & Roles
v1Router.get(
  '/admin/roles',
  requireAuth,
  requireAdminArea,
  asyncRoute(async (_req: Request, res: Response) => {
    const rows = await db.queryAll<Record<string, unknown>>(
      `
      SELECT r.*, (SELECT COUNT(*) FROM users u WHERE u.role_id = r.id) as users_count
      FROM roles r
      ORDER BY r.id ASC
      `
    );
    res.json({
      data: rows.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        description: r.description,
        permissions: parseJsonArray(r.permissions_json),
        users_count: Number(r.users_count ?? 0),
      })),
    });
  })
);

v1Router.get(
  '/admin/users',
  requireAuth,
  requireAdminArea,
  asyncRoute(async (_req: Request, res: Response) => {
    const users = await db.queryAll<Record<string, unknown>>(
      `
      SELECT u.id, u.auth_user_id, u.name, u.email, u.phone, u.is_active, u.last_login_at, u.created_at,
             r.code as role_code, r.name as role_name
      FROM users u
      JOIN roles r ON r.id = u.role_id
      ORDER BY u.id ASC
      `
    );

    const data = await Promise.all(
      users.map(async (u) => {
        const partners = await db.queryAll(
          `
          SELECT mp.id, mp.name, mp.slug, mpu.position_title
          FROM media_partner_users mpu
          JOIN media_partners mp ON mp.id = mpu.media_partner_id
          WHERE mpu.user_id = ?
          `,
          [Number(u.id)]
        );
        return {
          ...u,
          is_active: Boolean(u.is_active),
          media_partners: partners,
        };
      })
    );

    res.json({ data });
  })
);

const createUserSchema = z.object({
  name: z.string().trim().min(3, 'Nama lengkap minimal 3 karakter').max(120),
  email: z.string().trim().email('Email tidak valid').max(160),
  password: z.string().min(10, 'Kata sandi minimal 10 karakter').max(128),
  phone: z.string().trim().max(40).optional().nullable(),
  role_code: z.enum(['super_admin', 'admin', 'operator', 'media_partner']),
  media_partner_ids: z.array(z.number().int().positive()).optional().default([]),
  position_title: z.string().trim().max(100).optional().nullable(),
});

v1Router.post(
  '/admin/users',
  requireAuth,
  requireAdminArea,
  asyncRoute(async (req: Request, res: Response) => {
    const p = req.principal!;
    if (!canManageUsers(p.roleCode)) {
      res.status(403).json({ error: 'Anda tidak memiliki izin untuk membuat akun pengguna.' });
      return;
    }

    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ error: parsed.error.issues[0]?.message || 'Data akun tidak valid.' });
      return;
    }

    if (!canAssignRole(p.roleCode, parsed.data.role_code)) {
      res.status(403).json({
        error: 'Kewenangan Anda tidak mengizinkan pembuatan akun dengan peran tersebut.',
      });
      return;
    }

    if (parsed.data.role_code === 'media_partner' && parsed.data.media_partner_ids.length === 0) {
      res.status(422).json({
        error: 'Akun dengan peran Media Partner wajib dihubungkan minimal ke satu Media Partner.',
      });
      return;
    }

    try {
      const created = await createProvisionedUser({
        name: parsed.data.name,
        email: parsed.data.email,
        password: parsed.data.password,
        phone: parsed.data.phone,
        roleCode: parsed.data.role_code,
        mediaPartnerIds: parsed.data.media_partner_ids,
        positionTitle: parsed.data.position_title,
      });

      await writeActivityLog({
        userId: p.userId,
        actorEmail: p.email,
        actorRole: p.roleCode,
        action: 'user.create',
        entityType: 'user',
        entityId: created.userId,
        summary: `Membuat akun ${created.email} dengan peran ${parsed.data.role_code}.`,
        metadata: {
          role_code: parsed.data.role_code,
          media_partner_ids: parsed.data.media_partner_ids,
        },
        ipAddress: getClientIp(req),
      });

      res.status(201).json({
        message: 'Akun pengguna berhasil dibuat dan terintegrasi dengan Better Auth.',
        id: created.userId,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal membuat akun.' });
    }
  })
);

const updateUserSchema = z.object({
  is_active: z.boolean().optional(),
  role_code: z.enum(['super_admin', 'admin', 'operator', 'media_partner']).optional(),
  media_partner_ids: z.array(z.number().int().positive()).optional(),
});

v1Router.patch(
  '/admin/users/:id',
  requireAuth,
  requireAdminArea,
  asyncRoute(async (req: Request, res: Response) => {
    const p = req.principal!;
    if (!canManageUsers(p.roleCode)) {
      res.status(403).json({ error: 'Anda tidak memiliki izin mengubah akun pengguna.' });
      return;
    }

    const targetId = Number(req.params.id);
    const target = await db.queryOne<{
      id: number;
      auth_user_id: string;
      email: string;
      is_active: number;
      role_code: RoleCode;
    }>(
      `SELECT u.*, r.code as role_code FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?`,
      [targetId]
    );

    if (!target) {
      res.status(404).json({ error: 'Akun pengguna tidak ditemukan.' });
      return;
    }

    const parsed = updateUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({
        error: parsed.error.issues[0]?.message || 'Data perubahan tidak valid.',
      });
      return;
    }

    if (parsed.data.role_code && parsed.data.role_code !== target.role_code) {
      if (Number(target.id) === p.userId) {
        res.status(403).json({ error: 'Pengguna tidak diperbolehkan mengubah peran dirinya sendiri.' });
        return;
      }
      if (
        !canAssignRole(p.roleCode, parsed.data.role_code) ||
        (target.role_code === 'super_admin' && p.roleCode !== 'super_admin')
      ) {
        res.status(403).json({
          error: 'Kewenangan Anda tidak mencukupi untuk mengubah peran akun ini.',
        });
        return;
      }
      const nextRole = (await db.queryOne<{ id: number }>(
        'SELECT id FROM roles WHERE code = ?',
        [parsed.data.role_code]
      ))!;
      await db.execute(
        'UPDATE users SET role_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
        [Number(nextRole.id), targetId]
      );
      await writeActivityLog({
        userId: p.userId,
        actorEmail: p.email,
        actorRole: p.roleCode,
        action: 'user.role_change',
        entityType: 'user',
        entityId: targetId,
        summary: `Mengubah peran ${target.email} dari ${target.role_code} menjadi ${parsed.data.role_code}.`,
        ipAddress: getClientIp(req),
      });
    }

    if (parsed.data.is_active !== undefined) {
      if (Number(target.id) === p.userId && !parsed.data.is_active) {
        res.status(400).json({ error: 'Anda tidak dapat menonaktifkan akun sendiri.' });
        return;
      }
      if (target.role_code === 'super_admin' && p.roleCode !== 'super_admin') {
        res.status(403).json({
          error: 'Hanya Super Admin yang dapat mengubah status akun Super Admin.',
        });
        return;
      }
      await db.execute(
        'UPDATE users SET is_active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
        [parsed.data.is_active ? 1 : 0, targetId]
      );
      if (!parsed.data.is_active) {
        await revokeUserSessions(target.auth_user_id);
      }
      await writeActivityLog({
        userId: p.userId,
        actorEmail: p.email,
        actorRole: p.roleCode,
        action: 'user.status_change',
        entityType: 'user',
        entityId: targetId,
        summary: `${parsed.data.is_active ? 'Mengaktifkan' : 'Menonaktifkan'} akun ${target.email}.`,
        ipAddress: getClientIp(req),
      });
    }

    if (parsed.data.media_partner_ids) {
      await db.execute('DELETE FROM media_partner_users WHERE user_id = ?', [targetId]);
      for (const mpId of parsed.data.media_partner_ids) {
        await db.execute(
          'INSERT OR IGNORE INTO media_partner_users (media_partner_id, user_id, position_title) VALUES (?, ?, ?)',
          [mpId, targetId, 'Pengelola Akun Media']
        );
      }
    }

    res.json({ message: 'Data akun berhasil diperbarui.' });
  })
);

// Admin LPJ Types (Master Persyaratan)
v1Router.get(
  '/admin/lpj-types',
  requireAuth,
  requireAdminArea,
  asyncRoute(async (_req: Request, res: Response) => {
    const rows = await db.queryAll<Record<string, unknown>>(
      'SELECT * FROM lpj_types ORDER BY id ASC'
    );
    res.json({
      data: rows.map((r) => ({
        ...r,
        default_is_required: Boolean(r.default_is_required),
        is_active: Boolean(r.is_active),
      })),
    });
  })
);

const lpjTypeSchema = z.object({
  name: z.string().trim().min(3).max(120),
  description: z.string().trim().max(500).optional().default(''),
  default_is_required: z.boolean().default(true),
  default_allowed_extensions: z.string().trim().min(2).max(120).default('pdf,jpg,jpeg,png'),
  default_max_size_mb: z.number().int().min(1).max(25).default(10),
});

v1Router.post(
  '/admin/lpj-types',
  requireAuth,
  requireAdminArea,
  asyncRoute(async (req: Request, res: Response) => {
    const p = req.principal!;
    if (!canManageLpjPeriods(p.roleCode)) {
      res.status(403).json({
        error: 'Hanya Super Admin atau Admin yang dapat menambah master persyaratan.',
      });
      return;
    }
    const parsed = lpjTypeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({
        error: parsed.error.issues[0]?.message || 'Data jenis dokumen tidak valid.',
      });
      return;
    }
    const d = parsed.data;
    try {
      const ins = await db.execute(
        `INSERT INTO lpj_types (name, description, default_is_required, default_allowed_extensions, default_max_size_mb, is_active)
         VALUES (?, ?, ?, ?, ?, 1)`,
        [
          d.name,
          d.description,
          d.default_is_required ? 1 : 0,
          d.default_allowed_extensions,
          d.default_max_size_mb,
        ]
      );
      const id = ins.lastInsertId;
      await writeActivityLog({
        userId: p.userId,
        actorEmail: p.email,
        actorRole: p.roleCode,
        action: 'lpj_type.create',
        entityType: 'lpj_type',
        entityId: id,
        summary: `Menambah master dokumen persyaratan "${d.name}".`,
        ipAddress: getClientIp(req),
      });
      res.status(201).json({ id, message: 'Master persyaratan ditambahkan.' });
    } catch {
      res.status(409).json({ error: 'Jenis dokumen dengan nama tersebut sudah ada.' });
    }
  })
);

// Admin LPJ Periods
v1Router.get(
  '/admin/lpj-periods',
  requireAuth,
  requireAdminArea,
  asyncRoute(async (_req: Request, res: Response) => {
    const rows = await db.queryAll(
      `
      SELECT p.*, u.name as created_by_name,
             (SELECT COUNT(*) FROM lpj_period_media pm WHERE pm.lpj_period_id = p.id) as target_count,
             (SELECT COUNT(*) FROM lpj_period_requirements pr WHERE pr.lpj_period_id = p.id AND pr.is_active = 1) as requirement_count,
             (SELECT COUNT(*) FROM lpj_submissions s WHERE s.lpj_period_id = p.id AND s.status != 'draft') as submitted_count,
             (SELECT COUNT(*) FROM lpj_submissions s WHERE s.lpj_period_id = p.id AND s.status = 'approved') as approved_count
      FROM lpj_periods p
      LEFT JOIN users u ON u.id = p.created_by
      ORDER BY p.id DESC
      `
    );
    res.json({ data: rows });
  })
);

const createPeriodSchema = z.object({
  name: z.string().trim().min(4, 'Nama periode minimal 4 karakter').max(160),
  description: z.string().trim().max(1000).optional().default(''),
  period_type: z.enum(['bulanan', 'kegiatan', 'kontrak', 'khusus']),
  report_start_date: z.string().min(8),
  report_end_date: z.string().min(8),
  submission_start_at: z.string().min(8),
  submission_deadline_at: z.string().min(8),
  status: z.enum(['draft', 'scheduled', 'open', 'closed']).default('open'),
  target_mode: z.enum(['all_active', 'selected']),
  target_media_partner_ids: z.array(z.number().int().positive()).optional().default([]),
  requirements: z
    .array(
      z.object({
        lpj_type_id: z.number().int().positive().nullable().optional(),
        name: z.string().trim().min(2).max(140),
        description: z.string().trim().max(500).optional().default(''),
        is_required: z.boolean().default(true),
        allowed_extensions: z.string().trim().min(2).default('pdf,jpg,jpeg,png'),
        max_size_mb: z.number().int().min(1).max(25).default(10),
      })
    )
    .min(1, 'Minimal 1 persyaratan dokumen harus dipilih untuk periode LPJ.'),
});

v1Router.post(
  '/admin/lpj-periods',
  requireAuth,
  requireAdminArea,
  asyncRoute(async (req: Request, res: Response) => {
    const p = req.principal!;
    if (!canManageLpjPeriods(p.roleCode)) {
      res.status(403).json({
        error: 'Hanya Super Admin atau Admin yang dapat membuat periode LPJ.',
      });
      return;
    }

    const parsed = createPeriodSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({
        error: parsed.error.issues[0]?.message || 'Data periode LPJ tidak valid.',
      });
      return;
    }
    const d = parsed.data;

    if (Date.parse(d.report_end_date) < Date.parse(d.report_start_date)) {
      res.status(422).json({
        error: 'Tanggal akhir laporan tidak boleh lebih awal dari tanggal awal laporan.',
      });
      return;
    }
    if (Date.parse(d.submission_deadline_at) <= Date.parse(d.submission_start_at)) {
      res.status(422).json({
        error: 'Deadline pengumpulan harus setelah tanggal mulai pengumpulan.',
      });
      return;
    }

    let targetIds: number[] = [];
    if (d.target_mode === 'all_active') {
      const activeRows = await db.queryAll<{ id: number }>(
        'SELECT id FROM media_partners WHERE is_active = 1 AND deleted_at IS NULL'
      );
      targetIds = activeRows.map((r) => Number(r.id));
    } else {
      targetIds = Array.from(new Set(d.target_media_partner_ids));
    }

    if (targetIds.length === 0) {
      res.status(422).json({ error: 'Minimal satu Media Partner target harus dipilih.' });
      return;
    }

    const insPeriod = await db.execute(
      `
      INSERT INTO lpj_periods (
        name, description, period_type, report_start_date, report_end_date,
        submission_start_at, submission_deadline_at, status, target_mode, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        d.name,
        d.description,
        d.period_type,
        toSqlDate(d.report_start_date),
        toSqlDate(d.report_end_date),
        toSqlDateTime(d.submission_start_at),
        toSqlDateTime(d.submission_deadline_at),
        d.status,
        d.target_mode,
        p.userId,
      ]
    );
    const periodId = insPeriod.lastInsertId;

    for (const mpId of targetIds) {
      await db.execute(
        'INSERT OR IGNORE INTO lpj_period_media (lpj_period_id, media_partner_id, added_manually) VALUES (?, ?, 0)',
        [periodId, mpId]
      );
    }

    for (let idx = 0; idx < d.requirements.length; idx++) {
      const reqItem = d.requirements[idx];
      await db.execute(
        `
        INSERT INTO lpj_period_requirements (
          lpj_period_id, lpj_type_id, name, description, is_required,
          allowed_extensions, max_size_mb, is_active, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
        `,
        [
          periodId,
          reqItem.lpj_type_id ?? null,
          reqItem.name,
          reqItem.description,
          reqItem.is_required ? 1 : 0,
          reqItem.allowed_extensions,
          reqItem.max_size_mb,
          idx + 1,
        ]
      );
    }

    if (d.status === 'open') {
      const placeholders = targetIds.map(() => '?').join(',');
      const targetUsers = await db.queryAll<{ user_id: number }>(
        `SELECT DISTINCT user_id FROM media_partner_users WHERE media_partner_id IN (${placeholders})`,
        targetIds
      );
      for (const u of targetUsers) {
        await createNotification({
          userId: Number(u.user_id),
          title: `Periode LPJ Baru: ${d.name}`,
          message: `Periode LPJ telah dibuka. Batas pengumpulan: ${d.submission_deadline_at.slice(0, 10)}.`,
          category: 'lpj',
          linkUrl: `/media/lpj-periods/${periodId}`,
        });
      }
    }

    await writeActivityLog({
      userId: p.userId,
      actorEmail: p.email,
      actorRole: p.roleCode,
      action: 'lpj_period.create',
      entityType: 'lpj_period',
      entityId: periodId,
      summary: `Membuat periode LPJ "${d.name}" dengan ${targetIds.length} target media dan ${d.requirements.length} persyaratan snapshot.`,
      metadata: { target_mode: d.target_mode, target_count: targetIds.length, status: d.status },
      ipAddress: getClientIp(req),
    });

    res.status(201).json({ id: periodId, message: 'Periode LPJ berhasil dibuat.' });
  })
);

v1Router.get(
  '/admin/lpj-periods/:id',
  requireAuth,
  requireAdminArea,
  asyncRoute(async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const period = await db.queryOne<Record<string, unknown>>(
      `SELECT p.*, u.name as created_by_name FROM lpj_periods p LEFT JOIN users u ON u.id = p.created_by WHERE p.id = ?`,
      [id]
    );

    if (!period) {
      res.status(404).json({ error: 'Periode LPJ tidak ditemukan.' });
      return;
    }

    const [reqRows, targetRows, availablePartnersToAdd] = await Promise.all([
      db.queryAll<Record<string, unknown>>(
        'SELECT * FROM lpj_period_requirements WHERE lpj_period_id = ? ORDER BY sort_order ASC, id ASC',
        [id]
      ),
      db.queryAll<Record<string, unknown>>(
        `
        SELECT pm.*, mp.name as media_partner_name, mp.slug as media_partner_slug, mp.is_active as media_is_active,
               gu.name as late_permission_granted_by_name,
               s.id as submission_id, s.status as submission_status, s.submitted_at, s.reviewed_at
        FROM lpj_period_media pm
        JOIN media_partners mp ON mp.id = pm.media_partner_id
        LEFT JOIN users gu ON gu.id = pm.late_permission_granted_by
        LEFT JOIN lpj_submissions s ON s.lpj_period_id = pm.lpj_period_id AND s.media_partner_id = pm.media_partner_id
        WHERE pm.lpj_period_id = ?
        ORDER BY mp.name ASC
        `,
        [id]
      ),
      db.queryAll(
        `
        SELECT id, name, slug, is_active
        FROM media_partners
        WHERE deleted_at IS NULL
          AND id NOT IN (SELECT media_partner_id FROM lpj_period_media WHERE lpj_period_id = ?)
        ORDER BY name ASC
        `,
        [id]
      ),
    ]);

    const requirements = reqRows.map((r) => ({
      ...r,
      is_required: Boolean(r.is_required),
      is_active: Boolean(r.is_active),
    }));

    const targets = targetRows.map((t) => ({
      ...t,
      added_manually: Boolean(t.added_manually),
      late_permission_granted: Boolean(t.late_permission_granted),
      media_is_active: Boolean(t.media_is_active),
    }));

    res.json({
      data: {
        ...period,
        requirements,
        targets,
        available_partners_to_add: availablePartnersToAdd,
      },
    });
  })
);

const updatePeriodSchema = z.object({
  status: z.enum(['draft', 'scheduled', 'open', 'closed']).optional(),
  submission_deadline_at: z.string().min(8).optional(),
  description: z.string().max(1000).optional(),
});

v1Router.patch(
  '/admin/lpj-periods/:id',
  requireAuth,
  requireAdminArea,
  asyncRoute(async (req: Request, res: Response) => {
    const p = req.principal!;
    if (!canManageLpjPeriods(p.roleCode)) {
      res.status(403).json({
        error: 'Hanya Super Admin atau Admin yang dapat mengubah periode LPJ.',
      });
      return;
    }
    const id = Number(req.params.id);
    const existing = await db.queryOne<Record<string, unknown>>(
      'SELECT * FROM lpj_periods WHERE id = ?',
      [id]
    );
    if (!existing) {
      res.status(404).json({ error: 'Periode LPJ tidak ditemukan.' });
      return;
    }

    const parsed = updatePeriodSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({
        error: parsed.error.issues[0]?.message || 'Data perubahan periode tidak valid.',
      });
      return;
    }
    const nextStatus = parsed.data.status ?? String(existing.status);
    const nextDeadline = parsed.data.submission_deadline_at
      ? toSqlDateTime(parsed.data.submission_deadline_at)
      : toSqlDateTime(String(existing.submission_deadline_at));
    const nextDesc = parsed.data.description ?? String(existing.description);

    await db.execute(
      `UPDATE lpj_periods SET status = ?, submission_deadline_at = ?, description = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [nextStatus, nextDeadline, nextDesc, id]
    );

    await writeActivityLog({
      userId: p.userId,
      actorEmail: p.email,
      actorRole: p.roleCode,
      action: 'lpj_period.update',
      entityType: 'lpj_period',
      entityId: id,
      summary: `Memperbarui periode "${existing.name}" (status: ${nextStatus}, deadline: ${nextDeadline}).`,
      ipAddress: getClientIp(req),
    });

    res.json({ message: 'Periode LPJ berhasil diperbarui.' });
  })
);

v1Router.post(
  '/admin/lpj-periods/:id/targets',
  requireAuth,
  requireAdminArea,
  asyncRoute(async (req: Request, res: Response) => {
    const p = req.principal!;
    if (!canManageLpjPeriods(p.roleCode)) {
      res.status(403).json({
        error: 'Hanya Super Admin atau Admin yang dapat menambah target periode.',
      });
      return;
    }
    const periodId = Number(req.params.id);
    const mpId = Number(req.body?.media_partner_id);
    if (!Number.isInteger(mpId) || mpId <= 0) {
      res.status(422).json({ error: 'Pilih Media Partner yang valid.' });
      return;
    }
    const [period, mp] = await Promise.all([
      db.queryOne<{ name: string }>('SELECT name FROM lpj_periods WHERE id = ?', [periodId]),
      db.queryOne<{ name: string }>(
        'SELECT name FROM media_partners WHERE id = ? AND deleted_at IS NULL',
        [mpId]
      ),
    ]);
    if (!period || !mp) {
      res.status(404).json({ error: 'Periode atau Media Partner tidak ditemukan.' });
      return;
    }

    try {
      await db.execute(
        'INSERT INTO lpj_period_media (lpj_period_id, media_partner_id, added_manually) VALUES (?, ?, 1)',
        [periodId, mpId]
      );
      await writeActivityLog({
        userId: p.userId,
        actorEmail: p.email,
        actorRole: p.roleCode,
        action: 'lpj_period.add_target',
        entityType: 'lpj_period',
        entityId: periodId,
        summary: `Menambahkan target manual "${mp.name}" ke periode "${period.name}".`,
        ipAddress: getClientIp(req),
      });
      res.status(201).json({ message: 'Target Media Partner berhasil ditambahkan.' });
    } catch {
      res.status(409).json({
        error: 'Media Partner tersebut sudah menjadi target pada periode ini.',
      });
    }
  })
);

const latePermissionSchema = z.object({
  media_partner_id: z.number().int().positive(),
  granted: z.boolean(),
  reason: z.string().trim().min(5, 'Alasan izin keterlambatan minimal 5 karakter').max(500),
  extended_deadline_at: z.string().optional().nullable(),
});

v1Router.post(
  '/admin/lpj-periods/:id/late-permissions',
  requireAuth,
  requireAdminArea,
  asyncRoute(async (req: Request, res: Response) => {
    const p = req.principal!;
    if (!canGrantLatePermission(p.roleCode)) {
      res.status(403).json({
        error: 'Hanya Super Admin atau Admin yang dapat memberikan izin keterlambatan.',
      });
      return;
    }
    const periodId = Number(req.params.id);
    const parsed = latePermissionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({
        error: parsed.error.issues[0]?.message || 'Data izin keterlambatan tidak valid.',
      });
      return;
    }

    const d = parsed.data;
    const row = await db.queryOne<{ id: number }>(
      'SELECT id FROM lpj_period_media WHERE lpj_period_id = ? AND media_partner_id = ?',
      [periodId, d.media_partner_id]
    );
    if (!row) {
      res.status(404).json({ error: 'Media Partner bukan target pada periode ini.' });
      return;
    }

    await db.execute(
      `
      UPDATE lpj_period_media
      SET late_permission_granted = ?,
          late_permission_reason = ?,
          late_permission_granted_by = ?,
          late_permission_granted_at = CURRENT_TIMESTAMP,
          extended_deadline_at = ?
      WHERE id = ?
      `,
      [
        d.granted ? 1 : 0,
        d.reason,
        p.userId,
        toSqlDateTime(d.extended_deadline_at || null),
        Number(row.id),
      ]
    );

    const targetUsers = await db.queryAll<{ user_id: number }>(
      'SELECT user_id FROM media_partner_users WHERE media_partner_id = ?',
      [d.media_partner_id]
    );
    for (const u of targetUsers) {
      await createNotification({
        userId: Number(u.user_id),
        title: d.granted ? 'Izin Keterlambatan LPJ Diberikan' : 'Izin Keterlambatan LPJ Dicabut',
        message: d.reason,
        category: 'late_permission',
        linkUrl: `/media/lpj-periods/${periodId}`,
      });
    }

    await writeActivityLog({
      userId: p.userId,
      actorEmail: p.email,
      actorRole: p.roleCode,
      action: 'lpj_period.late_permission',
      entityType: 'lpj_period_media',
      entityId: Number(row.id),
      summary: `${d.granted ? 'Memberikan' : 'Mencabut'} izin keterlambatan untuk Media Partner #${d.media_partner_id} pada periode #${periodId}.`,
      metadata: { reason: d.reason, extended_deadline_at: d.extended_deadline_at || null },
      ipAddress: getClientIp(req),
    });

    res.json({ message: 'Status izin keterlambatan berhasil disimpan.' });
  })
);

// Admin LPJ Submissions & Reviews
v1Router.get(
  '/admin/lpj-submissions',
  requireAuth,
  requireAdminArea,
  asyncRoute(async (req: Request, res: Response) => {
    const periodId = req.query.period_id ? Number(req.query.period_id) : null;
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : 'all';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const conditions: string[] = ['1=1'];
    const params: Array<string | number> = [];

    if (periodId) {
      conditions.push('s.lpj_period_id = ?');
      params.push(periodId);
    }
    if (status && status !== 'all') {
      conditions.push('s.status = ?');
      params.push(status);
    }
    if (search) {
      conditions.push('(mp.name LIKE ? OR p.name LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }

    const rows = await db.queryAll<Record<string, unknown>>(
      `
      SELECT s.id, s.lpj_period_id, s.media_partner_id, s.status, s.submitted_at, s.reviewed_at, s.updated_at,
             p.name as period_name, p.status as period_status, p.submission_deadline_at,
             mp.name as media_partner_name, mp.slug as media_partner_slug,
             COALESCE(pm.late_permission_granted, 0) as late_permission_granted,
             pm.extended_deadline_at,
             (SELECT COUNT(*) FROM lpj_submission_items si JOIN lpj_period_requirements r ON r.id = si.lpj_period_requirement_id WHERE si.lpj_submission_id = s.id AND r.is_required = 1) as required_total,
             (SELECT COUNT(*) FROM lpj_submission_items si JOIN lpj_period_requirements r ON r.id = si.lpj_period_requirement_id WHERE si.lpj_submission_id = s.id AND r.is_required = 1 AND si.current_version_number > 0) as required_uploaded,
             (SELECT COUNT(*) FROM lpj_submission_items si JOIN lpj_period_requirements r ON r.id = si.lpj_period_requirement_id WHERE si.lpj_submission_id = s.id AND r.is_required = 1 AND si.status = 'approved') as required_approved
      FROM lpj_submissions s
      JOIN lpj_periods p ON p.id = s.lpj_period_id
      JOIN media_partners mp ON mp.id = s.media_partner_id
      LEFT JOIN lpj_period_media pm ON pm.lpj_period_id = s.lpj_period_id AND pm.media_partner_id = s.media_partner_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY s.updated_at DESC, s.id DESC
      `,
      params
    );

    res.json({
      data: rows.map((r) => ({
        ...r,
        late_permission_granted: Boolean(r.late_permission_granted),
      })),
    });
  })
);

v1Router.get(
  '/admin/lpj-submissions/:id',
  requireAuth,
  requireAdminArea,
  asyncRoute(async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const detail = await buildSubmissionDetail(id);
    if (!detail) {
      res.status(404).json({ error: 'Submission LPJ tidak ditemukan.' });
      return;
    }
    res.json({ data: detail });
  })
);

const reviewSchema = z.object({
  item_id: z.number().int().positive().nullable().optional(),
  decision: z.enum(['under_review', 'revision_required', 'approved', 'rejected', 'reopened']),
  notes: z.string().trim().min(3, 'Catatan verifikasi minimal 3 karakter').max(1500),
});

v1Router.post(
  '/admin/lpj-submissions/:id/review',
  requireAuth,
  requireAdminArea,
  asyncRoute(async (req: Request, res: Response) => {
    const p = req.principal!;
    if (!canInspectOrNoteLpj(p.roleCode)) {
      res.status(403).json({ error: 'Anda tidak memiliki akses pemeriksaan LPJ.' });
      return;
    }

    const submissionId = Number(req.params.id);
    const parsed = reviewSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({
        error: parsed.error.issues[0]?.message || 'Data verifikasi tidak valid.',
      });
      return;
    }

    const d = parsed.data;
    const isFinalDecision =
      d.decision === 'approved' || d.decision === 'rejected' || d.decision === 'reopened';
    if (isFinalDecision && !canApproveOrRejectLpj(p.roleCode)) {
      res.status(403).json({
        error:
          'Operator hanya dapat memeriksa dan memberi catatan/revisi. Persetujuan atau penolakan final dilakukan oleh Admin atau Super Admin.',
      });
      return;
    }

    const detail = await buildSubmissionDetail(submissionId);
    if (!detail) {
      res.status(404).json({ error: 'Submission LPJ tidak ditemukan.' });
      return;
    }

    if (d.item_id) {
      const item = detail.items.find((i) => Number(i.id) === d.item_id);
      if (!item) {
        res.status(404).json({ error: 'Item persyaratan tidak ditemukan pada submission ini.' });
        return;
      }

      const itemStatus: ItemStatus =
        d.decision === 'approved'
          ? 'approved'
          : d.decision === 'rejected'
            ? 'rejected'
            : d.decision === 'revision_required'
              ? 'revision_required'
              : 'uploaded';

      await db.execute(
        `UPDATE lpj_submission_items SET status = ?, reviewer_notes = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [itemStatus, d.notes, d.item_id]
      );

      if (
        itemStatus === 'revision_required' &&
        (detail.status === 'submitted' || detail.status === 'under_review')
      ) {
        await db.execute(
          `UPDATE lpj_submissions SET status = 'revision_required', reviewed_at = CURRENT_TIMESTAMP, reviewed_by = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
          [p.userId, submissionId]
        );
      } else if (detail.status === 'submitted') {
        await db.execute(
          `UPDATE lpj_submissions SET status = 'under_review', reviewed_at = CURRENT_TIMESTAMP, reviewed_by = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
          [p.userId, submissionId]
        );
      }
    } else {
      if (d.decision === 'approved') {
        const approvalCheck = canApproveEntireSubmission(
          detail.items.map((i) => ({
            isRequired: Boolean(i.is_required),
            status: i.status as ItemStatus,
          }))
        );
        if (!approvalCheck.allowed) {
          res.status(422).json({ error: approvalCheck.reason });
          return;
        }
      }

      const nextSubStatus: SubmissionStatus =
        d.decision === 'reopened' ? 'revision_required' : d.decision;

      await db.execute(
        `UPDATE lpj_submissions SET status = ?, reviewed_at = CURRENT_TIMESTAMP, reviewed_by = ?, notes = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [nextSubStatus, p.userId, d.notes, submissionId]
      );
    }

    await db.execute(
      `INSERT INTO lpj_reviews (lpj_submission_id, lpj_submission_item_id, reviewer_id, decision, notes)
       VALUES (?, ?, ?, ?, ?)`,
      [submissionId, d.item_id ?? null, p.userId, d.decision, d.notes]
    );

    const mpUsers = await db.queryAll<{ user_id: number }>(
      'SELECT user_id FROM media_partner_users WHERE media_partner_id = ?',
      [Number(detail.media_partner_id)]
    );
    const decisionLabels: Record<string, string> = {
      under_review: 'Sedang Ditinjau',
      revision_required: 'Perlu Revisi',
      approved: 'Disetujui',
      rejected: 'Ditolak',
      reopened: 'Dibuka Kembali untuk Perbaikan',
    };
    for (const u of mpUsers) {
      await createNotification({
        userId: Number(u.user_id),
        title: `Status LPJ ${detail.period_name}: ${decisionLabels[d.decision]}`,
        message: d.notes,
        category: 'review',
        linkUrl: `/media/submissions/${submissionId}`,
      });
    }

    await writeActivityLog({
      userId: p.userId,
      actorEmail: p.email,
      actorRole: p.roleCode,
      action: `lpj_submission.${d.decision}`,
      entityType: d.item_id ? 'lpj_submission_item' : 'lpj_submission',
      entityId: d.item_id ?? submissionId,
      summary: `Keputusan "${d.decision}" pada LPJ ${detail.media_partner_name} (${detail.period_name}).`,
      ipAddress: getClientIp(req),
    });

    res.json({
      data: await buildSubmissionDetail(submissionId),
      message: 'Catatan verifikasi berhasil disimpan.',
    });
  })
);

// Admin Activity Logs
v1Router.get(
  '/admin/activity-logs',
  requireAuth,
  requireAdminArea,
  asyncRoute(async (req: Request, res: Response) => {
    const p = req.principal!;
    const actionFilter = typeof req.query.action === 'string' ? req.query.action.trim() : '';
    const limit = Math.min(200, Math.max(10, Number(req.query.limit) || 60));

    const conditions: string[] = ['1=1'];
    const params: Array<string | number> = [];

    if (!canViewAllAuditLogs(p.roleCode)) {
      conditions.push('user_id = ?');
      params.push(p.userId);
    }
    if (actionFilter) {
      conditions.push('action LIKE ?');
      params.push(`%${actionFilter}%`);
    }

    const rows = await db.queryAll(
      `SELECT * FROM activity_logs WHERE ${conditions.join(' AND ')} ORDER BY id DESC LIMIT ?`,
      [...params, limit]
    );

    res.json({ data: rows });
  })
);

// Admin Settings
v1Router.get(
  '/admin/settings',
  requireAuth,
  requireAdminArea,
  asyncRoute(async (_req: Request, res: Response) => {
    const rows = await db.queryAll<{
      key: string;
      value: string;
      group_name: string;
      description: string;
      updated_at: string;
    }>('SELECT `key`, value, group_name, description, updated_at FROM settings ORDER BY id ASC');
    const map: Record<string, string> = {};
    for (const r of rows) {
      map[r.key] = r.value;
    }
    res.json({ data: map, items: rows });
  })
);

const settingsPatchSchema = z.object({
  instansi_nama: z.string().trim().min(3).max(200).optional(),
  bidang_nama: z.string().trim().min(3).max(200).optional(),
  alamat_kantor: z.string().trim().min(5).max(300).optional(),
  email_kontak: z.string().trim().email().optional(),
  max_file_size_mb: z.string().regex(/^\d+$/, 'Harus berupa angka bulat (MB)').optional(),
  allowed_extensions: z.string().trim().min(2).max(150).optional(),
  portal_announcement: z.string().trim().max(600).optional(),
});

v1Router.patch(
  '/admin/settings',
  requireAuth,
  requireAdminArea,
  asyncRoute(async (req: Request, res: Response) => {
    const p = req.principal!;
    if (!canManageSettings(p.roleCode)) {
      res.status(403).json({
        error: 'Hanya Super Admin atau Admin yang dapat mengubah pengaturan sistem.',
      });
      return;
    }
    const parsed = settingsPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({
        error: parsed.error.issues[0]?.message || 'Pengaturan tidak valid.',
      });
      return;
    }

    for (const [k, v] of Object.entries(parsed.data)) {
      if (v !== undefined) {
        await db.execute(
          'UPDATE settings SET value = ?, updated_by = ?, updated_at = CURRENT_TIMESTAMP WHERE `key` = ?',
          [String(v), p.userId, k]
        );
      }
    }

    await writeActivityLog({
      userId: p.userId,
      actorEmail: p.email,
      actorRole: p.roleCode,
      action: 'settings.update',
      entityType: 'settings',
      summary: `Memperbarui konfigurasi sistem (${Object.keys(parsed.data).join(', ')}).`,
      ipAddress: getClientIp(req),
    });

    res.json({ message: 'Pengaturan sistem berhasil disimpan.' });
  })
);

// ============================================================================
// 4. MEDIA PARTNER ENDPOINTS (/api/v1/media/*) — STRICT TENANT ISOLATION
// ============================================================================

function resolveActiveMediaPartnerId(req: Request): number | null {
  const p = req.principal!;
  if (p.mediaPartnerIds.length === 0) return null;
  const requested = Number(req.query.media_partner_id || req.body?.media_partner_id);
  if (Number.isInteger(requested) && p.mediaPartnerIds.includes(requested)) {
    return requested;
  }
  return p.mediaPartnerIds[0];
}

v1Router.get(
  '/media/dashboard',
  requireAuth,
  requireRoles('media_partner'),
  asyncRoute(async (req: Request, res: Response) => {
    const p = req.principal!;
    const mpId = resolveActiveMediaPartnerId(req);
    if (!mpId) {
      res.status(403).json({ error: 'Akun Anda belum terhubung dengan Media Partner manapun.' });
      return;
    }

    const [partner, rawAssignedPeriods, rawNotifications] = await Promise.all([
      db.queryOne<Record<string, unknown>>(
        'SELECT * FROM media_partners WHERE id = ? AND deleted_at IS NULL',
        [mpId]
      ),
      db.queryAll<Record<string, unknown>>(
        `
        SELECT p.id, p.name, p.period_type, p.report_start_date, p.report_end_date,
               p.submission_start_at, p.submission_deadline_at, p.status,
               pm.late_permission_granted, pm.extended_deadline_at,
               s.id as submission_id, COALESCE(s.status, 'draft') as submission_status, s.submitted_at
        FROM lpj_period_media pm
        JOIN lpj_periods p ON p.id = pm.lpj_period_id
        LEFT JOIN lpj_submissions s ON s.lpj_period_id = p.id AND s.media_partner_id = pm.media_partner_id
        WHERE pm.media_partner_id = ?
        ORDER BY p.id DESC
        `,
        [mpId]
      ),
      db.queryAll<Record<string, unknown>>(
        'SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 6',
        [p.userId]
      ),
    ]);

    if (!partner) {
      res.status(404).json({ error: 'Data Media Partner tidak ditemukan.' });
      return;
    }

    const assignedPeriods = rawAssignedPeriods.map((r) => ({
      ...r,
      status: String(r.status),
      submission_status: String(r.submission_status),
      late_permission_granted: Boolean(r.late_permission_granted),
    }));

    const notifications = rawNotifications.map((n) => ({ ...n, is_read: Boolean(n.is_read) }));

    res.json({
      media_partner: await enrichMediaPartner(partner),
      stats: {
        assigned_periods: assignedPeriods.length,
        open_periods: assignedPeriods.filter((x) => x.status === 'open').length,
        revision_required: assignedPeriods.filter((x) => x.submission_status === 'revision_required')
          .length,
        approved: assignedPeriods.filter((x) => x.submission_status === 'approved').length,
      },
      periods: assignedPeriods,
      notifications,
    });
  })
);

v1Router.get(
  '/media/profile',
  requireAuth,
  requireRoles('media_partner'),
  asyncRoute(async (req: Request, res: Response) => {
    const mpId = resolveActiveMediaPartnerId(req);
    if (!mpId) {
      res.status(403).json({ error: 'Akun belum terhubung dengan Media Partner.' });
      return;
    }
    const partner = await db.queryOne<Record<string, unknown>>(
      'SELECT * FROM media_partners WHERE id = ? AND deleted_at IS NULL',
      [mpId]
    );
    if (!partner) {
      res.status(404).json({ error: 'Data Media Partner tidak ditemukan.' });
      return;
    }
    res.json({ data: await enrichMediaPartner(partner) });
  })
);

const mediaProfilePatchSchema = z.object({
  description: z.string().trim().min(10, 'Deskripsi minimal 10 karakter').max(1500),
  website_url: z.string().trim().url('URL website tidak valid'),
  email: z.string().trim().email('Email tidak valid'),
  phone: z.string().trim().min(6).max(40),
  address: z.string().trim().min(8).max(400),
});

v1Router.patch(
  '/media/profile',
  requireAuth,
  requireRoles('media_partner'),
  asyncRoute(async (req: Request, res: Response) => {
    const p = req.principal!;
    const mpId = resolveActiveMediaPartnerId(req);
    if (!mpId) {
      res.status(403).json({ error: 'Akun belum terhubung dengan Media Partner.' });
      return;
    }

    const parsed = mediaProfilePatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({
        error: parsed.error.issues[0]?.message || 'Data profil tidak valid.',
      });
      return;
    }
    const d = parsed.data;
    if (!d.website_url.startsWith('http://') && !d.website_url.startsWith('https://')) {
      res.status(422).json({ error: 'URL website harus menggunakan http:// atau https://.' });
      return;
    }

    await db.execute(
      `
      UPDATE media_partners
      SET description = ?, website_url = ?, email = ?, phone = ?, address = ?, updated_by = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
      `,
      [d.description, d.website_url, d.email, d.phone, d.address, p.userId, mpId]
    );

    await writeActivityLog({
      userId: p.userId,
      actorEmail: p.email,
      actorRole: p.roleCode,
      action: 'media_profile.update',
      entityType: 'media_partner',
      entityId: mpId,
      summary: 'Memperbarui informasi kontak/deskripsi profil Media Partner.',
      ipAddress: getClientIp(req),
    });

    const updated = (await db.queryOne<Record<string, unknown>>(
      'SELECT * FROM media_partners WHERE id = ?',
      [mpId]
    ))!;
    res.json({
      data: await enrichMediaPartner(updated),
      message: 'Profil media berhasil diperbarui.',
    });
  })
);

v1Router.get(
  '/media/lpj-periods',
  requireAuth,
  requireRoles('media_partner'),
  asyncRoute(async (req: Request, res: Response) => {
    const mpId = resolveActiveMediaPartnerId(req);
    if (!mpId) {
      res.status(403).json({ error: 'Akun belum terhubung dengan Media Partner.' });
      return;
    }
    const rows = await db.queryAll<Record<string, unknown>>(
      `
      SELECT p.*, pm.late_permission_granted, pm.late_permission_reason, pm.extended_deadline_at,
             s.id as submission_id, COALESCE(s.status, 'draft') as submission_status, s.submitted_at,
             (SELECT COUNT(*) FROM lpj_period_requirements r WHERE r.lpj_period_id = p.id AND r.is_required = 1 AND r.is_active = 1) as required_count
      FROM lpj_period_media pm
      JOIN lpj_periods p ON p.id = pm.lpj_period_id
      LEFT JOIN lpj_submissions s ON s.lpj_period_id = p.id AND s.media_partner_id = pm.media_partner_id
      WHERE pm.media_partner_id = ?
      ORDER BY p.id DESC
      `,
      [mpId]
    );
    res.json({
      data: rows.map((r) => ({
        ...r,
        late_permission_granted: Boolean(r.late_permission_granted),
      })),
    });
  })
);

v1Router.get(
  '/media/lpj-periods/:id',
  requireAuth,
  requireRoles('media_partner'),
  asyncRoute(async (req: Request, res: Response) => {
    const mpId = resolveActiveMediaPartnerId(req);
    if (!mpId) {
      res.status(403).json({ error: 'Akun belum terhubung dengan Media Partner.' });
      return;
    }
    const periodId = Number(req.params.id);
    const target = await db.queryOne(
      'SELECT * FROM lpj_period_media WHERE lpj_period_id = ? AND media_partner_id = ?',
      [periodId, mpId]
    );

    if (!target) {
      res.status(403).json({
        error: 'Periode LPJ ini tidak ditujukan untuk Media Partner Anda.',
      });
      return;
    }

    const submissionId = await ensureSubmissionInitialized(periodId, mpId);
    const [detail, period] = await Promise.all([
      buildSubmissionDetail(submissionId),
      db.queryOne('SELECT * FROM lpj_periods WHERE id = ?', [periodId]),
    ]);

    res.json({
      period,
      submission: detail,
    });
  })
);

v1Router.post(
  '/media/lpj-periods/:id/upload',
  requireAuth,
  requireRoles('media_partner'),
  upload.array('files', 10),
  asyncRoute(async (req: Request, res: Response) => {
    const p = req.principal!;
    const mpId = resolveActiveMediaPartnerId(req);
    if (!mpId) {
      res.status(403).json({ error: 'Akun belum terhubung dengan Media Partner.' });
      return;
    }

    const periodId = Number(req.params.id);
    const requirementId = Number(req.body?.requirement_id);
    const uploadNotes =
      typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 500) : '';
    const files = (req.files as Express.Multer.File[]) || [];

    if (!Number.isInteger(requirementId) || requirementId <= 0) {
      res.status(422).json({ error: 'Persyaratan dokumen tidak valid.' });
      return;
    }
    if (files.length === 0) {
      res.status(422).json({ error: 'Pilih minimal satu file untuk diunggah.' });
      return;
    }

    const [target, period, requirement] = await Promise.all([
      db.queryOne<{ late_permission_granted: number; extended_deadline_at: string | null }>(
        'SELECT * FROM lpj_period_media WHERE lpj_period_id = ? AND media_partner_id = ?',
        [periodId, mpId]
      ),
      db.queryOne<{ status: PeriodStatus; submission_deadline_at: string; name: string }>(
        'SELECT * FROM lpj_periods WHERE id = ?',
        [periodId]
      ),
      db.queryOne<{ id: number; name: string; allowed_extensions: string; max_size_mb: number }>(
        'SELECT * FROM lpj_period_requirements WHERE id = ? AND lpj_period_id = ? AND is_active = 1',
        [requirementId, periodId]
      ),
    ]);

    if (!target) {
      res.status(403).json({ error: 'Media Partner Anda bukan target periode LPJ ini.' });
      return;
    }
    if (!period) {
      res.status(404).json({ error: 'Periode LPJ tidak ditemukan.' });
      return;
    }
    if (!requirement) {
      res.status(404).json({ error: 'Persyaratan dokumen tidak ditemukan pada periode ini.' });
      return;
    }

    const submissionId = await ensureSubmissionInitialized(periodId, mpId);
    const submission = (await db.queryOne<{ status: SubmissionStatus }>(
      'SELECT status FROM lpj_submissions WHERE id = ?',
      [submissionId]
    ))!;

    if (!canEditSubmissionDocuments(submission.status)) {
      res.status(403).json({
        error:
          'Dokumen tidak dapat diubah saat LPJ sedang ditinjau atau telah disetujui. Tunggu status revisi atau pembukaan kembali dari Admin.',
      });
      return;
    }

    const nowMs = Date.now();
    const isPastDeadline =
      period.status === 'closed' || nowMs > Date.parse(period.submission_deadline_at);
    if (isPastDeadline) {
      if (!target.late_permission_granted) {
        res.status(403).json({
          error: 'Periode pengumpulan telah ditutup. Diperlukan izin keterlambatan dari Admin.',
        });
        return;
      }
      if (target.extended_deadline_at && nowMs > Date.parse(target.extended_deadline_at)) {
        res.status(403).json({
          error: 'Batas perpanjangan izin keterlambatan telah berakhir.',
        });
        return;
      }
    }

    const globalMaxMb = Number(await getSystemSetting('max_file_size_mb', '10')) || 10;
    const effectiveMaxMb = Math.min(Number(requirement.max_size_mb), globalMaxMb);

    const validatedFiles: Array<{
      file: Express.Multer.File;
      extension: string;
      sanitizedName: string;
    }> = [];

    for (const file of files) {
      const check = validateUploadedFile({
        originalFilename: file.originalname,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        buffer: file.buffer,
        allowedExtensionsCsv: requirement.allowed_extensions,
        maxSizeMb: effectiveMaxMb,
      });
      if (!check.valid) {
        res.status(422).json({ error: `${file.originalname}: ${check.error}` });
        return;
      }
      validatedFiles.push({
        file,
        extension: check.extension!,
        sanitizedName: check.sanitizedName!,
      });
    }

    const itemRow = (await db.queryOne<{ id: number; current_version_number: number }>(
      'SELECT id, current_version_number FROM lpj_submission_items WHERE lpj_submission_id = ? AND lpj_period_requirement_id = ?',
      [submissionId, requirementId]
    ))!;

    const nextVersion = Number(itemRow.current_version_number) + 1;
    const verRes = await db.execute(
      `INSERT INTO lpj_submission_item_versions (lpj_submission_item_id, version_number, uploaded_by, upload_notes)
       VALUES (?, ?, ?, ?)`,
      [Number(itemRow.id), nextVersion, p.userId, uploadNotes || null]
    );
    const versionId = verRes.lastInsertId;

    const relFolder = `period_${periodId}/mp_${mpId}`;
    const targetFolder = resolvePrivateFilePath(LPJ_STORAGE_ROOT, relFolder);
    fs.mkdirSync(targetFolder, { recursive: true });

    for (const vf of validatedFiles) {
      const storedName = `${crypto.randomUUID()}.${vf.extension}`;
      const relPath = path.join(relFolder, storedName);
      const absPath = resolvePrivateFilePath(LPJ_STORAGE_ROOT, relPath);
      fs.writeFileSync(absPath, vf.file.buffer);
      const sha256 = crypto.createHash('sha256').update(vf.file.buffer).digest('hex');

      await db.execute(
        `
        INSERT INTO lpj_files (
          lpj_submission_item_version_id, original_filename, stored_filename, storage_path,
          mime_type, file_extension, file_size_bytes, sha256_hash, uploaded_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        [
          versionId,
          vf.sanitizedName,
          storedName,
          relPath,
          vf.file.mimetype,
          vf.extension,
          vf.file.size,
          sha256,
          p.userId,
        ]
      );
    }

    await db.execute(
      `UPDATE lpj_submission_items SET status = 'uploaded', current_version_number = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [nextVersion, Number(itemRow.id)]
    );
    await db.execute(
      'UPDATE lpj_submissions SET updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [submissionId]
    );

    await writeActivityLog({
      userId: p.userId,
      actorEmail: p.email,
      actorRole: p.roleCode,
      action: 'lpj_file.upload',
      entityType: 'lpj_submission_item_version',
      entityId: versionId,
      summary: `Mengunggah ${validatedFiles.length} file (versi v${nextVersion}) untuk "${requirement.name}" pada ${period.name}.`,
      metadata: {
        period_id: periodId,
        requirement_id: requirementId,
        version_number: nextVersion,
        file_count: validatedFiles.length,
      },
      ipAddress: getClientIp(req),
    });

    res.status(201).json({
      message: `${validatedFiles.length} file berhasil diunggah sebagai versi v${nextVersion}.`,
      submission: await buildSubmissionDetail(submissionId),
    });
  })
);

v1Router.post(
  '/media/lpj-periods/:id/submit',
  requireAuth,
  requireRoles('media_partner'),
  asyncRoute(async (req: Request, res: Response) => {
    const p = req.principal!;
    const mpId = resolveActiveMediaPartnerId(req);
    if (!mpId) {
      res.status(403).json({ error: 'Akun belum terhubung dengan Media Partner.' });
      return;
    }

    const periodId = Number(req.params.id);
    const notes =
      typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 1000) : null;

    const [target, period] = await Promise.all([
      db.queryOne<{ late_permission_granted: number; extended_deadline_at: string | null }>(
        'SELECT * FROM lpj_period_media WHERE lpj_period_id = ? AND media_partner_id = ?',
        [periodId, mpId]
      ),
      db.queryOne<{
        id: number;
        name: string;
        status: PeriodStatus;
        submission_start_at: string;
        submission_deadline_at: string;
      }>('SELECT * FROM lpj_periods WHERE id = ?', [periodId]),
    ]);

    if (!target) {
      res.status(403).json({ error: 'Media Partner Anda tidak terdaftar pada periode ini.' });
      return;
    }
    if (!period) {
      res.status(404).json({ error: 'Periode LPJ tidak ditemukan.' });
      return;
    }

    const submissionId = await ensureSubmissionInitialized(periodId, mpId);
    const detail = (await buildSubmissionDetail(submissionId))!;

    const eligibility = evaluateSubmissionEligibility({
      periodStatus: period.status,
      submissionStatus: detail.status as SubmissionStatus,
      submissionStartAt: period.submission_start_at,
      submissionDeadlineAt: period.submission_deadline_at,
      latePermissionGranted: Boolean(target.late_permission_granted),
      extendedDeadlineAt: target.extended_deadline_at,
      now: new Date(),
      requiredItems: detail.items.map((i) => ({
        name: String(i.requirement_name),
        isRequired: Boolean(i.is_required),
        versionCount: Number(i.current_version_number),
      })),
    });

    if (!eligibility.allowed) {
      res.status(422).json({ error: eligibility.reason });
      return;
    }

    await db.execute(
      `
      UPDATE lpj_submissions
      SET status = 'submitted',
          submitted_at = CURRENT_TIMESTAMP,
          submitted_by = ?,
          notes = COALESCE(?, notes),
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
      `,
      [p.userId, notes, submissionId]
    );

    const admins = await db.queryAll<{ id: number }>(
      `SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id WHERE r.code IN ('super_admin', 'admin') AND u.is_active = 1`
    );
    for (const a of admins) {
      await createNotification({
        userId: Number(a.id),
        title: `LPJ Masuk: ${detail.media_partner_name}`,
        message: `LPJ untuk periode ${period.name} telah dikirim dan siap diverifikasi.`,
        category: 'submission',
        linkUrl: `/admin/lpj-submissions/${submissionId}`,
      });
    }

    await writeActivityLog({
      userId: p.userId,
      actorEmail: p.email,
      actorRole: p.roleCode,
      action: 'lpj_submission.submit',
      entityType: 'lpj_submission',
      entityId: submissionId,
      summary: `Mengirimkan LPJ ${detail.media_partner_name} untuk periode "${period.name}".`,
      ipAddress: getClientIp(req),
    });

    res.json({
      message: 'LPJ berhasil dikirim untuk diverifikasi oleh Bidang PIKP Diskominfosantik Kota Palu.',
      data: await buildSubmissionDetail(submissionId),
    });
  })
);

v1Router.get(
  '/media/submissions',
  requireAuth,
  requireRoles('media_partner'),
  asyncRoute(async (req: Request, res: Response) => {
    const p = req.principal!;
    if (p.mediaPartnerIds.length === 0) {
      res.json({ data: [] });
      return;
    }
    const placeholders = p.mediaPartnerIds.map(() => '?').join(',');
    const rows = await db.queryAll<Record<string, unknown>>(
      `
      SELECT s.id, s.lpj_period_id, s.media_partner_id, s.status, s.submitted_at, s.reviewed_at, s.updated_at,
             p.name as period_name, p.status as period_status, p.submission_deadline_at,
             mp.name as media_partner_name, mp.slug as media_partner_slug,
             COALESCE(pm.late_permission_granted, 0) as late_permission_granted, pm.extended_deadline_at,
             (SELECT COUNT(*) FROM lpj_submission_items si JOIN lpj_period_requirements r ON r.id = si.lpj_period_requirement_id WHERE si.lpj_submission_id = s.id AND r.is_required = 1) as required_total,
             (SELECT COUNT(*) FROM lpj_submission_items si JOIN lpj_period_requirements r ON r.id = si.lpj_period_requirement_id WHERE si.lpj_submission_id = s.id AND r.is_required = 1 AND si.current_version_number > 0) as required_uploaded,
             (SELECT COUNT(*) FROM lpj_submission_items si JOIN lpj_period_requirements r ON r.id = si.lpj_period_requirement_id WHERE si.lpj_submission_id = s.id AND r.is_required = 1 AND si.status = 'approved') as required_approved
      FROM lpj_submissions s
      JOIN lpj_periods p ON p.id = s.lpj_period_id
      JOIN media_partners mp ON mp.id = s.media_partner_id
      LEFT JOIN lpj_period_media pm ON pm.lpj_period_id = s.lpj_period_id AND pm.media_partner_id = s.media_partner_id
      WHERE s.media_partner_id IN (${placeholders})
      ORDER BY s.updated_at DESC, s.id DESC
      `,
      p.mediaPartnerIds
    );

    res.json({
      data: rows.map((r) => ({
        ...r,
        late_permission_granted: Boolean(r.late_permission_granted),
      })),
    });
  })
);

v1Router.get(
  '/media/submissions/:id',
  requireAuth,
  requireRoles('media_partner'),
  asyncRoute(async (req: Request, res: Response) => {
    const p = req.principal!;
    const id = Number(req.params.id);
    const detail = await buildSubmissionDetail(id);
    if (!detail) {
      res.status(404).json({ error: 'Data pengiriman LPJ tidak ditemukan.' });
      return;
    }
    if (!canAccessMediaPartnerResource(p.roleCode, p.mediaPartnerIds, Number(detail.media_partner_id))) {
      res.status(403).json({
        error: 'Akses ditolak. Anda tidak dapat melihat LPJ milik Media Partner lain.',
      });
      return;
    }
    res.json({ data: detail });
  })
);

// ============================================================================
// 5. AUTHORIZED PRIVATE FILE DOWNLOAD (ANTI-IDOR + ANTI-PATH-TRAVERSAL)
// ============================================================================

v1Router.get(
  '/files/:fileId/download',
  requireAuth,
  asyncRoute(async (req: Request, res: Response) => {
    const p = req.principal!;
    const fileId = Number(req.params.fileId);

    const fileRow = await db.queryOne<{
      id: number;
      original_filename: string;
      storage_path: string;
      mime_type: string;
      media_partner_id: number;
    }>(
      `
      SELECT f.id, f.original_filename, f.storage_path, f.mime_type, s.media_partner_id
      FROM lpj_files f
      JOIN lpj_submission_item_versions v ON v.id = f.lpj_submission_item_version_id
      JOIN lpj_submission_items si ON si.id = v.lpj_submission_item_id
      JOIN lpj_submissions s ON s.id = si.lpj_submission_id
      WHERE f.id = ?
      `,
      [fileId]
    );

    if (!fileRow) {
      res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
      return;
    }

    if (!canAccessMediaPartnerResource(p.roleCode, p.mediaPartnerIds, Number(fileRow.media_partner_id))) {
      res.status(403).json({
        error: 'Akses file ditolak. Dokumen ini milik Media Partner lain.',
      });
      return;
    }

    try {
      const absPath = resolvePrivateFilePath(LPJ_STORAGE_ROOT, fileRow.storage_path);
      if (!fs.existsSync(absPath)) {
        res.status(404).json({ error: 'File fisik tidak ditemukan di penyimpanan privat.' });
        return;
      }

      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Type', fileRow.mime_type);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${encodeURIComponent(fileRow.original_filename)}"`
      );
      fs.createReadStream(absPath).pipe(res);
    } catch {
      res.status(400).json({ error: 'Path file tidak valid.' });
    }
  })
);

// ============================================================================
// 6. NOTIFICATIONS
// ============================================================================

v1Router.get(
  '/notifications',
  requireAuth,
  asyncRoute(async (req: Request, res: Response) => {
    const p = req.principal!;
    const rows = await db.queryAll<Record<string, unknown>>(
      'SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50',
      [p.userId]
    );
    res.json({ data: rows.map((n) => ({ ...n, is_read: Boolean(n.is_read) })) });
  })
);

v1Router.patch(
  '/notifications/:id/read',
  requireAuth,
  asyncRoute(async (req: Request, res: Response) => {
    const p = req.principal!;
    const id = Number(req.params.id);
    const resUpd = await db.execute(
      'UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?',
      [id, p.userId]
    );
    if (resUpd.affectedRows === 0) {
      res.status(404).json({ error: 'Notifikasi tidak ditemukan.' });
      return;
    }
    res.json({ message: 'Notifikasi ditandai sudah dibaca.' });
  })
);

v1Router.post(
  '/notifications/read-all',
  requireAuth,
  asyncRoute(async (req: Request, res: Response) => {
    const p = req.principal!;
    await db.execute('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [p.userId]);
    res.json({ message: 'Seluruh notifikasi ditandai sudah dibaca.' });
  })
);
