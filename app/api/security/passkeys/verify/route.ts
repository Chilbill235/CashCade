import { z } from 'zod';
import { verifyRegistrationResponse } from '@simplewebauthn/server';
import { handler, ok, readJson, assertSameOrigin, clientIp, userAgent, HttpError } from '@/lib/api';
import { logAudit, requireAccount } from '@/lib/auth';
import { query } from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import {
  clearPasskeyChallenge,
  ensurePasskeySchema,
  listPasskeysForAccount,
  passkeyRp,
  readPasskeyChallenge,
} from '@/lib/passkeys';

export const dynamic = 'force-dynamic';

const schema = z.object({
  response: z.any(),
  name: z.string().trim().max(40).optional(),
});

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    await rateLimit(`passkey-register:${account.id}`, 15, 300);
    const body = schema.parse(await readJson(req));
    const response = body.response;
    if (!response || typeof response !== 'object' || typeof response.id !== 'string') {
      throw new HttpError(400, 'Passkey response is missing. Try again.', 'bad_passkey_response');
    }

    const challenge = await readPasskeyChallenge<{ challenge: string; accountId?: string }>();
    if (!challenge || challenge.accountId !== account.id) {
      throw new HttpError(400, 'Passkey request expired. Try again.', 'challenge_expired');
    }

    const rp = passkeyRp(req);
    let verification: Awaited<ReturnType<typeof verifyRegistrationResponse>>;
    try {
      verification = await verifyRegistrationResponse({
        response,
        expectedChallenge: challenge.challenge,
        expectedOrigin: rp.origin,
        expectedRPID: rp.rpID,
        requireUserVerification: true,
      });
    } catch (error) {
      console.warn('[passkeys] registration verify failed', error);
      await clearPasskeyChallenge();
      throw new HttpError(400, 'That passkey could not be verified. Try again.', 'passkey_register_failed');
    }
    await clearPasskeyChallenge();
    if (!verification.verified || !verification.registrationInfo) {
      throw new HttpError(400, 'That passkey could not be verified. Try again.', 'passkey_register_failed');
    }

    const info = verification.registrationInfo as any;
    const credential = info.credential ?? info;
    const credentialId = String(credential.id ?? response.id);
    const publicKeyRaw = credential.publicKey;
    const publicKey =
      typeof publicKeyRaw === 'string'
        ? publicKeyRaw
        : Buffer.from(publicKeyRaw as Uint8Array).toString('base64url');
    const counter = Number(credential.counter ?? 0);
    const transports =
      credential.transports ?? (response.response && Array.isArray(response.response.transports) ? response.response.transports : []);

    await ensurePasskeySchema();
    const count = await query<{ count: number }>(
      `select count(*)::int as count from passkeys where account_id = $1`,
      [account.id],
    ).catch(() => [{ count: 0 }]);
    if (Number(count[0]?.count ?? 0) >= 10) {
      throw new HttpError(400, 'You can register up to 10 passkeys. Remove one first.', 'passkey_limit');
    }

    const inserted = await query<{ id: string }>(
      `insert into passkeys (account_id, credential_id, public_key, counter, transports, device_type, backed_up, name)
       values ($1, $2, $3, $4, $5::jsonb, $6, $7, $8)
       on conflict (credential_id) do nothing
       returning id`,
      [
        account.id,
        credentialId,
        publicKey,
        counter,
        JSON.stringify(Array.isArray(transports) ? transports : []),
        info.credentialDeviceType ?? 'singleDevice',
        Boolean(info.credentialBackedUp),
        body.name?.trim() || 'Passkey',
      ],
    );
    if (!inserted.length) {
      throw new HttpError(
        409,
        'This passkey is already linked to a Cashcade account. Sign in with it, or add a different passkey.',
        'passkey_exists',
      );
    }

    await logAudit(account.id, 'passkey_added', {
      ip: clientIp(req),
      userAgent: userAgent(req),
      passkeyId: inserted[0].id,
    });
    return ok({ passkeys: await listPasskeysForAccount(account.id) });
  });
}
