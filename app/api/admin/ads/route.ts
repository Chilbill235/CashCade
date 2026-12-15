import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin, clientIp, userAgent } from '@/lib/api';
import { logAudit, requireOwner } from '@/lib/auth';
import { getAdsSettings, updateAdsSettings } from '@/lib/settings';
import { publish } from '@/lib/realtime';

export const dynamic = 'force-dynamic';

export async function GET() {
  return handler(async () => {
    await requireOwner();
    return ok(await getAdsSettings());
  });
}

const urlField = z
  .string()
  .trim()
  .max(600)
  .refine((value) => value === '' || /^https?:\/\//i.test(value), 'Use a full http(s) URL.')
  .optional();

const schema = z
  .object({
    enabled: z.boolean().optional(),
    /** Estimated cents earned per impression, from the owner's ad dashboard. */
    revenuePerBreakCents: z.number().int().min(0).max(10_000).optional(),
    monetagZoneId: z.string().trim().max(64).optional(),
    monetagSdkUrl: urlField,
    monetagClickUrl: urlField,
  })
  .refine(
    (value) =>
      value.enabled !== undefined ||
      value.revenuePerBreakCents !== undefined ||
      value.monetagZoneId !== undefined ||
      value.monetagSdkUrl !== undefined ||
      value.monetagClickUrl !== undefined,
    { message: 'Nothing to change.' },
  );

/**
 * Owner controls for sponsored breaks: a site-wide kill switch (useful during
 * an incident or while an ad zone is under review) and the revenue estimate
 * that drives the net calculation. Preferences of individual users are never
 * overwritten here.
 */
export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const owner = await requireOwner();
    const patch = schema.parse(await readJson(req));
    const next = await updateAdsSettings(patch);
    if (
      patch.enabled !== undefined ||
      patch.monetagZoneId !== undefined ||
      patch.monetagSdkUrl !== undefined ||
      patch.monetagClickUrl !== undefined
    ) {
      // Account-less event: every open dashboard drops or restores its ad
      // surfaces immediately instead of waiting for a reload.
      await publish(null, 'ads_updated', { enabled: next.enabled });
    }
    await logAudit(owner.id, 'ads_settings_updated', {
      ip: clientIp(req),
      userAgent: userAgent(req),
      ...patch,
    });
    return ok({ ok: true, ...next });
  });
}
