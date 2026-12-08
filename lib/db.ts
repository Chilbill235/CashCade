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
  try {
    await client.query('begin');
    const output = await fn(client as unknown as Runner);
    await client.query('commit');
    return output;
  } catch (error) {
    try {
      await client.query('rollback');
    } catch {
      /* connection already gone */
    }
    throw error;
  } finally {
    client.release();
  }
}

export const dbReady = () => Boolean(process.env.DATABASE_URL);
