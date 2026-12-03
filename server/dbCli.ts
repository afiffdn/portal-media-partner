import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import {
  checkAuthDatabaseHealth,
  closeAuthDatabase,
  ensureAuthMigrations,
  getAuthDatabaseStats,
  getSqliteAuthClient,
} from './auth';
import {
  ACTIVE_DB_DRIVER,
  AUTH_DB_PATH,
  BUSINESS_DB_PATH,
  checkBusinessDatabaseHealth,
  closeBusinessDatabase,
  getBusinessDatabaseStats,
  getSqliteBusinessClient,
  initializeBusinessDatabase,
  LPJ_STORAGE_ROOT,
} from './db';

function formatTimestamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}_${pad(
    now.getUTCHours()
  )}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;
}

async function runInit(): Promise<void> {
  await ensureAuthMigrations();
  await initializeBusinessDatabase();
  const businessStats = await getBusinessDatabaseStats();
  const authStats = await getAuthDatabaseStats();

  console.log(`[db:init] Inisialisasi & migrasi database (${ACTIVE_DB_DRIVER}) selesai.`);
  console.log(`  Auth DB     : ${authStats.usersCount} pengguna, ${authStats.jwksCount} kunci JWKS`);
  console.log(`  Business DB : ${businessStats.migrations.length} migrasi tercatat`);
  console.log(`  LPJ Storage : ${LPJ_STORAGE_ROOT}`);
}

async function runStatus(): Promise<void> {
  await ensureAuthMigrations();
  await initializeBusinessDatabase();

  const [authHealthy, businessHealthy, authStats, businessStats] = await Promise.all([
    checkAuthDatabaseHealth(),
    checkBusinessDatabaseHealth(),
    getAuthDatabaseStats(),
    getBusinessDatabaseStats(),
  ]);

  console.log('=== Status Database Portal Media Partner Kota Palu ===');
  console.log(`Driver Aktif  : ${ACTIVE_DB_DRIVER.toUpperCase()}`);
  console.log(
    `Auth DB       : ${authHealthy ? 'OK' : 'ERROR'} | users=${authStats.usersCount} | jwks=${authStats.jwksCount}`
  );
  console.log(`Business DB   : ${businessHealthy ? 'OK' : 'ERROR'}`);

  if (ACTIVE_DB_DRIVER === 'sqlite') {
    const authSqlite = getSqliteAuthClient()?.sqlite;
    const bizSqlite = getSqliteBusinessClient()?.sqlite;
    const authIntegrity = (
      authSqlite?.prepare('PRAGMA integrity_check;').get() as { integrity_check: string } | undefined
    )?.integrity_check;
    const bizIntegrity = (
      bizSqlite?.prepare('PRAGMA integrity_check;').get() as { integrity_check: string } | undefined
    )?.integrity_check;
    console.log(`SQLite Paths  : ${AUTH_DB_PATH} (${authIntegrity}) | ${BUSINESS_DB_PATH} (${bizIntegrity})`);
  }

  console.log('Ringkasan Tabel Bisnis:');
  for (const [table, count] of Object.entries(businessStats.tables)) {
    console.log(`  - ${table.padEnd(18, ' ')}: ${count}`);
  }
  console.log('Riwayat Migrasi:');
  for (const m of businessStats.migrations) {
    console.log(`  - ${m.version} (${m.applied_at}) — ${m.description}`);
  }

  if (!authHealthy || !businessHealthy) {
    process.exitCode = 1;
  }
}

async function runBackup(targetDirArg?: string): Promise<void> {
  if (ACTIVE_DB_DRIVER === 'mysql') {
    console.log(
      '[db:backup] Mode MySQL aktif. Gunakan skrip `./scripts/backup-db.sh` di host Docker untuk menjalankan mysqldump --single-transaction terhadap database Auth & Bisnis serta arsip dokumen LPJ.'
    );
    return;
  }

  await ensureAuthMigrations();
  await initializeBusinessDatabase();

  const backupRoot = path.resolve(process.cwd(), targetDirArg || process.env.BACKUP_DIR || 'backups');
  const snapshotDir = path.join(backupRoot, `snapshot_${formatTimestamp()}`);
  fs.mkdirSync(snapshotDir, { recursive: true, mode: 0o750 });

  const authOut = path.join(snapshotDir, 'auth.sqlite');
  const businessOut = path.join(snapshotDir, 'portal_business.sqlite');

  getSqliteAuthClient()?.sqlite.prepare('VACUUM INTO ?').run(authOut);
  getSqliteBusinessClient()?.sqlite.prepare('VACUUM INTO ?').run(businessOut);

  fs.chmodSync(authOut, 0o600);
  fs.chmodSync(businessOut, 0o600);

  console.log(`[db:backup] Snapshot SQLite berhasil dibuat di: ${snapshotDir}`);
}

async function main(): Promise<void> {
  const command = process.argv[2] || 'status';
  try {
    if (command === 'init') {
      await runInit();
    } else if (command === 'status') {
      await runStatus();
    } else if (command === 'backup') {
      await runBackup(process.argv[3]);
    } else {
      console.error(`Perintah tidak dikenali: ${command}. Gunakan: init | status | backup [dir]`);
      process.exitCode = 1;
    }
  } finally {
    await Promise.allSettled([closeBusinessDatabase(), closeAuthDatabase()]);
  }
}

main().catch((err) => {
  console.error('[dbCli] Gagal menjalankan perintah database:', err instanceof Error ? err.message : err);
  process.exit(1);
});
