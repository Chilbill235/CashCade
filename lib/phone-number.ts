import type { CountryDial } from './country-calling-codes';

/**
 * Accepts a full international number (+15551234567) or a local number plus
 * the account/IP country, and returns E.164.
 */
export function normalizePhone(raw: string, defaultCountry?: CountryDial | null): string | null {
  let cleaned = raw.trim().replace(/[\s().-]/g, '');
  if (!cleaned) return null;
  if (cleaned.startsWith('00')) cleaned = `+${cleaned.slice(2)}`;
  if (cleaned.startsWith('+')) {
    return /^\+[1-9]\d{6,14}$/.test(cleaned) ? cleaned : null;
  }
  if (!/^\d+$/.test(cleaned) || !defaultCountry) return null;
  const national = cleaned.replace(/^0+/, '');
  if (!national) return null;
  const full = `+${defaultCountry.dial}${national}`;
  return /^\+[1-9]\d{6,14}$/.test(full) ? full : null;
}
