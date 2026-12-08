'use client';

import { CheckCircle2, FlaskConical, Loader2, RefreshCw, ShieldAlert } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { LiveTime } from '@/components/ui/live-time';

type PayoutAuthStatus = {
  demo: boolean;
  configured: boolean;
  ok: boolean;
  error: string | null;
  code?: string | null;
  checkedAt: string;
  env?: {
    emailFingerprint: string | null;
    emailDomain: string | null;
    passwordFingerprint: string | null;
    passwordLength: number | null;
    apiKeyFingerprint: string | null;
    presetJwt: boolean;
  };
  state?: {
    lastStatus: number | null;
    lastMessage: string | null;
    checkedAt: string | null;
    throttleSeconds: number;
    region: string | null;
    egressIp: string | null;
  };
};

/**
 * Owner-console readout of the NOWPayments payout auth preflight. It answers
 * the only question that matters after an env change: can the server mint a
 * payout JWT right now? "Retry" bypasses the one-minute cache.
 */
export function PayoutAuthBanner() {
  const [status, setStatus] = useState<PayoutAuthStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async (force: boolean) => {
    if (force) setBusy(true);
    else setLoading(true);
    setNote(null);
    try {
      const response = await fetch('/api/admin/payout-auth', {
        method: force ? 'POST' : 'GET',
        cache: 'no-store',
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        setNote(json?.error ?? 'Could not read the payout auth status.');
        return;
      }
      setStatus(json as PayoutAuthStatus);
    } catch {
      setNote('Network error while checking payout auth.');
    } finally {
      setLoading(false);
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  if (loading) {
    return (
      <div className="card flex items-center gap-2 px-4 py-3 text-xs text-slate-500">
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking NOWPayments payout auth…
      </div>
    );
  }

  if (!status) {
    return note ? (
      <div role="alert" className="rounded-xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
        {note}
      </div>
    ) : null;
  }

  if (status.demo) {
    return (
      <div className="flex items-start gap-2 rounded-xl border border-gold/25 bg-gold/[0.07] px-4 py-3 text-xs leading-relaxed text-gold">
        <FlaskConical className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          <strong className="font-semibold">Demo payouts are active.</strong> CASHOUT_DEMO_MODE is on or the NOWPayments
          keys are missing, so no real crypto leaves the wallet and payouts are simulated.
        </span>
      </div>
    );
  }

  if (status.ok) {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-mint-400/25 bg-mint-400/[0.07] px-4 py-3 text-xs text-mint-300">
        <span className="flex items-center gap-2 font-semibold">
          <CheckCircle2 className="h-4 w-4" /> Payout auth live
        </span>
        <span className="text-mint-300/70">JWT minted from the NOWPayments login · checked <LiveTime iso={status.checkedAt} /></span>
        <button type="button" onClick={() => void load(true)} disabled={busy} className="btn-ghost btn-sm ml-auto">
          {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />} Retry
        </button>
      </div>
    );
  }

  return (
    <div role="alert" className="rounded-xl border border-coral/30 bg-coral/10 px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="flex items-center gap-2 text-sm font-semibold text-coral">
          <ShieldAlert className="h-4 w-4" /> Payout auth failing — cashouts are paused
        </span>
        <span className="text-[10px] text-coral/60">checked <LiveTime iso={status.checkedAt} /></span>
        <button
          type="button"
          onClick={() => void load(true)}
          disabled={busy}
          className="btn-ghost btn-sm ml-auto text-coral"
        >
          {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />} Retry auth check
        </button>
      </div>
      {status.error && <p className="mt-2 break-words text-xs leading-relaxed text-coral/90">{status.error}</p>}
      {status.state && (
        <p className="mt-1 break-words text-[10px] leading-relaxed text-coral/70">
          provider answer:{' '}
          {status.state.lastStatus
            ? `HTTP ${status.state.lastStatus}${status.state.lastMessage ? ` — ${status.state.lastMessage}` : ''}`
            : 'none recorded'}
          {status.state.throttleSeconds > 0 ? ` · ${status.state.throttleSeconds}s of throttle left` : ''}
          {status.state.egressIp ? ` · server egress ${status.state.egressIp}` : ''}
          {status.state.region ? ` · region ${status.state.region}` : ''}
        </p>
      )}
      {status.env && (
        <p className="mt-2 break-all text-[10px] leading-relaxed text-coral/60">
          env here: email @{status.env.emailDomain ?? 'missing'} #{status.env.emailFingerprint ?? 'missing'} · password{' '}
          {status.env.passwordLength ?? 0} chars #{status.env.passwordFingerprint ?? 'missing'} · api key #
          {status.env.apiKeyFingerprint ?? 'missing'}
          {status.env.presetJwt ? ' · payout JWT preset' : ''}
          {' '}— compare with `npm run payout:check` locally; a different fingerprint is a different secret.
        </p>
      )}
      <ul className="mt-2 space-y-1 text-[11px] leading-relaxed text-coral/70">
        {!status.configured && <li>• Set NOWPAYMENTS_EMAIL + NOWPAYMENTS_PASSWORD (the dashboard login, not the API key).</li>}
        <li>• NOWPAYMENTS_PAYOUT_TOKEN must be a 3-part JWT or empty — an API key pasted there is ignored.</li>
        <li>• Credentials are case-sensitive; reset the password in the NOWPayments dashboard if unsure.</li>
        <li>• Restart `npm run dev`, or redeploy on Vercel, after editing env values.</li>
        <li>• Run `npm run payout:check -- --force` for the full report.</li>
      </ul>
    </div>
  );
}
