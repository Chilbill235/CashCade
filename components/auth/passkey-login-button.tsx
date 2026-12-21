'use client';

import { useEffect, useState } from 'react';
import { Loader2, Lock } from '@/components/icons';
import { getClientDevice } from '@/lib/device-client';

export function PasskeyLoginButton({
  email,
  nextPath,
  onError,
}: {
  email: string;
  nextPath?: string;
  onError?: (message: string | null) => void;
}) {
  const [supported, setSupported] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSupported(
      typeof window !== 'undefined' &&
        'PublicKeyCredential' in window &&
        typeof navigator !== 'undefined' &&
        Boolean((navigator as Navigator & { credentials?: unknown }).credentials),
    );
  }, []);

  if (!supported) return null;

  async function verifyWithPasskey() {
    if (busy) return;
    setBusy(true);
    onError?.(null);
    try {
      const optionsResponse = await fetch('/api/auth/passkey/options', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: email.trim() || undefined }),
      });
      const optionsData = await optionsResponse.json().catch(() => ({}));
      if (!optionsResponse.ok) {
        onError?.(optionsData?.error ?? 'Could not start passkey sign-in.');
        return;
      }
      const { startAuthentication } = await import('@simplewebauthn/browser');
      let assertion: Awaited<ReturnType<typeof startAuthentication>>;
      try {
        assertion = await startAuthentication({ optionsJSON: optionsData.options });
      } catch (error) {
        const name = error instanceof Error ? error.name : '';
        onError?.(
          name === 'NotAllowedError'
            ? 'Passkey prompt was cancelled or timed out. Try again or use your password.'
            : 'This device could not complete the passkey check. Use your password or 2FA.',
        );
        return;
      }
      const verifyResponse = await fetch('/api/auth/passkey/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          response: assertion,
          email: email.trim() || undefined,
          device: getClientDevice(),
        }),
      });
      const verifyData = await verifyResponse.json().catch(() => ({}));
      if (!verifyResponse.ok) {
        if (verifyData?.code === 'account_banned' || verifyData?.code === 'account_frozen') {
          const state = verifyData?.state || (verifyData?.code === 'account_banned' ? 'banned' : 'frozen');
          window.location.assign(`/suspended?state=${encodeURIComponent(state)}`);
          return;
        }
        onError?.(verifyData?.error ?? 'Passkey sign-in failed. Try again or use your password.');
        return;
      }
      const target = nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/dashboard';
      // Full load so the installed app never keeps stale styles or chunks.
      try {
        document.documentElement.style.overflow = '';
        document.body.style.overflow = '';
        window.sessionStorage.removeItem('cashcade:chunk-reload');
      } catch {
        /* storage unavailable */
      }
      window.location.replace(target);
    } catch {
      onError?.('Network error while checking your passkey. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={() => void verifyWithPasskey()}
      disabled={busy}
      className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-mint-400/25 bg-mint-400/[0.07] px-4 text-[13px] font-semibold text-mint-100 transition hover:border-mint-400/45 hover:bg-mint-400/[0.12] disabled:opacity-60"
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
      {busy ? 'Waiting for Windows Hello / passkey…' : 'Verify with passkey'}
    </button>
  );
}
