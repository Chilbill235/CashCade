'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, Loader2, Lock, Trash2 } from '@/components/icons';
import { useLive } from '@/components/live-provider';
import { formatDateTime } from '@/lib/format';

type Passkey = {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
  deviceType: string | null;
  backedUp: boolean;
};

export function PasskeyManager() {
  const { toast } = useLive();
  const [passkeys, setPasskeys] = useState<Passkey[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [supported, setSupported] = useState(true);

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/security/passkeys', { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (response.ok && Array.isArray(data.passkeys)) setPasskeys(data.passkeys as Passkey[]);
    } catch {
      /* keep existing list */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setSupported(typeof window !== 'undefined' && 'PublicKeyCredential' in window);
    void load();
  }, [load]);

  async function addPasskey() {
    if (busy) return;
    setBusy('add');
    try {
      const optionsResponse = await fetch('/api/security/passkeys/options', { method: 'POST' });
      const optionsData = await optionsResponse.json().catch(() => ({}));
      if (!optionsResponse.ok) {
        toast(optionsData?.error ?? 'Could not start passkey setup.', 'error');
        return;
      }
      const { startRegistration } = await import('@simplewebauthn/browser');
      let attestation: Awaited<ReturnType<typeof startRegistration>>;
      try {
        attestation = await startRegistration({ optionsJSON: optionsData.options });
      } catch (error) {
        const name = error instanceof Error ? error.name : '';
        toast(
          name === 'NotAllowedError'
            ? 'Passkey setup was cancelled or timed out.'
            : 'This device could not create a passkey. Try another device or Windows Hello.',
          'error',
        );
        return;
      }
      const verifyResponse = await fetch('/api/security/passkeys/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ response: attestation }),
      });
      const verifyData = await verifyResponse.json().catch(() => ({}));
      if (!verifyResponse.ok) {
        toast(verifyData?.error ?? 'Could not save that passkey.', 'error');
        return;
      }
      if (Array.isArray(verifyData.passkeys)) setPasskeys(verifyData.passkeys as Passkey[]);
      toast('Passkey added. You can now verify with Windows Hello or your passkey.', 'success');
    } catch {
      toast('Network error while adding the passkey.', 'error');
    } finally {
      setBusy(null);
    }
  }

  async function removePasskey(id: string) {
    if (busy) return;
    if (!window.confirm('Remove this passkey? You will need your password and 2FA next time.')) return;
    setBusy(id);
    try {
      const response = await fetch(`/api/security/passkeys?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(data?.error ?? 'Could not remove the passkey.', 'error');
        return;
      }
      if (Array.isArray(data.passkeys)) setPasskeys(data.passkeys as Passkey[]);
      toast('Passkey removed.', 'info');
    } catch {
      toast('Network error while removing the passkey.', 'error');
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="rounded-2xl border border-white/[0.07] bg-[#0E1117]/80 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-mint-400/25 bg-mint-400/10 text-mint-300">
            <Lock className="h-4 w-4" />
          </span>
          <div>
            <p className="text-sm font-semibold text-white">Passkeys</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
              Verify with Windows Hello, Touch ID or a security key. Works on the website and the Windows app — no password needed.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void addPasskey()}
          disabled={!supported || Boolean(busy)}
          className="btn-primary btn-sm min-h-[42px] justify-center px-4 text-xs"
        >
          {busy === 'add' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Lock className="h-3.5 w-3.5" />}
          {busy === 'add' ? 'Waiting for Windows Hello…' : 'Add passkey'}
        </button>
      </div>

      {!supported && (
        <p className="mt-3 rounded-xl border border-amber-500/20 bg-amber-500/[0.06] px-3 py-2 text-[11px] text-amber-200">
          This browser does not support passkeys. Use a recent Chrome, Edge, Safari or the Cashcade Windows app.
        </p>
      )}

      <div className="mt-3 space-y-1.5">
        {loading && <p className="py-2 text-[11px] text-slate-500">Loading passkeys…</p>}
        {!loading && passkeys.length === 0 && (
          <p className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 text-[11px] text-slate-500">
            No passkeys yet. Add one to sign in faster next time.
          </p>
        )}
        {passkeys.map((passkey) => (
          <div
            key={passkey.id}
            className="flex flex-wrap items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5"
          >
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-mint-400/10 text-mint-300">
              <Check className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11.5px] font-semibold text-slate-100">{passkey.name}</p>
              <p className="text-[10px] text-slate-500">
                Added {formatDateTime(passkey.createdAt)}
                {passkey.lastUsedAt ? ` · Last used ${formatDateTime(passkey.lastUsedAt)}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void removePasskey(passkey.id)}
              disabled={Boolean(busy)}
              aria-label={`Remove ${passkey.name}`}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/[0.08] text-slate-400 transition hover:border-rose-500/35 hover:text-rose-300 disabled:opacity-50"
            >
              {busy === passkey.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
