'use client';

import { TwoFactorGate } from './two-factor-gate';

/**
 * The Google callback leaves a short-lived signed challenge cookie. This screen
 * verifies the authenticator or backup code and only then creates the session.
 */
export function GoogleTwoFactorGate({ email }: { email: string }) {
  async function verify(code: string) {
    const response = await fetch('/api/auth/google/2fa', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (data?.code === 'account_banned' || data?.code === 'account_frozen') {
        const params = new URLSearchParams({ state: data.code === 'account_banned' ? 'banned' : 'frozen' });
        if (typeof data?.reason === 'string' && data.reason) params.set('reason', data.reason);
        if (typeof data?.statusUntil === 'string' && data.statusUntil) params.set('until', data.statusUntil);
        window.location.assign(`/suspended?${params.toString()}`);
      }
      throw new Error(data?.error ?? 'That code was not accepted. Try again.');
    }
    const next =
      typeof data?.next === 'string' && data.next.startsWith('/') && !data.next.startsWith('//')
        ? data.next
        : '/dashboard';
    window.location.replace(next);
  }

  async function sendEmailCode() {
    const response = await fetch('/api/auth/two-factor/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data?.error ?? 'Could not send the email code. Try again.');
    }
    return {
      maskedEmail: typeof data?.maskedEmail === 'string' ? data.maskedEmail : undefined,
      expiresInMinutes: typeof data?.expiresInMinutes === 'number' ? data.expiresInMinutes : undefined,
    };
  }

  async function cancel() {
    await fetch('/api/auth/google/2fa', { method: 'DELETE' }).catch(() => undefined);
    window.location.replace('/login');
  }

  return (
    <TwoFactorGate
      email={email}
      methodLabel="Google"
      onVerify={verify}
      onSendEmailCode={sendEmailCode}
      onBack={cancel}
      backLabel="Use another account"
    />
  );
}
