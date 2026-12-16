import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin, clientIp } from '@/lib/api';
import { logAudit, requestAuditContext, requireAccount } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { notify } from '@/lib/notify';
import { supportSiteName } from '@/lib/support';
import { ensureTelegramSchema, verifyTelegramOtp } from '@/lib/telegram-otp';

export const dynamic = 'force-dynamic';

const schema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code.'),
});

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    await rateLimit(`telegram-verify:${account.id}`, 12, 600);
    await ensureTelegramSchema();
    const body = schema.parse(await readJson(req));

    const result = await verifyTelegramOtp(account.id, body.code);
    const audit = requestAuditContext(clientIp(req), req.headers.get('user-agent') ?? '', null);
    await logAudit(account.id, 'telegram_verified', {
      ...audit,
      provider: 'telegram',
      telegramUsername: result.telegramUsername ?? null,
      telegramChatSuffix: result.telegramChatId ? result.telegramChatId.slice(-4) : null,
    });

    const siteName = supportSiteName();
    await notify({
      accountId: account.id,
      type: 'system',
      title: 'Telegram verification enabled',
      body: result.telegramUsername
        ? `@${result.telegramUsername} is now linked to your ${siteName} account for security alerts and recovery.`
        : `Your Telegram account is now linked to your ${siteName} account for security alerts and recovery.`,
      url: '/dashboard/security',
      bypassPrefs: true,
    });

    return ok({
      ok: true,
      telegramUsername: result.telegramUsername,
    });
  });
}
