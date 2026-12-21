import { randomInt } from 'node:crypto';
import { one, query, relationExists } from './db';
import { sha256 } from './crypto';

/**
 * Emailed one-time codes for two-step sign-in. A code is 6 digits, lives for
 * 10 minutes, works once and is tied to one account. Only the hash is stored.
 */
export const EMAIL_CODE_TTL_MINUTES = 10;
const MAX_ATTEMPTS = 5;

let schemaReady: Promise<void> | null = null;

export function ensureEmailCodeSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      if (await relationExists('public.login_email_codes')) return;
      await query(
        `create table if not exists login_email_codes (
           id bigserial primary key,
           account_id uuid not null,
           code_hash text not null,
           expires_at timestamptz not null,
           attempts integer not null default 0,
           consumed_at timestamptz,
           created_at timestamptz not null default now()
         )`,
      );
      await query(
        `create index if not exists login_email_codes_account_idx
           on login_email_codes (account_id, created_at desc)`,
      );
    })().catch((error) => {
      schemaReady = null;
      console.warn('[two-factor-email] schema heal failed', error?.message ?? error);
    });
  }
  return schemaReady;
}

function hashCode(accountId: string, code: string): string {
  const pepper = process.env.SESSION_SECRET || '';
  return sha256(`${pepper}:email-code:${accountId}:${code.replace(/[^0-9]/g, '')}`);
}

export function maskEmail(email: string): string {
  const [name, domain] = email.split('@');
  if (!name || !domain) return email;
  const head = name.slice(0, Math.min(2, name.length));
  return `${head}${'•'.repeat(Math.max(2, Math.min(6, name.length - head.length)))}@${domain}`;
}

export async function createEmailCode(accountId: string): Promise<{ code: string; expiresAt: Date }> {
  await ensureEmailCodeSchema();
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  // A new code replaces any older unused one so only the latest email works.
  await query(
    `update login_email_codes set consumed_at = now()
      where account_id = $1 and consumed_at is null`,
    [accountId],
  );
  const expiresAt = new Date(Date.now() + EMAIL_CODE_TTL_MINUTES * 60_000);
  await query(
    `insert into login_email_codes (account_id, code_hash, expires_at)
     values ($1, $2, $3)`,
    [accountId, hashCode(accountId, code), expiresAt],
  );
  return { code, expiresAt };
}

/** Returns true only once for a matching, unexpired code with attempts left. */
export async function verifyEmailCode(accountId: string, rawCode: string): Promise<boolean> {
  const code = String(rawCode ?? '').trim();
  if (!/^\d{6}$/.test(code)) return false;
  await ensureEmailCodeSchema();
  const row = await one<{ id: string; code_hash: string; attempts: number }>(
    `select id, code_hash, attempts
       from login_email_codes
      where account_id = $1
        and consumed_at is null
        and expires_at > now()
        and attempts < $2
      order by created_at desc
      limit 1`,
    [accountId, MAX_ATTEMPTS],
  );
  if (!row) return false;
  if (row.code_hash !== hashCode(accountId, code)) {
    await query(`update login_email_codes set attempts = attempts + 1 where id = $1`, [row.id]).catch(
      () => undefined,
    );
    return false;
  }
  const consumed = await query<{ id: string }>(
    `update login_email_codes
        set consumed_at = now()
      where id = $1 and consumed_at is null
      returning id`,
    [row.id],
  );
  return consumed.length > 0;
}
