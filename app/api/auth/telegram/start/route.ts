import { handler, ok, assertSameOrigin, clientIp, HttpError } from '@/lib/api';
import { assertIpAllowed } from '@/lib/moderation';
import { rateLimit } from '@/lib/rate-limit';
import { supportSiteName } from '@/lib/support';
import { requestBaseUrl } from '@/lib/app-tracking';
import { createTelegramLoginToken, ensureTelegramLoginSchema } from '@/lib/telegram-login';
import {
  ensureTelegramWebhook,
  getTelegramBotUsername,
  resolveAppUrl,
  telegramWebhookConfigured,
} from '@/lib/telegram-otp';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const ip = clientIp(req);
    await assertIpAllowed(ip);
    await rateLimit(`telegram-login-start:${ip}`, 20, 600);

    if (!telegramWebhookConfigured()) {
      throw new HttpError(
        503,
        'Telegram sign-in is not configured on this deployment yet.',
        'telegram_unconfigured',
      );
    }

    await ensureTelegramLoginSchema();
    const token = await createTelegramLoginToken();
    const botUsername = await getTelegramBotUsername();
    const appUrl = resolveAppUrl(requestBaseUrl(req));
    await ensureTelegramWebhook(appUrl, supportSiteName()).catch(() => undefined);

    return ok({
      ok: true,
      token,
      botUsername,
      deepLink: `https://t.me/${botUsername}?start=login_${token}`,
      expiresInSeconds: 600,
    });
  });
}
