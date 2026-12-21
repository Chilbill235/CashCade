import { one, query } from './db';

export type LiveEvent = {
  id: number;
  type: string;
  payload: Record<string, unknown>;
  createdAt: string;
};

/**
 * Durable realtime bus. Every mutation that the UI cares about writes a row
 * here; the SSE endpoint tails the table for a single account. This keeps live
 * updates working across serverless instances without sticky connections.
 */
export async function publish(accountId: string | null, type: string, payload: Record<string, unknown> = {}) {
  try {
    await query(`insert into events (account_id, type, payload) values ($1, $2, $3::jsonb)`, [
      accountId,
      type,
      JSON.stringify(payload),
    ]);
  } catch (error) {
    console.warn('[realtime] publish failed', error);
  }
}

export async function eventsSince(accountId: string, afterId: number, limit = 30): Promise<LiveEvent[]> {
  // Account-less rows are site-wide broadcasts (the owner's ad kill switch), so
  // every signed-in stream must see them as well as its own events.
  const rows = await query<any>(
    `select id::float8 as id, type, payload, created_at
       from events
      where (account_id = $1 or account_id is null) and id > $2
      order by id asc
      limit $3`,
    [accountId, afterId, limit],
  );
  return rows.map((row) => ({
    id: Number(row.id),
    type: row.type,
    payload: row.payload ?? {},
    createdAt: new Date(row.created_at).toISOString(),
  }));
}

export async function latestEventId(accountId: string): Promise<number> {
  const row = await one<{ id: number | null }>(
    `select max(id)::float8 as id from events where account_id = $1 or account_id is null`,
    [accountId],
  );
  return Number(row?.id ?? 0);
}

let lastPruneAt = 0;

/** Keeps the events table tiny; called opportunistically by the stream. */
export async function pruneEvents(): Promise<void> {
  // Every stream close used to fire a DELETE. Throttle to once per 5 minutes
  // per server instance so stream churn cannot flood the database.
  if (Date.now() - lastPruneAt < 5 * 60_000) return;
  lastPruneAt = Date.now();
  await query(`delete from events where created_at < now() - interval '2 days'`).catch(() => undefined);
}
