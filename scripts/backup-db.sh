#!/usr/bin/env bash
# ==============================================================================
# Backup Otomatis Database MySQL 8.4 (Auth & Bisnis) + Arsip Privat LPJ
# Cocok dijalankan manual maupun via cron harian di server Diskominfosantik.
# ==============================================================================
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [[ -f "$PROJECT_DIR/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "$PROJECT_DIR/.env"
  set +a
fi

BACKUP_DIR="${BACKUP_DIR:-$PROJECT_DIR/backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
TIMESTAMP="$(date -u +%Y%m%d_%H%M%SZ)"
SNAPSHOT_DIR="$BACKUP_DIR/mysql_${TIMESTAMP}"

AUTH_DB="${AUTH_DB_NAME:-palu_media_auth}"
BIZ_DB="${BUSINESS_DB_NAME:-palu_media_portal}"

mkdir -p "$SNAPSHOT_DIR"
chmod 750 "$SNAPSHOT_DIR"

echo "[backup] Menjalankan mysqldump konsisten (--single-transaction) untuk '${AUTH_DB}'..."
docker compose -f "$PROJECT_DIR/docker-compose.yml" exec -T mysql \
  sh -c 'exec mysqldump -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" --single-transaction --routines --triggers --quick --no-tablespaces "'"$AUTH_DB"'"' \
  | gzip -9 > "$SNAPSHOT_DIR/auth.sql.gz"
chmod 600 "$SNAPSHOT_DIR/auth.sql.gz"

echo "[backup] Menjalankan mysqldump konsisten (--single-transaction) untuk '${BIZ_DB}'..."
docker compose -f "$PROJECT_DIR/docker-compose.yml" exec -T mysql \
  sh -c 'exec mysqldump -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" --single-transaction --routines --triggers --quick --no-tablespaces "'"$BIZ_DB"'"' \
  | gzip -9 > "$SNAPSHOT_DIR/portal_business.sql.gz"
chmod 600 "$SNAPSHOT_DIR/portal_business.sql.gz"

echo "[backup] Mengarsipkan dokumen privat LPJ (volume portal_media_palu_lpj_storage)..."
docker compose -f "$PROJECT_DIR/docker-compose.yml" exec -T app \
  tar -czf - -C /app/storage/private lpj > "$SNAPSHOT_DIR/lpj_storage.tar.gz"
chmod 600 "$SNAPSHOT_DIR/lpj_storage.tar.gz"

echo "[backup] Membersihkan cadangan lebih lama dari ${RETENTION_DAYS} hari..."
find "$BACKUP_DIR" -maxdepth 1 -name "mysql_*" -type d -mtime +"$RETENTION_DAYS" -exec rm -rf {} +

echo "[backup] Selesai. Backup tersimpan di: $SNAPSHOT_DIR"
