#!/usr/bin/env bash
# ==============================================================================
# Inisialisasi Otomatis Dua Database MySQL Terisolasi (Auth & Bisnis)
# Dijalankan otomatis oleh entrypoint resmi MySQL 8.4 saat volume pertama kali dibuat.
# ==============================================================================
set -euo pipefail

AUTH_DB="${AUTH_DB_NAME:-palu_media_auth}"
BIZ_DB="${BUSINESS_DB_NAME:-palu_media_portal}"
APP_USER="${MYSQL_USER:-palu_portal}"

# Validasi nama database & user agar hanya karakter aman (alphanumeric & underscore)
validate_ident() {
  if [[ ! "$1" =~ ^[a-zA-Z0-9_]+$ ]]; then
    echo "[init-db] Nama identifier tidak valid: $1" >&2
    exit 1
  fi
}

validate_ident "$AUTH_DB"
validate_ident "$BIZ_DB"
validate_ident "$APP_USER"

mysql -u root -p"${MYSQL_ROOT_PASSWORD}" <<-EOSQL
  CREATE DATABASE IF NOT EXISTS \`${BIZ_DB}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  CREATE DATABASE IF NOT EXISTS \`${AUTH_DB}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  GRANT ALL PRIVILEGES ON \`${BIZ_DB}\`.* TO '${APP_USER}'@'%';
  GRANT ALL PRIVILEGES ON \`${AUTH_DB}\`.* TO '${APP_USER}'@'%';
  FLUSH PRIVILEGES;
EOSQL

echo "[init-db] Database '${BIZ_DB}' dan '${AUTH_DB}' siap dengan hak akses untuk '${APP_USER}'."
