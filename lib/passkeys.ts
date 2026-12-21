import { cookies } from 'next/headers';
import { one, query, relationExists } from './db';
import { readPayload, signPayload } from './crypto';

const CHALLENGE_COOKIE = 'cashcade_passkey';
const CHALLENGE_TTL_SECONDS = 5 * 60;

let schemaReady: Promise<void> | null = null;

export function ensurePasskeySchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      if (await relationExists('public.passkeys')) return;
      await query(`
        create table if not exists passkeys (
          id uuid primary key default gen_random_uuid(),
          account_id uuid not null references accounts(id) on delete cascade,
          credential_id text not null unique,
          public_key text not null,
          counter bigint not null default 0,
          transports jsonb not null default '[]'::jsonb,
          device_type text,
          backed_up boolean not null default false,
          name text not null default 'Passkey',
          created_at timestamptz not null default now(),
          last_used_at timestamptz
        )
      `);
      await query(`create index if not exists passkeys_account_idx on passkeys (account_id, created_at desc)`);
    })().catch((error) => {
      schemaReady = null;
      console.warn('[passkeys] schema heal failed', error?.message ?? error);
    });
  }
  return schemaReady ?? Promise.resolve();
}

export type PasskeyRow = {
  id: string;
  account_id: string;
  credential_id: string;
  public_key: string;
  counter: number | string;
  transports: unknown;
  device_type: string | null;
  backed_up: boolean | null;
  name: string;
  created_at: string;
  last_used_at: string | null;
};

export type PasskeyView = {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
  deviceType: string | null;
  backedUp: boolean;
};

/** RP details for WebAuthn. Uses the request origin unless env overrides it. */
export function passkeyRp(req: Request) {
  let reqOrigin = '';
  try {
    reqOrigin = new URL(req.url).origin;
  } catch {
    /* fall back to env */
  }
  const origin = (process.env.PASSKEY_ORIGIN || reqOrigin || 'https://cash-cade.vercel.app').replace(/\/+$/, '');
  const rpID = process.env.PASSKEY_RP_ID || new URL(origin).hostname;
  return { origin, rpID, rpName: 'Cashcade' };
}

export function normalizeTransports(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string');
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed.filter((item): item is string => typeof item === 'string');
    } catch {
      /* ignore */
    }
  }
  return [];
}

export async function setPasskeyChallenge(payload: { challenge: string; accountId?: string; email?: string }) {
  const store = await cookies();
  store.set({
    name: CHALLENGE_COOKIE,
    value: signPayload(payload, CHALLENGE_TTL_SECONDS),
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: CHALLENGE_TTL_SECONDS,
  });
}

export async function readPasskeyChallenge<T extends Record<string, unknown>>(): Promise<T | null> {
  const store = await cookies();
  const value = store.get(CHALLENGE_COOKIE)?.value;
  if (!value) return null;
  const payload = readPayload<T>(value);
  if (!payload || typeof (payload as Record<string, unknown>).challenge !== 'string') return null;
  return payload;
}

export async function clearPasskeyChallenge() {
  const store = await cookies();
  store.set({
    name: CHALLENGE_COOKIE,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
}

export async function listPasskeysForAccount(accountId: string): Promise<PasskeyView[]> {
  await ensurePasskeySchema();
  const rows = await query<PasskeyRow>(
    `select id, name, created_at, last_used_at, device_type, backed_up
       from passkeys where account_id = $1 order by created_at desc`,
    [accountId],
  ).catch(() => [] as PasskeyRow[]);
  return rows.map((row) => ({
    id: row.id,
    name: row.name || 'Passkey',
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
    lastUsedAt: row.last_used_at ? new Date(row.last_used_at).toISOString() : null,
    deviceType: row.device_type ?? null,
    backedUp: Boolean(row.backed_up),
  }));
}

export async function findAccountPasskeys(accountId: string): Promise<PasskeyRow[]> {
  await ensurePasskeySchema();
  return query<PasskeyRow>(
    `select id, account_id, credential_id, public_key, counter, transports, device_type, backed_up, name, created_at, last_used_at
       from passkeys where account_id = $1`,
    [accountId],
  ).catch(() => [] as PasskeyRow[]);
}

export async function findPasskeyByCredential(credentialId: string): Promise<
  | (PasskeyRow & {
      email: string;
      username: string;
      account_status: string;
      status_reason: string | null;
      status_until: string | null;
    })
  | null
> {
  await ensurePasskeySchema();
  return one(
    `select p.id, p.account_id, p.credential_id, p.public_key, p.counter, p.transports, p.device_type,
            p.backed_up, p.name, p.created_at, p.last_used_at,
            a.email, a.username, a.status as account_status, a.status_reason, a.status_until
       from passkeys p
       join accounts a on a.id = p.account_id
      where p.credential_id = $1
      limit 1`,
    [credentialId],
  );
}
