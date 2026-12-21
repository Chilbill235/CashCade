import { safeEqual } from '@/lib/crypto';
import { supportSiteName } from '@/lib/support';
import { requestBaseUrl } from '@/lib/app-tracking';
import { confirmTelegramLogin } from '@/lib/telegram-login';
import {
  answerCallbackQuery,
  escapeTelegramHtml,
  findTelegramAccountByChatId,
  formatTelegramCurrency,
  generateAndSendTelegramOtp,
  linkTelegramChat,
  resolveAppUrl,
  sendTelegramChatAction,
  sendTelegramMessage,
  telegramBotConfigured,
  telegramWebhookConfigured,
  type TelegramInlineButton,
} from '@/lib/telegram-otp';

export const dynamic = 'force-dynamic';

type TelegramUser = { id?: number; username?: string };
type TelegramChat = { id?: number };
type TelegramMessage = { chat?: TelegramChat; from?: TelegramUser; text?: string };
type TelegramUpdate = {
  message?: TelegramMessage;
  callback_query?: {
    id?: string;
    data?: string;
    from?: TelegramUser;
    message?: { chat?: TelegramChat };
  };
};

const DIVIDER = '━━━━━━━━━━━━━━━━━━';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function appButton(appUrl: string, path: string): string | undefined {
  return appUrl ? `${appUrl}${path}` : undefined;
}

async function reply(
  chatId: string,
  text: string,
  buttons?: TelegramInlineButton[][],
): Promise<void> {
  await sendTelegramChatAction(chatId, 'typing');
  await sendTelegramMessage(chatId, text, { buttons });
}

function loginButtons(appUrl: string): TelegramInlineButton[][] | undefined {
  const loginUrl = appButton(appUrl, '/login');
  return loginUrl ? [[{ text: '🔑 Open login ↗', url: loginUrl }]] : undefined;
}

function helperButtons(
  appUrl: string,
  options?: { includeLogin?: boolean; includeSupport?: boolean },
): TelegramInlineButton[][] {
  const rows: TelegramInlineButton[][] = [];
  const loginUrl = appButton(appUrl, '/login');
  if (options?.includeLogin && loginUrl) {
    rows.push([{ text: '🔑 Open login ↗', url: loginUrl }]);
  }
  rows.push([
    { text: '📊 Account status', callback_data: 'account_status' },
    { text: '🛟 Help', callback_data: 'show_help' },
  ]);
  if (options?.includeSupport) {
    const supportUrl = appButton(appUrl, '/dashboard/support');
    if (supportUrl) rows.push([{ text: 'Open live support ↗', url: supportUrl }]);
  }
  return rows;
}

function linkGuideButtons(appUrl: string): TelegramInlineButton[][] {
  const rows: TelegramInlineButton[][] = [];
  const loginUrl = appButton(appUrl, '/login');
  if (loginUrl) rows.push([{ text: '🔑 Open login ↗', url: loginUrl }]);
  rows.push([{ text: '🛟 Help', callback_data: 'show_help' }]);
  return rows;
}

async function sendLinkGuide(
  chatId: string,
  siteName: string,
  appUrl: string,
): Promise<void> {
  await reply(
    chatId,
    `🔗 <b>Connect Telegram to ${escapeTelegramHtml(siteName)}</b>\n${DIVIDER}\n\n` +
      `<b>Steps</b>\n` +
      `1. Sign in on the ${escapeTelegramHtml(siteName)} website.\n` +
      `2. Open <b>Security Center</b>.\n` +
      `3. Tap <b>Connect Telegram</b> and press <b>Start</b> in the bot chat.\n\n` +
      `When linked, you can use:\n` +
      `• /code — get a fresh 6-digit security code\n` +
      `• /status — check balance, verification and payouts\n` +
      `• /help — view all commands and safety tips`,
    linkGuideButtons(appUrl),
  );
}

async function sendNotLinked(
  chatId: string,
  siteName: string,
  appUrl: string,
): Promise<void> {
  await reply(
    chatId,
    `🔗 <b>This chat is not linked yet</b>\n${DIVIDER}\n\n` +
      `No ${escapeTelegramHtml(siteName)} account is connected to this Telegram chat.\n\n` +
      `<b>How to connect</b>\n` +
      `1. Sign in on the website.\n` +
      `2. Open <b>Security Center</b>.\n` +
      `3. Tap <b>Connect Telegram</b> and press <b>Start</b> in the bot chat.`,
    helperButtons(appUrl, { includeLogin: true }),
  );
}

async function sendAccountStatus(
  chatId: string,
  siteName: string,
  appUrl: string,
): Promise<void> {
  const account = await findTelegramAccountByChatId(chatId);
  if (!account) {
    await sendNotLinked(chatId, siteName, appUrl);
    return;
  }
  const site = escapeTelegramHtml(siteName);
  const statusLine = account.verified
    ? '✅ Verified with Telegram'
    : '⏳ Pending verification';
  const payoutLine =
    account.pendingPayouts > 0
      ? `${account.pendingPayouts} payout${account.pendingPayouts === 1 ? '' : 's'} in progress`
      : 'No payouts in progress';
  const lines = [
    `📊 <b>${site} account overview</b>`,
    DIVIDER,
    '',
    `👤 <b>Username:</b> ${escapeTelegramHtml(account.username)}`,
    ...(account.telegramUsername
      ? [`🔗 <b>Telegram:</b> @${escapeTelegramHtml(account.telegramUsername)}`]
      : []),
    `🛡️ <b>Status:</b> ${statusLine}`,
    `💰 <b>Available balance:</b> ${formatTelegramCurrency(account.balanceCents)}`,
    `⏳ <b>Payouts:</b> ${payoutLine}`,
    '',
    account.verified
      ? `✅ Telegram is linked and ready for security codes, payout updates and sign-in alerts.`
      : `ℹ️ Finish linking from <b>Security Center</b> on the website to verify your account.`,
  ];
  const rows: TelegramInlineButton[][] = [];
  const cashoutUrl = appButton(appUrl, '/dashboard/cashout');
  if (cashoutUrl) {
    rows.push([
      { text: '💸 Cash out ↗', url: cashoutUrl },
      { text: '🔄 New code', callback_data: 'request_new_code' },
    ]);
  } else {
    rows.push([{ text: '🔄 New code', callback_data: 'request_new_code' }]);
  }
  rows.push([{ text: '🛟 Help', callback_data: 'show_help' }]);
  await reply(chatId, lines.join('\n'), rows);
}

async function sendHelp(chatId: string, siteName: string, appUrl: string): Promise<void> {
  const site = escapeTelegramHtml(siteName);
  const rows: TelegramInlineButton[][] = [
    [
      { text: '📊 Account status', callback_data: 'account_status' },
      { text: '🔄 New code', callback_data: 'request_new_code' },
    ],
    [{ text: '🔗 How to link', callback_data: 'show_link_help' }],
  ];
  const supportUrl = appButton(appUrl, '/dashboard/support');
  if (supportUrl) rows.push([{ text: 'Open live support ↗', url: supportUrl }]);
  await reply(
    chatId,
    `🛟 <b>${site} help</b>\n${DIVIDER}\n\n` +
      `<b>Commands</b>\n` +
      `• /start — open the bot home\n` +
      `• /code — send a fresh 6-digit security code\n` +
      `• /status — check balance and payouts\n` +
      `• /help — show this guide\n\n` +
      `<b>Safety</b>\n` +
      `• Never share a verification code with anyone.\n` +
      `• ${site} staff will never ask for your code or password in chat.\n` +
      `• Check the sender before you tap any link.\n\n` +
      `Need a person? Open <b>Live support</b> in the dashboard.`,
    rows,
  );
}

async function handleMessage(message: TelegramMessage, siteName: string, appUrl: string): Promise<void> {
  const chatId = message.chat?.id ? String(message.chat.id) : '';
  const text = (message.text ?? '').trim();
  if (!chatId || !text) return;

  const username = message.from?.username ? String(message.from.username).replace(/^@/, '') : null;
  const commandMatch = text.match(/^\/([a-zA-Z0-9_]+)(?:@\w+)?(?:\s+([\s\S]*))?$/);
  if (!commandMatch) return;
  const command = commandMatch[1].toLowerCase();
  const arg = (commandMatch[2] ?? '').trim();
  const site = escapeTelegramHtml(siteName);

  if (command === 'start') {
    if (arg) {
      if (arg.toLowerCase().startsWith('login_')) {
        const confirmed = await confirmTelegramLogin(arg.slice(6), chatId, username);
        if (!confirmed) {
          await reply(
            chatId,
            `⌛ <b>Telegram sign-in link expired</b>\n${DIVIDER}\n\n` +
              `This sign-in link is invalid or has already been used.\n\n` +
              `Open the login page on ${site} and tap <b>Continue with Telegram</b> to get a new link.`,
            loginButtons(appUrl),
          );
          return;
        }
        const dashboardUrl = appButton(appUrl, '/dashboard');
        const rows: TelegramInlineButton[][] = [];
        if (dashboardUrl) rows.push([{ text: 'Open dashboard ↗', url: dashboardUrl }]);
        rows.push([{ text: '📊 Account status', callback_data: 'account_status' }]);
        await reply(
          chatId,
          `✅ <b>${site} sign-in confirmed</b>\n${DIVIDER}\n\n` +
            `Return to your browser to continue.\n\n` +
            `<i>You can close this chat now.</i>`,
          rows,
        );
        return;
      }

      const linked = await linkTelegramChat(arg, chatId, username);
      if (!linked.ok) {
        const message =
          linked.reason === 'chat_taken'
            ? `⛔ <b>This Telegram chat is already linked</b>\n${DIVIDER}\n\n` +
              `This Telegram chat is linked to another ${site} account.\n\n` +
              `Open <b>Security Center</b> on that account and unlink it first, then try again here.`
            : linked.reason === 'account_linked'
              ? `⛔ <b>This account already has Telegram linked</b>\n${DIVIDER}\n\n` +
                `Your ${site} account is already linked to a different Telegram chat.\n\n` +
                `Open <b>Security Center</b>, unlink the old Telegram chat, then connect this one.`
              : `⌛ <b>Connect link expired</b>\n${DIVIDER}\n\n` +
                `This Telegram connect link is invalid or has already been used.\n\n` +
                `Open <b>Security Center</b> on ${site}, tap <b>Connect Telegram</b> again, then press <b>Start</b> in the new chat link.`;
        await reply(chatId, message, helperButtons(appUrl, { includeLogin: true }));
        return;
      }
      // Send the 6-digit verification code immediately after tapping Start.
      await generateAndSendTelegramOtp(linked.userId, chatId, siteName, appUrl);
      return;
    }

    const rows: TelegramInlineButton[][] = [];
    const loginUrl = appButton(appUrl, '/login');
    if (loginUrl) rows.push([{ text: '🔑 Sign in with Telegram ↗', url: loginUrl }]);
    rows.push([
      { text: '📊 Account status', callback_data: 'account_status' },
      { text: '🛟 Help', callback_data: 'show_help' },
    ]);
    await reply(
      chatId,
      `👋 <b>Welcome to ${site} on Telegram</b>\n${DIVIDER}\n\n` +
        `This bot sends security codes, payout updates and sign-in alerts for your linked account.\n\n` +
        `<b>Quick actions</b>\n` +
        `• /code — fresh 6-digit security code\n` +
        `• /status — balance, verification and payouts\n` +
        `• /help — commands and safety tips\n\n` +
        `To link this chat, open <b>Security Center</b> in your dashboard and tap <b>Connect Telegram</b>.\n` +
        `To sign in, use <b>Continue with Telegram</b> on the login page.`,
      rows,
    );
    return;
  }

  if (command === 'code') {
    const account = await findTelegramAccountByChatId(chatId);
    if (!account) {
      await sendNotLinked(chatId, siteName, appUrl);
      return;
    }
    await generateAndSendTelegramOtp(account.id, chatId, siteName, appUrl);
    return;
  }

  if (command === 'status') {
    await sendAccountStatus(chatId, siteName, appUrl);
    return;
  }

  if (command === 'help') {
    await sendHelp(chatId, siteName, appUrl);
    return;
  }

  await reply(
    chatId,
    `🤖 <b>Unknown command</b>\n${DIVIDER}\n\n` +
      `Use /start, /code, /status or /help on ${site}.\n\n` +
      `Tap a button below to continue.`,
    helperButtons(appUrl, { includeLogin: false }),
  );
}

async function handleCallbackQuery(
  callback: NonNullable<TelegramUpdate['callback_query']>,
  siteName: string,
  appUrl: string,
): Promise<void> {
  const ackText: Record<string, string> = {
    request_new_code: 'Sending a fresh code…',
    account_status: 'Checking your account…',
    show_help: 'Opening help…',
    show_link_help: 'Opening link guide…',
  };
  const data = callback.data ?? '';
  // Always answer first so Telegram clears the button spinner immediately.
  if (callback.id) await answerCallbackQuery(callback.id, ackText[data] ?? 'Working…');

  const chatId = callback.message?.chat?.id
    ? String(callback.message.chat.id)
    : callback.from?.id
      ? String(callback.from.id)
      : '';
  if (!chatId) return;

  if (data === 'show_help') {
    await sendHelp(chatId, siteName, appUrl);
    return;
  }

  if (data === 'show_link_help') {
    await sendLinkGuide(chatId, siteName, appUrl);
    return;
  }

  if (data === 'account_status') {
    await sendAccountStatus(chatId, siteName, appUrl);
    return;
  }

  if (data !== 'request_new_code') return;

  const account = await findTelegramAccountByChatId(chatId);
  if (!account) {
    await sendNotLinked(chatId, siteName, appUrl);
    return;
  }

  try {
    await generateAndSendTelegramOtp(account.id, chatId, siteName, appUrl);
  } catch {
    await reply(
      chatId,
      `⚠️ <b>Could not send a new code</b>\n${DIVIDER}\n\n` +
        `Please try again in a moment.\n\n` +
        `If this keeps happening, open Live support in the dashboard.`,
      helperButtons(appUrl, { includeSupport: true }),
    );
  }
}

export async function POST(req: Request) {
  const expectedSecret = (process.env.TELEGRAM_WEBHOOK_SECRET || '').trim();
  const providedSecret = (req.headers.get('x-telegram-bot-api-secret-token') || '').trim();
  if (!expectedSecret || !providedSecret || !safeEqual(providedSecret, expectedSecret)) {
    return jsonResponse({ ok: false, error: 'Invalid Telegram webhook secret.' }, 401);
  }
  if (!telegramBotConfigured() || !telegramWebhookConfigured()) {
    return jsonResponse({ ok: false, error: 'Telegram bot is not configured.' }, 503);
  }

  let update: TelegramUpdate;
  try {
    update = (await req.json()) as TelegramUpdate;
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON payload.' }, 400);
  }

  const siteName = supportSiteName();
  const appUrl = resolveAppUrl(requestBaseUrl(req));

  try {
    if (update.callback_query) {
      await handleCallbackQuery(update.callback_query, siteName, appUrl);
    } else if (update.message) {
      await handleMessage(update.message, siteName, appUrl);
    }
  } catch (error) {
    console.warn('[telegram] webhook update failed', error instanceof Error ? error.message : 'unknown error');
  }

  return jsonResponse({ ok: true });
}
