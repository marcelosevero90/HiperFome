import path from 'node:path';
import fs from 'node:fs';
import { drizzle as drizzlePg, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';
import { INIT_DDL } from './init-sql';
import { runSeed } from './seed';

export type AppDatabase = NodePgDatabase<typeof schema>;

export type DbMode = 'postgres' | 'pglite_disk' | 'pglite_memory';

type GlobalDbState = {
  db?: AppDatabase;
  initPromise?: Promise<AppDatabase>;
  mode?: DbMode;
};

const g = globalThis as unknown as { __hiperFomeDb?: GlobalDbState };
if (!g.__hiperFomeDb) {
  g.__hiperFomeDb = {};
}

export function resolvePostgresUrl(): string | null {
  const candidates = [
    process.env.DATABASE_URL,
    process.env.POSTGRES_URL,
    process.env.POSTGRES_PRISMA_URL,
    process.env.POSTGRES_URL_NON_POOLING,
    process.env.DATABASE_URL_UNPOOLED,
  ];
  for (const val of candidates) {
    const trimmed = val?.trim();
    if (trimmed) return trimmed;
  }
  return null;
}

function sanitizePostgresUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    u.searchParams.delete('channel_binding');
    return u.toString();
  } catch {
    return rawUrl;
  }
}

export function getDbMode(): DbMode {
  if (resolvePostgresUrl()) return 'postgres';
  return process.env.VERCEL === '1' ? 'pglite_memory' : 'pglite_disk';
}

function splitSqlStatements(ddl: string): string[] {
  return ddl
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

async function initDatabase(): Promise<AppDatabase> {
  const databaseUrl = resolvePostgresUrl();

  if (databaseUrl) {
    const isLocal =
      databaseUrl.includes('localhost') || databaseUrl.includes('127.0.0.1');
    const cleanUrl = sanitizePostgresUrl(databaseUrl);
    const pool = new Pool({
      connectionString: cleanUrl,
      max: 5,
      idleTimeoutMillis: 10000,
      ssl: isLocal ? undefined : { rejectUnauthorized: false },
    });
    const db = drizzlePg(pool, { schema });
    let isReady = false;
    try {
      const check = await pool.query(`
        SELECT
          to_regclass('public.stores') IS NOT NULL AS has_stores,
          to_regclass('public.orders') IS NOT NULL AS has_orders,
          to_regclass('public.platform_settings') IS NOT NULL AS has_pset,
          to_regclass('public.whatsapp_dispatch_logs') IS NOT NULL AS has_wa_logs,
          to_regclass('public.order_status_notifications') IS NOT NULL AS has_osn,
          to_regclass('public.customers') IS NOT NULL AS has_customers,
          EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'platform_settings' AND column_name = 'whatsapp_queue_token_enc'
          ) AS has_wa_col,
          EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'stores' AND column_name = 'status_notify_mode'
          ) AS has_store_notify_mode,
          EXISTS (SELECT 1 FROM products WHERE id = 'prd_demo_pizza_1') AS has_demo_pizza,
          EXISTS (SELECT 1 FROM stores WHERE slug = 'sabor-caseiro-mondai') AS has_mondai_demo,
          (SELECT count(*)::int FROM plans) AS plans_count
      `);
      const row = check.rows[0] as
        | {
            has_stores?: boolean;
            has_orders?: boolean;
            has_pset?: boolean;
            has_wa_logs?: boolean;
            has_osn?: boolean;
            has_customers?: boolean;
            has_wa_col?: boolean;
            has_store_notify_mode?: boolean;
            has_demo_pizza?: boolean;
            has_mondai_demo?: boolean;
            plans_count?: number;
          }
        | undefined;
      isReady = Boolean(
        row?.has_stores &&
          row?.has_orders &&
          row?.has_pset &&
          row?.has_wa_logs &&
          row?.has_osn &&
          row?.has_customers &&
          row?.has_wa_col &&
          row?.has_store_notify_mode &&
          row?.has_demo_pizza &&
          row?.has_mondai_demo &&
          (row?.plans_count ?? 0) > 0
      );
    } catch {
      isReady = false;
    }

    if (!isReady) {
      const statements = splitSqlStatements(INIT_DDL);
      for (const stmt of statements) {
        await pool.query(stmt);
      }
      await runSeed(db);
    }
    g.__hiperFomeDb!.mode = 'postgres';
    g.__hiperFomeDb!.db = db;
    return db;
  }

  const [{ PGlite }, { drizzle: drizzlePglite }] = await Promise.all([
    import('@electric-sql/pglite'),
    import('drizzle-orm/pglite'),
  ]);

  let client: InstanceType<typeof PGlite>;
  if (process.env.VERCEL === '1') {
    client = new PGlite();
    g.__hiperFomeDb!.mode = 'pglite_memory';
  } else {
    const dataDir = path.join(process.cwd(), '.local-pgdata');
    fs.mkdirSync(dataDir, { recursive: true });
    client = new PGlite(dataDir);
    g.__hiperFomeDb!.mode = 'pglite_disk';
  }

  await client.waitReady;
  await client.exec(INIT_DDL);
  const db = drizzlePglite(client, { schema }) as unknown as AppDatabase;
  await runSeed(db);
  g.__hiperFomeDb!.db = db;
  return db;
}

export async function getDb(): Promise<AppDatabase> {
  if (g.__hiperFomeDb?.db) {
    return g.__hiperFomeDb.db;
  }
  if (!g.__hiperFomeDb!.initPromise) {
    g.__hiperFomeDb!.initPromise = initDatabase().catch((err) => {
      g.__hiperFomeDb!.initPromise = undefined;
      throw err;
    });
  }
  return g.__hiperFomeDb!.initPromise;
}
