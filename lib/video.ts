import { randomToken, sha256 } from './crypto';
import { one, query } from './db';
import { appBaseUrl } from './apps';
import type { Offer } from './offers/catalog';

/**
 * Curated, embeddable videos. A random one is assigned to each watch session so
 * the task cannot be completed by pre-loading a single known clip.
 */
// Every clip must be comfortably longer than the required watch time — a
// shorter clip could never satisfy the 30s threshold because replaying from
// the start never advances the anti-seek position high-water mark.
export const VIDEO_LIBRARY = [
  { id: 'aqz-KE-bpKQ', title: 'Big Buck Bunny', channel: 'Blender Foundation' },
  { id: 'M7lc1UVf-VE', title: 'YouTube IFrame API demo', channel: 'Google Developers' },
  { id: 'LXb3EKWsInQ', title: 'Costa Rica in 4K', channel: 'Jacob + Katie Schwarz' },
  { id: 'dQw4w9WgXcQ', title: 'Never Gonna Give You Up', channel: 'Rick Astley' },
  { id: '9bZkp7q19f0', title: 'Gangnam Style', channel: 'officialpsy' },
] as const;

export async function createVideoSession(input: {
  accountId: string;
  offer: Offer;
  ip?: string | null;
  userAgent?: string | null;
}) {
  const video = VIDEO_LIBRARY[Math.floor(Math.random() * VIDEO_LIBRARY.length)];
  const requiredSeconds = Math.max(10, input.offer.videoSeconds ?? 30);
  const token = randomToken(24);
  const rows = await query<{ id: string }>(
    `insert into video_sessions (account_id, offer_id, token_hash, video_id, video_title, required_seconds, ip, user_agent)
     values ($1, $2, $3, $4, $5, $6, $7, $8)
     returning id`,
    [
      input.accountId,
      input.offer.slug,
      sha256(token),
      video.id,
      video.title,
      requiredSeconds,
      input.ip ?? null,
      input.userAgent?.slice(0, 400) ?? null,
    ],
  );
  return {
    sessionId: rows[0].id,
    token,
    watchUrl: `${appBaseUrl()}/watch/${token}`,
    requiredSeconds,
    video: { id: video.id, title: video.title, channel: video.channel },
  };
}

export async function getVideoSessionByToken(token: string) {
  // Elapsed time is computed by Postgres so it never mixes the app host clock
  // with the database clock (a skew there would silently stall the countdown).
  return one<any>(
    `select *,
            extract(epoch from (now() - started_at))::float8 as wall_seconds,
            extract(epoch from (now() - coalesce(last_heartbeat_at, started_at)))::float8 as beat_delta
       from video_sessions where token_hash = $1`,
    [sha256(token)],
  );
}

export type VideoProgress = {
  status: string;
  watchedSeconds: number;
  requiredSeconds: number;
  wallSeconds: number;
  ready: boolean;
  completed: boolean;
  videoId: string;
  videoTitle: string;
  /** The server detected a seek or replay and reset the watch clock. */
  reset?: boolean;
};

function progress(row: any): VideoProgress {
  const watched = Number(row.watched_seconds ?? 0);
  const required = Number(row.required_seconds ?? 30);
  const wall = Math.max(0, Math.floor(Number(row.wall_seconds ?? 0)));
  return {
    status: row.status as string,
    watchedSeconds: watched,
    requiredSeconds: required,
    wallSeconds: wall,
    ready: Boolean(row.completed_at) || (watched >= required && wall >= required),
    completed: Boolean(row.completed_at),
    videoId: row.video_id as string,
    videoTitle: row.video_title as string,
  };
}

/**
 * Advances a watch session from one player heartbeat.
 *
 * Watched time only grows when the player reports forward playback. The credit
 * is capped by both the position delta and real elapsed server time, so a
 * scripted client cannot fast-forward by spamming heartbeats or seeking.
 */
export async function recordVideoHeartbeat(
  token: string,
  position: number,
  playing: boolean,
): Promise<VideoProgress | null> {
  const row = await getVideoSessionByToken(token);
  if (!row) return null;
  if (row.completed_at) return progress(row);

  const wallElapsed = Math.max(0, Math.floor(Number(row.wall_seconds ?? 0)));
  const wallDelta = Math.min(20, Math.max(0, Number(row.beat_delta ?? 0)));
  const previousPosition = Number(row.last_position_seconds ?? 0);
  const currentPosition = Math.max(0, Number(position) || 0);
  const forward = currentPosition - previousPosition;

  // A jump that is materially faster than the real time since the last
  // heartbeat is a seek/skip. Restart both the video clock and the wall clock,
  // not just the counter, so the full watch time has to be earned again.
  const expectedMax = Math.max(5, wallDelta + 3);
  const jumped = forward > expectedMax || forward < -1.5;
  if (jumped) {
    const resetRows = await query<any>(
      `update video_sessions
          set watched_seconds = 0,
              last_position_seconds = 0,
              started_at = now(),
              last_heartbeat_at = now(),
              status = 'watching'
        where id = $1 and completed_at is null
        returning *, extract(epoch from (now() - started_at))::float8 as wall_seconds`,
      [row.id],
    );
    return { ...progress(resetRows[0] ?? row), reset: true };
  }

  let watched = Number(row.watched_seconds ?? 0);
  if (playing && forward > 0 && forward <= expectedMax) {
    // Count at most real elapsed time per heartbeat; never credit a jump.
    watched += Math.floor(Math.min(forward, wallDelta + 1, 10));
  }
  watched = Math.min(watched, wallElapsed);

  const required = Number(row.required_seconds ?? 30);
  const ready = watched >= required && wallElapsed >= required;

  const updated = await query<any>(
    `update video_sessions
        set watched_seconds = $2,
            last_position_seconds = $3,
            last_heartbeat_at = now(),
            status = case when $4 then 'ready' else status end
      where id = $1 and completed_at is null
      returning *, extract(epoch from (now() - started_at))::float8 as wall_seconds`,
    [row.id, watched, currentPosition, ready],
  );

  return progress(updated[0] ?? row);
}

/** Atomically claims completion so two heartbeats cannot double-credit. */
export async function claimVideoCompletion(token: string) {
  const rows = await query<any>(
    `update video_sessions
        set status = 'completing', completed_at = now()
      where token_hash = $1
        and completed_at is null
        and watched_seconds >= required_seconds
      returning *`,
    [sha256(token)],
  );
  return rows[0] ?? null;
}

export async function finishVideoSession(sessionId: string) {
  await query(`update video_sessions set status = 'completed' where id = $1`, [sessionId]);
}

export async function releaseVideoSession(sessionId: string) {
  await query(`update video_sessions set status = 'ready', completed_at = null where id = $1`, [sessionId]);
}
