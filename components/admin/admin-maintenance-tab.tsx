'use client';

import { useEffect, useState } from 'react';
import { Check, Globe, Loader2, ShieldHalf, Wallet, Wrench } from '@/components/icons';
import type { AdminSummary } from '@/lib/admin';
import { MaintenancePanel } from './maintenance-panel';

export function AdminMaintenanceTab({
  data,
  refreshSummary,
}: {
  data: AdminSummary;
  refreshSummary: (silent?: boolean) => Promise<void>;
}) {
  const [adsEnabled, setAdsEnabled] = useState(data.stats.adsEnabled);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setAdsEnabled(data.stats.adsEnabled);
  }, [data.stats.adsEnabled]);

  async function toggleAds() {
    const next = !adsEnabled;
    if (!window.confirm(next ? 'Resume sponsored breaks site-wide?' : 'Pause sponsored breaks site-wide?')) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch('/api/admin/ads', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ enabled: next }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(json?.error ?? 'Could not change the sponsored-break switch.');
        return;
      }
      setAdsEnabled(next);
      setNotice(next ? 'Sponsored breaks resumed site-wide.' : 'Sponsored breaks paused site-wide.');
      await refreshSummary(true);
    } catch {
      setError('Network error — the switch was not changed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/[0.07] bg-[#0E1117] px-3.5 py-3">
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl border ${data.maintenance.enabled ? 'border-amber-500/30 bg-amber-500/10 text-amber-300' : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'}`}>
          <Wrench className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-500">Platform guardrails</p>
          <p className="text-sm font-semibold text-white">
            {data.maintenance.enabled ? 'Maintenance mode active' : 'Platform operational (live)'}
          </p>
        </div>
        <span className={`pill ${data.maintenance.enabled ? 'border-amber-500/30 bg-amber-500/10 text-amber-300' : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'}`}>
          <span className="h-1.5 w-1.5 rounded-full bg-current" />
          {data.maintenance.enabled ? 'MAINTENANCE ON' : 'LIVE'}
        </span>
        <span className="pill border-emerald-500/25 bg-emerald-500/[0.08] text-emerald-300">
          <ShieldHalf className="h-3 w-3" /> Owner &amp; staff bypass
        </span>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-2.5 text-[11px] text-rose-300">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2.5 text-[11px] text-emerald-200">
          <Check className="h-3.5 w-3.5 shrink-0" /> {notice}
        </p>
      )}

      <MaintenancePanel />

      <section className="rounded-2xl border border-white/[0.07] bg-[#0E1117] p-3.5 sm:p-4">
        <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-500">Subsystem circuit breakers</p>
        <div className="mt-3 grid gap-2.5 lg:grid-cols-2">
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${adsEnabled ? 'bg-emerald-500/10 text-emerald-300' : 'bg-amber-500/10 text-amber-300'}`}>
              <Globe className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-white">Sponsored breaks</p>
              <p className="mt-0.5 text-[10.5px] leading-relaxed text-slate-500">
                Master switch for rewarded ad breaks on every dashboard. Updated {data.stats.adBreaks7d} breaks in the last 7 days.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={adsEnabled}
              aria-label={adsEnabled ? 'Pause sponsored breaks' : 'Resume sponsored breaks'}
              onClick={() => void toggleAds()}
              disabled={busy}
              className={`relative inline-flex h-9 w-16 shrink-0 items-center rounded-full border transition disabled:opacity-50 ${
                adsEnabled ? 'border-emerald-500/40 bg-emerald-500/20' : 'border-white/10 bg-white/[0.06]'
              }`}
            >
              <span
                className={`grid h-6 w-6 place-items-center rounded-full transition-transform duration-200 ${
                  adsEnabled ? 'translate-x-8 bg-emerald-400 text-black' : 'translate-x-1.5 bg-slate-400 text-black'
                }`}
              >
                {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : adsEnabled ? <Check className="h-3 w-3" /> : null}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sky-400/10 text-sky-300">
              <Wallet className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-white">Payout engine</p>
              <p className="mt-0.5 text-[10.5px] leading-relaxed text-slate-500">
                {data.providers.demoPayouts
                  ? 'Demo payout engine is on in this environment. No blockchain transfer is sent while demo mode is active.'
                  : data.providers.payoutsConfigured
                    ? `Live NOWPayments engine connected · ${data.stats.pendingWithdrawals} payout${data.stats.pendingWithdrawals === 1 ? '' : 's'} pending.`
                    : 'NOWPayments is not configured on this server. Withdrawals cannot be sent until keys are set.'}
              </p>
            </div>
            <span className={`pill ${data.providers.demoPayouts ? 'border-amber-500/30 bg-amber-500/10 text-amber-300' : data.providers.payoutsConfigured ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-rose-500/30 bg-rose-500/10 text-rose-300'}`}>
              {data.providers.demoPayouts ? 'DEMO' : data.providers.payoutsConfigured ? 'LIVE' : 'OFFLINE'}
            </span>
          </div>
        </div>
        <p className="mt-3 text-[10px] leading-relaxed text-slate-600">
          Maintenance mode, payout provider status and sponsored-break switches are logged to the audit trail. Owner accounts always bypass maintenance.
        </p>
      </section>
    </div>
  );
}
