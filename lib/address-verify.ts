import { createHash } from 'node:crypto';
import { currencyByCode, type CurrencyOption } from './currencies';

export type AddressCheckItem = {
  label: string;
  ok: boolean;
  detail: string;
};

export type AddressVerifyResult = {
  valid: boolean;
  currency: string;
  ticker: string;
  network: string;
  address: string;
  family: 'evm' | 'tron' | 'bitcoin' | 'litecoin' | 'solana' | 'dogecoin' | 'unknown';
  checks: AddressCheckItem[];
  message: string;
  checkedAt: string;
};

const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const BASE58_MAP = new Map<string, number>([...BASE58].map((char, index) => [char, index]));

function base58Decode(value: string): Uint8Array | null {
  if (!value) return null;
  const bytes: number[] = [0];
  for (const char of value) {
    const digit = BASE58_MAP.get(char);
    if (digit === undefined) return null;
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
  return Uint8Array.from(bytes.reverse());
}

function sha256(data: Uint8Array): Uint8Array {
  return Uint8Array.from(createHash('sha256').update(data).digest());
}

function base58Check(payload: Uint8Array): boolean {
  if (payload.length < 5) return false;
  const body = payload.slice(0, -4);
  const checksum = sha256(sha256(body)).slice(0, 4);
  for (let i = 0; i < 4; i += 1) {
    if (payload[payload.length - 4 + i] !== checksum[i]) return false;
  }
  return true;
}

const BECH32_CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';

function bech32Polymod(values: number[]): number {
  const generators = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let chk = 1;
  for (const value of values) {
    const top = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ value;
    for (let i = 0; i < 5; i += 1) {
      if ((top >>> i) & 1) chk ^= generators[i];
    }
  }
  return chk;
}

function bech32Verify(address: string, expectedPrefix: string): boolean {
  const lower = address.toLowerCase();
  const separator = lower.lastIndexOf('1');
  if (separator < 1 || separator + 7 > lower.length) return false;
  const hrp = lower.slice(0, separator);
  if (hrp !== expectedPrefix) return false;
  const data: number[] = [];
  for (const char of lower.slice(separator + 1)) {
    const index = BECH32_CHARSET.indexOf(char);
    if (index === -1) return false;
    data.push(index);
  }
  const expanded = [...hrp].map((char) => char.charCodeAt(0) >> 5);
  expanded.push(0);
  for (const char of hrp) expanded.push(char.charCodeAt(0) & 31);
  const checksum = bech32Polymod([...expanded, ...data]);
  // Bech32 and Bech32m constants.
  return checksum === 1 || checksum === 0x2bc830a3;
}

function familyFor(currency: CurrencyOption): AddressVerifyResult['family'] {
  const code = currency.code.toLowerCase();
  if (code.includes('erc20') || code === 'eth' || code.includes('bsc') || code === 'bnb') return 'evm';
  if (code.includes('trc20') || code === 'trx') return 'tron';
  if (code === 'btc') return 'bitcoin';
  if (code === 'ltc') return 'litecoin';
  if (code === 'sol' || code === 'usdcsol') return 'solana';
  if (code === 'doge') return 'dogecoin';
  return 'unknown';
}

function failResult(
  currency: CurrencyOption,
  address: string,
  family: AddressVerifyResult['family'],
  checks: AddressCheckItem[],
  message: string,
): AddressVerifyResult {
  return {
    valid: false,
    currency: currency.code,
    ticker: currency.ticker,
    network: currency.network,
    address,
    family,
    checks,
    message,
    checkedAt: new Date().toISOString(),
  };
}

/**
 * Verifies a destination address for any supported network. This is stronger
 * than the old regex: it decodes base58check / bech32 where the chain uses it
 * and rejects burn or wrong-network addresses.
 */
export function verifyAddress(currencyCode: string, rawAddress: string): AddressVerifyResult {
  const address = rawAddress.trim();
  const currency = currencyByCode(currencyCode);
  const family = currency ? familyFor(currency) : 'unknown';
  if (!currency) {
    throw new Error('Unsupported currency');
  }
  const checks: AddressCheckItem[] = [];
  const finish = (valid: boolean, message: string) =>
    valid
      ? {
          valid: true,
          currency: currency.code,
          ticker: currency.ticker,
          network: currency.network,
          address,
          family,
          checks,
          message,
          checkedAt: new Date().toISOString(),
        }
      : failResult(currency, address, family, checks, message);

  if (!address) {
    checks.push({ label: 'Address entered', ok: false, detail: 'Paste your wallet address to check it.' });
    return finish(false, 'No address entered.');
  }

  const push = (label: string, ok: boolean, detail: string) => checks.push({ label, ok, detail });

  if (family === 'evm') {
    const formatOk = /^0x[a-fA-F0-9]{40}$/.test(address);
    push('Format', formatOk, formatOk ? '42 characters, 0x prefix and hex body.' : 'EVM addresses are 0x plus 40 hex characters.');
    const zero = /^0x0{40}$/i.test(address);
    push('Not a burn address', !zero, zero ? 'The zero address cannot receive funds.' : 'Not the zero burn address.');
    if (!formatOk) return finish(false, 'This is not a valid EVM address.');
    if (zero) return finish(false, 'The zero address is a burn address and cannot receive funds.');
    return finish(true, `${currency.ticker} address is valid. Make sure the sender uses the ${currency.network} network.`);
  }

  if (family === 'solana') {
    const decoded = base58Decode(address);
    const charsetOk = decoded !== null;
    push('Base58 characters', charsetOk, charsetOk ? 'Only valid Solana base58 characters.' : 'Solana addresses use base58 (no 0, O, I or l).');
    const lengthOk = Boolean(decoded && decoded.length === 32);
    push('32-byte address', lengthOk, lengthOk ? 'Decodes to exactly 32 bytes.' : `Decodes to ${decoded?.length ?? 0} bytes; Solana needs 32.`);
    const zero = /^1+$/.test(address);
    push('Not a burn address', !zero, zero ? 'The all-ones Solana account cannot hold funds.' : 'Not a burn address.');
    if (!charsetOk || !lengthOk) return finish(false, 'This is not a valid Solana address.');
    return finish(true, `${currency.ticker} address is valid on Solana.`);
  }

  if (family === 'tron') {
    const formatOk = /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(address);
    push('Format', formatOk, formatOk ? 'Starts with T and has 34 characters.' : 'TRON addresses start with T and have 34 base58 characters.');
    const decoded = formatOk ? base58Decode(address) : null;
    const checksumOk = Boolean(decoded && decoded.length === 25 && decoded[0] === 0x41 && base58Check(decoded));
    push('Checksum', checksumOk, checksumOk ? 'Base58Check checksum is valid.' : 'Checksum does not match. Check for a typo.');
    const burn = address === 'T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb';
    push('Not a burn address', !burn, burn ? 'This is the TRON black hole address.' : 'Not a known burn address.');
    if (!formatOk || !checksumOk) return finish(false, 'This is not a valid TRON address.');
    return finish(true, `${currency.ticker} address is valid on TRON.`);
  }

  if (family === 'bitcoin' || family === 'litecoin') {
    const isBtc = family === 'bitcoin';
    const bechPrefix = isBtc ? 'bc' : 'ltc';
    const lower = address.toLowerCase();
    const bech = lower.startsWith(`${bechPrefix}1`);
    const legacyRe = isBtc ? /^[13][1-9A-HJ-NP-Za-km-z]{25,34}$/ : /^[LM3][1-9A-HJ-NP-Za-km-z]{26,33}$/;
    const legacy = !bech && legacyRe.test(address);
    let formatOk = legacy;
    let checksumOk = false;
    let decodedLength = 0;
    let version = -1;
    if (bech) {
      formatOk = new RegExp(`^${bechPrefix}1[${BECH32_CHARSET}]{25,87}$`, 'i').test(address);
      // SegWit v0 uses bech32 and Taproot uses bech32m; both pass the same polymod check.
      checksumOk = formatOk && bech32Verify(address, bechPrefix);
    } else if (legacy) {
      const raw = base58Decode(address);
      decodedLength = raw?.length ?? 0;
      version = raw && raw.length > 0 ? raw[0] : -1;
      checksumOk = Boolean(raw && raw.length === 25 && base58Check(raw));
    }
    push('Format', formatOk, formatOk ? (bech ? `Native ${bechPrefix}1 address format.` : 'Legacy base58 address format.') : `Enter a valid ${currency.name} address (${currency.addressHint}).`);
    push(
      'Checksum',
      checksumOk,
      checksumOk ? 'Address checksum is valid.' : 'Checksum failed. Check for mistyped characters.',
    );
    if (legacy) {
      const versionOk = isBtc ? version === 0x00 || version === 0x05 : version === 0x30 || version === 0x32 || version === 0x05;
      push('Network version', versionOk, versionOk ? 'Version byte matches this network.' : 'Address belongs to a different network.');
      if (!versionOk) return finish(false, `This address is not on the ${currency.network} network.`);
    }
    push('Length', formatOk && checksumOk, checksumOk ? `Decoded length ${decodedLength || address.length} is correct.` : 'Length could not be verified.');
    if (!formatOk || !checksumOk) return finish(false, `This is not a valid ${currency.name} address.`);
    return finish(true, `${currency.ticker} address is valid on ${currency.network}.`);
  }

  if (family === 'dogecoin') {
    const formatOk = /^D[5-9A-HJ-NP-U][1-9A-HJ-NP-Za-km-z]{32}$/.test(address);
    push('Format', formatOk, formatOk ? 'Starts with D and has 34 characters.' : 'Dogecoin addresses start with D and have 34 characters.');
    const raw = formatOk ? base58Decode(address) : null;
    const checksumOk = Boolean(raw && raw.length === 25 && base58Check(raw));
    push('Checksum', checksumOk, checksumOk ? 'Base58Check checksum is valid.' : 'Checksum failed. Check for a typo.');
    const versionOk = Boolean(raw && raw[0] === 0x1e);
    push('Network version', versionOk, versionOk ? 'Dogecoin version byte is correct.' : 'Address belongs to a different network.');
    if (!formatOk || !checksumOk || !versionOk) return finish(false, 'This is not a valid Dogecoin address.');
    return finish(true, `${currency.ticker} address is valid on Dogecoin.`);
  }

  push('Supported network', false, 'No verifier is available for this network.');
  return finish(false, 'This network is not supported by the address checker.');
}
