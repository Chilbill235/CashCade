import { handler, ok, readJson, assertSameOrigin } from '@/lib/api';
import { requireModerator } from '@/lib/auth';
import { clearOwnerAlerts, getOwnerAlertCount, getOwnerAlerts, markOwnerAlertsRead } from '@/lib/alerts';

export const dynamic = 'force-dynamic';

export async function GET() {
  return handler(async () => {
    await requireModerator();
    const [alerts, count] = await Promise.all([getOwnerAlerts(60), getOwnerAlertCount()]);
    return ok({ alerts, alertCount: count });
  });
}

/** Body: `{ ids?: number[] }` — omit ids to mark the whole feed read. */
export async function DELETE(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    await requireModerator();
    const body = await readJson<{ ids?: number[] }>(req).catch(() => ({ ids: undefined }));
    const ids = Array.isArray(body?.ids)
      ? body.ids.map((id) => Number(id)).filter((id) => Number.isSafeInteger(id) && id > 0)
      : undefined;
    const cleared = await clearOwnerAlerts(ids);
    const [alerts, alertCount] = await Promise.all([getOwnerAlerts(60), getOwnerAlertCount()]);
    return ok({ cleared, alerts, alertCount });
  });
}

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    await requireModerator();
    const body = await readJson<{ ids?: number[] }>(req).catch(() => ({ ids: undefined }));
    const ids = Array.isArray(body?.ids)
      ? body.ids.map((id) => Number(id)).filter((id) => Number.isSafeInteger(id) && id > 0)
      : undefined;
    const marked = await markOwnerAlertsRead(ids);
    const [alerts, count] = await Promise.all([getOwnerAlerts(60), getOwnerAlertCount()]);
    return ok({ marked, alerts, alertCount: count });
  });
}
