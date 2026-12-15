import { one } from './db';
import { readPayload, signPayload } from './crypto';
import { currencyByCode, explorerFor } from './currencies';

export function receiptToken(withdrawalId: string): string {
  return signPayload({ w: withdrawalId }, 60 * 60 * 24 * 365 * 5);
}

export function decodeReceipt(token: string): string | null {
  const payload = readPayload<{ w?: string }>(token);
  return payload?.w ?? null;
}

const maskAddress = (address: string) => {
  if (address.length <= 12) return address;
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
};

export type PublicReceipt = {
  shortId: string;
  amountCents: number;
  currency: string;
  ticker: string;
  network: string;
  status: string;
  txHash: string | null;
  explorerUrl: string | null;
  address: string;
  usdCents: number;
  cryptoAmount: number | null;
  feeCents: number;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  demo: boolean;
};

export async function getPublicReceipt(withdrawalId: string): Promise<PublicReceipt | null> {
  const row = await one<any>(
    `select id, amount_cents::float8 as amount_cents, currency, network, address, status, tx_hash,
            crypto_amount, fee_cents, created_at, updated_at, completed_at, demo
       from withdrawals where id = $1`,
    [withdrawalId],
  );
  if (!row) return null;
  const currency = currencyByCode(row.currency);
  return {
    shortId: String(row.id).replace(/-/g, '').slice(0, 8).toUpperCase(),
    amountCents: Number(row.amount_cents),
    currency: row.currency,
    ticker: currency?.ticker ?? String(row.currency).toUpperCase(),
    network: row.network,
    status: row.status,
    txHash: row.tx_hash ?? null,
    explorerUrl: row.tx_hash ? explorerFor(row.currency, row.tx_hash) : null,
    address: maskAddress(String(row.address)),
    usdCents: Number(row.amount_cents),
    cryptoAmount: row.crypto_amount != null ? Number(row.crypto_amount) : null,
    feeCents: Number(row.fee_cents ?? 0),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : new Date(row.created_at).toISOString(),
    completedAt: row.completed_at ? new Date(row.completed_at).toISOString() : null,
    demo: Boolean(row.demo),
  };
}
