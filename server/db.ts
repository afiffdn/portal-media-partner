import fs from 'node:fs';
import path from 'node:path';
import { sanitizeAuditMetadata } from './policies';
import {
  createMysqlPromisePool,
  getMysqlConfigFromEnv,
  MySqlDbClient,
  resolveDbDriver,
  SqliteDbClient,
  toSqlDate,
  toSqlDateTime,
  type DbClient,
  type DbDriver,
} from './dbAdapter';

export const DATA_DIR = path.resolve(process.cwd(), process.env.DATA_DIR || 'data');
export const BUSINESS_DB_PATH = path.join(DATA_DIR, 'portal_business.sqlite');
export const AUTH_DB_PATH = path.join(DATA_DIR, 'auth.sqlite');

const PRIVATE_STORAGE_DIR = path.resolve(
  process.cwd(),
  process.env.LPJ_PRIVATE_STORAGE_DIR || 'storage/private/lpj'
);
fs.mkdirSync(PRIVATE_STORAGE_DIR, { recursive: true });
export const LPJ_STORAGE_ROOT = PRIVATE_STORAGE_DIR;

export const ACTIVE_DB_DRIVER: DbDriver = resolveDbDriver();

let businessClient: DbClient;
let sqliteBusinessClient: SqliteDbClient | null = null;

if (ACTIVE_DB_DRIVER === 'mysql') {
  const cfg = getMysqlConfigFromEnv('business');
  const pool = createMysqlPromisePool(cfg);
  businessClient = new MySqlDbClient(pool);
} else {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  sqliteBusinessClient = new SqliteDbClient(BUSINESS_DB_PATH);
  businessClient = sqliteBusinessClient;
}

export const db: DbClient = businessClient;

export function getSqliteBusinessClient(): SqliteDbClient | null {
  return sqliteBusinessClient;
}

const MYSQL_SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS roles (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    code VARCHAR(64) NOT NULL,
    name VARCHAR(120) NOT NULL,
    description TEXT NOT NULL,
    permissions_json JSON NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_roles_code (code)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS users (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    auth_user_id VARCHAR(128) NOT NULL,
    role_id BIGINT UNSIGNED NOT NULL,
    name VARCHAR(160) NOT NULL,
    email VARCHAR(191) NOT NULL,
    phone VARCHAR(40) NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    last_login_at TIMESTAMP NULL DEFAULT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_users_auth_user_id (auth_user_id),
    UNIQUE KEY uq_users_email (email),
    KEY idx_users_role (role_id, is_active),
    CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS categories (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    name VARCHAR(120) NOT NULL,
    slug VARCHAR(140) NOT NULL,
    description TEXT NOT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_categories_name (name),
    UNIQUE KEY uq_categories_slug (slug)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS media_partners (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    name VARCHAR(180) NOT NULL,
    slug VARCHAR(191) NOT NULL,
    logo_monogram VARCHAR(12) NOT NULL,
    logo_url VARCHAR(512) NULL,
    description TEXT NOT NULL,
    website_url VARCHAR(512) NOT NULL,
    email VARCHAR(191) NOT NULL,
    phone VARCHAR(60) NOT NULL,
    address TEXT NOT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_by BIGINT UNSIGNED NULL,
    updated_by BIGINT UNSIGNED NULL,
    deleted_at TIMESTAMP NULL DEFAULT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_media_partners_slug (slug),
    KEY idx_media_partners_active (is_active, deleted_at),
    CONSTRAINT fk_media_partners_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
    CONSTRAINT fk_media_partners_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS category_media_partner (
    category_id BIGINT UNSIGNED NOT NULL,
    media_partner_id BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (category_id, media_partner_id),
    KEY idx_cmp_media_partner (media_partner_id),
    CONSTRAINT fk_cmp_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE CASCADE,
    CONSTRAINT fk_cmp_media_partner FOREIGN KEY (media_partner_id) REFERENCES media_partners (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS media_partner_users (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    media_partner_id BIGINT UNSIGNED NOT NULL,
    user_id BIGINT UNSIGNED NOT NULL,
    position_title VARCHAR(120) NULL,
    is_primary_contact TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_media_partner_user (media_partner_id, user_id),
    KEY idx_media_partner_users_user (user_id),
    CONSTRAINT fk_mpu_media_partner FOREIGN KEY (media_partner_id) REFERENCES media_partners (id) ON DELETE CASCADE,
    CONSTRAINT fk_mpu_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS activity_logs (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id BIGINT UNSIGNED NULL,
    actor_email VARCHAR(191) NULL,
    actor_role VARCHAR(64) NULL,
    action VARCHAR(120) NOT NULL,
    entity_type VARCHAR(80) NOT NULL,
    entity_id VARCHAR(128) NULL,
    summary TEXT NOT NULL,
    metadata_json JSON NULL,
    ip_address VARCHAR(64) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_activity_logs_created (created_at),
    KEY idx_activity_logs_entity (entity_type, entity_id),
    CONSTRAINT fk_activity_logs_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS settings (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`key\` VARCHAR(120) NOT NULL,
    value TEXT NOT NULL,
    group_name VARCHAR(64) NOT NULL DEFAULT 'general',
    description TEXT NOT NULL,
    updated_by BIGINT UNSIGNED NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_settings_key (\`key\`),
    CONSTRAINT fk_settings_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS lpj_periods (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    name VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    period_type ENUM('bulanan', 'kegiatan', 'kontrak', 'khusus') NOT NULL,
    report_start_date DATE NOT NULL,
    report_end_date DATE NOT NULL,
    submission_start_at DATETIME NOT NULL,
    submission_deadline_at DATETIME NOT NULL,
    status ENUM('draft', 'scheduled', 'open', 'closed') NOT NULL DEFAULT 'draft',
    target_mode ENUM('all_active', 'selected') NOT NULL DEFAULT 'all_active',
    created_by BIGINT UNSIGNED NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_lpj_periods_status (status, submission_deadline_at),
    CONSTRAINT fk_lpj_periods_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS lpj_period_media (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    lpj_period_id BIGINT UNSIGNED NOT NULL,
    media_partner_id BIGINT UNSIGNED NOT NULL,
    added_manually TINYINT(1) NOT NULL DEFAULT 0,
    late_permission_granted TINYINT(1) NOT NULL DEFAULT 0,
    late_permission_reason TEXT NULL,
    late_permission_granted_by BIGINT UNSIGNED NULL,
    late_permission_granted_at DATETIME NULL,
    extended_deadline_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_lpj_period_media (lpj_period_id, media_partner_id),
    KEY idx_lpj_period_media_partner (media_partner_id, lpj_period_id),
    CONSTRAINT fk_lpm_period FOREIGN KEY (lpj_period_id) REFERENCES lpj_periods (id) ON DELETE CASCADE,
    CONSTRAINT fk_lpm_media_partner FOREIGN KEY (media_partner_id) REFERENCES media_partners (id),
    CONSTRAINT fk_lpm_granted_by FOREIGN KEY (late_permission_granted_by) REFERENCES users (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS lpj_types (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    name VARCHAR(180) NOT NULL,
    description TEXT NOT NULL,
    default_is_required TINYINT(1) NOT NULL DEFAULT 1,
    default_allowed_extensions VARCHAR(255) NOT NULL DEFAULT 'pdf,jpg,jpeg,png',
    default_max_size_mb INT UNSIGNED NOT NULL DEFAULT 10,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_lpj_types_name (name)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS lpj_period_requirements (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    lpj_period_id BIGINT UNSIGNED NOT NULL,
    lpj_type_id BIGINT UNSIGNED NULL,
    name VARCHAR(180) NOT NULL,
    description TEXT NOT NULL,
    is_required TINYINT(1) NOT NULL DEFAULT 1,
    allowed_extensions VARCHAR(255) NOT NULL DEFAULT 'pdf,jpg,jpeg,png',
    max_size_mb INT UNSIGNED NOT NULL DEFAULT 10,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_lpj_period_req_period (lpj_period_id, sort_order),
    CONSTRAINT fk_lpr_period FOREIGN KEY (lpj_period_id) REFERENCES lpj_periods (id) ON DELETE CASCADE,
    CONSTRAINT fk_lpr_type FOREIGN KEY (lpj_type_id) REFERENCES lpj_types (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS lpj_submissions (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    lpj_period_id BIGINT UNSIGNED NOT NULL,
    media_partner_id BIGINT UNSIGNED NOT NULL,
    status ENUM('draft', 'submitted', 'under_review', 'revision_required', 'approved', 'rejected') NOT NULL DEFAULT 'draft',
    submitted_at DATETIME NULL,
    submitted_by BIGINT UNSIGNED NULL,
    reviewed_at DATETIME NULL,
    reviewed_by BIGINT UNSIGNED NULL,
    notes TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_lpj_submissions_period_media (lpj_period_id, media_partner_id),
    KEY idx_lpj_submissions_period_status (lpj_period_id, status),
    KEY idx_lpj_submissions_media (media_partner_id),
    CONSTRAINT fk_ls_period FOREIGN KEY (lpj_period_id) REFERENCES lpj_periods (id),
    CONSTRAINT fk_ls_media_partner FOREIGN KEY (media_partner_id) REFERENCES media_partners (id),
    CONSTRAINT fk_ls_submitted_by FOREIGN KEY (submitted_by) REFERENCES users (id) ON DELETE SET NULL,
    CONSTRAINT fk_ls_reviewed_by FOREIGN KEY (reviewed_by) REFERENCES users (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS lpj_submission_items (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    lpj_submission_id BIGINT UNSIGNED NOT NULL,
    lpj_period_requirement_id BIGINT UNSIGNED NOT NULL,
    status ENUM('pending', 'uploaded', 'approved', 'revision_required', 'rejected') NOT NULL DEFAULT 'pending',
    reviewer_notes TEXT NULL,
    current_version_number INT UNSIGNED NOT NULL DEFAULT 0,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_lsi_submission_req (lpj_submission_id, lpj_period_requirement_id),
    KEY idx_lpj_items_submission (lpj_submission_id, status),
    CONSTRAINT fk_lsi_submission FOREIGN KEY (lpj_submission_id) REFERENCES lpj_submissions (id) ON DELETE CASCADE,
    CONSTRAINT fk_lsi_requirement FOREIGN KEY (lpj_period_requirement_id) REFERENCES lpj_period_requirements (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS lpj_submission_item_versions (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    lpj_submission_item_id BIGINT UNSIGNED NOT NULL,
    version_number INT UNSIGNED NOT NULL,
    uploaded_by BIGINT UNSIGNED NULL,
    upload_notes TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_lsiv_item_version (lpj_submission_item_id, version_number),
    KEY idx_lpj_versions_item (lpj_submission_item_id, version_number),
    CONSTRAINT fk_lsiv_item FOREIGN KEY (lpj_submission_item_id) REFERENCES lpj_submission_items (id) ON DELETE CASCADE,
    CONSTRAINT fk_lsiv_uploaded_by FOREIGN KEY (uploaded_by) REFERENCES users (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS lpj_files (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    lpj_submission_item_version_id BIGINT UNSIGNED NOT NULL,
    original_filename VARCHAR(255) NOT NULL,
    stored_filename VARCHAR(255) NOT NULL,
    storage_path VARCHAR(512) NOT NULL,
    mime_type VARCHAR(160) NOT NULL,
    file_extension VARCHAR(24) NOT NULL,
    file_size_bytes BIGINT UNSIGNED NOT NULL,
    sha256_hash CHAR(64) NOT NULL,
    uploaded_by BIGINT UNSIGNED NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_lpj_files_stored_filename (stored_filename),
    KEY idx_lpj_files_version (lpj_submission_item_version_id),
    CONSTRAINT fk_lf_version FOREIGN KEY (lpj_submission_item_version_id) REFERENCES lpj_submission_item_versions (id) ON DELETE CASCADE,
    CONSTRAINT fk_lf_uploaded_by FOREIGN KEY (uploaded_by) REFERENCES users (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS lpj_reviews (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    lpj_submission_id BIGINT UNSIGNED NOT NULL,
    lpj_submission_item_id BIGINT UNSIGNED NULL,
    reviewer_id BIGINT UNSIGNED NULL,
    decision ENUM('under_review', 'revision_required', 'approved', 'rejected', 'reopened') NOT NULL,
    notes TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_lpj_reviews_submission (lpj_submission_id, created_at),
    CONSTRAINT fk_lr_submission FOREIGN KEY (lpj_submission_id) REFERENCES lpj_submissions (id) ON DELETE CASCADE,
    CONSTRAINT fk_lr_item FOREIGN KEY (lpj_submission_item_id) REFERENCES lpj_submission_items (id) ON DELETE SET NULL,
    CONSTRAINT fk_lr_reviewer FOREIGN KEY (reviewer_id) REFERENCES users (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS notifications (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id BIGINT UNSIGNED NOT NULL,
    title VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    category VARCHAR(64) NOT NULL DEFAULT 'info',
    link_url VARCHAR(512) NULL,
    is_read TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_notifications_user_read (user_id, is_read, created_at),
    CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS schema_migrations (
    version VARCHAR(100) NOT NULL,
    description VARCHAR(255) NOT NULL,
    applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (version)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

const SQLITE_SCHEMA_SCRIPT = `
  CREATE TABLE IF NOT EXISTS roles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    permissions_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    auth_user_id TEXT NOT NULL UNIQUE,
    role_id INTEGER NOT NULL REFERENCES roles(id),
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    last_login_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    slug TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL DEFAULT '',
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS media_partners (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    logo_monogram TEXT NOT NULL,
    logo_url TEXT,
    description TEXT NOT NULL,
    website_url TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    address TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_by INTEGER REFERENCES users(id),
    updated_by INTEGER REFERENCES users(id),
    deleted_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_media_partners_active ON media_partners(is_active, deleted_at);

  CREATE TABLE IF NOT EXISTS category_media_partner (
    category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    media_partner_id INTEGER NOT NULL REFERENCES media_partners(id) ON DELETE CASCADE,
    PRIMARY KEY (category_id, media_partner_id)
  );

  CREATE TABLE IF NOT EXISTS media_partner_users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    media_partner_id INTEGER NOT NULL REFERENCES media_partners(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    position_title TEXT,
    is_primary_contact INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (media_partner_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS activity_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id),
    actor_email TEXT,
    actor_role TEXT,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT,
    summary TEXT NOT NULL,
    metadata_json TEXT,
    ip_address TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON activity_logs(created_at DESC);

  CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    \`key\` TEXT NOT NULL UNIQUE,
    value TEXT NOT NULL,
    group_name TEXT NOT NULL DEFAULT 'general',
    description TEXT NOT NULL DEFAULT '',
    updated_by INTEGER REFERENCES users(id),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS lpj_periods (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    period_type TEXT NOT NULL CHECK (period_type IN ('bulanan', 'kegiatan', 'kontrak', 'khusus')),
    report_start_date TEXT NOT NULL,
    report_end_date TEXT NOT NULL,
    submission_start_at TEXT NOT NULL,
    submission_deadline_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'scheduled', 'open', 'closed')),
    target_mode TEXT NOT NULL DEFAULT 'all_active' CHECK (target_mode IN ('all_active', 'selected')),
    created_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS lpj_period_media (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lpj_period_id INTEGER NOT NULL REFERENCES lpj_periods(id) ON DELETE CASCADE,
    media_partner_id INTEGER NOT NULL REFERENCES media_partners(id),
    added_manually INTEGER NOT NULL DEFAULT 0,
    late_permission_granted INTEGER NOT NULL DEFAULT 0,
    late_permission_reason TEXT,
    late_permission_granted_by INTEGER REFERENCES users(id),
    late_permission_granted_at TEXT,
    extended_deadline_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (lpj_period_id, media_partner_id)
  );

  CREATE TABLE IF NOT EXISTS lpj_types (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL DEFAULT '',
    default_is_required INTEGER NOT NULL DEFAULT 1,
    default_allowed_extensions TEXT NOT NULL DEFAULT 'pdf,jpg,jpeg,png',
    default_max_size_mb INTEGER NOT NULL DEFAULT 10,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS lpj_period_requirements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lpj_period_id INTEGER NOT NULL REFERENCES lpj_periods(id) ON DELETE CASCADE,
    lpj_type_id INTEGER REFERENCES lpj_types(id),
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    is_required INTEGER NOT NULL DEFAULT 1,
    allowed_extensions TEXT NOT NULL DEFAULT 'pdf,jpg,jpeg,png',
    max_size_mb INTEGER NOT NULL DEFAULT 10,
    is_active INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS lpj_submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lpj_period_id INTEGER NOT NULL REFERENCES lpj_periods(id),
    media_partner_id INTEGER NOT NULL REFERENCES media_partners(id),
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'under_review', 'revision_required', 'approved', 'rejected')),
    submitted_at TEXT,
    submitted_by INTEGER REFERENCES users(id),
    reviewed_at TEXT,
    reviewed_by INTEGER REFERENCES users(id),
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (lpj_period_id, media_partner_id)
  );

  CREATE TABLE IF NOT EXISTS lpj_submission_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lpj_submission_id INTEGER NOT NULL REFERENCES lpj_submissions(id) ON DELETE CASCADE,
    lpj_period_requirement_id INTEGER NOT NULL REFERENCES lpj_period_requirements(id),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'uploaded', 'approved', 'revision_required', 'rejected')),
    reviewer_notes TEXT,
    current_version_number INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (lpj_submission_id, lpj_period_requirement_id)
  );

  CREATE TABLE IF NOT EXISTS lpj_submission_item_versions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lpj_submission_item_id INTEGER NOT NULL REFERENCES lpj_submission_items(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL,
    uploaded_by INTEGER REFERENCES users(id),
    upload_notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (lpj_submission_item_id, version_number)
  );

  CREATE TABLE IF NOT EXISTS lpj_files (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lpj_submission_item_version_id INTEGER NOT NULL REFERENCES lpj_submission_item_versions(id) ON DELETE CASCADE,
    original_filename TEXT NOT NULL,
    stored_filename TEXT NOT NULL UNIQUE,
    storage_path TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_extension TEXT NOT NULL,
    file_size_bytes INTEGER NOT NULL,
    sha256_hash TEXT NOT NULL,
    uploaded_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS lpj_reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lpj_submission_id INTEGER NOT NULL REFERENCES lpj_submissions(id) ON DELETE CASCADE,
    lpj_submission_item_id INTEGER REFERENCES lpj_submission_items(id),
    reviewer_id INTEGER REFERENCES users(id),
    decision TEXT NOT NULL CHECK (decision IN ('under_review', 'revision_required', 'approved', 'rejected', 'reopened')),
    notes TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'info',
    link_url TEXT,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS schema_migrations (
    version TEXT PRIMARY KEY,
    description TEXT NOT NULL,
    applied_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_users_role ON users(role_id, is_active);
  CREATE INDEX IF NOT EXISTS idx_media_partner_users_user ON media_partner_users(user_id);
  CREATE INDEX IF NOT EXISTS idx_activity_logs_entity ON activity_logs(entity_type, entity_id);
  CREATE INDEX IF NOT EXISTS idx_lpj_periods_status ON lpj_periods(status, submission_deadline_at);
  CREATE INDEX IF NOT EXISTS idx_lpj_period_media_partner ON lpj_period_media(media_partner_id, lpj_period_id);
  CREATE INDEX IF NOT EXISTS idx_lpj_period_req_period ON lpj_period_requirements(lpj_period_id, sort_order);
  CREATE INDEX IF NOT EXISTS idx_lpj_submissions_period_status ON lpj_submissions(lpj_period_id, status);
  CREATE INDEX IF NOT EXISTS idx_lpj_submissions_media ON lpj_submissions(media_partner_id);
  CREATE INDEX IF NOT EXISTS idx_lpj_items_submission ON lpj_submission_items(lpj_submission_id, status);
  CREATE INDEX IF NOT EXISTS idx_lpj_versions_item ON lpj_submission_item_versions(lpj_submission_item_id, version_number DESC);
  CREATE INDEX IF NOT EXISTS idx_lpj_files_version ON lpj_files(lpj_submission_item_version_id);
  CREATE INDEX IF NOT EXISTS idx_lpj_reviews_submission ON lpj_reviews(lpj_submission_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, is_read, created_at DESC);
`;

export async function initializeBusinessDatabase(): Promise<void> {
  if (db.driver === 'mysql') {
    for (const stmt of MYSQL_SCHEMA_STATEMENTS) {
      await db.execute(stmt);
    }
  } else {
    await db.execScript(SQLITE_SCHEMA_SCRIPT);
  }

  await db.execute(
    'INSERT OR IGNORE INTO schema_migrations (version, description) VALUES (?, ?)',
    ['20261202_001_initial_portal_schema', 'Inisialisasi 18 tabel inti Portal Media Partner & LPJ Kota Palu']
  );
  await db.execute(
    'INSERT OR IGNORE INTO schema_migrations (version, description) VALUES (?, ?)',
    ['20261202_002_production_indexes', 'Penambahan indeks produksi dan integrasi MySQL 8.4']
  );

  await seedInitialData();
}

async function seedInitialData(): Promise<void> {
  const roleCount = await db.queryOne<{ c: number }>('SELECT COUNT(*) as c FROM roles');
  if (Number(roleCount?.c ?? 0) === 0) {
    const rolesSeed = [
      [
        'super_admin',
        'Super Admin',
        'Kewenangan penuh atas seluruh akun, peran, kebijakan akses, Media Partner, periode LPJ, dan seluruh log audit.',
        JSON.stringify([
          'users.manage',
          'roles.manage',
          'media_partners.manage',
          'categories.manage',
          'lpj_periods.manage',
          'lpj_submissions.approve',
          'late_permissions.grant',
          'audit_logs.view_all',
          'settings.manage',
        ]),
      ],
      [
        'admin',
        'Admin PIKP',
        'Kewenangan operasional pengelolaan Media Partner, kategori, akun operator/media, periode LPJ, verifikasi, persetujuan, dan izin keterlambatan.',
        JSON.stringify([
          'users.manage_operational',
          'media_partners.manage',
          'categories.manage',
          'lpj_periods.manage',
          'lpj_submissions.approve',
          'late_permissions.grant',
          'audit_logs.view_operational',
          'settings.manage',
        ]),
      ],
      [
        'operator',
        'Operator Verifikator',
        'Akses operasional terbatas untuk memeriksa dokumen LPJ, memberi catatan pemeriksaan, dan melihat data Media Partner serta laporan.',
        JSON.stringify([
          'media_partners.view',
          'lpj_periods.view',
          'lpj_submissions.inspect',
          'lpj_submissions.note',
        ]),
      ],
      [
        'media_partner',
        'Media Partner',
        'Akses khusus mitra media untuk mengelola profil terbatas, melihat periode LPJ tertarget, mengunggah dokumen berversi, dan mengirim perbaikan.',
        JSON.stringify([
          'media_profile.edit_contact',
          'media_lpj.view_assigned',
          'media_lpj.upload',
          'media_lpj.submit',
        ]),
      ],
    ];
    for (const r of rolesSeed) {
      await db.execute(
        'INSERT OR IGNORE INTO roles (code, name, description, permissions_json) VALUES (?, ?, ?, ?)',
        r
      );
    }
  }

  const settingCount = await db.queryOne<{ c: number }>('SELECT COUNT(*) as c FROM settings');
  if (Number(settingCount?.c ?? 0) === 0) {
    const settingsSeed = [
      [
        'instansi_nama',
        'Dinas Komunikasi, Informatika, Persandian dan Statistik Kota Palu',
        'instansi',
        'Nama resmi perangkat daerah pengelola portal',
      ],
      [
        'bidang_nama',
        'Bidang Pengelolaan Informasi dan Komunikasi Publik (PIKP)',
        'instansi',
        'Unit kerja pelaksana kemitraan media',
      ],
      [
        'alamat_kantor',
        'Jl. Balai Kota Timur No. 1, Kel. Tanamodindi, Kec. Mantikulore, Kota Palu, Sulawesi Tengah 94111',
        'instansi',
        'Alamat resmi kantor Diskominfosantik Kota Palu',
      ],
      [
        'email_kontak',
        'pikp@palukota.go.id',
        'instansi',
        'Email resmi pelayanan informasi dan kemitraan media',
      ],
      [
        'max_file_size_mb',
        String(process.env.LPJ_MAX_FILE_SIZE_MB || '10'),
        'upload_policy',
        'Batas maksimal ukuran tiap file dokumen LPJ dalam MB (dapat disesuaikan)',
      ],
      [
        'allowed_extensions',
        'pdf,jpg,jpeg,png,webp,docx,xlsx',
        'upload_policy',
        'Daftar ekstensi file yang diperbolehkan untuk dokumen LPJ (dapat dikonfigurasi)',
      ],
      [
        'portal_announcement',
        'Pengumpulan LPJ Publikasi Desember 2026 telah dibuka. Pastikan seluruh dokumen persyaratan wajib terunggah sebelum batas waktu pengumpulan.',
        'general',
        'Pengumuman operasional pada area portal',
      ],
    ];
    for (const s of settingsSeed) {
      await db.execute(
        'INSERT OR IGNORE INTO settings (`key`, value, group_name, description) VALUES (?, ?, ?, ?)',
        s
      );
    }
  }

  const catCount = await db.queryOne<{ c: number }>('SELECT COUNT(*) as c FROM categories');
  if (Number(catCount?.c ?? 0) === 0) {
    const categoriesSeed = [
      [
        'Media Siber',
        'media-siber',
        'Portal berita daring yang terverifikasi dan beroperasi di wilayah Kota Palu dan Sulawesi Tengah.',
      ],
      [
        'Media Cetak',
        'media-cetak',
        'Surat kabar harian, mingguan, dan tabloid cetak lokal maupun regional.',
      ],
      [
        'Televisi Lokal',
        'televisi-lokal',
        'Lembaga penyiaran televisi publik dan swasta dengan jangkauan siaran Kota Palu.',
      ],
      [
        'Radio Siaran',
        'radio-siaran',
        'Lembaga penyiaran radio publik dan swasta untuk diseminasi informasi warga.',
      ],
      [
        'Biro Media Nasional',
        'biro-media-nasional',
        'Kantor berita dan biro perwakilan media nasional yang bertugas di Sulawesi Tengah.',
      ],
    ];
    for (const c of categoriesSeed) {
      await db.execute(
        'INSERT OR IGNORE INTO categories (name, slug, description, is_active) VALUES (?, ?, ?, 1)',
        c
      );
    }
  }

  const partnerCount = await db.queryOne<{ c: number }>('SELECT COUNT(*) as c FROM media_partners');
  if (Number(partnerCount?.c ?? 0) === 0) {
    const catRows = await db.queryAll<{ id: number; slug: string }>('SELECT id, slug FROM categories');
    const catMap = new Map(catRows.map((c) => [c.slug, Number(c.id)]));

    const seedPartners = [
      {
        name: 'Mercusuar Palu Online',
        slug: 'mercusuar-palu-online',
        monogram: 'MP',
        description:
          'Media lokal Sulawesi Tengah yang menyajikan berita pemerintahan daerah, pembangunan infrastruktur, pelayanan publik, dan ekonomi Kota Palu melalui edisi cetak dan portal daring.',
        website: 'https://mercusuar.web.id',
        email: 'redaksi@mercusuar-palu.example.id',
        phone: '(0451) 421880',
        address: 'Jl. Basuki Rahmat No. 48, Birobuli Utara, Palu Selatan, Kota Palu',
        active: 1,
        cats: ['media-siber', 'media-cetak'],
      },
      {
        name: 'Radar Sulteng Digital',
        slug: 'radar-sulteng-digital',
        monogram: 'RS',
        description:
          'Surat kabar harian dan portal berita regional yang meliput kebijakan publik Pemerintah Kota Palu, kegiatan sosial kemasyarakatan, serta literasi digital masyarakat.',
        website: 'https://radarsulteng.id',
        email: 'sekretariat@radarsulteng.example.id',
        phone: '(0451) 457210',
        address: 'Jl. Yos Sudarso No. 22, Talise, Mantikulore, Kota Palu',
        active: 1,
        cats: ['media-siber', 'media-cetak'],
      },
      {
        name: 'Palu Ekspres',
        slug: 'palu-ekspres',
        monogram: 'PE',
        description:
          'Portal informasi dan berita harian Kota Palu yang berfokus pada peliputan pelayanan publik, agenda perangkat daerah, dan pemberdayaan UMKM lokal.',
        website: 'https://paluekspres.id',
        email: 'redaksi@paluekspres.example.id',
        phone: '(0451) 411340',
        address: 'Jl. Dewi Sartika No. 114, Petobo, Palu Selatan, Kota Palu',
        active: 1,
        cats: ['media-siber'],
      },
      {
        name: 'Kaili Post',
        slug: 'kaili-post',
        monogram: 'KP',
        description:
          'Media siber lokal Kota Palu yang menghadirkan liputan cepat seputar tata kelola kota, kebijakan publik, pendidikan, serta kegiatan budaya Lembah Palu.',
        website: 'https://kailipost.com',
        email: 'redaksi@kailipost.example.id',
        phone: '(0451) 482915',
        address: 'Jl. Prof. Moh. Yamin No. 65, Tatura Utara, Palu Selatan, Kota Palu',
        active: 1,
        cats: ['media-siber'],
      },
      {
        name: 'TVRI Sulawesi Tengah',
        slug: 'tvri-sulawesi-tengah',
        monogram: 'TV',
        description:
          'Lembaga Penyiaran Publik televisi regional yang menyiarkan berita daerah, dialog interaktif kebijakan publik Pemerintah Kota Palu, dan edukasi kebencanaan.',
        website: 'https://tvrisulteng.go.id',
        email: 'kerjasama@tvrisulteng.example.go.id',
        phone: '(0451) 423119',
        address: 'Jl. Soekarno Hatta Km. 4, Tondo, Mantikulore, Kota Palu',
        active: 1,
        cats: ['televisi-lokal'],
      },
      {
        name: 'RRI Pro 1 Palu',
        slug: 'rri-pro-1-palu',
        monogram: 'RR',
        description:
          'Saluran siaran radio publik untuk informasi pemerintahan, layanan pengaduan warga, peringatan dini cuaca, dan dialog lintas OPD di Kota Palu.',
        website: 'https://rri.co.id/palu',
        email: 'siaran@rripalu.example.go.id',
        phone: '(0451) 421622',
        address: 'Jl. R.A. Kartini No. 39, Lolu Selatan, Palu Timur, Kota Palu',
        active: 1,
        cats: ['radio-siaran'],
      },
      {
        name: 'ANTARA Biro Sulawesi Tengah',
        slug: 'antara-biro-sulawesi-tengah',
        monogram: 'AN',
        description:
          'Kantor berita nasional perwakilan Sulawesi Tengah yang mendiseminasikan berita resmi pembangunan Kota Palu ke jaringan media nasional.',
        website: 'https://sulteng.antaranews.com',
        email: 'birosulteng@antara.example.id',
        phone: '(0451) 424071',
        address: 'Jl. Jenderal Sudirman No. 18, Besusu Tengah, Palu Timur, Kota Palu',
        active: 1,
        cats: ['biro-media-nasional', 'media-siber'],
      },
      {
        name: 'Buletin Teluk Palu (Nonaktif)',
        slug: 'buletin-teluk-palu-arsip',
        monogram: 'BT',
        description:
          'Arsip mitra media cetak periode sebelumnya yang saat ini tidak aktif dalam kemitraan berjalan. Tidak ditampilkan di direktori publik.',
        website: 'https://buletintelukpalu.example.id',
        email: 'arsip@buletintelukpalu.example.id',
        phone: '(0451) 400112',
        address: 'Jl. Diponegoro No. 10, Lere, Palu Barat, Kota Palu',
        active: 0,
        cats: ['media-cetak'],
      },
    ];

    for (const p of seedPartners) {
      const res = await db.execute(
        `INSERT INTO media_partners (name, slug, logo_monogram, description, website_url, email, phone, address, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [p.name, p.slug, p.monogram, p.description, p.website, p.email, p.phone, p.address, p.active]
      );
      const mpId = res.lastInsertId;
      for (const slug of p.cats) {
        const catId = catMap.get(slug);
        if (catId) {
          await db.execute(
            'INSERT OR IGNORE INTO category_media_partner (category_id, media_partner_id) VALUES (?, ?)',
            [catId, mpId]
          );
        }
      }
    }
  } else {
    // Ensure category links exist if seeded from SQL init scripts
    const linkCount = await db.queryOne<{ c: number }>('SELECT COUNT(*) as c FROM category_media_partner');
    if (Number(linkCount?.c ?? 0) === 0) {
      const catRows = await db.queryAll<{ id: number; slug: string }>('SELECT id, slug FROM categories');
      const catMap = new Map(catRows.map((c) => [c.slug, Number(c.id)]));
      const partners = await db.queryAll<{ id: number; slug: string }>('SELECT id, slug FROM media_partners');
      const slugCats: Record<string, string[]> = {
        'mercusuar-palu-online': ['media-siber', 'media-cetak'],
        'radar-sulteng-digital': ['media-siber', 'media-cetak'],
        'palu-ekspres': ['media-siber'],
        'kaili-post': ['media-siber'],
        'tvri-sulawesi-tengah': ['televisi-lokal'],
        'rri-pro-1-palu': ['radio-siaran'],
        'antara-biro-sulawesi-tengah': ['biro-media-nasional', 'media-siber'],
        'buletin-teluk-palu-arsip': ['media-cetak'],
      };
      for (const mp of partners) {
        for (const catSlug of slugCats[mp.slug] || []) {
          const catId = catMap.get(catSlug);
          if (catId) {
            await db.execute(
              'INSERT OR IGNORE INTO category_media_partner (category_id, media_partner_id) VALUES (?, ?)',
              [catId, Number(mp.id)]
            );
          }
        }
      }
    }
  }

  const lpjTypeCount = await db.queryOne<{ c: number }>('SELECT COUNT(*) as c FROM lpj_types');
  if (Number(lpjTypeCount?.c ?? 0) === 0) {
    const typesSeed = [
      [
        'Surat Pengantar Resmi',
        'Surat pengantar berkop resmi media yang ditandatangani pimpinan redaksi atau penanggung jawab kerja sama.',
        1,
        'pdf',
        5,
      ],
      [
        'Rekapitulasi Link Berita & Publikasi',
        'Daftar tautan berita, jadwal tayang, atau kliping publikasi kegiatan Pemerintah Kota Palu selama masa laporan.',
        1,
        'pdf,xlsx,docx',
        10,
      ],
      [
        'Dokumentasi Publikasi / Tangkapan Layar',
        'Bukti tayang publikasi berupa tangkapan layar portal, foto koran cetak, atau rekaman bukti siar.',
        1,
        'pdf,jpg,jpeg,png,webp',
        10,
      ],
      [
        'Laporan Kegiatan Kemitraan',
        'Ringkasan capaian diseminasi informasi publik dan jangkauan pembaca/pemirsa pada periode pelaporan.',
        0,
        'pdf,docx',
        10,
      ],
    ];
    for (const t of typesSeed) {
      await db.execute(
        `INSERT OR IGNORE INTO lpj_types (name, description, default_is_required, default_allowed_extensions, default_max_size_mb, is_active)
         VALUES (?, ?, ?, ?, ?, 1)`,
        t
      );
    }
  }

  const periodCount = await db.queryOne<{ c: number }>('SELECT COUNT(*) as c FROM lpj_periods');
  if (Number(periodCount?.c ?? 0) === 0) {
    const activePartners = await db.queryAll<{ id: number }>(
      'SELECT id FROM media_partners WHERE is_active = 1 AND deleted_at IS NULL ORDER BY id ASC'
    );
    const masterTypes = await db.queryAll<{
      id: number;
      name: string;
      description: string;
      default_is_required: number;
      default_allowed_extensions: string;
      default_max_size_mb: number;
    }>('SELECT * FROM lpj_types WHERE is_active = 1 ORDER BY id ASC');

    // Period 1: Currently OPEN
    const p1Res = await db.execute(
      `INSERT INTO lpj_periods (
        name, description, period_type, report_start_date, report_end_date,
        submission_start_at, submission_deadline_at, status, target_mode
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        'LPJ Publikasi Desember 2026',
        'Pelaporan pertanggungjawaban publikasi program strategis Pemerintah Kota Palu untuk bulan Desember 2026.',
        'bulanan',
        toSqlDate('2026-12-01'),
        toSqlDate('2026-12-31'),
        toSqlDateTime('2026-12-01T00:00:00Z'),
        toSqlDateTime('2027-01-15T15:59:59Z'),
        'open',
        'all_active',
      ]
    );
    const p1Id = p1Res.lastInsertId;

    for (const mp of activePartners) {
      await db.execute(
        'INSERT OR IGNORE INTO lpj_period_media (lpj_period_id, media_partner_id, added_manually) VALUES (?, ?, 0)',
        [p1Id, Number(mp.id)]
      );
    }
    for (let idx = 0; idx < masterTypes.length; idx++) {
      const t = masterTypes[idx];
      await db.execute(
        `INSERT INTO lpj_period_requirements (
          lpj_period_id, lpj_type_id, name, description, is_required,
          allowed_extensions, max_size_mb, is_active, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        [
          p1Id,
          Number(t.id),
          t.name,
          t.description,
          Number(t.default_is_required),
          t.default_allowed_extensions,
          Number(t.default_max_size_mb),
          idx + 1,
        ]
      );
    }

    // Period 2: Historical CLOSED period
    const p2Res = await db.execute(
      `INSERT INTO lpj_periods (
        name, description, period_type, report_start_date, report_end_date,
        submission_start_at, submission_deadline_at, status, target_mode
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        'LPJ Kegiatan Hari Jadi Kota Palu 2026',
        'Pelaporan khusus liputan rangkaian kegiatan Hari Jadi Kota Palu ke-48. Periode telah ditutup namun seluruh arsip tetap tersimpan.',
        'kegiatan',
        toSqlDate('2026-09-20'),
        toSqlDate('2026-09-30'),
        toSqlDateTime('2026-10-01T00:00:00Z'),
        toSqlDateTime('2026-10-15T15:59:59Z'),
        'closed',
        'all_active',
      ]
    );
    const p2Id = p2Res.lastInsertId;

    for (const mp of activePartners) {
      await db.execute(
        'INSERT OR IGNORE INTO lpj_period_media (lpj_period_id, media_partner_id, added_manually) VALUES (?, ?, 0)',
        [p2Id, Number(mp.id)]
      );
    }
    const p2Types = masterTypes.slice(0, 3);
    for (let idx = 0; idx < p2Types.length; idx++) {
      const t = p2Types[idx];
      await db.execute(
        `INSERT INTO lpj_period_requirements (
          lpj_period_id, lpj_type_id, name, description, is_required,
          allowed_extensions, max_size_mb, is_active, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        [
          p2Id,
          Number(t.id),
          t.name,
          t.description,
          Number(t.default_is_required),
          t.default_allowed_extensions,
          Number(t.default_max_size_mb),
          idx + 1,
        ]
      );
    }

    const p2Reqs = await db.queryAll<{ id: number }>(
      'SELECT id FROM lpj_period_requirements WHERE lpj_period_id = ?',
      [p2Id]
    );

    for (const mp of activePartners.slice(0, 4)) {
      const subRes = await db.execute(
        `INSERT INTO lpj_submissions (lpj_period_id, media_partner_id, status, submitted_at, reviewed_at, notes)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          p2Id,
          Number(mp.id),
          'approved',
          toSqlDateTime('2026-10-10T06:30:00Z'),
          toSqlDateTime('2026-10-12T08:15:00Z'),
          'Seluruh berkas liputan Hari Jadi Kota Palu telah lengkap dan terverifikasi.',
        ]
      );
      const subId = subRes.lastInsertId;
      for (const req of p2Reqs) {
        await db.execute(
          `INSERT INTO lpj_submission_items (lpj_submission_id, lpj_period_requirement_id, status, reviewer_notes, current_version_number)
           VALUES (?, ?, ?, ?, ?)`,
          [subId, Number(req.id), 'approved', 'Dokumen sesuai ketentuan.', 1]
        );
      }
    }

    const p1Reqs = await db.queryAll<{ id: number }>(
      'SELECT id FROM lpj_period_requirements WHERE lpj_period_id = ? ORDER BY sort_order ASC',
      [p1Id]
    );
    if (activePartners[1] && p1Reqs.length >= 3) {
      const subRes = await db.execute(
        `INSERT INTO lpj_submissions (lpj_period_id, media_partner_id, status, submitted_at, reviewed_at, notes)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          p1Id,
          Number(activePartners[1].id),
          'revision_required',
          toSqlDateTime('2026-12-01T09:10:00Z'),
          toSqlDateTime('2026-12-01T11:20:00Z'),
          'Mohon melengkapi tanda tangan basah/elektronik pada Surat Pengantar Resmi.',
        ]
      );
      const subId = subRes.lastInsertId;
      await db.execute(
        `INSERT INTO lpj_submission_items (lpj_submission_id, lpj_period_requirement_id, status, reviewer_notes, current_version_number)
         VALUES (?, ?, ?, ?, ?)`,
        [subId, Number(p1Reqs[0].id), 'revision_required', 'Tanda tangan pimpinan redaksi belum tercantum.', 1]
      );
      await db.execute(
        `INSERT INTO lpj_submission_items (lpj_submission_id, lpj_period_requirement_id, status, reviewer_notes, current_version_number)
         VALUES (?, ?, ?, ?, ?)`,
        [subId, Number(p1Reqs[1].id), 'approved', 'Rekap tautan berita sesuai.', 1]
      );
      await db.execute(
        `INSERT INTO lpj_submission_items (lpj_submission_id, lpj_period_requirement_id, status, reviewer_notes, current_version_number)
         VALUES (?, ?, ?, ?, ?)`,
        [subId, Number(p1Reqs[2].id), 'approved', 'Dokumentasi tayang lengkap.', 1]
      );
      if (p1Reqs[3]) {
        await db.execute(
          `INSERT INTO lpj_submission_items (lpj_submission_id, lpj_period_requirement_id, status, reviewer_notes, current_version_number)
           VALUES (?, ?, ?, ?, ?)`,
          [subId, Number(p1Reqs[3].id), 'pending', null, 0]
        );
      }
    }
  }
}

export async function writeActivityLog(params: {
  userId?: number | null;
  actorEmail?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  summary: string;
  metadata?: Record<string, unknown> | null;
  ipAddress?: string | null;
}): Promise<void> {
  const safeMeta = sanitizeAuditMetadata(params.metadata);
  await db.execute(
    `INSERT INTO activity_logs (user_id, actor_email, actor_role, action, entity_type, entity_id, summary, metadata_json, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      params.userId ?? null,
      params.actorEmail ?? null,
      params.actorRole ?? null,
      params.action,
      params.entityType,
      params.entityId !== undefined && params.entityId !== null ? String(params.entityId) : null,
      params.summary,
      safeMeta ? JSON.stringify(safeMeta) : null,
      params.ipAddress ?? null,
    ]
  );
}

export async function createNotification(params: {
  userId: number;
  title: string;
  message: string;
  category?: string;
  linkUrl?: string | null;
}): Promise<void> {
  await db.execute(
    `INSERT INTO notifications (user_id, title, message, category, link_url)
     VALUES (?, ?, ?, ?, ?)`,
    [
      params.userId,
      params.title,
      params.message,
      params.category || 'info',
      params.linkUrl ?? null,
    ]
  );
}

export async function checkBusinessDatabaseHealth(): Promise<boolean> {
  return db.ping();
}

export async function getBusinessDatabaseStats(): Promise<{
  driver: DbDriver;
  tables: Record<string, number>;
  migrations: Array<{ version: string; description: string; applied_at: string }>;
}> {
  const tableNames = [
    'roles',
    'users',
    'categories',
    'media_partners',
    'lpj_types',
    'lpj_periods',
    'lpj_submissions',
    'lpj_files',
    'activity_logs',
    'notifications',
  ] as const;

  const tables: Record<string, number> = {};
  for (const name of tableNames) {
    const row = await db.queryOne<{ c: number }>(`SELECT COUNT(*) AS c FROM ${name}`);
    tables[name] = Number(row?.c ?? 0);
  }

  const migrations = await db.queryAll<{ version: string; description: string; applied_at: string }>(
    'SELECT version, description, applied_at FROM schema_migrations ORDER BY version ASC'
  );

  return { driver: db.driver, tables, migrations };
}

export async function closeBusinessDatabase(): Promise<void> {
  await db.close();
}
