import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { HttpError } from './api';
import { sha256 } from './crypto';
import { one, query, relationExists, tx } from './db';

export type PasswordResetInfo = {
  valid: boolean;
  reason: 'valid' | 'missing' | 'expired' | 'used';
  accountId: string | null;
  email: string | null;
  username: string | null;
  expiresAt: string | null;
};

export function passwordResetTtlMinutes(): number {
  const value = Number(process.env.PASSWORD_RESET_TTL_MINUTES || 30);
  if (!Number.isFinite(value)) return 30;
  return Math.max(5, Math.min(120, Math.round(value)));
}

let schemaReady: Promise<void> | null = null;

export function ensurePasswordResetSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      try {
        if (await relationExists('public.password_resets')) return;
        await query(`
          create table if not exists password_resets (
            id uuid primary key default gen_random_uuid(),
            account_id uuid not null references accounts(id) on delete cascade,
            token_hash text not null unique,
            requested_ip text,
            requested_user_agent text,
            requested_device jsonb not null default '{}'::jsonb,
            expires_at timestamptz not null,
            used_at timestamptz,
            created_at timestamptz not null default now()
          )
        `);
        await query(`create index if not exists password_resets_account_idx on password_resets (account_id, created_at desc)`);
        await query(`create index if not exists password_resets_expiry_idx on password_resets (expires_at) where used_at is null`);
      } catch (error: any) {
        console.warn('[password-reset] schema check failed (run `npm run db:push`)', error?.message ?? error);
      }
    })();
  }
  return schemaReady;
}

function tokenHash(token: string): string {
  return sha256(token.trim());
}

/** Creates a single-use reset token and invalidates older unused links. */
export async function createPasswordReset(
  accountId: string,
  meta: { ip?: string | null; userAgent?: string | null; device?: unknown } = {},
): Promise<{ token: string; expiresAt: Date; expiresMinutes: number }> {
  await ensurePasswordResetSchema();
  const token = randomBytes(32).toString('base64url');
  const expiresMinutes = passwordResetTtlMinutes();
  const expiresAt = new Date(Date.now() + expiresMinutes * 60_000);
  await query(`update password_resets set used_at = now() where account_id = $1 and used_at is null`, [accountId]);
  await query(
    `insert into password_resets (account_id, token_hash, requested_ip, requested_user_agent, requested_device, expires_at)
     values ($1, $2, $3, $4, $5::jsonb, $6)`,
    [
      accountId,
      tokenHash(token),
      meta.ip ?? null,
      meta.userAgent?.slice(0, 400) ?? null,
      JSON.stringify(meta.device ?? {}),
      expiresAt,
    ],
  );
  return { token, expiresAt, expiresMinutes };
}

/** Marks a token spent; used when the email could not be delivered. */
export async function invalidatePasswordResetToken(token: string): Promise<void> {
  await query(`update password_resets set used_at = now() where token_hash = $1 and used_at is null`, [tokenHash(token)]);
}

export async function getPasswordResetInfo(token: string): Promise<PasswordResetInfo> {
  await ensurePasswordResetSchema();
  const row = await one<any>(
    `select pr.account_id, pr.expires_at, pr.used_at, a.email, a.username
       from password_resets pr
       join accounts a on a.id = pr.account_id
      where pr.token_hash = $1
      order by pr.created_at desc
      limit 1`,
    [tokenHash(token)],
  );
  if (!row) {
    return { valid: false, reason: 'missing', accountId: null, email: null, username: null, expiresAt: null };
  }
  const expiresAt = new Date(row.expires_at).toISOString();
  if (row.used_at) {
    return {
      valid: false,
      reason: 'used',
      accountId: row.account_id,
      email: row.email,
      username: row.username,
      expiresAt,
    };
  }
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    return {
      valid: false,
      reason: 'expired',
      accountId: row.account_id,
      email: row.email,
      username: row.username,
      expiresAt,
    };
  }
  return {
    valid: true,
    reason: 'valid',
    accountId: row.account_id,
    email: row.email,
    username: row.username,
    expiresAt,
  };
}

/**
 * Consumes the link exactly once, updates the password, and signs out every
 * existing session so a stolen cookie cannot survive a reset.
 */
export async function resetPasswordWithToken(
  token: string,
  nextPassword: string,
): Promise<{ accountId: string; email: string; username: string }> {
  await ensurePasswordResetSchema();
  if (typeof nextPassword !== 'string' || nextPassword.length < 8) {
    throw new HttpError(422, 'Use at least 8 characters for your new password.', 'weak_password');
  }
  if (nextPassword.length > 200) {
    throw new HttpError(422, 'Keep the password under 200 characters.', 'weak_password');
  }
  const passwordHash = await bcrypt.hash(nextPassword, 11);

  return tx(async (client) => {
    const claimed = await client.query(
      `update password_resets
          set used_at = now()
        where token_hash = $1 and used_at is null and expires_at > now()
        returning account_id`,
      [tokenHash(token)],
    );
    const claimedRow = (claimed.rows[0] ?? null) as { account_id?: string } | null;
    const accountId = claimedRow?.account_id;
    if (!accountId) {
      throw new HttpError(
        400,
        'This reset link is invalid or has expired. Request a new one.',
        'invalid_reset_token',
      );
    }
    const account = await client.query(
      `update accounts
          set password_hash = $2, password_set = true, updated_at = now()
        where id = $1
        returning id, email, username`,
      [accountId, passwordHash],
    );
    await client.query(`update password_resets set used_at = now() where account_id = $1 and used_at is null`, [accountId]);
    await client.query(`delete from sessions where account_id = $1`, [accountId]);
    await client.query(`delete from push_subscriptions where account_id = $1`, [accountId]);
    const row = (account.rows[0] ?? {}) as { id: string; email: string; username: string };
    return { accountId: row.id as string, email: row.email as string, username: row.username as string };
  });
}
