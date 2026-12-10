import { randomToken, sha256 } from './crypto';
import { one, query } from './db';
import { appBaseUrl } from './apps';
import type { Offer } from './offers/catalog';

/**
 * Curated, embeddable videos. A random one is assigned to each watch session so
 * the task cannot be completed by pre-loading a single known clip, and the clip
 * this account watched last is skipped so consecutive sessions never repeat.
 */
// Every clip must be comfortably longer than the required watch time — a
// shorter clip could never satisfy the 30s threshold because replaying from
// the start never advances the anti-seek position high-water mark. All ids are
// verified: they resolve and allow embedding (a blocked embed would freeze the
// watch clock on a player that never plays).
export type VideoClip = { id: string; title: string; channel: string };

export const VIDEO_LIBRARY: readonly VideoClip[] = [
  { id: 'aqz-KE-bpKQ', title: 'Big Buck Bunny', channel: 'Blender Foundation' },
  { id: 'YE7VzlLtp-4', title: 'Big Buck Bunny', channel: 'Blender' },
  { id: 'eRsGyueVLvQ', title: 'Sintel', channel: 'Blender Foundation' },
  { id: 'R6MlUcmOul8', title: 'Tears of Steel', channel: 'Blender' },
  { id: 'WhWc3b3KhnY', title: 'Spring', channel: 'Blender Studio' },
  { id: 'mN0zPOpADL4', title: 'Agent 327: Operation Barbershop', channel: 'Blender Studio' },
  { id: '_cMxraX_5RE', title: 'Sprite Fright', channel: 'Blender Studio' },
  { id: 'UXqq0ZvbOnk', title: 'Charge', channel: 'Blender Studio' },
  { id: 'Y-rmzh0PI3c', title: 'Cosmos Laundromat', channel: 'Blender' },
  { id: 'LXb3EKWsInQ', title: 'Costa Rica in 4K', channel: 'Jacob + Katie Schwarz' },
  { id: 'dQw4w9WgXcQ', title: 'Never Gonna Give You Up', channel: 'Rick Astley' },
  { id: '9bZkp7q19f0', title: 'Gangnam Style', channel: 'officialpsy' },
  { id: 'kJQP7kiw5Fk', title: 'Despacito', channel: 'Luis Fonsi' },
  { id: 'JGwWNGJdvx8', title: 'Shape of You', channel: 'Ed Sheeran' },
  { id: 'RgKAFK5djSk', title: 'See You Again', channel: 'Wiz Khalifa' },
  { id: 'OPf0YbXqDm0', title: 'Uptown Funk', channel: 'Mark Ronson' },
  { id: 'fRh_vgS2dFE', title: 'Sorry', channel: 'Justin Bieber' },
  { id: 'CevxZvSJLk8', title: 'Roar', channel: 'Katy Perry' },
  { id: '09R8_2nJtjg', title: 'Sugar', channel: 'Maroon 5' },
  { id: 'hT_nvWreIhg', title: 'Counting Stars', channel: 'OneRepublic' },
  { id: '60ItHLz5WEA', title: 'Faded', channel: 'Alan Walker' },
  { id: '7wtfhZwyrcc', title: 'Believer', channel: 'Imagine Dragons' },
  { id: 'pRpeEdMmmQ0', title: 'Waka Waka', channel: 'Shakira' },
  { id: 'YQHsXMglC9A', title: 'Hello', channel: 'Adele' },
  { id: '4NRXx6U8ABQ', title: 'Blinding Lights', channel: 'The Weeknd' },
  { id: 'Zi_XLOBDo_Y', title: 'Billie Jean', channel: 'Michael Jackson' },
  { id: 'btPJPFnesV4', title: 'Eye of the Tiger', channel: 'Survivor' },
  { id: '1w7OgIMMRc4', title: "Sweet Child O' Mine", channel: "Guns N' Roses" },
  { id: 'fJ9rUzIMcZQ', title: 'Bohemian Rhapsody', channel: 'Queen' },
  { id: 'djV11Xbc914', title: 'Take On Me', channel: 'a-ha' },
];

/**
 * Watch lengths a session can be assigned. Longer clips pay more, so the daily
 * video offer is not always the same 30 seconds for the same 60 cents.
 */
const LENGTH_WEIGHTS: Array<{ seconds: number; weight: number }> = [
  { seconds: 20, weight: 2 },
  { seconds: 30, weight: 3 },
  { seconds: 45, weight: 3 },
  { seconds: 60, weight: 2 },
  { seconds: 90, weight: 1 },
];

export function randomVideoSeconds(): number {
  const total = LENGTH_WEIGHTS.reduce((sum, item) => sum + item.weight, 0);
  let roll = Math.random() * total;
  for (const item of LENGTH_WEIGHTS) {
    roll -= item.weight;
    if (roll <= 0) return item.seconds;
  }
  return 30;
}

/**
 * Payout for a tracked watch. Three cents per second, so 20s pays $0.60 and
 * 90s pays $2.40. Deterministic from the *server-stored* required length, so a
 * client cannot inflate it by editing a request.
 */
export function videoRewardCents(requiredSeconds: number): number {
  const seconds = Math.max(10, Math.min(300, Math.round(Number(requiredSeconds) || 30)));
  return Math.max(30, Math.min(300, seconds * 3));
}

export async function createVideoSession(input: {
  accountId: string;
  offer: Offer;
  ip?: string | null;
  userAgent?: string | null;
}) {
  // Never serve the same clip twice in a row for one account: with 30 clips a
  // pure random pick still repeated the previous video often enough to notice.
  const lastWatched = await one<{ video_id: string }>(
    `select video_id from video_sessions where account_id = $1 order by created_at desc limit 1`,
    [input.accountId],
  ).catch(() => null);
  const candidates = VIDEO_LIBRARY.filter((clip) => clip.id !== lastWatched?.video_id);
  const pool = candidates.length ? candidates : VIDEO_LIBRARY;
  const video = pool[Math.floor(Math.random() * pool.length)];
  // The offer's configured seconds are the floor; the session can ask for more
  // and pays proportionally more for it.
  const requiredSeconds = Math.max(10, input.offer.videoSeconds ?? 30, randomVideoSeconds());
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
    payoutCents: videoRewardCents(requiredSeconds),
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
