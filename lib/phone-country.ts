import { clientIp } from './api';
import { lookupIpIntel } from './device';
import { DEFAULT_COUNTRY, findCountry, type CountryDial } from './country-calling-codes';

export type PhoneCountrySource = 'account' | 'ip' | 'default';

export type ResolvedPhoneCountry = CountryDial & {
  source: PhoneCountrySource;
};

function headerCountry(headers: Headers): string | null {
  const candidates = [
    headers.get('x-vercel-ip-country'),
    headers.get('cf-ipcountry'),
    headers.get('x-country-code'),
    headers.get('x-geo-country'),
  ];
  for (const candidate of candidates) {
    const country = findCountry(candidate);
    if (country) return country.iso;
  }
  return null;
}

/**
 * Picks the default phone country: the country saved on the account (sign-up
 * profile) first, then the edge/CDN country header, then the current IP lookup.
 */
export async function resolvePhoneCountry(
  req: Request,
  accountCountry?: string | null,
): Promise<ResolvedPhoneCountry> {
  const saved = findCountry(accountCountry);
  if (saved) return { ...saved, source: 'account' };

  const fromHeader = findCountry(headerCountry(req.headers));
  if (fromHeader) return { ...fromHeader, source: 'ip' };

  const ip = clientIp(req);
  const intel = await lookupIpIntel(ip).catch(() => null);
  const fromIp = findCountry(intel?.country);
  if (fromIp) return { ...fromIp, source: 'ip' };

  return { ...DEFAULT_COUNTRY, source: 'default' };
}
