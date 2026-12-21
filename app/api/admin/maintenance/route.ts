import { z } from 'zod';
import { HttpError, assertSameOrigin, clientIp, handler, ok, readJson, userAgent } from '@/lib/api';
import { logAudit, requireModerator } from '@/lib/auth';
import {
  canManageMaintenance,
  getMaintenanceSettings,
  modTenureMonths,
  updateMaintenanceSettings,
} from '@/lib/maintenance';
import { raiseOwnerAlert } from '@/lib/alerts';

export const dynamic = 'force-dynamic';

async function requireMaintenanceManager() {
  const admin = await requireModerator();
  if (!(await canManageMaintenance(admin))) {
    throw new HttpError(
      403,
      'Maintenance controls unlock for owners and moderators with 5 or more months of service.',
      'forbidden',
    );
  }
  return admin;
}

export async function GET() {
  return handler(async () => {
    const admin = await requireMaintenanceManager();
    const settings = await getMaintenanceSettings({ fresh: true });
    return ok({
      ...settings,
      canManage: true,
      role: admin.role,
      tenureMonths: await modTenureMonths(admin),
    });
  });
}

const schema = z
  .object({
    enabled: z.boolean().optional(),
    title: z.string().trim().min(1).max(80).optional(),
    message: z.string().trim().min(1).max(420).optional(),
    endsAt: z.string().datetime({ offset: true }).nullable().optional(),
    allowStaff: z.boolean().optional(),
  })
  .refine(
    (value) =>
      value.enabled !== undefined ||
      value.title !== undefined ||
      value.message !== undefined ||
      value.endsAt !== undefined ||
      value.allowStaff !== undefined,
    { message: 'Nothing to change.' },
  );

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const admin = await requireMaintenanceManager();
    const patch = schema.parse(await readJson(req));
    if (patch.enabled === true && patch.endsAt && Date.parse(patch.endsAt) <= Date.now()) {
      throw new HttpError(400, 'The expected end time must be in the future.', 'end_in_past');
    }
    const next = await updateMaintenanceSettings(patch, admin);

    await logAudit(admin.id, 'maintenance_updated', {
      ip: clientIp(req),
      userAgent: userAgent(req),
      ...patch,
      enabled: next.enabled,
    });

    if (admin.role !== 'owner' && admin.role !== 'admin' && (patch.enabled !== undefined || patch.title !== undefined || patch.message !== undefined)) {
      await raiseOwnerAlert({
        kind: 'moderation',
        severity: next.enabled ? 'critical' : 'warning',
        title: `${admin.username} ${next.enabled ? 'turned on' : 'updated'} maintenance mode`,
        body: next.enabled ? next.message : 'Maintenance settings were changed by a senior moderator.',
        url: '/dashboard/admin/maintenance',
        meta: {
          actor: admin.username,
          actorId: admin.id,
          action: next.enabled ? 'maintenance_enabled' : 'maintenance_updated',
          status: next.enabled ? 'enabled' : 'disabled',
          enabled: next.enabled,
          title: next.title,
          reason: next.message,
          endsAt: next.endsAt,
        },
      }).catch(() => undefined);
    }

    return ok({ ok: true, ...next, canManage: true });
  });
}
