# Arsitektur & Operasional Database — Portal Media Partner Kota Palu (MySQL 8.4)

Backend portal menggunakan **MySQL 8.4 LTS** (via `mysql2/promise` connection pool) sebagai database utama produksi, dengan pemisahan bersih menjadi dua database terisolasi pada server MySQL yang sama:

1. **`palu_media_auth`** — Khusus tabel autentikasi Better Auth (`user`, `session`, `account`, `verification`, `jwks`). Migrasi dijalankan otomatis saat aplikasi menyala melalui `ensureAuthMigrations()`.
2. **`palu_media_portal`** — Khusus 18 tabel bisnis portal (RBAC, Media Partner, kategori, periode LPJ, persyaratan, unggahan berversi, review, notifikasi, log audit) ditambah tabel `schema_migrations`.

## Skrip Inisialisasi MySQL (`database/mysql/`)

Saat kontainer MySQL dijalankan pertama kali melalui Docker Compose, seluruh berkas berikut dieksekusi berurutan secara otomatis:

- `00_init_databases.sh` — Membuat kedua database (`palu_media_portal` & `palu_media_auth`) ber-charset `utf8mb4_unicode_ci` dan memberikan hak akses kepada user aplikasi.
- `01_schema.sql` — Membuat seluruh 18 tabel relasional bisnis, foreign key, dan indeks produksi.
- `02_seed.sql` — Mengisi data master awal secara idempoten (`roles`, `settings`, `categories`, `lpj_types`, `media_partners`).

Aplikasi juga menjalankan pengecekan `CREATE TABLE IF NOT EXISTS` dan seeding idempoten otomatis saat startup, sehingga aman digunakan baik dengan kontainer MySQL bawaan maupun server MySQL eksternal milik Diskominfo.

## Perintah Operasional CLI

```bash
# Cek koneksi MySQL, driver aktif, jumlah baris tabel, dan riwayat migrasi
docker compose exec app node dist-server/dbCli.mjs status

# Jalankan inisialisasi/migrasi manual
docker compose exec app node dist-server/dbCli.mjs init

# Backup penuh MySQL (Auth + Bisnis via mysqldump --single-transaction) & arsip LPJ
./scripts/backup-db.sh

# Restore penuh MySQL dari folder hasil backup
./scripts/restore-db.sh ./backups/mysql_YYYYMMDD_HHMMSSZ
```

> **Catatan Lingkungan Pengembangan:** Saat dijalankan secara lokal di luar Docker tanpa server MySQL aktif (`NODE_ENV=development` tanpa `BUSINESS_DB_PASSWORD`), aplikasi secara otomatis menyediakan fallback SQLite lokal untuk preview. Pada mode produksi (`NODE_ENV=production` / `DB_DRIVER=mysql`), backend selalu menggunakan MySQL dan akan menolak berjalan jika kredensial MySQL belum lengkap.
