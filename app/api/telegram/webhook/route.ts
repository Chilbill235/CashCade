import { safeEqual } from '@/lib/crypto';
import { supportSiteName } from '@/lib/support';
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

async function handleMessage(message: TelegramMessage, siteName: string, appUrl: string): Promise<void> {
  const chatId = message.chat?.id ? String(message.chat.id) : '';
  const text = (message.text ?? '').trim();
  if (!chatId || !text) return;

  const username = message.from?.username ? String(message.from.username).replace(/^@/, '') : null;
  const commandMatch = text.match(/^\/([a-zA-Z0-9_]+)(?:@\w+)?(?:\s+([\s\S]*))?$/);
  if (!commandMatch) return;
  const command = commandMatch[1].toLowerCase();
  const arg = (commandMatch[2] ?? '').trim();

  const securityUrl = appButton(appUrl, '/dashboard/security');
  const connectButtons: TelegramInlineButton[][] | undefined = securityUrl
    ? [[{ text: 'Open Security Center ↗', url: securityUrl }]]
    : undefined;

  if (command === 'start') {
    if (arg) {
      if (arg.toLowerCase().startsWith('login_')) {
        const confirmed = await confirmTelegramLogin(arg.slice(6), chatId, username);
        if (!confirmed) {
          await reply(
            chatId,
            `This Telegram sign-in link is invalid or expired.\n\nOpen the login page on ${escapeTelegramHtml(siteName)} and tap <b>Continue with Telegram</b> again.`,
            securityUrl ? [[{ text: 'Open Login ↗', url: appButton(appUrl, '/login') ?? securityUrl }]] : undefined,
          );
          return;
        }
        await reply(
          chatId,
          `✅ <b>${escapeTelegramHtml(siteName)} sign-in confirmed</b>\n\nReturn to your browser to continue. You can close this chat.`,
          appButton(appUrl, '/dashboard')
            ? [[{ text: 'Open Dashboard ↗', url: appButton(appUrl, '/dashboard')! }]]
            : undefined,
        );
        return;
      }
      const linked = await linkTelegramChat(arg, chatId, username);
      if (!linked) {
        await reply(
          chatId,
          `This connect link is invalid or expired.\n\nOpen the <b>Security Center</b> on ${escapeTelegramHtml(siteName)} and tap <b>Connect Telegram</b> again.`,
          connectButtons,
        );
        return;
      }
      // Send the 6-digit verification code immediately after tapping Start.
      await generateAndSendTelegramOtp(linked.userId, chatId, siteName, appUrl);
      return;
    }
    await reply(
      chatId,
      `To connect your ${escapeTelegramHtml(siteName)} account, open the <b>Security Center</b> on the website and tap <b>Connect Telegram</b>.\n\nTo sign in, tap <b>Continue with Telegram</b> on the login page.\nIf you already linked your account, use /code for a fresh verification code or /status to check your account.`,
      appButton(appUrl, '/login')
        ? [
            ...(connectButtons ?? []),
            [{ text: 'Open Login ↗', url: appButton(appUrl, '/login')! }],
          ]
        : connectButtons,
    );
    return;
  }

  if (command === 'code') {
    const account = await findTelegramAccountByChatId(chatId);
    if (!account) {
      await reply(
        chatId,
        `Your Telegram chat is not linked yet.\n\nOpen the <b>Security Center</b> on ${escapeTelegramHtml(siteName)} and tap <b>Connect Telegram</b>.`,
        connectButtons,
      );
      return;
    }
    await generateAndSendTelegramOtp(account.id, chatId, siteName, appUrl);
    return;
  }

  if (command === 'status') {
    const account = await findTelegramAccountByChatId(chatId);
    if (!account) {
      await reply(
        chatId,
        `No linked ${escapeTelegramHtml(siteName)} account was found for this Telegram chat.\n\nOpen the <b>Security Center</b> on the website and tap <b>Connect Telegram</b>.`,
        connectButtons,
      );
      return;
    }
    const verifiedLabel = account.verified ? '✅ Verified' : '⏳ Not verified';
    const lines = [
      `📊 <b>${escapeTelegramHtml(siteName)} Account Status</b>`,
      '',
      `👤 <b>Username:</b> ${escapeTelegramHtml(account.username)}`,
      ...(account.telegramUsername
        ? [`🔗 <b>Telegram:</b> @${escapeTelegramHtml(account.telegramUsername)}`]
        : []),
      `🛡️ <b>Verification:</b> ${verifiedLabel}`,
      `💰 <b>Available balance:</b> ${formatTelegramCurrency(account.balanceCents)}`,
      `⏳ <b>Pending payouts:</b> ${account.pendingPayouts}`,
    ];
    const cashoutUrl = appButton(appUrl, '/dashboard/cashout');
    const firstRow: TelegramInlineButton[] = [];
    if (cashoutUrl) firstRow.push({ text: 'Cash Out ↗', url: cashoutUrl });
    firstRow.push({ text: 'New Code', callback_data: 'request_new_code' });
    await reply(chatId, lines.join('\n'), [firstRow]);
    return;
  }

  if (command === 'help') {
    const supportUrl = appButton(appUrl, '/dashboard/support');
    const buttons: TelegramInlineButton[][] = [];
    if (supportUrl) buttons.push([{ text: 'Open Live Support ↗', url: supportUrl }]);
    if (securityUrl) buttons.push([{ text: 'Security Settings ↗', url: securityUrl }]);
    await reply(
      chatId,
      `🛟 <b>${escapeTelegramHtml(siteName)} Help</b>\n\n• Open <b>Security Center</b> and tap <b>Connect Telegram</b> to link your account.\n• Use /code to get a fresh 6-digit verification code.\n• Use /status to check your balance and payout status.\n• Never share your verification code with anyone.\n\nNeed more help? Open Live Support in the app.`,
      buttons.length ? buttons : undefined,
    );
    return;
  }

  await reply(
    chatId,
    `Unknown command. Use /start, /code, /status or /help on ${escapeTelegramHtml(siteName)}.`,
    connectButtons,
  );
}

async function handleCallbackQuery(
  callback: NonNullable<TelegramUpdate['callback_query']>,
  siteName: string,
  appUrl: string,
): Promise<void> {
  // Always answer first so Telegram clears the button spinner immediately.
  if (callback.id) await answerCallbackQuery(callback.id, 'Working on it…');
  const chatId = callback.message?.chat?.id
    ? String(callback.message.chat.id)
    : callback.from?.id
      ? String(callback.from.id)
      : '';
  if (!chatId) return;

  if (callback.data !== 'request_new_code') return;

  const account = await findTelegramAccountByChatId(chatId);
  if (!account) {
    const securityUrl = appButton(appUrl, '/dashboard/security');
    await reply(
      chatId,
      `Your Telegram chat is not linked yet.\n\nOpen the <b>Security Center</b> on ${escapeTelegramHtml(siteName)} and tap <b>Connect Telegram</b>.`,
      securityUrl ? [[{ text: 'Open Security Center ↗', url: securityUrl }]] : undefined,
    );
    return;
  }

  try {
    await generateAndSendTelegramOtp(account.id, chatId, siteName, appUrl);
  } catch {
    await reply(chatId, 'Could not send a new code right now. Please try again in a moment.');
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
  const appUrl = resolveAppUrl(new URL(req.url).origin);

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
