import { z } from 'zod';
import { verifyAuthenticationResponse } from '@simplewebauthn/server';
import { handler, ok, readJson, assertSameOrigin, clientIp, userAgent, HttpError } from '@/lib/api';
import { createSession, logAudit, setSessionCookie } from '@/lib/auth';
import { query } from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import { assertIpAllowed } from '@/lib/moderation';
import { recordDevice, type DeviceInput } from '@/lib/device';
import { getWalletSnapshot } from '@/lib/wallet';
import { accountStatusBody, accountStatusCode, statusViewFor } from '@/lib/account-status';
import {
  clearPasskeyChallenge,
  findPasskeyByCredential,
  normalizeTransports,
  passkeyRp,
  readPasskeyChallenge,
} from '@/lib/passkeys';

export const dynamic = 'force-dynamic';

const schema = z.object({
  response: z.any(),
  email: z.string().trim().email().max(200).optional(),
  device: z.any().optional(),
});

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const ip = clientIp(req);
    const ua = userAgent(req);
    await assertIpAllowed(ip);
    await rateLimit(`passkey-login:${ip}`, 20, 600);

    const body = schema.parse(await readJson(req));
    const response = body.response;
    if (!response || typeof response !== 'object' || typeof response.id !== 'string') {
      throw new HttpError(400, 'Passkey response is missing. Try again.', 'bad_passkey_response');
    }

    const challenge = await readPasskeyChallenge<{ challenge: string }>();
    if (!challenge) {
      throw new HttpError(400, 'Passkey request expired. Try again.', 'challenge_expired');
    }

    const passkey = await findPasskeyByCredential(response.id);
    if (!passkey) {
      await clearPasskeyChallenge();
      throw new HttpError(401, 'That passkey is not registered on this site. Sign in with your password and add it in Security Center.', 'passkey_not_found');
    }

    const rp = passkeyRp(req);
    let verification: Awaited<ReturnType<typeof verifyAuthenticationResponse>>;
    try {
      verification = await verifyAuthenticationResponse({
        response,
        expectedChallenge: challenge.challenge,
        expectedOrigin: rp.origin,
        expectedRPID: rp.rpID,
        credential: {
          id: passkey.credential_id,
          publicKey: new Uint8Array(Buffer.from(passkey.public_key, 'base64url')),
          counter: Number(passkey.counter ?? 0),
          transports: normalizeTransports(passkey.transports) as any,
        },
        requireUserVerification: true,
      });
    } catch (error) {
      console.warn('[passkeys] verify failed', error);
      await clearPasskeyChallenge();
      throw new HttpError(401, 'Passkey verification failed. Try again or use your password.', 'passkey_failed');
    }
    await clearPasskeyChallenge();
    if (!verification.verified) {
      throw new HttpError(401, 'Passkey verification failed. Try again or use your password.', 'passkey_failed');
    }

    const restrictionExpired =
      passkey.account_status !== 'active' &&
      passkey.status_until &&
      new Date(passkey.status_until).getTime() <= Date.now();
    if ((passkey.account_status === 'banned' || passkey.account_status === 'suspended' || passkey.account_status === 'frozen') && !restrictionExpired) {
      const bodyForStatus = accountStatusBody(passkey.account_status, passkey.status_reason ?? null);
      throw new HttpError(
        403,
        passkey.account_status === 'frozen'
          ? 'This account is frozen while we review it. Contact support if you believe this is a mistake.'
          : `This account is ${passkey.account_status}. Contact support if you believe this is a mistake.`,
        accountStatusCode(passkey.account_status),
        {
          blocked: true,
          accountStatus: passkey.account_status,
          status: passkey.account_status,
          reason: passkey.status_reason ?? null,
          statusUntil: passkey.status_until ? new Date(passkey.status_until).toISOString() : null,
          statusUrl: bodyForStatus.statusUrl,
          appealUrl: bodyForStatus.appealUrl,
          state: statusViewFor(passkey.account_status).state,
        },
      );
    }

    await query(
      `update passkeys set counter = $2, last_used_at = now() where id = $1`,
      [passkey.id, Number(verification.authenticationInfo.newCounter ?? 0)],
    );
    if (restrictionExpired) {
      await query(
        `update accounts set status = 'active', status_reason = null, status_until = null, updated_at = now() where id = $1`,
        [passkey.account_id],
      ).catch(() => undefined);
    }

    const device = (body.device && typeof body.device === 'object' ? body.device : null) as DeviceInput | null;
    const session = await createSession(passkey.account_id, {
      ip,
      userAgent: ua,
      device,
    });
    await recordDevice(passkey.account_id, device, {
      ip,
      userAgent: ua,
      sessionId: session.sessionId,
    }).catch(() => undefined);
    await setSessionCookie(session.token, session.expiresAt);
    await query(`update accounts set last_login_at = now(), updated_at = now() where id = $1`, [passkey.account_id]).catch(() => undefined);
    await logAudit(passkey.account_id, 'login', {
      ip,
      userAgent: ua,
      method: 'passkey',
      passkeyId: passkey.id,
    });
    const snapshot = await getWalletSnapshot(passkey.account_id);
    return ok({ snapshot, passkey: true });
  });
}
