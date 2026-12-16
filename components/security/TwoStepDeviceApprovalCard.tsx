'use client';

import { useState } from 'react';
import { Check, Fingerprint, Loader2, ShieldAlert, X } from 'lucide-react';
import { LiveTime } from '@/components/ui/live-time';
import { useLive } from '@/components/live-provider';

export type PendingApproval = {
  id: string;
  label: string;
  ip: string | null;
  createdAt: string;
  expiresAt: string;
  device?: { browser?: string | null; os?: string | null; timezone?: string | null } | null;
};

type Props = {
  loading?: boolean;
  enabled: boolean;
  busy: boolean;
  onToggle: (value: boolean) => void;
  sessionsCount: number | null;
  pushDevices: number | null;
  pushMasterEnabled: boolean;
  approvals: PendingApproval[];
  onResolved: (id: string) => void;
  onJumpHistory: () => void;
};

export function TwoStepDeviceApprovalCard({
  loading = false,
  enabled,
  busy,
  onToggle,
  sessionsCount,
  pushDevices,
  pushMasterEnabled,
  approvals,
  onResolved,
  onJumpHistory,
}: Props) {
  const { toast } = useLive();
  const [acting, setActing] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function decide(approval: PendingApproval, decision: 'approve' | 'deny') {
    setActing(`${approval.id}:${decision}`);
    setErrors((prev) => ({ ...prev, [approval.id]: '' }));
    try {
      const response = await fetch('/api/auth/approvals', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: approval.id, decision }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setErrors((prev) => ({ ...prev, [approval.id]: data?.error ?? 'This request can no longer be confirmed.' }));
        return;
      }
      toast(
        decision === 'approve' ? 'Sign-in approved. The device can finish signing in.' : 'Sign-in denied and blocked.',
        decision === 'approve' ? 'success' : 'info',
      );
      onResolved(approval.id);
    } catch {
      setErrors((prev) => ({ ...prev, [approval.id]: 'Network error. Please try again.' }));
    } finally {
      setActing(null);
    }
  }

  return (
    <div id="security-two-step" className="scroll-mt-24 rounded-2xl border border-white/[0.08] bg-[#0E1117] p-5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-300">
            <Fingerprint className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold tracking-tight text-white">Two-step sign-in</h2>
            <p className="mt-0.5 text-xs text-slate-400">Ask before a new device signs in</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2.5">
          <span
            className={`whitespace-nowrap rounded-full border px-2.5 py-1 text-[10px] font-bold ${
              loading
                ? 'border-white/[0.08] bg-white/[0.03] text-slate-400'
                : enabled
                  ? 'border-emerald-500/30 bg-emerald-500/12 text-emerald-300'
                  : 'border-white/[0.08] bg-white/[0.03] text-slate-400'
            }`}
          >
            {loading ? '…' : enabled ? 'ON · Active' : 'OFF'}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label="Ask before a new device signs in"
            disabled={busy || loading}
            onClick={() => onToggle(!enabled)}
            className={`relative inline-flex min-h-[32px] w-14 shrink-0 items-center rounded-full border p-1 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 disabled:opacity-60 ${
              enabled ? 'border-emerald-400/40 bg-emerald-500/85' : 'border-white/15 bg-[#151A24]'
            }`}
          >
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full bg-white shadow-sm transition-transform duration-200 ${
                enabled ? 'translate-x-[22px]' : 'translate-x-0'
              }`}
            >
              {busy && <Loader2 className="h-3 w-3 animate-spin text-emerald-700" />}
            </span>
          </button>
        </div>
      </div>

      <p className="mt-3 text-xs leading-relaxed text-slate-400 sm:text-[12.5px]">
        A sign-in from a new browser on your home network stays locked until you approve it on a device that is already
        signed in. Sign-ins from anywhere else get the usual new-device alert, so you never lock yourself out.
      </p>
      <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
        Approve or deny from the push notification, the notification center, or this page. Push is instant; an open
        dashboard on a signed-in device is enough too.
      </p>

      {enabled && (pushDevices === 0 || !pushMasterEnabled) && (
        <p className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/25 bg-amber-500/[0.07] px-3 py-2.5 text-[11px] leading-relaxed text-amber-300">
          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {!pushMasterEnabled
            ? 'Browser push is switched off. Approvals still work while another device has an open dashboard, but no prompt can arrive when every device is closed.'
            : 'No push device is registered yet. Enable browser push on a trusted device so approval prompts also arrive when the site is closed.'}
        </p>
      )}

      {approvals.length > 0 && (
        <div className="mt-4 space-y-3 rounded-xl border border-amber-500/35 bg-amber-500/[0.08] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-xs font-bold text-amber-200">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-400" />
              </span>
              New device waiting for approval
            </p>
            <span className="text-[10.5px] text-amber-200/70">
              {approvals.length} {approvals.length === 1 ? 'request' : 'requests'}
            </span>
          </div>

          {approvals.map((approval) => {
            const details = [
              approval.device?.browser ?? approval.label,
              approval.device?.os ?? null,
              approval.device?.timezone ? `Timezone ${approval.device.timezone}` : null,
              approval.ip ? `IP ${approval.ip}` : null,
            ].filter(Boolean);
            const error = errors[approval.id];
            return (
              <div key={approval.id} className="rounded-xl border border-white/[0.08] bg-[#0B0E14]/70 p-3.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-white">{approval.label}</p>
                    <p className="mt-1 break-words text-[10.5px] leading-relaxed text-slate-400">{details.join(' · ')}</p>
                  </div>
                  <p className="shrink-0 text-[10px] tabular-nums text-slate-500">
                    expires <LiveTime iso={approval.expiresAt} />
                  </p>
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => void decide(approval, 'approve')}
                    disabled={acting !== null}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 px-3 text-xs font-extrabold text-[#04130D] transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 active:scale-[0.98] disabled:opacity-60"
                  >
                    {acting === `${approval.id}:approve` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-4 w-4" />}
                    Approve Sign-In
                  </button>
                  <button
                    type="button"
                    onClick={() => void decide(approval, 'deny')}
                    disabled={acting !== null}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/[0.08] px-3 text-xs font-semibold text-rose-300 transition hover:border-rose-400/60 hover:bg-rose-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60 active:scale-[0.98] disabled:opacity-60"
                  >
                    {acting === `${approval.id}:deny` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <X className="h-4 w-4" />}
                    Deny &amp; Block
                  </button>
                </div>
                {error && <p className="mt-2 text-[11px] text-rose-300">{error}</p>}
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-2.5">
        {[
          { value: sessionsCount === null ? '—' : String(sessionsCount), label: 'signed-in devices', tone: 'text-white' },
          { value: pushDevices === null ? '—' : String(pushDevices), label: 'push devices', tone: 'text-white' },
          {
            value: String(approvals.length),
            label: 'waiting now',
            tone: approvals.length > 0 ? 'text-amber-300' : 'text-white',
          },
        ].map((cell) => (
          <div key={cell.label} className="min-w-0 rounded-xl border border-white/[0.06] bg-[#0B0E14] px-2 py-2.5 text-center sm:px-3 sm:text-left">
            <p className={`num text-base font-bold tabular-nums leading-none ${cell.tone}`}>{cell.value}</p>
            <p className="mt-1.5 text-[10px] leading-tight text-slate-500">{cell.label}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 border-t border-white/[0.06] pt-3">
        <button
          type="button"
          onClick={onJumpHistory}
          className="inline-flex min-h-[40px] items-center gap-1 text-xs font-semibold text-emerald-300/90 transition hover:text-emerald-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
        >
          Full security history ↓
        </button>
      </div>
    </div>
  );
}
