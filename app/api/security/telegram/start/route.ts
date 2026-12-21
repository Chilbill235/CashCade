import { handler, ok, assertSameOrigin, clientIp, HttpError } from '@/lib/api';
import { logAudit, requestAuditContext, requireAccount } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { supportSiteName } from '@/lib/support';
import { requestBaseUrl } from '@/lib/app-tracking';
import {
  createTelegramLinkToken,
  ensureTelegramSchema,
  ensureTelegramWebhook,
  generateAndSendTelegramOtp,
  getTelegramAccountByAccountId,
  getTelegramBotUsername,
  resolveAppUrl,
  telegramWebhookConfigured,
} from '@/lib/telegram-otp';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    await rateLimit(`telegram-start:${account.id}`, 10, 600);
    await ensureTelegramSchema();

    if (!telegramWebhookConfigured()) {
      throw new HttpError(
        503,
        'Telegram verification is not configured on this deployment.',
        'telegram_unconfigured',
      );
    }

    const siteName = supportSiteName();
    const origin = requestBaseUrl(req);
    const appUrl = resolveAppUrl(origin);
    const botUsername = await getTelegramBotUsername();
    const linked = await getTelegramAccountByAccountId(account.id);
    const audit = requestAuditContext(clientIp(req), req.headers.get('user-agent') ?? '', null);

    // Register the webhook automatically on first use so no manual curl step is needed.
    await ensureTelegramWebhook(appUrl, siteName);

    if (linked?.telegramChatId) {
      const sent = await generateAndSendTelegramOtp(account.id, linked.telegramChatId, siteName, appUrl);
      if (!sent.sent) {
        throw new HttpError(502, 'Could not send the Telegram code. Please try again.', 'telegram_send_failed');
      }
      await logAudit(account.id, 'telegram_code_sent', {
        ...audit,
        telegramUsername: linked.telegramUsername ?? null,
      });
      return ok({
        ok: true,
        state: 'code_sent',
        botUsername,
        alreadyLinked: true,
        telegramUsername: linked.telegramUsername ?? null,
      });
    }

    const linkToken = await createTelegramLinkToken(account.id);
    const deepLink = `https://t.me/${botUsername}?start=${linkToken}`;
    return ok({
      ok: true,
      state: 'awaiting_bot_start',
      deepLink,
      botUsername,
      linkToken,
      expiresInSeconds: 900,
    });
  });
}
