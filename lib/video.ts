import { randomToken, sha256 } from './crypto';
import { missingColumns, one, query } from './db';
import { appBaseUrl } from './apps';
import type { Offer, PublicVideoQuiz, VideoQuiz } from './offers/catalog';

/**
 * Curated, embeddable videos. A random one is assigned to each watch session so
 * the task cannot be completed by pre-loading a single known clip, and the clip
 * this account watched last is skipped so consecutive sessions never repeat.
 */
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
 * Watch lengths a random session can be assigned. Longer clips pay more, so the
 * daily video offer is not always the same 30 seconds for the same pay.
 */
const LENGTH_WEIGHTS: Array<{ seconds: number; weight: number }> = [
  { seconds: 90, weight: 3 },
  { seconds: 120, weight: 3 },
  { seconds: 150, weight: 2 },
  { seconds: 180, weight: 2 },
];

export function randomVideoSeconds(): number {
  const total = LENGTH_WEIGHTS.reduce((sum, item) => sum + item.weight, 0);
  let roll = Math.random() * total;
  for (const item of LENGTH_WEIGHTS) {
    roll -= item.weight;
    if (roll <= 0) return item.seconds;
  }
  return 120;
}

/**
 * Payout for a tracked watch. Three cents per second, so 90s pays $2.70,
 * 120s pays $3.60 and 180s pays $5.40. Deterministic from the *server-stored*
 * required length, so a client cannot inflate it by editing a request.
 */
export function videoRewardCents(requiredSeconds: number): number {
  const seconds = Math.max(10, Math.min(300, Math.round(Number(requiredSeconds) || 120)));
  return Math.max(60, Math.min(900, seconds * 3));
}

/** Server-selected length: quiz offers use their fixed film length, random clips keep the 90–180s ladder. */
export function requiredSecondsForOffer(offer: Offer): number {
  if (offer.videoQuiz?.length) return Math.max(10, offer.videoSeconds ?? 30);
  return Math.max(10, offer.videoSeconds ?? 90, randomVideoSeconds());
}

export type StoredQuizAnswer = {
  option: number;
  correct: boolean;
  atSecond: number;
  shownAt: string | null;
  answeredAt: string;
};

/**
 * Reward for a video session. Base watch credit is always earned by finishing
 * the required visible time; each correct mid-roll answer adds up to 50% on
 * top (all correct = 1.5×, half correct = 1.25×).
 */
export function videoPayoutCents(
  offer: Offer | undefined,
  requiredSeconds: number,
  answers: Record<string, StoredQuizAnswer> = {},
): number {
  const base = videoRewardCents(requiredSeconds);
  const total = offer?.videoQuiz?.length ?? 0;
  if (!total) return base;
  const correct = offer!.videoQuiz!.filter((question) => answers[question.id]?.correct).length;
  return base + Math.round(base * 0.5 * (correct / total));
}

export function videoMaxPayoutCents(offer: Offer): number {
  const required = offer.videoQuiz?.length ? Math.max(10, offer.videoSeconds ?? 30) : Math.max(10, offer.videoSeconds ?? 90, 180);
  return Math.round(videoRewardCents(required) * (offer.videoQuiz?.length ? 1.5 : 1));
}

export function videoMinPayoutCents(offer: Offer): number {
  const required = offer.videoQuiz?.length ? Math.max(10, offer.videoSeconds ?? 30) : Math.max(10, offer.videoSeconds ?? 90, 90);
  return videoRewardCents(required);
}

/** Browser-safe questions (answer keys stripped). */
export function publicVideoQuiz(offer: Offer | undefined): PublicVideoQuiz[] {
  return (offer?.videoQuiz ?? []).map(({ answer: _answer, ...question }) => question);
}

let schemaReady: Promise<void> | null = null;
/**
 * Heals older databases that already have `video_sessions` from before the
 * mid-video quiz columns existed, without requiring a manual migration.
 */
export function ensureVideoSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      const columns: Array<[string, string]> = [
        ['quiz_answers', "quiz_answers jsonb not null default '{}'::jsonb"],
        ['quiz_shown_at', "quiz_shown_at jsonb not null default '{}'::jsonb"],
      ];
      const missing = await missingColumns('video_sessions', columns.map(([name]) => name));
      if (!missing.length) return;
      const clauses = columns
        .filter(([name]) => missing.includes(name))
        .map(([, ddl]) => `add column if not exists ${ddl}`)
        .join(', ');
      await query(`alter table video_sessions ${clauses}`);
    })().catch((error) => {
      schemaReady = null;
      console.warn('[video] schema heal failed', error?.message ?? error);
    });
  }
  return schemaReady;
}

export type VideoWatchKind = 'movie' | 'video';

/** Named films with mid-roll questions use /watch/movie; random clips use /watch/video. */
export function videoWatchKind(offer: Pick<Offer, 'videoQuiz'> | null | undefined): VideoWatchKind {
  return offer?.videoQuiz?.length ? 'movie' : 'video';
}

export function videoWatchSlug(offerSlug: string | null | undefined): string {
  const slug = String(offerSlug ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return slug || 'video';
}

/** Readable canonical path: /watch/movie/<offer>/<token> or /watch/video/<offer>/<token>. */
export function videoWatchPath(
  offer: Pick<Offer, 'slug' | 'videoQuiz'> | null | undefined,
  offerId: string | null | undefined,
  token: string,
): string {
  const kind = videoWatchKind(offer);
  const slug = videoWatchSlug(offer?.slug ?? offerId ?? 'video');
  return `/watch/${kind}/${slug}/${encodeURIComponent(token)}`;
}

export async function createVideoSession(input: {
  accountId: string;
  offer: Offer;
  ip?: string | null;
  userAgent?: string | null;
}) {
  await ensureVideoSchema();
  const pinned = input.offer.videoId ? VIDEO_LIBRARY.find((clip) => clip.id === input.offer.videoId) : null;
  let video: VideoClip;
  if (pinned) {
    video = pinned;
  } else {
    // Never serve the same clip twice in a row for one account.
    const lastWatched = await one<{ video_id: string }>(
      `select video_id from video_sessions where account_id = $1 order by created_at desc limit 1`,
      [input.accountId],
    ).catch(() => null);
    const candidates = VIDEO_LIBRARY.filter((clip) => clip.id !== lastWatched?.video_id);
    const pool = candidates.length ? candidates : VIDEO_LIBRARY;
    video = pool[Math.floor(Math.random() * pool.length)];
  }
  const requiredSeconds = requiredSecondsForOffer(input.offer);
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
  const path = videoWatchPath(input.offer, input.offer.slug, token);
  const trackingQuery = `utm_source=cashcade&utm_medium=video_watch&utm_campaign=${encodeURIComponent(input.offer.slug)}`;
  return {
    sessionId: rows[0].id,
    token,
    watchUrl: `${appBaseUrl()}${path}?${trackingQuery}`,
    requiredSeconds,
    payoutCents: videoMaxPayoutCents(input.offer),
    video: { id: video.id, title: video.title, channel: video.channel },
  };
}

export async function getVideoSessionByToken(token: string) {
  await ensureVideoSchema();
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
  /** Rewards shown live: base watch credit plus the current quiz bonus. */
  payoutCents: number;
  quiz: {
    total: number;
    answered: number;
    correct: number;
    nextId: string | null;
    answers: Record<string, StoredQuizAnswer>;
  } | null;
  /** The server detected a seek or replay and reset the watch clock. */
  reset?: boolean;
};

function parseAnswers(value: unknown): Record<string, StoredQuizAnswer> {
  if (!value) return {};
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, StoredQuizAnswer>) : {};
    } catch {
      return {};
    }
  }
  return typeof value === 'object' ? (value as Record<string, StoredQuizAnswer>) : {};
}

function progress(row: any, offer?: Offer): VideoProgress {
  const watched = Number(row.watched_seconds ?? 0);
  const required = Number(row.required_seconds ?? 30);
  const wall = Math.max(0, Math.floor(Number(row.wall_seconds ?? 0)));
  const quizList: VideoQuiz[] = offer?.videoQuiz ?? [];
  const answers = parseAnswers(row.quiz_answers);
  const answeredCount = quizList.filter((question) => answers[question.id]).length;
  const correctCount = quizList.filter((question) => answers[question.id]?.correct).length;
  const next = quizList.find((question) => !answers[question.id] && watched >= question.atSecond) ?? null;
  const quizComplete = quizList.length === 0 || answeredCount >= quizList.length;
  return {
    status: row.status as string,
    watchedSeconds: watched,
    requiredSeconds: required,
    wallSeconds: wall,
    ready: Boolean(row.completed_at) || (watched >= required && wall >= required && quizComplete),
    completed: Boolean(row.completed_at),
    videoId: row.video_id as string,
    videoTitle: row.video_title as string,
    payoutCents: videoPayoutCents(offer, required, answers),
    quiz: quizList.length
      ? {
          total: quizList.length,
          answered: answeredCount,
          correct: correctCount,
          nextId: next?.id ?? null,
          answers,
        }
      : null,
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
  options: { replay?: boolean; resume?: boolean } = {},
): Promise<VideoProgress | null> {
  const row = await getVideoSessionByToken(token);
  if (!row) return null;
  const offer = await offerForSession(row.offer_id);
  if (row.completed_at) return progress(row, offer);

  const wallElapsed = Math.max(0, Math.floor(Number(row.wall_seconds ?? 0)));
  const wallDelta = Math.min(20, Math.max(0, Number(row.beat_delta ?? 0)));
  const previousPosition = Number(row.last_position_seconds ?? 0);
  const currentPosition = Math.max(0, Number(position) || 0);
  const forward = currentPosition - previousPosition;

  // A natural replay from the end of a short clip is not a seek. Reset the
  // player position anchor and keep the earned watch seconds so a longer
  // 90–180s target on a shorter clip is actually finishable.
  if (options.replay && currentPosition < 5 && forward < -1.5) {
    const replayRows = await query<any>(
      `update video_sessions
          set last_position_seconds = $2,
              last_heartbeat_at = now(),
              status = case when status = 'ready' then status else 'watching' end
        where id = $1 and completed_at is null
        returning *, extract(epoch from (now() - started_at))::float8 as wall_seconds,
                  extract(epoch from (now() - coalesce(last_heartbeat_at, started_at)))::float8 as beat_delta`,
      [row.id, currentPosition],
    );
    return progress(replayRows[0] ?? row, offer);
  }

  // A jump materially faster than real time (or backwards) is a seek/skip.
  // Restart both clocks so the full watch time has to be earned again. Keep
  // already-answered quiz questions: they were graded by the server.
  const expectedMax = Math.max(5, wallDelta + 3);
  // Use the same real-time cap after a resume too. A dropped pause heartbeat
  // followed by a retry can legitimately advance a few seconds; the old strict
  // 2.5s resume cap reset valid watches whenever one network request failed.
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
        returning *, extract(epoch from (now() - started_at))::float8 as wall_seconds,
                  extract(epoch from (now() - coalesce(last_heartbeat_at, started_at)))::float8 as beat_delta`,
      [row.id],
    );
    return { ...progress(resetRows[0] ?? row, offer), reset: true };
  }

  let watched = Number(row.watched_seconds ?? 0);
  if (playing && forward > 0 && forward <= expectedMax) {
    // Credit real elapsed time, not the player's jump distance. This keeps a
    // normal 1s heartbeat exact while 2x playback, scripted position jumps or
    // back-to-back requests can never earn faster than the server wall clock.
    // Rounding keeps a 0.95s beat from being lost, while tiny (<0.5s) beats
    // still credit zero.
    const credit = Math.min(wallDelta, forward + 0.35, 10);
    if (credit >= 0.5) watched += Math.round(credit);
  }
  watched = Math.min(watched, wallElapsed);

  const required = Number(row.required_seconds ?? 30);
  const quizList: VideoQuiz[] = offer?.videoQuiz ?? [];
  const shownAt = (() => {
    try {
      const parsed = typeof row.quiz_shown_at === 'string' ? JSON.parse(row.quiz_shown_at) : row.quiz_shown_at;
      return parsed && typeof parsed === 'object' ? ({ ...(parsed as Record<string, string>) } as Record<string, string>) : {};
    } catch {
      return {};
    }
  })();
  const answers = parseAnswers(row.quiz_answers);
  const freshQuestions = quizList.filter(
    (question) => !answers[question.id] && watched >= question.atSecond && !shownAt[question.id],
  );
  if (freshQuestions.length) {
    // Stamp with the database clock; the answer delay check compares against
    // Postgres now(), so Node's clock must not be mixed into that window.
    const dbNow = await one<{ now: Date | string }>(`select now() as now`).catch(() => null);
    const stamp = dbNow?.now ? new Date(dbNow.now).toISOString() : new Date().toISOString();
    for (const question of freshQuestions) shownAt[question.id] = stamp;
  }
  const quizComplete = quizList.length === 0 || quizList.every((question) => answers[question.id]);
  const ready = watched >= required && wallElapsed >= required && quizComplete;

  const updated = await query<any>(
    `update video_sessions
        set watched_seconds = $2,
            last_position_seconds = $3,
            last_heartbeat_at = now(),
            quiz_shown_at = $4::jsonb,
            status = case when $5 then 'ready' else status end
      where id = $1 and completed_at is null
      returning *, extract(epoch from (now() - started_at))::float8 as wall_seconds,
                extract(epoch from (now() - coalesce(last_heartbeat_at, started_at)))::float8 as beat_delta`,
    [row.id, watched, currentPosition, JSON.stringify(shownAt), ready],
  );

  return progress(updated[0] ?? { ...row, watched_seconds: watched, quiz_shown_at: JSON.stringify(shownAt) }, offer);
}

/**
 * Grades one mid-roll answer. Only accepted after the player has reached the
 * question point and after the question has actually been on screen briefly, so
 * a script cannot pre-answer. The first choice locks the question.
 */
export async function recordVideoAnswer(
  token: string,
  questionId: string,
  optionIndex: number,
): Promise<
  | { ok: true; progress: VideoProgress }
  | { ok: false; code: 'question_not_found' | 'not_unlocked' | 'already_answered' | 'too_fast' | 'bad_option'; error: string }
> {
  const row = await getVideoSessionByToken(token);
  if (!row) return { ok: false, code: 'question_not_found', error: 'Watch session not found.' };
  const offer = await offerForSession(row.offer_id);
  const question = offer?.videoQuiz?.find((item) => item.id === questionId);
  if (!question) return { ok: false, code: 'question_not_found', error: 'That question is not part of this video.' };
  const option = Math.trunc(Number(optionIndex));
  if (!Number.isFinite(option) || option < 0 || option >= question.options.length) {
    return { ok: false, code: 'bad_option', error: 'Pick one of the listed answers.' };
  }
  const answers = parseAnswers(row.quiz_answers);
  if (answers[questionId]) {
    if (answers[questionId].option === option) return { ok: true, progress: progress(row, offer) };
    return { ok: false, code: 'already_answered', error: 'This question is already locked in.' };
  }
  const watched = Number(row.watched_seconds ?? 0);
  if (watched < question.atSecond) {
    return { ok: false, code: 'not_unlocked', error: 'Keep watching — the question unlocks at its point in the video.' };
  }
  // Use the database clock for the "read the question" delay so a skewed
  // device clock cannot bypass it.
  const timing = await one<{ wait_seconds: number | null }>(
    `select extract(epoch from (now() - ((quiz_shown_at ->> $2::text)::timestamptz)))::float8 as wait_seconds
       from video_sessions where id = $1`,
    [row.id, questionId],
  ).catch(() => null);
  const wait = timing?.wait_seconds;
  if (wait === null || wait === undefined) {
    // The question was opened from a restored session before a heartbeat had
    // stamped it shown. Stamp it now and ask them to read it for a second.
    await query(
      `update video_sessions
          set quiz_shown_at = case when quiz_shown_at ->> $2::text is null
                                   then quiz_shown_at || jsonb_build_object($2::text, to_jsonb(now()))
                                   else quiz_shown_at end
        where id = $1`,
      [row.id, questionId],
    ).catch(() => undefined);
    return { ok: false, code: 'too_fast', error: 'Read the question for a second, then choose your answer.' };
  }
  if (wait < 1) {
    return { ok: false, code: 'too_fast', error: 'Read the question for a second, then choose your answer.' };
  }
  const correct = option === question.answer;
  const entry: StoredQuizAnswer = {
    option,
    correct,
    atSecond: question.atSecond,
    shownAt: row.quiz_shown_at?.[questionId] ?? null,
    answeredAt: new Date().toISOString(),
  };
  const nextAnswers = { ...answers, [questionId]: entry };
  const updated = await query<any>(
    `update video_sessions
        set quiz_answers = $2::jsonb
      where id = $1 and completed_at is null
        and not (quiz_answers ? $3::text)
      returning *, extract(epoch from (now() - started_at))::float8 as wall_seconds,
                extract(epoch from (now() - coalesce(last_heartbeat_at, started_at)))::float8 as beat_delta`,
    [row.id, JSON.stringify(nextAnswers), questionId],
  );
  if (!updated[0]) {
    const fresh = await getVideoSessionByToken(token);
    return { ok: true, progress: progress(fresh ?? row, offer) };
  }
  return { ok: true, progress: progress(updated[0], offer) };
}

async function offerForSession(offerId: string): Promise<Offer | undefined> {
  const { findOffer } = await import('./offers/catalog');
  return findOffer(offerId);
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
