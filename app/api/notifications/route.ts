import { handler, ok, readJson, assertSameOrigin } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { getNotifications, getUnreadCount, notificationView } from '@/lib/wallet';
import { clearNotifications, markNotificationsRead } from '@/lib/notify';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return handler(async () => {
    const account = await requireAccount();
    const url = new URL(req.url);
    const limit = Math.min(50, Math.max(1, Number(url.searchParams.get('limit') ?? 20)));
    const [notifications, unread] = await Promise.all([getNotifications(account.id, limit), getUnreadCount(account.id)]);
    return ok({ notifications, unread });
  });
}

const patchSchema = z.object({ ids: z.array(z.string().uuid()).max(50).optional(), all: z.boolean().optional() });

export async function PATCH(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    const body = patchSchema.parse(await readJson(req).catch(() => ({})));
    const count = await markNotificationsRead(account.id, body.all ? undefined : body.ids);
    return ok({ ok: true, count, unread: await getUnreadCount(account.id) });
  });
}

const deleteSchema = z.object({ ids: z.array(z.string().uuid()).max(50).optional() });

export async function DELETE(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    const body = deleteSchema.parse(await readJson(req).catch(() => ({})));
    const count = await clearNotifications(account.id, body.ids);
    return ok({ ok: true, count, unread: await getUnreadCount(account.id) });
  });
}

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    const body = await readJson<{ title?: string; body?: string }>(req).catch(
      () => ({}) as { title?: string; body?: string },
    );
    return ok({
      preview: notificationView({
        id: 'preview',
        type: 'system',
        title: body.title ?? 'Preview notification',
        body: body.body ?? 'This is how in-app notifications render.',
        created_at: new Date(),
        priority: 'normal',
      }),
      unread: await getUnreadCount(account.id),
    });
  });
}
