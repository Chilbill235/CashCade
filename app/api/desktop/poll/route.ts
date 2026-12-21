import { handler, ok } from '@/lib/api';
import { canModerate, requireAccount } from '@/lib/auth';
import { getOwnerAlertCount, getOwnerAlerts } from '@/lib/alerts';
import { getNotifications, getUnreadCount } from '@/lib/wallet';

export const dynamic = 'force-dynamic';

type DesktopPollItem = {
  id: string;
  source: 'notification' | 'owner_alert';
  notificationId?: string;
  title: string;
  body: string;
  url: string | null;
  kind: string;
  createdAt: string;
};

/**
 * Lightweight feed for the Windows desktop app. The Electron main process
 * polls this with the signed-in session cookie and shows native Windows toast
 * notifications when the window is hidden or in the tray. This replaces web
 * push for the EXE, because Electron builds do not include Google's push
 * service credentials.
 */
export async function GET() {
  return handler(async () => {
    const account = await requireAccount();
    const [notifications, notificationUnread] = await Promise.all([
      getNotifications(account.id, 12).catch(() => []),
      getUnreadCount(account.id).catch(() => 0),
    ]);

    const items: DesktopPollItem[] = notifications
      .filter((item) => !item.readAt)
      .map((item) => ({
        id: `notification:${item.id}`,
        source: 'notification' as const,
        notificationId: item.id,
        title: item.title,
        body: item.body,
        url: item.url ?? null,
        kind: item.type || 'system',
        createdAt: item.createdAt,
      }));

    let ownerUnread = 0;
    if (canModerate(account)) {
      const [alerts, count] = await Promise.all([
        getOwnerAlerts(12).catch(() => []),
        getOwnerAlertCount().catch(() => ({ unread: 0, total: 0 })),
      ]);
      ownerUnread = count.unread;
      for (const alert of alerts) {
        if (alert.readAt) continue;
        items.push({
          id: `owner_alert:${alert.id}`,
          source: 'owner_alert',
          title: alert.title,
          body: alert.body,
          url: alert.url ?? '/dashboard/admin/alerts',
          kind: 'owner_alert',
          createdAt: alert.createdAt,
        });
      }
    }

    items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return ok(
      {
        accountId: account.id,
        unread: Number(notificationUnread ?? 0) + Number(ownerUnread ?? 0),
        items: items.slice(0, 16),
        checkedAt: new Date().toISOString(),
      },
      { headers: { 'cache-control': 'no-store' } },
    );
  });
}
