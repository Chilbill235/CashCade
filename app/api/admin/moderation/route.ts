import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin } from '@/lib/api';
import { requireModerator, requireOwnerOrAdmin } from '@/lib/auth';
import { getModerationSettings, updateModerationSettings } from '@/lib/moderation-settings';
import { publish } from '@/lib/realtime';
import { query } from '@/lib/db';

export const dynamic = 'force-dynamic';

const schema = z
  .object({
    holdMode: z.enum(['off', 'high_value']).optional(),
    holdMinCents: z.number().int().min(0).max(10_000_000).optional(),
    holdRiskScore: z.number().int().min(0).max(10_000).optional(),
    reviewMinRole: z.enum(['mod', 'admin', 'owner']).optional(),
    autoModerationEnabled: z.boolean().optional(),
    autoHoldSharedNetwork: z.boolean().optional(),
    sharedNetworkFlagLimit: z.number().int().min(1).max(50).optional(),
    autoAction: z.enum(['timeout', 'freeze', 'suspend', 'ban']).optional(),
    autoActionHours: z.number().int().min(0).max(8760).optional(),
    autoRiskScore: z.number().int().min(0).max(10_000).optional(),
    autoRiskAction: z.enum(['timeout', 'freeze', 'suspend', 'ban']).optional(),
    autoRiskActionHours: z.number().int().min(0).max(8760).optional(),
    autoBotEnabled: z.boolean().optional(),
    botHoldAtWarnings: z.number().int().min(1).max(100).optional(),
    botTimeoutAtWarnings: z.number().int().min(1).max(100).optional(),
    botFreezeAtWarnings: z.number().int().min(1).max(100).optional(),
    botSuspendAtWarnings: z.number().int().min(1).max(100).optional(),
    botBanAtWarnings: z.number().int().min(1).max(100).optional(),
    botTimeoutMinutes: z.number().int().min(1).max(43_200).optional(),
    botFreezeHours: z.number().int().min(0).max(8760).optional(),
    botSuspendHours: z.number().int().min(0).max(8760).optional(),
    botBanHours: z.number().int().min(0).max(8760).optional(),
    defaultBanHours: z.number().int().min(0).max(8760).optional(),
    defaultFreezeHours: z.number().int().min(0).max(8760).optional(),
    defaultSuspendHours: z.number().int().min(0).max(8760).optional(),
    defaultTimeoutMinutes: z.number().int().min(1).max(43_200).optional(),
    autoActionReason: z.string().trim().min(1).max(300).optional(),
    defaultBanReason: z.string().trim().min(1).max(300).optional(),
    defaultFreezeReason: z.string().trim().min(1).max(300).optional(),
    defaultSuspendReason: z.string().trim().min(1).max(300).optional(),
    defaultTimeoutReason: z.string().trim().min(1).max(300).optional(),
  })
  .strict();

export async function GET() {
  return handler(async () => {
    await requireModerator();
    return ok({ moderation: await getModerationSettings() });
  });
}

export async function PATCH(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const admin = await requireOwnerOrAdmin();
    const body = schema.parse(await readJson(req));
    const moderation = await updateModerationSettings(body);
    // Tell every open staff console to reload the new rules.
    const staff = await query<{ id: string }>(`select id from accounts where role in ('owner', 'admin', 'mod')`).catch(() => []);
    await Promise.allSettled(staff.map((row) => publish(row.id, 'admin_users_changed', { action: 'moderation_settings', targetId: admin.id })));
    return ok({ moderation });
  });
}
