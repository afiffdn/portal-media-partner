import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getMysqlConfigFromEnv,
  normalizeSqlForMysql,
  parseJsonArray,
  resolveDbDriver,
  toSqlDate,
  toSqlDateTime,
} from './dbAdapter';

test('resolveDbDriver defaults to mysql in production and respects explicit DB_DRIVER', () => {
  assert.equal(resolveDbDriver({ NODE_ENV: 'production' }), 'mysql');
  assert.equal(resolveDbDriver({ NODE_ENV: 'development', DB_DRIVER: 'mysql' }), 'mysql');
  assert.equal(resolveDbDriver({ NODE_ENV: 'production', DB_DRIVER: 'sqlite' }), 'sqlite');
  assert.equal(resolveDbDriver({ NODE_ENV: 'development', BUSINESS_DB_PASSWORD: 'secret' }), 'mysql');
  assert.equal(resolveDbDriver({ NODE_ENV: 'development' }), 'sqlite');
});

test('getMysqlConfigFromEnv enforces required credentials and inherits auth defaults cleanly', () => {
  assert.throws(() => getMysqlConfigFromEnv('business', {}), /Konfigurasi MySQL/);

  const cfg = getMysqlConfigFromEnv('auth', {
    BUSINESS_DB_HOST: 'mysql',
    BUSINESS_DB_PORT: '3306',
    BUSINESS_DB_USER: 'palu_portal',
    BUSINESS_DB_PASSWORD: 'strong-password',
    BUSINESS_DB_NAME: 'palu_media_portal',
  });
  assert.equal(cfg.host, 'mysql');
  assert.equal(cfg.port, 3306);
  assert.equal(cfg.user, 'palu_portal');
  assert.equal(cfg.database, 'palu_media_auth');
});

test('normalizeSqlForMysql rewrites SQLite-specific idioms safely', () => {
  assert.equal(
    normalizeSqlForMysql("INSERT OR IGNORE INTO roles (code) VALUES ('admin')"),
    "INSERT IGNORE INTO roles (code) VALUES ('admin')"
  );
  assert.equal(
    normalizeSqlForMysql("UPDATE users SET updated_at = datetime('now') WHERE id = ?"),
    'UPDATE users SET updated_at = CURRENT_TIMESTAMP WHERE id = ?'
  );
});

test('toSqlDateTime and toSqlDate format ISO timestamps for MySQL 8 strict mode', () => {
  assert.equal(toSqlDateTime('2026-12-01T00:00:00Z'), '2026-12-01 00:00:00');
  assert.equal(toSqlDateTime('2026-12-01 09:30:15'), '2026-12-01 09:30:15');
  assert.equal(toSqlDateTime('2026-12-01'), '2026-12-01 00:00:00');
  assert.equal(toSqlDateTime(null), null);
  assert.equal(toSqlDate('2026-12-31T15:59:59Z'), '2026-12-31');
});

test('parseJsonArray handles both MySQL parsed arrays and SQLite JSON strings', () => {
  assert.deepEqual(parseJsonArray(['users.manage', 'settings.manage']), [
    'users.manage',
    'settings.manage',
  ]);
  assert.deepEqual(parseJsonArray('["media_lpj.upload"]'), ['media_lpj.upload']);
  assert.deepEqual(parseJsonArray('invalid-json'), []);
  assert.deepEqual(parseJsonArray(null), []);
});
