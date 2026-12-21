import { generateRegistrationOptions } from '@simplewebauthn/server';
import { handler, ok, assertSameOrigin } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import {
  ensurePasskeySchema,
  findAccountPasskeys,
  normalizeTransports,
  passkeyRp,
  setPasskeyChallenge,
} from '@/lib/passkeys';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    await ensurePasskeySchema();
    const rp = passkeyRp(req);
    const existing = await findAccountPasskeys(account.id);
    const options = await generateRegistrationOptions({
      rpName: rp.rpName,
      rpID: rp.rpID,
      userName: account.email,
      userDisplayName: account.username,
      userID: new TextEncoder().encode(account.id),
      attestationType: 'none',
      excludeCredentials: existing.map((key) => ({
        id: key.credential_id,
        transports: normalizeTransports(key.transports),
      })),
      authenticatorSelection: {
        residentKey: 'preferred',
        userVerification: 'preferred',
      },
      timeout: 60_000,
    });
    await setPasskeyChallenge({ challenge: options.challenge, accountId: account.id });
    return ok({ options });
  });
}
