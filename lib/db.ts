import { Pool, neonConfig } from '@neondatabase/serverless';
import ws from 'ws';

if (typeof globalThis.WebSocket === 'undefined') {
  neonConfig.webSocketConstructor = ws as unknown as typeof WebSocket;
}

export type Row = Record<string, any>;

export type Runner = {
  query: (text: string, params?: unknown[]) => Promise<{ rows: Row[] }>;
};

let pool: Pool | undefined;

function getPool(): Pool {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL is not configured. Copy .env.example to .env and add your Neon connection string.');
  }
  if (!pool) {
    pool = new Pool({
      connectionString: url,
      // Neon is ~50ms away, so a request that issues several statements in
      // parallel must not queue behind a 4-connection pool.
      max: Number(process.env.DB_POOL_MAX ?? 8),
      idleTimeoutMillis: 10_000,
      allowExitOnIdle: true,
      connectionTimeoutMillis: 10_000,
    });
    // A server-side connection kill (for example Neon closing an idle
    // transaction) emits on the pool. Without this listener Node treats it as
    // an uncaught exception and kills the whole serverless function.
    pool.on('error', (error: any) => {
      console.error('[db] idle connection error', error?.message ?? error);
    });
  }
  return pool;
}

export async function query<T = Row>(text: string, params: unknown[] = []): Promise<T[]> {
  const result = await getPool().query(text, params);
  return result.rows as T[];
}

export async function one<T = Row>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows[0] ?? null;
}

export async function tx<T>(fn: (client: Runner) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  let broken = false;
  try {
    await client.query('begin');
    // Never let a transaction sit open and hold row locks for minutes. A
    // blocked lock wait fails in 5s, a slow statement in 30s and an idle
    // transaction in 15s, so the pool always gets the connection back.
    await client.query(
      `set local lock_timeout = '5s'; set local statement_timeout = '30s'; set local idle_in_transaction_session_timeout = '15s'`,
    );
    const output = await fn(client as unknown as Runner);
    await client.query('commit');
    return output;
  } catch (error) {
    try {
      await client.query('rollback');
    } catch {
      broken = true;
    }
    throw error;
  } finally {
    // A destroyed connection must leave the pool, not be handed to the next request.
    client.release(broken);
  }
}

/** Cheap existence check (tables, indexes, views) that does not take a table lock. */
export async function relationExists(name: string): Promise<boolean> {
  try {
    const row = await one<{ ok: boolean }>(`select to_regclass($1) is not null as ok`, [name]);
    return Boolean(row?.ok);
  } catch {
    return false;
  }
}

/**
 * Lists columns that are missing from a table. Schema healing uses this to
 * avoid running ALTER TABLE on every cold start: ALTER TABLE takes an
 * exclusive lock on accounts and stalls every other query during a burst.
 */
export async function missingColumns(table: string, columns: string[]): Promise<string[]> {
  if (!columns.length) return [];
  try {
    const rows = await query<{ column_name: string }>(
      `select column_name
         from information_schema.columns
        where table_schema = 'public' and table_name = $1 and column_name = any($2::text[])`,
      [table, columns],
    );
    const have = new Set(rows.map((row) => row.column_name));
    return columns.filter((column) => !have.has(column));
  } catch {
    return [];
  }
}

export const dbReady = () => Boolean(process.env.DATABASE_URL);
