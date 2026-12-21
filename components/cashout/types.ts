export type Currency = {
  code: string;
  ticker: string;
  name: string;
  network: string;
  icon: string;
  iconPath: string;
  brand: string;
  addressHint: string;
  minCents: number;
  feeCents: number;
  arrivalMinutes: number;
};

export type Meta = {
  rule: {
    minCents: number;
    firstCashout: boolean;
    ownerBypass: boolean;
    percent: number;
    percentMinCents: number;
    label: string;
    detail: string;
  };
  balanceCents: number;
  cashoutCount: number;
  lifetimeEarnedCents: number;
  providers: {
    nowpayments: boolean;
    demoPayouts: boolean;
    push: boolean;
    database: boolean;
    payoutAuth?: boolean;
    payoutAuthError?: string | null;
    payoutAuthCode?: string | null;
  };
  currencies: Currency[];
};

export type SavedAddress = {
  id: string;
  currency: string;
  address: string;
  label: string | null;
  isDefault: boolean;
};

/** Keep one decimal point and at most two decimal places while typing. */
export function sanitizeAmount(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  const [whole, ...rest] = cleaned.split('.');
  if (!rest.length) return whole;
  return `${whole}.${rest.join('').slice(0, 2)}`;
}

export type AddressCheck = {
  state: 'empty' | 'short' | 'valid' | 'warning';
  /** Shown for a full-length address that does not match the network format. */
  message: string | null;
  /** Shown when the address matches the network format. */
  validLabel: string | null;
};

type AddressRule = { re: RegExp; warning: string; validLabel: string };

const EVM_RULE: AddressRule = {
  re: /^0x[a-fA-F0-9]{40}$/,
  warning: 'Ethereum-style addresses start with 0x and have 42 characters.',
  validLabel: 'Valid EVM address (42 chars)',
};

function ruleFor(currency: Currency): AddressRule | null {
  const code = currency.code.toLowerCase();
  if (code.includes('trc20') || code === 'trx') {
    return {
      re: /^T[1-9A-HJ-NP-Za-km-z]{33}$/,
      warning: 'TRON addresses usually start with T and have 34 characters.',
      validLabel: 'Valid TRON address (34 chars)',
    };
  }
  if (code.includes('erc20') || code === 'eth' || code.includes('bsc') || code === 'bnb') return EVM_RULE;
  if (code === 'btc') {
    return {
      re: /^(bc1[a-z0-9]{25,62}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/,
      warning: 'Bitcoin addresses start with bc1, 1 or 3.',
      validLabel: 'Valid Bitcoin address',
    };
  }
  if (code === 'ltc') {
    return {
      re: /^(ltc1[a-z0-9]{25,62}|[LM3][a-km-zA-HJ-NP-Z1-9]{26,33})$/,
      warning: 'Litecoin addresses start with ltc1, L, M or 3.',
      validLabel: 'Valid Litecoin address',
    };
  }
  if (code === 'sol' || code === 'usdcsol') {
    return {
      re: /^[1-9A-HJ-NP-Za-km-z]{32,44}$/,
      warning: 'Solana addresses use 32 to 44 base58 characters.',
      validLabel: 'Valid Solana address',
    };
  }
  if (code === 'doge') {
    return {
      re: /^D[5-9A-HJ-NP-U][1-9A-HJ-NP-Za-km-z]{32}$/,
      warning: 'Dogecoin addresses start with D and have 34 characters.',
      validLabel: 'Valid Dogecoin address',
    };
  }
  return null;
}

/** A light format check. It warns, but never blocks a valid address. */
export function checkAddress(currency: Currency | undefined, value: string): AddressCheck {
  const trimmed = value.trim();
  if (!trimmed) return { state: 'empty', message: null, validLabel: null };
  const rule = currency ? ruleFor(currency) : null;
  if (!rule) {
    return trimmed.length >= 20
      ? { state: 'valid', message: null, validLabel: null }
      : { state: 'short', message: null, validLabel: null };
  }
  if (rule.re.test(trimmed)) {
    if (codeIsSolana(currency)) {
      const length = base58ByteLength(trimmed);
      if (length !== 32) {
        return {
          state: 'warning',
          message: 'Solana addresses must decode to exactly 32 bytes. Check the address for a typo.',
          validLabel: null,
        };
      }
    }
    return { state: 'valid', message: null, validLabel: rule.validLabel };
  }
  if (trimmed.length < 20) return { state: 'short', message: null, validLabel: null };
  return { state: 'warning', message: rule.warning, validLabel: null };
}

const B58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

/** Decoded byte length of a base58 string, or null when it has invalid characters. */
function base58ByteLength(value: string): number | null {
  const bytes: number[] = [0];
  for (const char of value) {
    const digit = B58_ALPHABET.indexOf(char);
    if (digit === -1) return null;
    let carry = digit;
    for (let i = 0; i < bytes.length; i += 1) {
      const next = bytes[i] * 58 + carry;
      bytes[i] = next & 0xff;
      carry = next >> 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  for (const char of value) {
    if (char === '1') bytes.push(0);
    else break;
  }
  return bytes.length;
}

const EVM_RE = /^0x[a-fA-F0-9]{40}$/;
const TRON_RE = /^T[1-9A-HJ-NP-Za-km-z]{33}$/;
const SOL_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

function codeIsSolana(currency: Currency | undefined): boolean {
  if (!currency) return false;
  const code = currency.code.toLowerCase();
  return code === 'sol' || code === 'usdcsol';
}

function isSolanaCurrency(currency: Currency): boolean {
  return codeIsSolana(currency);
}

function isEvmCurrency(currency: Currency): boolean {
  const code = currency.code.toLowerCase();
  return code.includes('erc20') || code === 'eth' || code.includes('bsc') || code === 'bnb';
}

function isTronCurrency(currency: Currency): boolean {
  const code = currency.code.toLowerCase();
  return code.includes('trc20') || code === 'trx';
}

/**
 * When the pasted address clearly belongs to another family (`0x…` while a
 * TRON network is selected, or a `T…` address while an EVM network is
 * selected), offer the network that actually accepts it.
 */
export function smartNetworkSuggestion(
  currency: Currency | undefined,
  currencies: Currency[],
  value: string,
): Currency | null {
  const trimmed = value.trim();
  if (!currency || !trimmed) return null;

  if (EVM_RE.test(trimmed) && !isEvmCurrency(currency)) {
    const candidates = currencies.filter(isEvmCurrency);
    for (const preferred of ['usdterc20', 'eth', 'bnbbsc']) {
      const match = candidates.find((item) => item.code === preferred);
      if (match) return match;
    }
    return candidates[0] ?? null;
  }

  if (TRON_RE.test(trimmed) && !isTronCurrency(currency)) {
    const candidates = currencies.filter(isTronCurrency);
    for (const preferred of ['usdttrc20', 'trx']) {
      const match = candidates.find((item) => item.code === preferred);
      if (match) return match;
    }
    return candidates[0] ?? null;
  }

  if (SOL_RE.test(trimmed) && base58ByteLength(trimmed) === 32 && !isSolanaCurrency(currency)) {
    const candidates = currencies.filter(isSolanaCurrency);
    for (const preferred of ['sol', 'usdcsol']) {
      const match = candidates.find((item) => item.code === preferred);
      if (match) return match;
    }
    return candidates[0] ?? null;
  }

  return null;
}
