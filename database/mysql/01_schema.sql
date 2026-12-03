-- =============================================================================
-- PORTAL MEDIA PARTNER KOTA PALU — Diskominfosantik Bidang PIKP
-- Skema Database Produksi MySQL 8.0+ (InnoDB, utf8mb4_unicode_ci)
-- Sinkron 1:1 dengan 18 tabel bisnis pada server/db.ts + tabel schema_migrations
-- =============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS `roles` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(64) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `description` TEXT NOT NULL,
  `permissions_json` JSON NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_roles_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `users` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `auth_user_id` VARCHAR(128) NOT NULL,
  `role_id` BIGINT UNSIGNED NOT NULL,
  `name` VARCHAR(160) NOT NULL,
  `email` VARCHAR(191) NOT NULL,
  `phone` VARCHAR(40) NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `last_login_at` TIMESTAMP NULL DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_auth_user_id` (`auth_user_id`),
  UNIQUE KEY `uq_users_email` (`email`),
  KEY `idx_users_role` (`role_id`, `is_active`),
  CONSTRAINT `fk_users_role` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `categories` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(120) NOT NULL,
  `slug` VARCHAR(140) NOT NULL,
  `description` TEXT NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_categories_name` (`name`),
  UNIQUE KEY `uq_categories_slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `media_partners` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(180) NOT NULL,
  `slug` VARCHAR(191) NOT NULL,
  `logo_monogram` VARCHAR(12) NOT NULL,
  `logo_url` VARCHAR(512) NULL,
  `description` TEXT NOT NULL,
  `website_url` VARCHAR(512) NOT NULL,
  `email` VARCHAR(191) NOT NULL,
  `phone` VARCHAR(60) NOT NULL,
  `address` TEXT NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_by` BIGINT UNSIGNED NULL,
  `updated_by` BIGINT UNSIGNED NULL,
  `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_media_partners_slug` (`slug`),
  KEY `idx_media_partners_active` (`is_active`, `deleted_at`),
  CONSTRAINT `fk_media_partners_created_by` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_media_partners_updated_by` FOREIGN KEY (`updated_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `category_media_partner` (
  `category_id` BIGINT UNSIGNED NOT NULL,
  `media_partner_id` BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (`category_id`, `media_partner_id`),
  KEY `idx_cmp_media_partner` (`media_partner_id`),
  CONSTRAINT `fk_cmp_category` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_cmp_media_partner` FOREIGN KEY (`media_partner_id`) REFERENCES `media_partners` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `media_partner_users` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `media_partner_id` BIGINT UNSIGNED NOT NULL,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `position_title` VARCHAR(120) NULL,
  `is_primary_contact` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_media_partner_user` (`media_partner_id`, `user_id`),
  KEY `idx_media_partner_users_user` (`user_id`),
  CONSTRAINT `fk_mpu_media_partner` FOREIGN KEY (`media_partner_id`) REFERENCES `media_partners` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_mpu_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `activity_logs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NULL,
  `actor_email` VARCHAR(191) NULL,
  `actor_role` VARCHAR(64) NULL,
  `action` VARCHAR(120) NOT NULL,
  `entity_type` VARCHAR(80) NOT NULL,
  `entity_id` VARCHAR(128) NULL,
  `summary` TEXT NOT NULL,
  `metadata_json` JSON NULL,
  `ip_address` VARCHAR(64) NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_activity_logs_created` (`created_at`),
  KEY `idx_activity_logs_entity` (`entity_type`, `entity_id`),
  CONSTRAINT `fk_activity_logs_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `settings` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `key` VARCHAR(120) NOT NULL,
  `value` TEXT NOT NULL,
  `group_name` VARCHAR(64) NOT NULL DEFAULT 'general',
  `description` TEXT NOT NULL,
  `updated_by` BIGINT UNSIGNED NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_settings_key` (`key`),
  CONSTRAINT `fk_settings_updated_by` FOREIGN KEY (`updated_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `lpj_periods` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(200) NOT NULL,
  `description` TEXT NOT NULL,
  `period_type` ENUM('bulanan', 'kegiatan', 'kontrak', 'khusus') NOT NULL,
  `report_start_date` DATE NOT NULL,
  `report_end_date` DATE NOT NULL,
  `submission_start_at` DATETIME NOT NULL,
  `submission_deadline_at` DATETIME NOT NULL,
  `status` ENUM('draft', 'scheduled', 'open', 'closed') NOT NULL DEFAULT 'draft',
  `target_mode` ENUM('all_active', 'selected') NOT NULL DEFAULT 'all_active',
  `created_by` BIGINT UNSIGNED NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_lpj_periods_status` (`status`, `submission_deadline_at`),
  CONSTRAINT `fk_lpj_periods_created_by` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `lpj_period_media` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `lpj_period_id` BIGINT UNSIGNED NOT NULL,
  `media_partner_id` BIGINT UNSIGNED NOT NULL,
  `added_manually` TINYINT(1) NOT NULL DEFAULT 0,
  `late_permission_granted` TINYINT(1) NOT NULL DEFAULT 0,
  `late_permission_reason` TEXT NULL,
  `late_permission_granted_by` BIGINT UNSIGNED NULL,
  `late_permission_granted_at` DATETIME NULL,
  `extended_deadline_at` DATETIME NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_lpj_period_media` (`lpj_period_id`, `media_partner_id`),
  KEY `idx_lpj_period_media_partner` (`media_partner_id`, `lpj_period_id`),
  CONSTRAINT `fk_lpm_period` FOREIGN KEY (`lpj_period_id`) REFERENCES `lpj_periods` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_lpm_media_partner` FOREIGN KEY (`media_partner_id`) REFERENCES `media_partners` (`id`),
  CONSTRAINT `fk_lpm_granted_by` FOREIGN KEY (`late_permission_granted_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `lpj_types` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(180) NOT NULL,
  `description` TEXT NOT NULL,
  `default_is_required` TINYINT(1) NOT NULL DEFAULT 1,
  `default_allowed_extensions` VARCHAR(255) NOT NULL DEFAULT 'pdf,jpg,jpeg,png',
  `default_max_size_mb` INT UNSIGNED NOT NULL DEFAULT 10,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_lpj_types_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `lpj_period_requirements` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `lpj_period_id` BIGINT UNSIGNED NOT NULL,
  `lpj_type_id` BIGINT UNSIGNED NULL,
  `name` VARCHAR(180) NOT NULL,
  `description` TEXT NOT NULL,
  `is_required` TINYINT(1) NOT NULL DEFAULT 1,
  `allowed_extensions` VARCHAR(255) NOT NULL DEFAULT 'pdf,jpg,jpeg,png',
  `max_size_mb` INT UNSIGNED NOT NULL DEFAULT 10,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `sort_order` INT NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_lpj_period_req_period` (`lpj_period_id`, `sort_order`),
  CONSTRAINT `fk_lpr_period` FOREIGN KEY (`lpj_period_id`) REFERENCES `lpj_periods` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_lpr_type` FOREIGN KEY (`lpj_type_id`) REFERENCES `lpj_types` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `lpj_submissions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `lpj_period_id` BIGINT UNSIGNED NOT NULL,
  `media_partner_id` BIGINT UNSIGNED NOT NULL,
  `status` ENUM('draft', 'submitted', 'under_review', 'revision_required', 'approved', 'rejected') NOT NULL DEFAULT 'draft',
  `submitted_at` DATETIME NULL,
  `submitted_by` BIGINT UNSIGNED NULL,
  `reviewed_at` DATETIME NULL,
  `reviewed_by` BIGINT UNSIGNED NULL,
  `notes` TEXT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_lpj_submissions_period_media` (`lpj_period_id`, `media_partner_id`),
  KEY `idx_lpj_submissions_period_status` (`lpj_period_id`, `status`),
  KEY `idx_lpj_submissions_media` (`media_partner_id`),
  CONSTRAINT `fk_ls_period` FOREIGN KEY (`lpj_period_id`) REFERENCES `lpj_periods` (`id`),
  CONSTRAINT `fk_ls_media_partner` FOREIGN KEY (`media_partner_id`) REFERENCES `media_partners` (`id`),
  CONSTRAINT `fk_ls_submitted_by` FOREIGN KEY (`submitted_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_ls_reviewed_by` FOREIGN KEY (`reviewed_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `lpj_submission_items` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `lpj_submission_id` BIGINT UNSIGNED NOT NULL,
  `lpj_period_requirement_id` BIGINT UNSIGNED NOT NULL,
  `status` ENUM('pending', 'uploaded', 'approved', 'revision_required', 'rejected') NOT NULL DEFAULT 'pending',
  `reviewer_notes` TEXT NULL,
  `current_version_number` INT UNSIGNED NOT NULL DEFAULT 0,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_lsi_submission_req` (`lpj_submission_id`, `lpj_period_requirement_id`),
  KEY `idx_lpj_items_submission` (`lpj_submission_id`, `status`),
  CONSTRAINT `fk_lsi_submission` FOREIGN KEY (`lpj_submission_id`) REFERENCES `lpj_submissions` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_lsi_requirement` FOREIGN KEY (`lpj_period_requirement_id`) REFERENCES `lpj_period_requirements` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `lpj_submission_item_versions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `lpj_submission_item_id` BIGINT UNSIGNED NOT NULL,
  `version_number` INT UNSIGNED NOT NULL,
  `uploaded_by` BIGINT UNSIGNED NULL,
  `upload_notes` TEXT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_lsiv_item_version` (`lpj_submission_item_id`, `version_number`),
  KEY `idx_lpj_versions_item` (`lpj_submission_item_id`, `version_number`),
  CONSTRAINT `fk_lsiv_item` FOREIGN KEY (`lpj_submission_item_id`) REFERENCES `lpj_submission_items` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_lsiv_uploaded_by` FOREIGN KEY (`uploaded_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `lpj_files` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `lpj_submission_item_version_id` BIGINT UNSIGNED NOT NULL,
  `original_filename` VARCHAR(255) NOT NULL,
  `stored_filename` VARCHAR(255) NOT NULL,
  `storage_path` VARCHAR(512) NOT NULL,
  `mime_type` VARCHAR(160) NOT NULL,
  `file_extension` VARCHAR(24) NOT NULL,
  `file_size_bytes` BIGINT UNSIGNED NOT NULL,
  `sha256_hash` CHAR(64) NOT NULL,
  `uploaded_by` BIGINT UNSIGNED NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_lpj_files_stored_filename` (`stored_filename`),
  KEY `idx_lpj_files_version` (`lpj_submission_item_version_id`),
  CONSTRAINT `fk_lf_version` FOREIGN KEY (`lpj_submission_item_version_id`) REFERENCES `lpj_submission_item_versions` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_lf_uploaded_by` FOREIGN KEY (`uploaded_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `lpj_reviews` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `lpj_submission_id` BIGINT UNSIGNED NOT NULL,
  `lpj_submission_item_id` BIGINT UNSIGNED NULL,
  `reviewer_id` BIGINT UNSIGNED NULL,
  `decision` ENUM('under_review', 'revision_required', 'approved', 'rejected', 'reopened') NOT NULL,
  `notes` TEXT NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_lpj_reviews_submission` (`lpj_submission_id`, `created_at`),
  CONSTRAINT `fk_lr_submission` FOREIGN KEY (`lpj_submission_id`) REFERENCES `lpj_submissions` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_lr_item` FOREIGN KEY (`lpj_submission_item_id`) REFERENCES `lpj_submission_items` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_lr_reviewer` FOREIGN KEY (`reviewer_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `notifications` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `message` TEXT NOT NULL,
  `category` VARCHAR(64) NOT NULL DEFAULT 'info',
  `link_url` VARCHAR(512) NULL,
  `is_read` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_notifications_user_read` (`user_id`, `is_read`, `created_at`),
  CONSTRAINT `fk_notifications_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `schema_migrations` (
  `version` VARCHAR(100) NOT NULL,
  `description` VARCHAR(255) NOT NULL,
  `applied_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`version`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
