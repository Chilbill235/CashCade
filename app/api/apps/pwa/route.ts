import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin, clientIp, userAgent, HttpError } from '@/lib/api';
import { requireAccount, assertNotFrozen } from '@/lib/auth';
import { assertIpAllowed } from '@/lib/moderation';
import { assertNetworkAllowed, assertSessionDeviceAllowed } from '@/lib/device';
import { recordPwaEvent } from '@/lib/apps';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const schema = z.object({
  event: z.enum(['install', 'open']),
  installId: z.string().trim().min(8).max(80),
  platform: z.enum(['ios', 'android', 'desktop', 'web']).default('web'),
  standalone: z.boolean().default(false),
  installed: z.boolean().optional(),
});

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    assertNotFrozen(account);
    const ip = clientIp(req);
    await assertIpAllowed(ip);
    await assertSessionDeviceAllowed(account.id);
    await assertNetworkAllowed(ip);
    await rateLimit(`pwa:${account.id}`, 30, 300);

    const body = schema.parse(await readJson(req));
    if (body.event === 'install' && !body.standalone && !body.installed) {
      throw new HttpError(
        400,
        'Open Cashcade from your Home Screen or installed app window before reporting an install.',
        'not_standalone',
      );
    }

    const result = await recordPwaEvent({
      accountId: account.id,
      installId: body.installId,
      platform: body.platform,
      event: body.event,
      standalone: body.standalone,
      installed: body.installed,
      userAgent: userAgent(req),
    });

    return ok({ ok: true, ...result });
  });
}
