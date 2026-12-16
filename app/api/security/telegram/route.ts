import { handler, ok, assertSameOrigin, clientIp } from '@/lib/api';
import { logAudit, requestAuditContext, requireAccount } from '@/lib/auth';
import { unlinkTelegramAccount } from '@/lib/telegram-otp';

export const dynamic = 'force-dynamic';

export async function DELETE(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    const previous = await unlinkTelegramAccount(account.id);
    const audit = requestAuditContext(clientIp(req), req.headers.get('user-agent') ?? '', null);
    await logAudit(account.id, 'telegram_unlinked', {
      ...audit,
      provider: 'telegram',
      telegramUsername: previous.telegramUsername ?? null,
      telegramChatSuffix: previous.telegramChatId ? previous.telegramChatId.slice(-4) : null,
    });
    return ok({ ok: true });
  });
}
