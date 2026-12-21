import { z } from 'zod';
import { generateAuthenticationOptions } from '@simplewebauthn/server';
import { handler, ok, readJson, assertSameOrigin } from '@/lib/api';
import { one } from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import {
  ensurePasskeySchema,
  findAccountPasskeys,
  normalizeTransports,
  passkeyRp,
  setPasskeyChallenge,
} from '@/lib/passkeys';

export const dynamic = 'force-dynamic';

const schema = z.object({ email: z.string().trim().email().max(200).optional() });

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    await rateLimit('passkey-options', 40, 300);
    const body = schema.parse(await readJson(req).catch(() => ({})));
    await ensurePasskeySchema();

    let allowCredentials: Array<{ id: string; transports?: any }> = [];
    let accountId: string | undefined;
    if (body.email) {
      const account = await one<{ id: string }>(
        `select id from accounts where lower(email) = lower($1)`,
        [body.email],
      );
      if (account) {
        accountId = account.id;
        const keys = await findAccountPasskeys(account.id);
        allowCredentials = keys.map((key) => ({
          id: key.credential_id,
          transports: normalizeTransports(key.transports) as any,
        }));
      }
    }

    const options = await generateAuthenticationOptions({
      rpID: passkeyRp(req).rpID,
      allowCredentials: allowCredentials.length ? allowCredentials : undefined,
      userVerification: 'preferred',
      timeout: 60_000,
    });
    await setPasskeyChallenge({ challenge: options.challenge, accountId, email: body.email });
    return ok({ options });
  });
}
