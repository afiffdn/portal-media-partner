# Rancangan Database & ERD — Portal Media Partner Kota Palu

Dokumen ini mendefinisikan model data relasional lengkap untuk **Portal Media Partner Kota Palu** yang kompatibel dengan **MySQL 8.0+ (Laravel Migrations)** dan dijalankan secara identik pada **SQLite (`data/portal_business.sqlite`)** di lingkungan runtime AI Studio, terpisah penuh dari database autentikasi **Better Auth (`data/auth.sqlite`)**.

---

## 1. Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    roles ||--o{ users : "memiliki"
    users ||--o{ media_partner_users : "terhubung"
    media_partners ||--o{ media_partner_users : "memiliki_akun"
    categories ||--o{ category_media_partner : "mengelompokkan"
    media_partners ||--o{ category_media_partner : "termasuk"
    users ||--o{ activity_logs : "melakukan"
    users ||--o{ notifications : "menerima"

    lpj_periods ||--o{ lpj_period_media : "snapshot_target"
    media_partners ||--o{ lpj_period_media : "menjadi_target"
    lpj_types ||--o{ lpj_period_requirements : "master_referensi"
    lpj_periods ||--o{ lpj_period_requirements : "snapshot_persyaratan"

    lpj_periods ||--o{ lpj_submissions : "menerima"
    media_partners ||--o{ lpj_submissions : "mengirim"
    lpj_submissions ||--o{ lpj_submission_items : "berisi"
    lpj_period_requirements ||--o{ lpj_submission_items : "memenuhi"
    lpj_submission_items ||--o{ lpj_submission_item_versions : "riwayat_versi"
    lpj_submission_item_versions ||--o{ lpj_files : "melampirkan"
    lpj_submissions ||--o{ lpj_reviews : "riwayat_verifikasi"
```

---

## 2. Daftar 18 Tabel Bisnis + Pemisahan Tabel Better Auth

### A. Database Autentikasi (Dikelola Resmi oleh Better Auth)
Disimpan di skema/database terpisah (`palu_media_auth` / `data/auth.sqlite`):
- `user` (identitas autentikasi dasar: `id`, `name`, `email`, `emailVerified`, `createdAt`, `updatedAt`)
- `session` (`id`, `token`, `userId`, `expiresAt`, `ipAddress`, `userAgent`)
- `account` (`id`, `accountId`, `providerId`, `userId`, `password` [scrypt hash])
- `verification` (token reset / verifikasi aman)
- `jwks` (pasangan kunci publik/privat untuk verifikasi JWT eksternal & rotasi kunci)

### B. Database Operasional Bisnis (`palu_media_portal` / `data/portal_business.sqlite`)

1. **`roles`**: `id`, `code` (UNIQUE: `super_admin`, `admin`, `operator`, `media_partner`), `name`, `description`, `permissions_json`, `created_at`, `updated_at`.
2. **`users`**: `id`, `auth_user_id` (UNIQUE — referensi ke `better_auth.user.id`), `role_id` (FK -> `roles.id`), `name`, `email` (UNIQUE), `phone`, `is_active` (TINYINT), `last_login_at`, `created_at`, `updated_at`. *(Tanpa kolom password).*
3. **`categories`**: `id`, `name` (UNIQUE), `slug` (UNIQUE), `description`, `is_active`, `created_at`, `updated_at`.
4. **`media_partners`**: `id`, `name`, `slug` (UNIQUE), `logo_monogram`, `logo_url`, `description`, `website_url`, `email`, `phone`, `address`, `is_active` (TINYINT, default `1`), `created_by` (FK -> `users.id`), `updated_by` (FK -> `users.id`), `deleted_at` (soft delete), `created_at`, `updated_at`.
5. **`category_media_partner`**: `category_id` (FK), `media_partner_id` (FK), PRIMARY KEY (`category_id`, `media_partner_id`).
6. **`media_partner_users`**: `id`, `media_partner_id` (FK), `user_id` (FK), `position_title`, `is_primary_contact`, `created_at`, UNIQUE (`media_partner_id`, `user_id`).
7. **`activity_logs`**: `id`, `user_id` (FK nullable), `actor_email`, `actor_role`, `action`, `entity_type`, `entity_id`, `summary`, `metadata_json` *(dilarang memuat password/token/secret)*, `ip_address`, `created_at`.
8. **`settings`**: `id`, `key` (UNIQUE), `value`, `group_name`, `description`, `updated_by` (FK), `updated_at`.
9. **`lpj_periods`**: `id`, `name`, `description`, `period_type` (`bulanan`, `kegiatan`, `kontrak`, `khusus`), `report_start_date`, `report_end_date`, `submission_start_at`, `submission_deadline_at`, `status` (`draft`, `scheduled`, `open`, `closed`), `target_mode` (`all_active`, `selected`), `created_by` (FK), `created_at`, `updated_at`.
10. **`lpj_period_media`**: `id`, `lpj_period_id` (FK), `media_partner_id` (FK), `added_manually` (TINYINT), `late_permission_granted` (TINYINT), `late_permission_reason`, `late_permission_granted_by` (FK nullable), `late_permission_granted_at`, `extended_deadline_at`, `created_at`, UNIQUE (`lpj_period_id`, `media_partner_id`).
    - *Aturan Snapshot Target*: Saat periode dibuat dengan mode `all_active`, daftar Media Partner aktif saat itu disalin ke `lpj_period_media`. Media baru yang didaftarkan kemudian tidak otomatis masuk kecuali ditambahkan manual oleh Admin.
11. **`lpj_types`**: `id`, `name` (UNIQUE), `description`, `default_is_required`, `default_allowed_extensions`, `default_max_size_mb`, `is_active`, `created_at`, `updated_at`.
12. **`lpj_period_requirements`**: `id`, `lpj_period_id` (FK), `lpj_type_id` (FK nullable), `name` *(snapshot)*, `description` *(snapshot)*, `is_required` (TINYINT), `allowed_extensions`, `max_size_mb`, `is_active`, `sort_order`, `created_at`, `updated_at`.
    - *Aturan Snapshot Persyaratan*: Perubahan pada master `lpj_types` tidak mengubah persyaratan pada periode yang sudah dibuat.
13. **`lpj_submissions`**: `id`, `lpj_period_id` (FK), `media_partner_id` (FK), `status` (`draft`, `submitted`, `under_review`, `revision_required`, `approved`, `rejected`), `submitted_at`, `submitted_by` (FK nullable), `reviewed_at`, `reviewed_by` (FK nullable), `notes`, `created_at`, `updated_at`, UNIQUE (`lpj_period_id`, `media_partner_id`).
14. **`lpj_submission_items`**: `id`, `lpj_submission_id` (FK), `lpj_period_requirement_id` (FK), `status` (`pending`, `uploaded`, `approved`, `revision_required`, `rejected`), `reviewer_notes`, `current_version_number`, `updated_at`, UNIQUE (`lpj_submission_id`, `lpj_period_requirement_id`).
15. **`lpj_submission_item_versions`**: `id`, `lpj_submission_item_id` (FK), `version_number` (INT), `uploaded_by` (FK), `upload_notes`, `created_at`, UNIQUE (`lpj_submission_item_id`, `version_number`).
16. **`lpj_files`**: `id`, `lpj_submission_item_version_id` (FK), `original_filename`, `stored_filename` (UUID acak), `storage_path` (relatif di private storage), `mime_type`, `file_extension`, `file_size_bytes`, `sha256_hash`, `uploaded_by` (FK), `created_at`.
17. **`lpj_reviews`**: `id`, `lpj_submission_id` (FK), `lpj_submission_item_id` (FK nullable), `reviewer_id` (FK), `decision` (`under_review`, `revision_required`, `approved`, `rejected`, `reopened`), `notes`, `created_at`.
18. **`notifications`**: `id`, `user_id` (FK), `title`, `message`, `category`, `link_url`, `is_read` (TINYINT), `created_at`.

---

## 3. Indeks & Constraint Kritis (MySQL / Laravel Migration Plan)

Urutan migrasi Laravel yang terkontrol dan dapat diulang:
1. `0001_create_roles_and_users_tables.php`
2. `0002_create_categories_and_media_partners_tables.php`
3. `0003_create_activity_logs_settings_notifications_tables.php`
4. `0004_create_lpj_periods_types_requirements_tables.php`
5. `0005_create_lpj_submissions_items_versions_files_reviews_tables.php`

Constraint Integritas Kunci:
- `UNIQUE (lpj_period_id, media_partner_id)` pada `lpj_submissions` & `lpj_period_media`
- `UNIQUE (lpj_submission_id, lpj_period_requirement_id)` pada `lpj_submission_items`
- `UNIQUE (lpj_submission_item_id, version_number)` pada `lpj_submission_item_versions`
- `INDEX (is_active, deleted_at)` pada `media_partners` untuk performa direktori publik
- `INDEX (created_at, action)` pada `activity_logs` untuk audit historis
- Penutupan periode (`status = 'closed'`) **tidak pernah menghapus** baris `lpj_submissions`, `lpj_files`, maupun `lpj_reviews`.
