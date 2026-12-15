export const USD = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatCents(cents: number | bigint | string | null | undefined): string {
  const value = Number(cents ?? 0);
  return USD.format(value / 100);
}

export function centsToUsdString(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function parseUsdToCents(input: string | number): number {
  const value = typeof input === 'number' ? input : Number.parseFloat(String(input).replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round(value * 100);
}

export function signedAmount(cents: number): string {
  const prefix = cents > 0 ? '+' : cents < 0 ? '-' : '';
  return `${prefix}${formatCents(Math.abs(cents))}`;
}

export function shortId(id: string): string {
  return id.replace(/-/g, '').slice(0, 8).toUpperCase();
}

/** Crypto amounts are often tiny; keep enough precision without a long tail. */
export function formatCryptoAmount(value: number | null | undefined, ticker: string): string {
  if (value == null || !Number.isFinite(Number(value))) return 'Not recorded';
  const amount = Number(value);
  return `${amount.toLocaleString('en-US', {
    maximumFractionDigits: amount >= 1 ? 6 : 8,
  })} ${ticker}`;
}

const two = (value: number) => (value < 10 ? `0${value}` : String(value));

/**
 * A count that keeps counting: seconds until it makes a minute, then minutes
 * and seconds, then hours and minutes, then days and hours.
 *
 * Timestamps in the future count down ("in 2m 03s"), so the same formatter
 * drives cooldowns, expires-at labels and "updated 4s ago" alike. Callers that
 * render this on screen re-render once a second (see `<LiveTime />`).
 */
export function formatElapsed(input: string | Date | null | undefined, now = Date.now()): string {
  if (!input) return '—';
  const date = typeof input === 'string' ? new Date(input) : input;
  const time = date.getTime();
  if (!Number.isFinite(time)) return '—';

  const diff = time - now;
  const future = diff > 1_000;
  const abs = Math.abs(diff);
  const say = (text: string) => (future ? `in ${text}` : `${text} ago`);

  if (abs < 5_000) return future ? 'in a moment' : 'just now';
  const seconds = Math.floor(abs / 1_000);
  if (seconds < 60) return say(`${seconds}s`);
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return say(`${minutes}m ${two(seconds % 60)}s`);
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return say(`${hours}h ${two(minutes % 60)}m`);
  const days = Math.floor(hours / 24);
  if (days < 7) return say(`${days}d ${two(hours % 24)}h`);
  return future ? `on ${formatDate(date)}` : formatDate(date);
}

export function relativeTime(input: string | Date | null | undefined): string {
  if (!input) return '—';
  const date = typeof input === 'string' ? new Date(input) : input;
  const diff = date.getTime() - Date.now();
  const abs = Math.abs(diff);
  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ['year', 31_536_000_000],
    ['month', 2_592_000_000],
    ['day', 86_400_000],
    ['hour', 3_600_000],
    ['minute', 60_000],
  ];
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  for (const [unit, ms] of units) {
    if (abs >= ms) return rtf.format(Math.round(diff / ms), unit);
  }
  return 'just now';
}

export function formatDateTime(input: string | Date | null | undefined): string {
  if (!input) return '—';
  const date = typeof input === 'string' ? new Date(input) : input;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function formatDate(input: string | Date | null | undefined): string {
  if (!input) return '—';
  const date = typeof input === 'string' ? new Date(input) : input;
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
}
