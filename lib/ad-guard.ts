/**
 * Client-side ad guard. Monetag does not apply frequency limits to manual
 * show calls, so the app must do it. One ad can be open at a time, and a user
 * gets at most three ads per hour with a short gap between them.
 */
const LOCK_KEY = 'cashcade:ad:lock';
const HISTORY_KEY = 'cashcade:ad:history';
const LOCK_TTL_MS = 2 * 60_000;
const MIN_GAP_MS = 90_000;
const MAX_PER_HOUR = 3;

function readHistory(now: number): number[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((value) => Number(value))
      .filter((value) => Number.isFinite(value) && now - value < 60 * 60_000)
      .sort((a, b) => a - b);
  } catch {
    return [];
  }
}

function writeHistory(values: number[]) {
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(values.slice(-MAX_PER_HOUR)));
  } catch {
    /* private mode */
  }
}

export function canShowAd(now = Date.now()): boolean {
  if (typeof window === 'undefined') return false;
  const history = readHistory(now);
  if (history.length >= MAX_PER_HOUR) return false;
  const last = history[history.length - 1];
  return !last || now - last >= MIN_GAP_MS;
}

export function acquireAdLock(now = Date.now()): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const lock = Number(window.localStorage.getItem(LOCK_KEY) ?? 0);
    if (Number.isFinite(lock) && lock > 0 && now - lock < LOCK_TTL_MS) return false;
    window.localStorage.setItem(LOCK_KEY, String(now));
    return true;
  } catch {
    return true;
  }
}

export function releaseAdLock() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LOCK_KEY);
  } catch {
    /* private mode */
  }
}

export function markAdShown(now = Date.now()) {
  if (typeof window === 'undefined') return;
  writeHistory([...readHistory(now), now]);
}
