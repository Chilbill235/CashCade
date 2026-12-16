'use client';

import { ShieldCheck } from 'lucide-react';

type Props = {
  loading?: boolean;
  authenticatorEnabled: boolean;
  telegramVerified: boolean;
  deviceApprovalEnabled: boolean;
  onJump: (id: string) => void;
};

export function SecurityHeroBanner({
  loading = false,
  authenticatorEnabled,
  telegramVerified,
  deviceApprovalEnabled,
  onJump,
}: Props) {
  const active = [authenticatorEnabled, telegramVerified, deviceApprovalEnabled].filter(Boolean).length;
  const level = loading
    ? { label: 'Checking protection', dot: 'bg-slate-500', tone: 'border-white/[0.08] bg-white/[0.03] text-slate-400' }
    : active >= 3
      ? { label: 'Maximum Protection', dot: 'bg-emerald-400', tone: 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300' }
      : active === 2
        ? { label: 'Strong Protection', dot: 'bg-teal-400', tone: 'border-teal-500/35 bg-teal-500/12 text-teal-300' }
        : active === 1
          ? { label: 'Basic Protection', dot: 'bg-amber-400', tone: 'border-amber-500/35 bg-amber-500/12 text-amber-300' }
          : { label: 'Action Recommended', dot: 'bg-rose-400', tone: 'border-rose-500/35 bg-rose-500/12 text-rose-300' };

  const jumps: Array<[string, string]> = [
    ['security-two-step', 'Two-Step'],
    ['security-telegram', 'Telegram'],
    ['security-password', 'Password'],
    ['active-sessions', 'Sessions'],
    ['security-history', 'Audit Log'],
  ];

  return (
    <div className="rounded-2xl border border-white/[0.08] bg-gradient-to-r from-[#0B1714] via-[#0E121A] to-[#0B0E14] p-5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] sm:p-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/12 text-emerald-300">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-400">Protection</p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">Security center</h1>
            <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-slate-400 sm:text-[13px]">
              Two-step sign-in, authenticator 2FA, verified Telegram, active sessions, and your audit trail.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-col gap-3 lg:items-end">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold ${level.tone}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${level.dot}`} />
              {level.label}
            </span>
            <span className="num rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-[11px] font-semibold tabular-nums text-slate-300">
              {loading ? '—/3 Active' : `${active}/3 Active`}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {jumps.map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => onJump(id)}
                className="inline-flex min-h-[36px] shrink-0 items-center whitespace-nowrap rounded-full border border-white/[0.08] bg-white/[0.025] px-3 text-[10.5px] font-semibold text-slate-400 transition hover:border-emerald-500/35 hover:text-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
