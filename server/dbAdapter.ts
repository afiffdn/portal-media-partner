import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createPool as createMysqlPool, type Pool as MysqlPromisePool, type ResultSetHeader } from 'mysql2/promise';

export type DbDriver = 'mysql' | 'sqlite';

export interface DbRunResult {
  lastInsertId: number;
  affectedRows: number;
}

export interface DbClient {
  readonly driver: DbDriver;
  queryAll<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | undefined>;
  execute(sql: string, params?: unknown[]): Promise<DbRunResult>;
  execScript(sql: string): Promise<void>;
  ping(): Promise<boolean>;
  close(): Promise<void>;
}

export interface MysqlConnectionConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  connectionLimit?: number;
}

export function resolveDbDriver(env: NodeJS.ProcessEnv = process.env): DbDriver {
  const explicit = env.DB_DRIVER?.trim().toLowerCase();
  if (explicit === 'mysql') return 'mysql';
  if (explicit === 'sqlite') return 'sqlite';

  // Production defaults to MySQL; local preview without MySQL credentials falls back to SQLite.
  if (env.NODE_ENV === 'production') {
    return 'mysql';
  }
  if (env.BUSINESS_DB_PASSWORD && env.BUSINESS_DB_PASSWORD.trim().length > 0) {
    return 'mysql';
  }
  return 'sqlite';
}

export function getMysqlConfigFromEnv(
  scope: 'business' | 'auth',
  env: NodeJS.ProcessEnv = process.env
): MysqlConnectionConfig {
  const host =
    scope === 'auth'
      ? (env.AUTH_DB_HOST || env.BUSINESS_DB_HOST || '127.0.0.1').trim()
      : (env.BUSINESS_DB_HOST || '127.0.0.1').trim();
  const port = Number(
    scope === 'auth'
      ? env.AUTH_DB_PORT || env.BUSINESS_DB_PORT || 3306
      : env.BUSINESS_DB_PORT || 3306
  );
  const user =
    scope === 'auth'
      ? (env.AUTH_DB_USER || env.BUSINESS_DB_USER || '').trim()
      : (env.BUSINESS_DB_USER || '').trim();
  const password =
    scope === 'auth'
      ? (env.AUTH_DB_PASSWORD || env.BUSINESS_DB_PASSWORD || '')
      : (env.BUSINESS_DB_PASSWORD || '');
  const database =
    scope === 'auth'
      ? (env.AUTH_DB_NAME || 'palu_media_auth').trim()
      : (env.BUSINESS_DB_NAME || 'palu_media_portal').trim();

  if (!user || !password || !database) {
    const prefix = scope === 'auth' ? 'AUTH_DB_* / BUSINESS_DB_*' : 'BUSINESS_DB_*';
    throw new Error(
      `Konfigurasi MySQL (${prefix}) belum lengkap. Pastikan HOST, USER, PASSWORD, dan NAME telah diisi pada file .env.`
    );
  }

  return {
    host,
    port: Number.isFinite(port) && port > 0 ? port : 3306,
    user,
    password,
    database,
    connectionLimit: Number(env.DB_POOL_LIMIT) || 10,
  };
}

export function normalizeSqlForMysql(sql: string): string {
  return sql
    .replace(/\bINSERT\s+OR\s+IGNORE\s+INTO\b/gi, 'INSERT IGNORE INTO')
    .replace(/\bdatetime\(\s*'now'\s*\)/gi, 'CURRENT_TIMESTAMP');
}

export function toSqlDateTime(input: string | Date | null | undefined): string | null {
  if (!input) return null;
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return null;
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)) {
      return trimmed;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return `${trimmed} 00:00:00`;
    }
  }
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) {
    return typeof input === 'string' ? input.trim() : null;
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(
    date.getUTCHours()
  )}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`;
}

export function toSqlDate(input: string | Date | null | undefined): string | null {
  if (!input) return null;
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    if (/^\d{4}-\d{2}-\d{2}[T ]/.test(trimmed)) return trimmed.slice(0, 10);
  }
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) {
    return typeof input === 'string' ? input.trim().slice(0, 10) : null;
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export function parseJsonArray(val: unknown): string[] {
  if (Array.isArray(val)) return val.map(String);
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function createMysqlPromisePool(cfg: MysqlConnectionConfig): MysqlPromisePool {
  return createMysqlPool({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    database: cfg.database,
    waitForConnections: true,
    connectionLimit: cfg.connectionLimit ?? 10,
    queueLimit: 0,
    charset: 'utf8mb4',
    timezone: 'Z',
    dateStrings: true,
    multipleStatements: false,
  });
}

export class MySqlDbClient implements DbClient {
  public readonly driver: DbDriver = 'mysql';
  public readonly pool: MysqlPromisePool;

  constructor(pool: MysqlPromisePool) {
    this.pool = pool;
  }

  async queryAll<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    const normalized = normalizeSqlForMysql(sql);
    const [rows] = await this.pool.query(normalized, params);
    return rows as T[];
  }

  async queryOne<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = []
  ): Promise<T | undefined> {
    const rows = await this.queryAll<T>(sql, params);
    return rows[0];
  }

  async execute(sql: string, params: unknown[] = []): Promise<DbRunResult> {
    const normalized = normalizeSqlForMysql(sql);
    const [res] = await this.pool.query<ResultSetHeader>(normalized, params);
    return {
      lastInsertId: Number(res.insertId || 0),
      affectedRows: Number(res.affectedRows || 0),
    };
  }

  async execScript(sql: string): Promise<void> {
    const statements = sql
      .split(/;\s*(?:\r?\n|$)/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && !s.startsWith('--'));
    for (const stmt of statements) {
      await this.pool.query(stmt);
    }
  }

  async ping(): Promise<boolean> {
    try {
      const row = await this.queryOne<{ ok: number }>('SELECT 1 AS ok');
      return Number(row?.ok) === 1;
    } catch {
      return false;
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

export class SqliteDbClient implements DbClient {
  public readonly driver: DbDriver = 'sqlite';
  public readonly sqlite: DatabaseSync;

  constructor(dbPath: string) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    this.sqlite = new DatabaseSync(dbPath);
    this.sqlite.exec('PRAGMA foreign_keys = ON;');
    this.sqlite.exec('PRAGMA journal_mode = WAL;');
    this.sqlite.exec('PRAGMA synchronous = NORMAL;');
    this.sqlite.exec('PRAGMA busy_timeout = 5000;');
    this.sqlite.exec('PRAGMA temp_store = MEMORY;');
  }

  async queryAll<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    return this.sqlite.prepare(sql).all(...(params as never[])) as T[];
  }

  async queryOne<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = []
  ): Promise<T | undefined> {
    return this.sqlite.prepare(sql).get(...(params as never[])) as T | undefined;
  }

  async execute(sql: string, params: unknown[] = []): Promise<DbRunResult> {
    const res = this.sqlite.prepare(sql).run(...(params as never[]));
    return {
      lastInsertId: Number(res.lastInsertRowid || 0),
      affectedRows: Number(res.changes || 0),
    };
  }

  async execScript(sql: string): Promise<void> {
    this.sqlite.exec(sql);
  }

  async ping(): Promise<boolean> {
    try {
      const row = this.sqlite.prepare('SELECT 1 AS ok').get() as { ok: number } | undefined;
      return row?.ok === 1;
    } catch {
      return false;
    }
  }

  async close(): Promise<void> {
    try {
      this.sqlite.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    } catch {
      // Ignore checkpoint errors during shutdown
    }
    try {
      this.sqlite.close();
    } catch {
      // Already closed
    }
  }
}
