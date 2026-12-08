import { query } from './db';
import { HttpError } from './api';

/**
 * Sliding fixed-window limiter backed by Postgres so it works across
 * every serverless instance without extra infrastructure.
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number): Promise<number> {
  const rows = await query<{ count: number }>(
    `insert into rate_limits (key, window_start, count)
     values ($1, now(), 1)
     on conflict (key) do update set
       count = case
         when rate_limits.window_start < now() - ($2::int * interval '1 second') then 1
         else rate_limits.count + 1
       end,
       window_start = case
         when rate_limits.window_start < now() - ($2::int * interval '1 second') then now()
         else rate_limits.window_start
       end
     returning count`,
    [key, windowSeconds],
  );
  const count = Number(rows[0]?.count ?? 1);
  if (count > limit) {
    throw new HttpError(429, 'Too many attempts. Please wait a moment and try again.', 'rate_limited');
  }
  return count;
}

export async function limitOrWarn(key: string, limit: number, windowSeconds: number): Promise<void> {
  try {
    await rateLimit(key, limit, windowSeconds);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.warn('[rate-limit] unavailable', error);
  }
}
