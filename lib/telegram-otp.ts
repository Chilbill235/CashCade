import { createHash, randomBytes, randomInt } from 'node:crypto';
import { HttpError } from './api';
import { missingColumns, one, query, relationExists } from './db';
import { safeEqual } from './crypto';
import { formatCents } from './format';

export type TelegramInlineButton = {
  text: string;
  url?: string;
  callback_data?: string;
};

let schemaReady: Promise<void> | null = null;
let usernameCache: { token: string; username: string } | null = null;
let webhookCache: { token: string; secret: string; url: string } | null = null;

function env(name: string): string {
  return (process.env[name] || '').trim();
}

export function telegramBotConfigured(): boolean {
  return Boolean(env('TELEGRAM_BOT_TOKEN'));
}

export function telegramWebhookConfigured(): boolean {
  return Boolean(env('TELEGRAM_BOT_TOKEN') && env('TELEGRAM_WEBHOOK_SECRET'));
}

function botToken(): string {
  const token = env('TELEGRAM_BOT_TOKEN');
  if (!token) {
    throw new HttpError(
      503,
      'Telegram verification is not configured on this deployment.',
      'telegram_unconfigured',
    );
  }
  return token;
}

export function escapeTelegramHtml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function resolveAppUrl(origin?: string): string {
  const configured = (env('APP_URL') || env('NEXT_PUBLIC_APP_URL') || '').trim();
  const base = configured || origin || '';
  return base.replace(/\/+$/, '');
}

function appLink(appUrl: string | undefined, path: string): string | undefined {
  const base = resolveAppUrl(appUrl);
  if (!base) return undefined;
  if (/^https?:\/\//i.test(path)) return path;
  return `${base}${path.startsWith('/') ? '' : '/'}${path}`;
}

/** Idempotently adds Telegram columns and OTP challenge table to older databases. */
export function ensureTelegramSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      const columns: Array<[string, string]> = [
        ['telegram_chat_id', 'telegram_chat_id text'],
        ['telegram_username', 'telegram_username text'],
        ['telegram_verified_at', 'telegram_verified_at timestamptz'],
        ['phone_verified', 'phone_verified boolean not null default false'],
        ['phone_verified_at', 'phone_verified_at timestamptz'],
      ];
      const missing = await missingColumns('accounts', columns.map(([name]) => name));
      if (missing.length) {
        const clauses = columns
          .filter(([name]) => missing.includes(name))
          .map(([, ddl]) => `add column if not exists ${ddl}`)
          .join(', ');
        await query(`alter table accounts ${clauses}`);
      }
      if (!(await relationExists('public.telegram_verifications'))) {
        await query(
          `create table if not exists telegram_verifications (
             id bigserial primary key,
             account_id uuid not null references accounts(id) on delete cascade,
             code_hash text,
             link_token text,
             attempts integer not null default 0,
             expires_at timestamptz not null,
             consumed_at timestamptz,
             created_at timestamptz not null default now()
           )`,
        );
      }
      if (!(await relationExists('public.telegram_verifications_link_token_idx'))) {
        await query(
          `create unique index if not exists telegram_verifications_link_token_idx
             on telegram_verifications (link_token) where link_token is not null`,
        );
      }
      if (!(await relationExists('public.telegram_verifications_account_idx'))) {
        await query(
          `create index if not exists telegram_verifications_account_idx
             on telegram_verifications (account_id, created_at desc)`,
        );
      }
    })().catch((error: any) => {
      schemaReady = null;
      console.warn('[telegram] schema check failed (run `npm run db:push`)', error?.message ?? error);
    });
  }
  return schemaReady;
}

async function telegramApi<T = unknown>(
  method: string,
  payload: Record<string, unknown>,
  tokenOverride?: string,
): Promise<T> {
  const token = tokenOverride ?? botToken();
  let response: Response;
  try {
    response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(12_000),
      cache: 'no-store',
    });
  } catch {
    throw new HttpError(502, 'Could not reach Telegram. Please try again.', 'telegram_network');
  }
  const data = (await response.json().catch(() => null)) as
    | { ok?: boolean; result?: T; description?: string }
    | null;
  if (!response.ok || !data?.ok) {
    throw new HttpError(
      502,
      data?.description ? `Telegram request failed: ${data.description}` : `Telegram request failed (${response.status}).`,
      'telegram_failed',
    );
  }
  return data.result as T;
}

/** Resolves the live bot @username through Telegram getMe and caches it in memory. */
export async function getTelegramBotUsername(tokenOverride?: string): Promise<string> {
  const token = tokenOverride ?? botToken();
  if (usernameCache?.token === token) return usernameCache.username;
  const result = await telegramApi<{ username?: string }>('getMe', {}, token);
  const username = (result?.username || '').trim().replace(/^@/, '');
  if (!username) {
    throw new HttpError(502, 'Telegram bot username is unavailable.', 'telegram_bot_invalid');
  }
  usernameCache = { token, username };
  return username;
}

export async function sendTelegramChatAction(chatId: string, action = 'typing'): Promise<void> {
  try {
    await telegramApi('sendChatAction', { chat_id: chatId, action });
  } catch {
    /* typing state must never block a real reply */
  }
}

export async function answerCallbackQuery(callbackQueryId: string, text?: string): Promise<void> {
  try {
    await telegramApi('answerCallbackQuery', {
      callback_query_id: callbackQueryId,
      ...(text ? { text } : {}),
    });
  } catch {
    /* Telegram clears the spinner even if the answer is missed */
  }
}

export async function sendTelegramMessage(
  chatId: string,
  text: string,
  options?: { buttons?: TelegramInlineButton[][]; disablePreview?: boolean },
): Promise<void> {
  const payload: Record<string, unknown> = {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: options?.disablePreview ?? true,
  };
  if (options?.buttons?.length) {
    payload.reply_markup = { inline_keyboard: options.buttons };
  }
  await telegramApi('sendMessage', payload);
}

function hashOtp(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

export async function generateAndSendTelegramOtp(
  userId: string,
  chatId: string,
  siteName: string,
  appUrl?: string,
): Promise<{ sent: true }> {
  await ensureTelegramSchema();
  const code = String(randomInt(100000, 1_000_000));
  const codeHash = hashOtp(code);

  await query(
    `update telegram_verifications
        set consumed_at = now()
      where account_id = $1 and code_hash is not null and consumed_at is null`,
    [userId],
  );
  await query(
    `insert into telegram_verifications (account_id, code_hash, expires_at)
     values ($1, $2, now() + interval '10 minutes')`,
    [userId, codeHash],
  );

  const site = escapeTelegramHtml(siteName);
  const rows: TelegramInlineButton[][] = [];
  const dashboardUrl = appLink(appUrl, '/dashboard');
  rows.push([{ text: '🔄 Send new code', callback_data: 'request_new_code' }]);
  if (dashboardUrl) rows.push([{ text: 'Open dashboard ↗', url: dashboardUrl }]);
  rows.push([
    { text: '📊 Account status', callback_data: 'account_status' },
    { text: '🛟 Help', callback_data: 'show_help' },
  ]);

  await sendTelegramChatAction(chatId, 'typing');
  await sendTelegramMessage(
    chatId,
    `🔐 <b>${site} security code</b>\n` +
      `━━━━━━━━━━━━━━━━━━\n\n` +
      `Use this one-time code to verify your account or approve a security action:\n\n` +
      `<code>${code}</code>\n\n` +
      `⏱️ <b>Expires:</b> 10 minutes\n` +
      `🔒 <b>Use:</b> account verification and security checks\n\n` +
      `<blockquote>Never share this code. ${site} staff will never ask for it in chat.</blockquote>`,
    { buttons: rows },
  );
  return { sent: true };
}

export async function createTelegramLinkToken(userId: string): Promise<string> {
  await ensureTelegramSchema();
  const linkToken = randomBytes(16).toString('hex');
  await query(
    `update telegram_verifications
        set consumed_at = now()
      where account_id = $1 and consumed_at is null`,
    [userId],
  );
  await query(
    `insert into telegram_verifications (account_id, link_token, expires_at)
     values ($1, $2, now() + interval '15 minutes')`,
    [userId, linkToken],
  );
  return linkToken;
}

export type TelegramLinkResult =
  | { ok: true; userId: string }
  | { ok: false; reason: 'expired' | 'chat_taken' | 'account_linked' };

export async function linkTelegramChat(
  linkToken: string,
  chatId: string,
  username: string | null,
): Promise<TelegramLinkResult> {
  await ensureTelegramSchema();
  const token = linkToken.trim();
  if (!/^[a-f0-9]{32}$/i.test(token)) return { ok: false, reason: 'expired' };
  const row = await one<{ id: string; account_id: string }>(
    `select id::text as id, account_id
       from telegram_verifications
      where link_token = $1 and consumed_at is null and expires_at > now()
      order by created_at desc limit 1`,
    [token],
  ).catch(() => null);
  if (!row) return { ok: false, reason: 'expired' };

  // Strict linking: a Telegram chat belongs to one Cashcade account at most.
  const chatOwner = await one<{ id: string }>(
    `select id from accounts where telegram_chat_id = $1 limit 1`,
    [chatId],
  ).catch(() => null);
  if (chatOwner && chatOwner.id !== row.account_id) {
    await query(`update telegram_verifications set consumed_at = now() where id = $1`, [row.id]).catch(
      () => undefined,
    );
    return { ok: false, reason: 'chat_taken' };
  }

  // And one account has at most one linked Telegram chat. The user must unlink
  // the old chat in Security Center before connecting a different one.
  const target = await one<{ telegram_chat_id: string | null }>(
    `select telegram_chat_id from accounts where id = $1 limit 1`,
    [row.account_id],
  ).catch(() => null);
  if (target?.telegram_chat_id && target.telegram_chat_id !== chatId) {
    await query(`update telegram_verifications set consumed_at = now() where id = $1`, [row.id]).catch(
      () => undefined,
    );
    return { ok: false, reason: 'account_linked' };
  }

  const cleanUsername = username ? username.trim().replace(/^@/, '').slice(0, 64) || null : null;
  const updated = await query<{ id: string }>(
    `update accounts
        set telegram_chat_id = $2,
            telegram_username = $3,
            telegram_verified_at = null,
            phone_verified = false,
            phone_verified_at = null,
            updated_at = now()
      where id = $1
        and (telegram_chat_id is null or telegram_chat_id = $2)
        and not exists (select 1 from accounts other where other.telegram_chat_id = $2 and other.id <> $1)
      returning id`,
    [row.account_id, chatId, cleanUsername],
  ).catch(() => []);
  await query(`update telegram_verifications set consumed_at = now() where id = $1`, [row.id]);
  if (!updated.length) return { ok: false, reason: 'chat_taken' };
  return { ok: true, userId: row.account_id };
}

export async function verifyTelegramOtp(
  userId: string,
  code: string,
): Promise<{ telegramUsername: string | null; telegramChatId: string | null }> {
  await ensureTelegramSchema();
  const row = await one<{
    id: string;
    code_hash: string;
    attempts: number;
    expired: boolean;
  }>(
    `select id::text as id, code_hash, attempts, (expires_at <= now()) as expired
       from telegram_verifications
      where account_id = $1 and code_hash is not null and consumed_at is null
      order by created_at desc limit 1`,
    [userId],
  ).catch(() => null);

  if (!row) {
    throw new HttpError(400, 'Request a new Telegram code first.', 'code_missing');
  }
  if (row.expired) {
    await query(`update telegram_verifications set consumed_at = now() where id = $1`, [row.id]);
    throw new HttpError(400, 'That code expired. Send a new code and try again.', 'code_expired');
  }

  const updated = await query<{ attempts: number }>(
    `update telegram_verifications set attempts = attempts + 1 where id = $1 returning attempts`,
    [row.id],
  );
  if (Number(updated[0]?.attempts ?? 0) > 5) {
    await query(`update telegram_verifications set consumed_at = now() where id = $1`, [row.id]);
    throw new HttpError(429, 'Too many wrong attempts. Send a new code.', 'too_many_attempts');
  }

  if (!safeEqual(hashOtp(code), row.code_hash)) {
    throw new HttpError(400, 'That code is not correct.', 'invalid_code');
  }

  await query(`update telegram_verifications set consumed_at = now() where id = $1`, [row.id]);
  await query(
    `update accounts
        set telegram_verified_at = now(),
            phone_verified = true,
            phone_verified_at = now(),
            updated_at = now()
      where id = $1`,
    [userId],
  );
  const account = await one<{ telegram_username: string | null; telegram_chat_id: string | null }>(
    `select telegram_username, telegram_chat_id from accounts where id = $1`,
    [userId],
  ).catch(() => null);
  return {
    telegramUsername: account?.telegram_username ? String(account.telegram_username) : null,
    telegramChatId: account?.telegram_chat_id ? String(account.telegram_chat_id) : null,
  };
}

export async function unlinkTelegramAccount(
  userId: string,
): Promise<{ telegramUsername: string | null; telegramChatId: string | null }> {
  await ensureTelegramSchema();
  const existing = await one<{ telegram_username: string | null; telegram_chat_id: string | null }>(
    `select telegram_username, telegram_chat_id from accounts where id = $1`,
    [userId],
  ).catch(() => null);
  await query(
    `update accounts
        set telegram_chat_id = null,
            telegram_username = null,
            telegram_verified_at = null,
            phone_verified = false,
            phone_verified_at = null,
            updated_at = now()
      where id = $1`,
    [userId],
  );
  await query(`update telegram_verifications set consumed_at = now() where account_id = $1 and consumed_at is null`, [
    userId,
  ]);
  return {
    telegramUsername: existing?.telegram_username ? String(existing.telegram_username) : null,
    telegramChatId: existing?.telegram_chat_id ? String(existing.telegram_chat_id) : null,
  };
}

export async function getTelegramAccountByAccountId(userId: string): Promise<{
  telegramChatId: string | null;
  telegramUsername: string | null;
  telegramVerified: boolean;
  telegramVerifiedAt: string | null;
} | null> {
  await ensureTelegramSchema();
  const row = await one<{
    telegram_chat_id: string | null;
    telegram_username: string | null;
    telegram_verified_at: string | Date | null;
  }>(
    `select telegram_chat_id, telegram_username, telegram_verified_at
       from accounts where id = $1`,
    [userId],
  ).catch(() => null);
  if (!row) return null;
  return {
    telegramChatId: row.telegram_chat_id ? String(row.telegram_chat_id) : null,
    telegramUsername: row.telegram_username ? String(row.telegram_username) : null,
    telegramVerified: Boolean(row.telegram_verified_at),
    telegramVerifiedAt: row.telegram_verified_at ? new Date(row.telegram_verified_at).toISOString() : null,
  };
}

export async function findTelegramAccountByChatId(chatId: string): Promise<{
  id: string;
  username: string;
  telegramUsername: string | null;
  verified: boolean;
  balanceCents: number;
  pendingPayouts: number;
} | null> {
  await ensureTelegramSchema();
  const row = await one<any>(
    `select a.id,
            a.username,
            a.telegram_username,
            (a.telegram_verified_at is not null or a.phone_verified) as verified,
            coalesce(a.balance_cents, 0)::float8 as balance_cents,
            (select count(*)::float8 from withdrawals w
              where w.account_id = a.id and w.status in ('queued', 'processing', 'sent')) as pending_payouts
       from accounts a
      where a.telegram_chat_id = $1
      limit 1`,
    [chatId],
  ).catch(() => null);
  if (!row) return null;
  return {
    id: String(row.id),
    username: String(row.username ?? ''),
    telegramUsername: row.telegram_username ? String(row.telegram_username) : null,
    verified: Boolean(row.verified),
    balanceCents: Number(row.balance_cents ?? 0),
    pendingPayouts: Number(row.pending_payouts ?? 0),
  };
}

export async function syncTelegramBotProfile(siteName: string, appUrl: string): Promise<boolean> {
  if (!telegramBotConfigured()) return false;
  const shortDescription = `${siteName} security bot: get 6-digit codes, payout alerts and Telegram sign-in.`.slice(
    0,
    110,
  );
  const base = resolveAppUrl(appUrl);
  const description = [
    `Welcome to ${siteName} on Telegram.`,
    '',
    'Use this bot for secure 6-digit verification codes, payout updates, sign-in alerts and quick account status checks.',
    '',
    'Tap /start to open the menu. Link your account from Security Center in the dashboard, or sign in with Telegram on the login page.',
    '',
    '/code — fresh code · /status — balance and payouts · /help — support and safety tips',
    ...(base ? ['', base] : []),
  ].join('\n');
  const commands = [
    { command: 'start', description: 'Open menu, link account or sign in with Telegram' },
    { command: 'code', description: 'Send a fresh 6-digit security code' },
    { command: 'status', description: 'Check balance, verification and payout status' },
    { command: 'help', description: 'Show commands, safety tips and support' },
  ];
  try {
    const results = await Promise.allSettled([
      telegramApi('setMyShortDescription', { short_description: shortDescription }),
      telegramApi('setMyDescription', { description }),
      telegramApi('setMyCommands', { commands }),
    ]);
    return results.some((item) => item.status === 'fulfilled');
  } catch {
    return false;
  }
}

export async function setupTelegramWebhook(
  appUrl: string,
  siteName: string,
): Promise<{ webhookUrl: string; botUsername: string }> {
  const token = botToken();
  const secret = env('TELEGRAM_WEBHOOK_SECRET');
  if (!secret) {
    throw new HttpError(
      503,
      'Telegram webhook secret is not configured on this deployment.',
      'telegram_webhook_unconfigured',
    );
  }
  const base = resolveAppUrl(appUrl);
  if (!base) {
    throw new HttpError(400, 'App URL is not available for Telegram webhook setup.', 'app_url_missing');
  }
  const webhookUrl = `${base}/api/telegram/webhook`;
  await telegramApi(
    'setWebhook',
    { url: webhookUrl, secret_token: secret, allowed_updates: ['message', 'callback_query'] },
    token,
  );
  await syncTelegramBotProfile(siteName, base).catch(() => false);
  const botUsername = await getTelegramBotUsername(token).catch(() => '');
  return { webhookUrl, botUsername };
}

/** Registers the webhook once per process/app URL, with silent failure logging. */
export async function ensureTelegramWebhook(appUrl: string, siteName: string): Promise<void> {
  if (!telegramWebhookConfigured()) return;
  const base = resolveAppUrl(appUrl);
  if (!base) return;
  const token = env('TELEGRAM_BOT_TOKEN');
  const secret = env('TELEGRAM_WEBHOOK_SECRET');
  const webhookUrl = `${base}/api/telegram/webhook`;
  if (webhookCache?.token === token && webhookCache.secret === secret && webhookCache.url === webhookUrl) return;
  webhookCache = { token, secret, url: webhookUrl };
  try {
    await setupTelegramWebhook(base, siteName);
  } catch (error) {
    webhookCache = null;
    console.warn('[telegram] webhook setup failed', error instanceof Error ? error.message : 'unknown error');
  }
}

/**
 * Sends a formatted Telegram alert with an optional 1-tap action button to a
 * linked user. Safe to call as a fire-and-forget side channel.
 */
export async function notifyUserOnTelegram(
  userId: string,
  payload: { title: string; body: string; buttonLabel?: string; buttonUrl?: string },
): Promise<boolean> {
  if (!telegramBotConfigured()) return false;
  try {
    await ensureTelegramSchema();
    const row = await one<{ telegram_chat_id: string | null }>(
      `select telegram_chat_id from accounts where id = $1`,
      [userId],
    ).catch(() => null);
    const chatId = row?.telegram_chat_id ? String(row.telegram_chat_id) : '';
    if (!chatId) return false;

    let buttonUrl: string | undefined;
    if (payload.buttonUrl) {
      if (/^https?:\/\//i.test(payload.buttonUrl)) buttonUrl = payload.buttonUrl;
      else buttonUrl = appLink(undefined, payload.buttonUrl);
    }
    const buttons: TelegramInlineButton[][] | undefined =
      buttonUrl && payload.buttonLabel ? [[{ text: payload.buttonLabel, url: buttonUrl }]] : undefined;

    await sendTelegramChatAction(chatId, 'typing');
    await sendTelegramMessage(
      chatId,
      `🔔 <b>${escapeTelegramHtml(payload.title)}</b>\n` +
        `━━━━━━━━━━━━━━━━━━\n\n` +
        `${escapeTelegramHtml(payload.body)}\n\n` +
        `<i>Sent because Telegram alerts are on for your linked account.</i>`,
      { buttons },
    );
    return true;
  } catch (error) {
    console.warn('[telegram] notification failed', error instanceof Error ? error.message : 'unknown error');
    return false;
  }
}

export function formatTelegramCurrency(cents: number): string {
  return formatCents(cents);
}
