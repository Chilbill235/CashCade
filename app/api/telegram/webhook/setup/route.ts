import { handler, ok, HttpError } from '@/lib/api';
import { requireOwnerOrAdmin } from '@/lib/auth';
import { supportSiteName } from '@/lib/support';
import { requestBaseUrl } from '@/lib/app-tracking';
import {
  resolveAppUrl,
  setupTelegramWebhook,
  telegramWebhookConfigured,
} from '@/lib/telegram-otp';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return handler(async () => {
    await requireOwnerOrAdmin();
    if (!telegramWebhookConfigured()) {
      throw new HttpError(
        503,
        'Telegram bot token or webhook secret is not configured on this deployment.',
        'telegram_unconfigured',
      );
    }
    const origin = requestBaseUrl(req);
    const appUrl = resolveAppUrl(origin);
    if (!appUrl) {
      throw new HttpError(400, 'App URL is not available for Telegram webhook setup.', 'app_url_missing');
    }
    const siteName = supportSiteName();
    const result = await setupTelegramWebhook(appUrl, siteName);
    return ok({
      ok: true,
      siteName,
      webhookUrl: result.webhookUrl,
      botUsername: result.botUsername,
    });
  });
}
