import { handler, ok } from '@/lib/api';
import { getSessionAccount } from '@/lib/auth';
import { canManageMaintenance, getMaintenanceSettings, isMaintenanceBypass } from '@/lib/maintenance';

export const dynamic = 'force-dynamic';

export async function GET() {
  return handler(async () => {
    const settings = await getMaintenanceSettings({ fresh: true });
    const account = await getSessionAccount().catch(() => null);
    const bypass = settings.enabled ? await isMaintenanceBypass(account, settings) : true;
    const canManage = account ? await canManageMaintenance(account) : false;
    return ok({
      ...settings,
      bypass,
      canManage,
      authenticated: Boolean(account),
    });
  });
}
