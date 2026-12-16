import { CURRENCIES, type CurrencyOption } from './currencies';
import { formatCents } from './format';

/**
 * Display model for the supported payout rails. Everything is derived from
 * CURRENCIES (the same source `/dashboard/cashout` uses), so a new coin or a
 * changed network fee flows to the homepage marquee, hero and cashout preview.
 */
export type CryptoNetworkView = {
  id: string;
  code: string;
  symbol: string;
  network: string;
  name: string;
  accentHex: string;
  iconPath: string;
  badge: string | null;
  estFee: string;
  estArrival: string;
  shortFee: string;
  shortArrival: string;
  explorerHost: string;
  feeCents: number;
  arrivalMinutes: number;
  minCents: number;
};

const MIN_FEE = Math.min(...CURRENCIES.map((currency) => currency.feeCents));
const MIN_ARRIVAL = Math.min(...CURRENCIES.map((currency) => currency.arrivalMinutes));

function explorerHost(currency: CurrencyOption): string {
  try {
    const url = new URL(currency.explorer('preview'));
    return url.hostname.replace(/^www\./, '');
  } catch {
    return 'explorer';
  }
}

function badgeFor(currency: CurrencyOption): string | null {
  if (currency.arrivalMinutes === MIN_ARRIVAL) return `INSTANT ~${currency.arrivalMinutes}M`;
  if (currency.feeCents === MIN_FEE) return 'LOWEST FEE';
  if (currency.arrivalMinutes <= 3) return `FAST ~${currency.arrivalMinutes}M`;
  return null;
}

export const CRYPTO_NETWORKS: CryptoNetworkView[] = CURRENCIES.map((currency) => ({
  id: currency.code,
  code: currency.code,
  symbol: currency.ticker,
  network: currency.network,
  name: currency.name,
  accentHex: currency.brand,
  iconPath: currency.iconPath,
  badge: badgeFor(currency),
  estFee: `~${formatCents(currency.feeCents)}`,
  estArrival: `~${currency.arrivalMinutes} min`,
  shortFee: `~${formatCents(currency.feeCents)}`,
  shortArrival: `~${currency.arrivalMinutes}m`,
  explorerHost: explorerHost(currency),
  feeCents: currency.feeCents,
  arrivalMinutes: currency.arrivalMinutes,
  minCents: currency.minCents,
}));

/** Three rails that make the settlement preview feel fast, cheap and widely known. */
export const SETTLEMENT_PREVIEW_IDS = ['usdttrc20', 'sol', 'btc'] as const;

export const SETTLEMENT_PREVIEW_NETWORKS: CryptoNetworkView[] = SETTLEMENT_PREVIEW_IDS.map((id) =>
  CRYPTO_NETWORKS.find((network) => network.id === id),
).filter((network): network is CryptoNetworkView => Boolean(network));

export function networkByCode(code: string): CryptoNetworkView | undefined {
  return CRYPTO_NETWORKS.find((network) => network.code === code.toLowerCase());
}
