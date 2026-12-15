import { HttpError } from './api';
import { one, query } from './db';
import { randomToken } from './crypto';
import { recordAppEvent } from './apps';
import { findOffer, type Offer } from './offers/catalog';

export type GameEventRow = { event: string; level: number | null; at: string };

export type GameState = {
  sessionId: string;
  campaign: string;
  levels: number;
  secondsPerLevel: number;
  instructions: string;
  requiredEvents: string[];
  events: GameEventRow[];
  maxLevel: number;
  missingEvents: string[];
  completed: boolean;
};

function requireGame(slug: string): Offer {
  const offer = findOffer(slug);
  if (!offer || offer.kind !== 'game' || !offer.game) {
    throw new HttpError(404, 'This is not a built-in game offer.', 'not_found');
  }
  return offer;
}

export async function getGameState(accountId: string, slug: string, sessionId: string): Promise<GameState> {
  const offer = requireGame(slug);
  const config = offer.game!;
  const required = offer.requiredEvents?.length ? offer.requiredEvents : ['install', 'open', 'level_complete'];
  const rows = await query<{ event: string; level: number | null; created_at: string }>(
    `select event, level, created_at
       from app_events
      where account_id = $1 and campaign = $2 and tracking_id = $3 and source = 'game'
      order by created_at asc, id asc`,
    [accountId, slug, sessionId],
  );
  if (!rows.length) throw new HttpError(404, 'Game session not found. Start the game again.', 'session_not_found');

  const seen = new Set(rows.map((row) => row.event));
  const maxLevel = rows
    .filter((row) => row.event === 'level_complete')
    .reduce((max, row) => Math.max(max, Number(row.level ?? 0)), 0);
  const hasLevel = maxLevel >= config.levels;
  const missing = required.filter((event) => (event === 'level_complete' ? !hasLevel : !seen.has(event)));

  return {
    sessionId,
    campaign: slug,
    levels: config.levels,
    secondsPerLevel: config.secondsPerLevel,
    instructions: config.instructions,
    requiredEvents: required,
    events: rows.map((row) => ({
      event: row.event,
      level: row.level ?? null,
      at: new Date(row.created_at).toISOString(),
    })),
    maxLevel,
    missingEvents: missing,
    completed: missing.length === 0,
  };
}

export async function startGameSession(accountId: string, slug: string, _offer?: Offer): Promise<GameState> {
  requireGame(slug);
  const sessionId = randomToken(16);
  // Install = the player launched the built-in game; open = first active frame.
  await recordAppEvent({ accountId, campaign: slug, event: 'install', trackingId: sessionId, source: 'game' });
  await recordAppEvent({ accountId, campaign: slug, event: 'open', trackingId: sessionId, source: 'game' });
  return getGameState(accountId, slug, sessionId);
}

export async function recordGameLevel(
  accountId: string,
  slug: string,
  sessionId: string,
  level: number,
): Promise<GameState> {
  const offer = requireGame(slug);
  const config = offer.game!;
  const state = await getGameState(accountId, slug, sessionId);
  if (level < 1 || level > config.levels) {
    throw new HttpError(422, `Level must be between 1 and ${config.levels}.`, 'bad_level');
  }
  const expected = state.maxLevel + 1;
  if (level !== expected) {
    throw new HttpError(409, `Complete levels in order — level ${expected} is next.`, 'out_of_order');
  }

  // Real elapsed play time, checked against the database clock.
  const timing = await one<{ elapsed: number }>(
    `select extract(epoch from (now() - min(created_at)))::float8 as elapsed
       from app_events
      where account_id = $1 and campaign = $2 and tracking_id = $3 and source = 'game'`,
    [accountId, slug, sessionId],
  );
  const elapsed = Math.max(0, Number(timing?.elapsed ?? 0));
  const minimumSeconds = Math.max(1, config.secondsPerLevel) * level;
  if (elapsed < minimumSeconds) {
    const wait = Math.ceil(minimumSeconds - elapsed);
    throw new HttpError(425, `Keep playing for ${wait} more second${wait === 1 ? '' : 's'} to log level ${level}.`, 'too_fast');
  }

  await recordAppEvent({
    accountId,
    campaign: slug,
    event: 'level_complete',
    level,
    trackingId: sessionId,
    source: 'game',
  });
  return getGameState(accountId, slug, sessionId);
}
