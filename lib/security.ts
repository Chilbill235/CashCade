import { missingColumns, one, query, relationExists } from './db';

let schemaReady: Promise<void> | null = null;

/**
 * Adds the 2FA/Telegram columns to older databases.
 * Idempotent and cached per server process.
 */
export function ensureSecuritySchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      try {
        const columns: Array<[string, string]> = [
          ['totp_secret', 'totp_secret text'],
          ['totp_enabled', 'totp_enabled boolean not null default false'],
          ['totp_confirmed_at', 'totp_confirmed_at timestamptz'],
          ['totp_backup_codes', 'totp_backup_codes jsonb not null default \'[]\'::jsonb'],
          ['phone_number', 'phone_number text'],
          ['phone_verified', 'phone_verified boolean not null default false'],
          ['phone_verified_at', 'phone_verified_at timestamptz'],
          ['telegram_chat_id', 'telegram_chat_id text'],
          ['telegram_username', 'telegram_username text'],
          ['telegram_verified_at', 'telegram_verified_at timestamptz'],
        ];
        const missing = await missingColumns('accounts', columns.map(([name]) => name));
        if (missing.length) {
          const clauses = columns
            .filter(([name]) => missing.includes(name))
            .map(([, ddl]) => `add column if not exists ${ddl}`)
            .join(', ');
          await query(`alter table accounts ${clauses}`);
        }
        // Strict linking: one Google account and one Telegram chat can belong to
        // one Cashcade account only. Old duplicate data cannot build the index;
        // the app-level conflict checks still protect new links.
        await query(
          `create unique index if not exists accounts_google_id_key
             on accounts (google_id) where google_id is not null`,
        ).catch(() => undefined);
        await query(
          `create unique index if not exists accounts_telegram_chat_key
             on accounts (telegram_chat_id) where telegram_chat_id is not null`,
        ).catch(() => undefined);
        if (!(await relationExists('public.audit_log'))) {
          await query(
            `create table if not exists audit_log (
               id bigserial primary key,
               account_id uuid references accounts(id) on delete set null,
               action text not null,
               ip text,
               user_agent text,
               meta jsonb not null default '{}'::jsonb,
               created_at timestamptz not null default now()
             )`,
          );
        }
        if (!(await relationExists('public.audit_log_account_idx'))) {
          await query(
            `create index if not exists audit_log_account_idx
               on audit_log (account_id, created_at desc)`,
          );
        }
      } catch (error: any) {
        console.warn('[security] schema check failed (run `npm run db:push`)', error?.message ?? error);
      }
    })();
  }
  return schemaReady;
}

export type SecurityOverview = {
  totpEnabled: boolean;
  totpPending: boolean;
  totpConfirmedAt: string | null;
  backupCodesRemaining: number;
  phoneNumber: string | null;
  phoneVerified: boolean;
  phoneVerifiedAt: string | null;
  telegramChatId: string | null;
  telegramUsername: string | null;
  telegramVerified: boolean;
  telegramVerifiedAt: string | null;
};

export async function getSecurityOverview(accountId: string): Promise<SecurityOverview> {
  await ensureSecuritySchema();
  const row = await one<any>(
    `select totp_secret, totp_enabled, totp_confirmed_at, totp_backup_codes,
            phone_number, phone_verified, phone_verified_at,
            telegram_chat_id, telegram_username, telegram_verified_at
       from accounts where id = $1`,
    [accountId],
  ).catch(() => null);
  let backupCodes: unknown = row?.totp_backup_codes ?? [];
  if (typeof backupCodes === 'string') {
    try {
      backupCodes = JSON.parse(backupCodes);
    } catch {
      backupCodes = [];
    }
  }
  return {
    totpEnabled: Boolean(row?.totp_enabled),
    totpPending: Boolean(row?.totp_secret) && !row?.totp_enabled,
    totpConfirmedAt: row?.totp_confirmed_at ? new Date(row.totp_confirmed_at).toISOString() : null,
    backupCodesRemaining: Array.isArray(backupCodes) ? backupCodes.length : 0,
    phoneNumber: row?.phone_number ? String(row.phone_number) : null,
    phoneVerified: Boolean(row?.phone_verified),
    phoneVerifiedAt: row?.phone_verified_at ? new Date(row.phone_verified_at).toISOString() : null,
    telegramChatId: row?.telegram_chat_id ? String(row.telegram_chat_id) : null,
    telegramUsername: row?.telegram_username ? String(row.telegram_username) : null,
    telegramVerified: Boolean(row?.telegram_verified_at),
    telegramVerifiedAt: row?.telegram_verified_at ? new Date(row.telegram_verified_at).toISOString() : null,
  };
}

export async function getTotpRow(accountId: string): Promise<{
  secret: string | null;
  enabled: boolean;
  backupCodes: string[];
}> {
  await ensureSecuritySchema();
  const row = await one<any>(
    `select totp_secret, totp_enabled, totp_backup_codes from accounts where id = $1`,
    [accountId],
  );
  let codes: unknown = row?.totp_backup_codes ?? [];
  if (typeof codes === 'string') {
    try {
      codes = JSON.parse(codes);
    } catch {
      codes = [];
    }
  }
  return {
    secret: row?.totp_secret ?? null,
    enabled: Boolean(row?.totp_enabled),
    backupCodes: Array.isArray(codes) ? codes.map(String) : [],
  };
}
