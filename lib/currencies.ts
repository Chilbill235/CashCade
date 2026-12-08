export type CurrencyOption = {
  code: string;
  name: string;
  network: string;
  ticker: string;
  /** Glyph fallback for text-only surfaces (emails, plain-text receipts). */
  icon: string;
  /** Official coin mark served from /public/crypto. */
  iconPath: string;
  /** Brand color, used for icon rings and selected states. */
  brand: string;
  decimals: number;
  addressPattern: RegExp;
  addressHint: string;
  explorer: (hash: string) => string;
  minCents: number;
  /** Typical provider network fee, in cents, shown as an estimate before sending. */
  feeCents: number;
  /** Typical confirmation time in minutes. */
  arrivalMinutes: number;
};

const evm = /^0x[a-fA-F0-9]{40}$/;

export const CURRENCIES: CurrencyOption[] = [
  {
    code: 'usdttrc20',
    ticker: 'USDT',
    name: 'Tether USD',
    network: 'TRC20',
    icon: '₮',
    iconPath: '/crypto/usdt.svg',
    brand: '#26A17B',
    decimals: 6,
    addressPattern: /^T[1-9A-HJ-NP-Za-km-z]{33}$/,
    addressHint: 'Starts with T, 34 characters',
    explorer: (hash) => `https://tronscan.org/#/transaction/${hash}`,
    minCents: 1_000,
    feeCents: 90,
    arrivalMinutes: 3,
  },
  {
    code: 'usdterc20',
    ticker: 'USDT',
    name: 'Tether USD',
    network: 'ERC20',
    icon: '₮',
    iconPath: '/crypto/usdt.svg',
    brand: '#26A17B',
    decimals: 6,
    addressPattern: evm,
    addressHint: '0x followed by 40 hex characters',
    explorer: (hash) => `https://etherscan.io/tx/${hash}`,
    minCents: 1_500,
    feeCents: 320,
    arrivalMinutes: 6,
  },
  {
    code: 'btc',
    ticker: 'BTC',
    name: 'Bitcoin',
    network: 'Bitcoin',
    icon: '₿',
    iconPath: '/crypto/btc.svg',
    brand: '#F7931A',
    decimals: 8,
    addressPattern: /^(bc1[a-zA-HJ-NP-Z0-9]{25,62}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/,
    addressHint: 'bc1… or legacy 1…/3… address',
    explorer: (hash) => `https://mempool.space/tx/${hash}`,
    minCents: 1_500,
    feeCents: 180,
    arrivalMinutes: 30,
  },
  {
    code: 'eth',
    ticker: 'ETH',
    name: 'Ethereum',
    network: 'Ethereum',
    icon: 'Ξ',
    iconPath: '/crypto/eth.svg',
    brand: '#627EEA',
    decimals: 18,
    addressPattern: evm,
    addressHint: '0x followed by 40 hex characters',
    explorer: (hash) => `https://etherscan.io/tx/${hash}`,
    minCents: 1_500,
    feeCents: 260,
    arrivalMinutes: 6,
  },
  {
    code: 'ltc',
    ticker: 'LTC',
    name: 'Litecoin',
    network: 'Litecoin',
    icon: 'Ł',
    iconPath: '/crypto/ltc.svg',
    brand: '#345D9D',
    decimals: 8,
    addressPattern: /^(ltc1[a-z0-9]{25,62}|[LM3][a-km-zA-HJ-NP-Z1-9]{26,33})$/,
    addressHint: 'ltc1… or L…/M… address',
    explorer: (hash) => `https://blockchair.com/litecoin/transaction/${hash}`,
    minCents: 1_000,
    feeCents: 25,
    arrivalMinutes: 15,
  },
  {
    code: 'sol',
    ticker: 'SOL',
    name: 'Solana',
    network: 'Solana',
    icon: '◎',
    iconPath: '/crypto/sol.svg',
    brand: '#9945FF',
    decimals: 9,
    addressPattern: /^[1-9A-HJ-NP-Za-km-z]{32,44}$/,
    addressHint: 'Base58, 32–44 characters',
    explorer: (hash) => `https://solscan.io/tx/${hash}`,
    minCents: 1_000,
    feeCents: 12,
    arrivalMinutes: 2,
  },
  {
    code: 'doge',
    ticker: 'DOGE',
    name: 'Dogecoin',
    network: 'Dogecoin',
    icon: 'Ð',
    iconPath: '/crypto/doge.svg',
    brand: '#C2A633',
    decimals: 8,
    addressPattern: /^D[5-9A-HJ-NP-U][1-9A-HJ-NP-Za-km-z]{32}$/,
    addressHint: 'Starts with D, 34 characters',
    explorer: (hash) => `https://blockchair.com/dogecoin/transaction/${hash}`,
    minCents: 1_000,
    feeCents: 30,
    arrivalMinutes: 10,
  },
  {
    code: 'trx',
    ticker: 'TRX',
    name: 'TRON',
    network: 'TRON',
    icon: '◈',
    iconPath: '/crypto/trx.svg',
    brand: '#EB0029',
    decimals: 6,
    addressPattern: /^T[1-9A-HJ-NP-Za-km-z]{33}$/,
    addressHint: 'Starts with T, 34 characters',
    explorer: (hash) => `https://tronscan.org/#/transaction/${hash}`,
    minCents: 1_000,
    feeCents: 60,
    arrivalMinutes: 3,
  },
  {
    code: 'bnbbsc',
    ticker: 'BNB',
    name: 'BNB',
    network: 'BSC',
    icon: '⬡',
    iconPath: '/crypto/bnb.svg',
    brand: '#F3BA2F',
    decimals: 8,
    addressPattern: evm,
    addressHint: '0x followed by 40 hex characters',
    explorer: (hash) => `https://bscscan.com/tx/${hash}`,
    minCents: 1_000,
    feeCents: 18,
    arrivalMinutes: 3,
  },
  {
    code: 'usdcsol',
    ticker: 'USDC',
    name: 'USD Coin',
    network: 'Solana',
    icon: '$',
    iconPath: '/crypto/usdc.svg',
    brand: '#2775CA',
    decimals: 6,
    addressPattern: /^[1-9A-HJ-NP-Za-km-z]{32,44}$/,
    addressHint: 'Base58, 32–44 characters',
    explorer: (hash) => `https://solscan.io/tx/${hash}`,
    minCents: 1_000,
    feeCents: 12,
    arrivalMinutes: 2,
  },
];

export function currencyByCode(code: string): CurrencyOption | undefined {
  return CURRENCIES.find((currency) => currency.code === code.toLowerCase());
}

/** Logo path for a stored currency code; null when the code is unknown. */
export function currencyIconPath(code: string): string | null {
  return currencyByCode(code)?.iconPath ?? null;
}

export function explorerFor(code: string, hash: string): string | null {
  const currency = currencyByCode(code);
  return currency && hash ? currency.explorer(hash) : null;
}

export const WITHDRAWAL_STATUS = {
  queued: { label: 'Queued', tone: 'amber', step: 0, note: 'Waiting for payout engine' },
  processing: { label: 'Processing', tone: 'blue', step: 1, note: 'Payout is being signed' },
  sent: { label: 'Sent', tone: 'violet', step: 2, note: 'Broadcast to the blockchain' },
  completed: { label: 'Completed', tone: 'mint', step: 3, note: 'Confirmed on-chain' },
  failed: { label: 'Failed', tone: 'red', step: -1, note: 'Payout failed and funds returned' },
  cancelled: { label: 'Cancelled', tone: 'slate', step: -1, note: 'Cancelled before payout' },
} as const;

export type WithdrawalStatus = keyof typeof WITHDRAWAL_STATUS;

export const WITHDRAWAL_STEPS = ['Requested', 'Processing', 'Broadcast', 'Confirmed'];

export function statusMeta(status: string) {
  return WITHDRAWAL_STATUS[(status as WithdrawalStatus) in WITHDRAWAL_STATUS ? (status as WithdrawalStatus) : 'queued'];
}
