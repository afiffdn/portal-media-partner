#!/usr/bin/env bash
# ==============================================================================
# Restore Database MySQL 8.4 (Auth & Bisnis) — Portal Media Partner Kota Palu
# Pemakaian: ./scripts/restore-db.sh ./backups/mysql_YYYYMMDD_HHMMSSZ
# ==============================================================================
set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "Pemakaian: $0 <path_folder_backup_mysql>"
  echo "Contoh   : $0 ./backups/mysql_20261203_020000Z"
  exit 1
fi

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [[ -f "$PROJECT_DIR/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "$PROJECT_DIR/.env"
  set +a
fi

SNAPSHOT_DIR="$(cd "$1" && pwd)"
AUTH_DB="${AUTH_DB_NAME:-palu_media_auth}"
BIZ_DB="${BUSINESS_DB_NAME:-palu_media_portal}"

if [[ ! -f "$SNAPSHOT_DIR/auth.sql.gz" || ! -f "$SNAPSHOT_DIR/portal_business.sql.gz" ]]; then
  echo "[restore] Error: auth.sql.gz atau portal_business.sql.gz tidak ditemukan di $SNAPSHOT_DIR"
  exit 1
fi

echo "[restore] Menghentikan sementara kontainer aplikasi..."
docker compose -f "$PROJECT_DIR/docker-compose.yml" stop app

echo "[restore] Memulihkan database Auth ('${AUTH_DB}')..."
gunzip -c "$SNAPSHOT_DIR/auth.sql.gz" | docker compose -f "$PROJECT_DIR/docker-compose.yml" exec -T mysql \
  sh -c 'exec mysql -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "'"$AUTH_DB"'"'

echo "[restore] Memulihkan database Bisnis ('${BIZ_DB}')..."
gunzip -c "$SNAPSHOT_DIR/portal_business.sql.gz" | docker compose -f "$PROJECT_DIR/docker-compose.yml" exec -T mysql \
  sh -c 'exec mysql -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "'"$BIZ_DB"'"'

echo "[restore] Menyalakan kembali kontainer aplikasi..."
docker compose -f "$PROJECT_DIR/docker-compose.yml" start app

echo "[restore] Memverifikasi koneksi dan status database..."
sleep 4
docker compose -f "$PROJECT_DIR/docker-compose.yml" exec -T app \
  node dist-server/dbCli.mjs status

echo "[restore] Restore MySQL berhasil diselesaikan."
