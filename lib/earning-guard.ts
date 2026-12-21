import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getSessionAccount, type Account } from './auth';
import { HttpError, normalizeIp } from './api';
import { assertIpAllowed } from './moderation';
import { assertDeviceAllowed, assertNetworkAllowed } from './device';
import { one } from './db';

function requestIp(headers: Headers): string {
  return (
    normalizeIp(headers.get('x-real-ip')) ??
    normalizeIp(headers.get('x-forwarded-for')) ??
    normalizeIp(headers.get('cf-connecting-ip')) ??
    '127.0.0.1'
  );
}

/**
 * Server gate for every earning surface. Banned, frozen, IP-banned, device-banned
 * and VPN/proxy sessions are redirected before any offer markup is sent.
 */
export async function requireEarningPage(nextPath: string): Promise<Account> {
  const account = await getSessionAccount();
  if (!account) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  if (account.status !== 'active') {
    const state =
      account.status === 'banned'
        ? 'banned'
        : account.status === 'frozen'
          ? 'frozen'
          : account.status === 'suspended'
            ? 'suspended'
            : account.status === 'timeout'
              ? 'timeout'
              : 'blocked';
    redirect(`/suspended?state=${state}`);
  }

  const requestHeaders = await headers();
  const ip = requestIp(requestHeaders);

  try {
    await assertIpAllowed(ip);
    const session = await one<{ device_id: string | null; fingerprint: string | null }>(
      `select device_id, fingerprint from sessions
        where account_id = $1 and revoked_at is null
        order by created_at desc limit 1`,
      [account.id],
    );
    if (session?.device_id) {
      await assertDeviceAllowed({ id: session.device_id, fingerprint: session.fingerprint ?? undefined });
    }
    await assertNetworkAllowed(ip);
  } catch (error) {
    if (error instanceof HttpError) {
      redirect(`/suspended?state=blocked&reason=${encodeURIComponent(error.code ?? 'blocked')}`);
    }
    throw error;
  }

  return account;
}
