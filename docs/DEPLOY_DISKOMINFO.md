# Panduan Deploy Server Diskominfosantik Kota Palu (Docker + MySQL 8.4)

Panduan ini disusun untuk tim infrastruktur Diskominfosantik Kota Palu agar **Portal Media Partner & LPJ Kota Palu** dapat langsung dideploy dari repository GitHub menggunakan **Docker Compose** dengan **MySQL 8.4 LTS** sebagai database utama.

---

## 1. Prasyarat Server

- Server Linux (Ubuntu 22.04 / 24.04 LTS atau Debian 12)
- **Docker Engine** & **Docker Compose Plugin** (`docker compose version`)
- **Git** & **OpenSSL** (untuk membuat secret dan password kuat)
- Reverse proxy **Nginx** (bisa memakai Nginx yang sudah ada di server Diskominfo atau profile `--profile proxy` bawaan)

---

## 2. Clone Repository & Konfigurasi `.env`

```bash
git clone <URL_REPO_GITHUB_ANDA> portal-media-palu
cd portal-media-palu
cp .env.example .env
```

Buat secret autentikasi dan password database acak yang kuat:

```bash
openssl rand -hex 32     # untuk BETTER_AUTH_SECRET
openssl rand -hex 20     # untuk BUSINESS_DB_PASSWORD
openssl rand -hex 20     # untuk MYSQL_ROOT_PASSWORD
```

Edit file `.env` dan sesuaikan nilai utama berikut:

```env
APP_URL="https://mediapartner.palukota.go.id"
BETTER_AUTH_URL="https://mediapartner.palukota.go.id"
BETTER_AUTH_SECRET="<HASIL_OPENSSL_RAND_HEX_32>"
ALLOWED_ORIGINS="https://mediapartner.palukota.go.id"

DB_DRIVER="mysql"
BUSINESS_DB_HOST="mysql"
BUSINESS_DB_PORT=3306
BUSINESS_DB_NAME="palu_media_portal"
BUSINESS_DB_USER="palu_portal"
BUSINESS_DB_PASSWORD="<PASSWORD_DB_KUAT>"
AUTH_DB_NAME="palu_media_auth"
MYSQL_ROOT_PASSWORD="<PASSWORD_ROOT_MYSQL_KUAT>"
```

> **Catatan:** Jika Anda ingin menyambungkan ke **server MySQL eksternal milik Diskominfo** (bukan kontainer MySQL di Compose), cukup isi `BUSINESS_DB_HOST` & `AUTH_DB_HOST` dengan IP/hostname server MySQL tersebut, pastikan kedua database (`palu_media_portal` dan `palu_media_auth`) sudah dibuat, lalu jalankan layanan `app` saja (`docker compose up -d --no-deps --build app`).

---

## 3. Jalankan Kontainer Produksi (App + MySQL 8.4)

Pastikan skrip inisialisasi MySQL memiliki izin eksekusi:

```bash
chmod +x database/mysql/00_init_databases.sh scripts/backup-db.sh scripts/restore-db.sh
docker compose up -d --build
```

Docker Compose akan secara otomatis:
1. Menyalakan **MySQL 8.4 LTS** dan membuat kedua database (`palu_media_portal` & `palu_media_auth`) beserta skema 18 tabel + data awal.
2. Menunggu MySQL berstatus `healthy`, lalu menyalakan kontainer aplikasi Node.js 22.
3. Menjalankan migrasi Better Auth otomatis ke `palu_media_auth`.

Verifikasi status layanan dan koneksi MySQL:

```bash
docker compose ps
curl -s http://127.0.0.1:3000/api/health
docker compose exec app node dist-server/dbCli.mjs status
```

Respons sehat akan menampilkan `"status": "ok"` serta `"driver": "mysql"`, `"auth": "connected"`, `"business": "connected"`.

### Konfigurasi Nginx & HTTPS

- **Opsi A — Nginx bawaan Docker**:
  ```bash
  docker compose --profile proxy up -d --build
  ```
- **Opsi B — Nginx di host server Diskominfo**:
  Salin `deploy/nginx/portal-media-palu.conf` ke `/etc/nginx/sites-available/portal-media-palu.conf`, ubah `server app:3000;` menjadi `server 127.0.0.1:3000;`, aktifkan konfigurasi, lalu pasang sertifikat SSL (`certbot --nginx -d mediapartner.palukota.go.id`).

---

## 4. Aktivasi Akun Super Admin Pertama

1. Buka `https://mediapartner.palukota.go.id/login`.
2. Jika `INITIAL_ADMIN_PASSWORD` tidak diisi di `.env`, halaman login menampilkan form **Aktivasi Awal Satu Kali** untuk menetapkan akun **Super Admin** pertama.
3. Setelah selesai, form aktivasi otomatis terkunci permanen dan seluruh akun Admin PIKP, Operator, maupun Media Partner dikelola melalui menu **Manajemen Pengguna**.

---

## 5. Backup & Restore Harian MySQL (Cron Job)

Jalankan backup konsisten (`mysqldump --single-transaction`) untuk kedua database MySQL beserta arsip dokumen privat LPJ:

```bash
./scripts/backup-db.sh
```

Jadwalkan backup otomatis setiap hari pukul 02.00 WITA melalui `crontab -e`:

```cron
0 2 * * * /path/ke/portal-media-palu/scripts/backup-db.sh >> /var/log/portal-media-palu-backup.log 2>&1
```

Untuk memulihkan database MySQL dari hasil backup:

```bash
./scripts/restore-db.sh ./backups/mysql_YYYYMMDD_HHMMSSZ
```

---

## 6. Pembaruan Aplikasi dari GitHub (Update Workflow)

Data MySQL (`portal_media_palu_mysql_data`) dan dokumen LPJ (`portal_media_palu_lpj_storage`) tersimpan pada Docker Named Volume permanen sehingga aman saat pembaruan:

```bash
git pull origin main
./scripts/backup-db.sh
docker compose up -d --build app
docker compose exec app node dist-server/dbCli.mjs status
```
