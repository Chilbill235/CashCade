'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  LifeBuoy,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  ShieldAlert,
  Snowflake,
} from 'lucide-react';
import { SuspendedActions } from '@/components/auth/suspended-actions';
import { LiveTime } from '@/components/ui/live-time';
import { playChime } from '@/lib/sound';

type AccountView = {
  username: string;
  email: string;
  status: string;
  statusReason: string | null;
};

const BLOCK_REASONS: Record<string, string> = {
  vpn_blocked: 'VPN, proxy or hosting network detected. Disconnect the VPN and this page unlocks on its own.',
  device_banned: 'This device or browser is blocked for offer-policy violations.',
  ip_banned: 'This network is blocked by our fraud-prevention policy.',
};

export function SuspendedView({
  account,
  state,
  reason,
}: {
  account: AccountView;
  state: string | null;
  reason: string | null;
}) {
  const router = useRouter();
  const blocked = state === 'blocked';
  const [status, setStatus] = useState(account.status);
  const [statusReason, setStatusReason] = useState(account.statusReason);
  const [blockCode, setBlockCode] = useState(blocked ? reason ?? 'ip_banned' : '');
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [restored, setRestored] = useState<{ label: string; detail: string } | null>(null);
  const [checking, setChecking] = useState(false);
  const statusRef = useRef(account.status);
  const restoredRef = useRef(false);

  statusRef.current = status;

  const leave = useCallback(() => {
    // `replace` already fetches the dynamic dashboard layout. Calling
    // `refresh()` in the same tick aborts that transition, which left people
    // stuck on the restore card.
    router.replace('/dashboard');
  }, [router]);

  const markRestored = useCallback(
    (kind: 'account' | 'device') => {
      if (restoredRef.current) return;
      restoredRef.current = true;
      const previous = statusRef.current;
      const label =
        kind === 'device'
          ? blockCode === 'vpn_blocked'
            ? "You're unblocked"
            : "You're unblocked"
          : previous === 'banned'
            ? "You're unbanned"
            : "You're unfrozen";
      const detail =
        kind === 'device'
          ? blockCode === 'vpn_blocked'
            ? 'The network check passed — no VPN or proxy detected. Restoring your dashboard…'
            : blockCode === 'device_banned'
              ? 'This device is allowed again. Restoring your dashboard…'
              : 'This network is allowed again. Restoring your dashboard…'
          : 'Your account is active again — offers and cashouts are available. Restoring your dashboard…';
      playChime('restored');
      setRestored({ label, detail });
      setStatus('active');
      window.setTimeout(leave, 1_600);
    },
    [blockCode, leave],
  );

  // Live stream: an admin freeze/unfreeze/ban arrives here instantly.
  useEffect(() => {
    let stopped = false;
    const source = new EventSource('/api/events');

    source.onmessage = (event) => {
      if (stopped || restoredRef.current) return;
      try {
        const frame = JSON.parse(event.data) as {
          type?: string;
          payload?: { status?: string; reason?: string | null };
        };
        if (frame.type !== 'account_status') return;
        const next = String(frame.payload?.status ?? '');
        if (!next) return;
        setCheckedAt(new Date().toISOString());
        if (next === 'active' && !blocked) {
          markRestored('account');
          return;
        }
        setStatus(next);
        setStatusReason(typeof frame.payload?.reason === 'string' ? frame.payload.reason : null);
      } catch {
        /* malformed frame */
      }
    };

    return () => {
      stopped = true;
      source.close();
    };
  }, [blocked, markRestored]);

  // Poll fallback for a dropped stream, and the only live path for device and
  // VPN blocks.
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;

    async function tick() {
      if (stopped || restoredRef.current) return;
      const session = await fetch('/api/auth/session', { cache: 'no-store' }).catch(() => null);
      if (stopped || restoredRef.current) return;
      if (session?.ok) {
        const data = await session.json().catch(() => null);
        if (data?.authenticated) {
          setCheckedAt(new Date().toISOString());
          const next = String(data.account?.status ?? '');
          if (next && next !== 'active') {
            setStatus(next);
            setStatusReason(data.account?.statusReason ?? null);
          }
          if (next === 'active' && !blocked) {
            markRestored('account');
            return;
          }
        }
      }

      if (blocked) {
        setChecking(true);
        // Re-runs the same gate the earning routes use (IP ban, device ban,
        // VPN/proxy). A 200 means access is allowed again.
        const response = await fetch('/api/device', { cache: 'no-store' }).catch(() => null);
        setChecking(false);
        if (stopped || restoredRef.current) return;
        if (response?.ok) {
          markRestored('device');
          return;
        }
        const body = await response?.json().catch(() => null);
        if (body?.code && typeof body.code === 'string') setBlockCode(body.code);
      }

      if (!stopped) timer = setTimeout(tick, blocked ? 5_000 : 6_000);
    }

    void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [blockCode, blocked, markRestored]);

  const banned = status === 'banned';
  const active = status === 'active';
  const reasonText = blocked
    ? BLOCK_REASONS[blockCode] ?? BLOCK_REASONS.ip_banned
    : statusReason;

  if (restored) {
    return (
      <div className="shell flex min-h-dvh max-w-lg flex-col justify-center py-16">
        <div
          className="card animate-pop-in border border-mint-400/30 p-7 text-center"
          role="status"
          aria-live="assertive"
        >
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-mint-400/15 text-mint-300">
            <CheckCircle2 className="h-7 w-7" />
          </span>
          <h1 className="h-display mt-4 text-2xl font-semibold text-white">{restored.label}</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">{restored.detail}</p>
          <div className="mt-5 flex items-center justify-center gap-2 text-[11px] text-mint-300">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Redirecting now
          </div>
          <Link href="/dashboard" className="btn-primary mt-4 w-full justify-center py-2.5">
            Open dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="shell flex min-h-dvh max-w-lg flex-col justify-center py-16">
      <div className={`card overflow-hidden border ${banned ? 'border-coral/25' : 'border-sky-400/20'}`}>
        <div
          className={`flex items-center gap-3 border-b px-6 py-5 ${
            banned ? 'border-coral/15 bg-coral/[0.06]' : 'border-sky-400/10 bg-sky-400/[0.05]'
          }`}
        >
          <span
            className={`grid h-11 w-11 place-items-center rounded-2xl ${
              banned ? 'bg-coral/15 text-coral' : 'bg-sky-400/15 text-sky-300'
            }`}
          >
            {banned ? <ShieldAlert className="h-5 w-5" /> : <Snowflake className="h-5 w-5" />}
          </span>
          <div>
            <p
              className={`text-[10px] font-semibold uppercase tracking-[0.18em] ${
                banned ? 'text-coral' : 'text-sky-300'
              }`}
            >
              {active ? 'Restored' : blocked ? 'Access restricted' : banned ? 'Account banned' : 'Account frozen'}
            </p>
            <h1 className="h-display text-xl font-semibold">
              {active
                ? 'Your account is active'
                : blocked
                  ? 'Earning access is blocked'
                  : banned
                    ? 'Your account is banned'
                    : 'Your account is frozen'}
            </h1>
          </div>
        </div>

        <div className="space-y-4 px-6 py-6">
          <p className="text-sm leading-relaxed text-slate-300">
            {blocked
              ? `Signed in as ${account.username} (${account.email}). Offers and cashouts are blocked until the network or device issue is resolved.`
              : banned
                ? `Signed in as ${account.username} (${account.email}). This account can no longer complete offers or request payouts.`
                : active
                  ? `Signed in as ${account.username} (${account.email}). Access is restored.`
                  : `Signed in as ${account.username} (${account.email}). Earning and cashouts are paused while we review your account, but you can still browse your dashboard.`}
          </p>

          <div className="rounded-xl border border-white/[0.07] bg-ink-950/60 px-4 py-3">
            <p className="label">Reason on record</p>
            <p className="mt-1 text-sm text-white">
              {reasonText ||
                (blocked ? BLOCK_REASONS.ip_banned : banned ? 'Offer policy violation.' : 'Manual review in progress.')}
            </p>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-2.5">
            <span className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <RefreshCw className={`h-3 w-3 ${checking ? 'animate-spin' : ''}`} />
              {checkedAt ? (
                <>
                  Checked <LiveTime iso={checkedAt} /> · live
                </>
              ) : (
                'Checking your status…'
              )}
            </span>
            <span className={`h-1.5 w-1.5 rounded-full ${checkedAt ? 'bg-mint-400' : 'bg-slate-600'}`} />
          </div>

          <div className="rounded-xl border border-mint-400/20 bg-mint-400/[0.05] px-4 py-3">
            <p className="text-xs font-semibold text-mint-200">Think this is a mistake?</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Send us your username and the date this happened. Bans are reviewed by a human — one account, one appeal.
            </p>
            <a
              href="mailto:team@cashcade.gg?subject=Account%20appeal"
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-mint-300 hover:text-mint-200"
            >
              <LifeBuoy className="h-3.5 w-3.5" /> Appeal at team@cashcade.gg
            </a>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            {!banned && (
              <Link href="/dashboard" className="btn-ghost flex-1 justify-center py-2.5">
                <ArrowLeft className="h-4 w-4" /> Dashboard
              </Link>
            )}
            <div className="flex-1">
              <SuspendedActions />
            </div>
          </div>
        </div>
      </div>
      <p className="mt-2 text-center text-[11px] text-slate-600">
        Cashcade Trust &amp; Safety · case notes are kept for 12 months
      </p>
    </div>
  );
}

export function SuspendedSignedOut() {
  return (
    <div className="shell flex min-h-dvh max-w-lg flex-col justify-center py-16">
      <div className="card p-7 text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-white/[0.04] text-slate-400">
          <Lock className="h-5 w-5" />
        </span>
        <h1 className="h-display mt-4 text-2xl font-semibold">This account is unavailable</h1>
        <p className="mt-2 text-sm text-slate-400">
          Sign in to see your account status, or contact support if you think this is a mistake.
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <Link href="/login" className="btn-primary justify-center py-2.5">
            Back to sign in
          </Link>
          <a href="mailto:team@cashcade.gg" className="btn-ghost justify-center py-2.5">
            <Mail className="h-4 w-4" /> Contact support
          </a>
        </div>
      </div>
    </div>
  );
}
