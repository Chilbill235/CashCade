'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Laptop,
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
import { formatDateTime } from '@/lib/format';
import { clientDeviceLabel, getClientDevice } from '@/lib/device-client';

type AccountView = {
  username: string;
  email: string;
  status: string;
  statusReason: string | null;
  /** End of a temporary ban/freeze, so the page can say when it lifts. */
  statusUntil?: string | null;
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
  const [deviceInfo, setDeviceInfo] = useState<{ id: string; label: string } | null>(null);
  const statusRef = useRef(account.status);
  const restoredRef = useRef(false);

  statusRef.current = status;

  // Client-only identity, read after mount so the server render stays stable.
  useEffect(() => {
    const device = getClientDevice();
    setDeviceInfo({ id: device.id, label: clientDeviceLabel() });
  }, []);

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

  /** One gate for both the poll and the manual "check access" button. */
  const checkAccess = useCallback(async () => {
    setChecking(true);
    // Same identity the dashboard sends, so the two gates can never disagree
    // about whether this browser is blocked.
    const device = getClientDevice();
    const query = new URLSearchParams({ device: device.id, fingerprint: device.fingerprint });
    const response = await fetch(`/api/device?${query.toString()}`, { cache: 'no-store' }).catch(() => null);
    setChecking(false);
    setCheckedAt(new Date().toISOString());
    if (restoredRef.current) return;
    if (response?.ok) {
      markRestored('device');
      return;
    }
    const body = await response?.json().catch(() => null);
    if (body?.code && typeof body.code === 'string') setBlockCode(body.code);
  }, [markRestored]);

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

      // Re-runs the same gate the earning routes use (IP ban, device ban,
      // VPN/proxy). A 200 means access is allowed again.
      if (blocked) await checkAccess();

      if (!stopped) timer = setTimeout(tick, blocked ? 5_000 : 6_000);
    }

    void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [blockCode, blocked, checkAccess, markRestored]);

  const banned = status === 'banned';
  const active = status === 'active';
  const blockedDevice = blocked && blockCode === 'device_banned';
  const reasonText = blocked
    ? BLOCK_REASONS[blockCode] ?? BLOCK_REASONS.ip_banned
    : statusReason;
  // The appeal carries the details a human needs to find the block, so the
  // user does not have to describe their device id from memory.
  const appealHref = blocked
    ? `mailto:team@cashcade.gg?subject=${encodeURIComponent(
        blockedDevice ? 'Device block appeal' : 'Access block appeal',
      )}&body=${encodeURIComponent(
        `Username: ${account.username}\nBlock: ${blockCode || 'unknown'}\nDevice: ${deviceInfo?.label ?? 'unknown'} (${deviceInfo?.id ?? 'no id'})\n\nWhat I was doing when this appeared:\n`,
      )}`
    : 'mailto:team@cashcade.gg?subject=Account%20appeal';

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
              {active
                ? 'Restored'
                : blocked
                  ? 'Access restricted'
                  : banned
                    ? 'Account banned'
                    : 'Account frozen'}
            </p>
            <h1 className="h-display text-xl font-semibold">
              {active
                ? 'Your account is active'
                : blockedDevice
                  ? 'This device is blocked'
                  : blocked
                    ? blockCode === 'vpn_blocked'
                      ? 'VPN or proxy detected'
                      : 'This network is blocked'
                    : banned
                      ? 'Your account is banned'
                      : 'Your account is frozen'}
            </h1>
          </div>
        </div>

        <div className="space-y-4 px-6 py-6">
          <p className="text-sm leading-relaxed text-slate-300">
            {blocked
              ? blockedDevice
                ? `Signed in as ${account.username} (${account.email}). Offers, cashouts and sign-in are disabled for this browser — signing out and back in will not lift it.`
                : `Signed in as ${account.username} (${account.email}). Offers and cashouts are blocked from this network until the issue is resolved.`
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

          {!blocked && account.statusUntil && new Date(account.statusUntil) > new Date() && (
            <div className="mt-2 rounded-xl border border-gold/25 bg-gold/[0.07] px-4 py-3 text-left">
              <p className="label text-gold/80">Temporary restriction</p>
              <p className="mt-1 text-sm text-white">
                Lifts automatically on {formatDateTime(account.statusUntil)}. No action needed from you.
              </p>
            </div>
          )}

          {blocked && (
            <dl className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.07] bg-white/[0.02] text-[11px]" aria-label="Block details">
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <dt className="flex items-center gap-1.5 text-slate-500">
                  <Laptop className="h-3 w-3" /> Device
                </dt>
                <dd className="text-right text-slate-200">{deviceInfo?.label ?? 'This browser'}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <dt className="text-slate-500">Device id</dt>
                <dd className="truncate text-right font-mono text-[10px] text-slate-400">
                  {deviceInfo ? `${deviceInfo.id.slice(0, 8)}…${deviceInfo.id.slice(-4)}` : '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <dt className="text-slate-500">Block type</dt>
                <dd className="text-right text-slate-200">
                  {blockedDevice
                    ? 'Device ban'
                    : blockCode === 'vpn_blocked'
                      ? 'VPN / proxy'
                      : 'Network ban'}
                </dd>
              </div>
            </dl>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-2.5">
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
            {blocked ? (
              <button
                type="button"
                onClick={() => void checkAccess()}
                disabled={checking}
                className="btn-ghost btn-sm justify-center"
              >
                <RefreshCw className={`h-3 w-3 ${checking ? 'animate-spin' : ''}`} />
                {checking ? 'Checking…' : 'Check access'}
              </button>
            ) : (
              <span className={`h-1.5 w-1.5 rounded-full ${checkedAt ? 'bg-mint-400' : 'bg-slate-600'}`} />
            )}
          </div>

          <div className="rounded-xl border border-mint-400/20 bg-mint-400/[0.05] px-4 py-3">
            <p className="text-xs font-semibold text-mint-200">Think this is a mistake?</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              {blocked
                ? 'The appeal opens with your device id and block type already filled in. Blocks are reviewed by a human.'
                : 'Send us your username and the date this happened. Bans are reviewed by a human — one account, one appeal.'}
            </p>
            <a
              href={appealHref}
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-mint-300 hover:text-mint-200"
            >
              <LifeBuoy className="h-3.5 w-3.5" />
              {blocked ? 'Appeal with these details' : 'Appeal at team@cashcade.gg'}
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

export function SuspendedSignedOut({
  state,
  reason,
}: {
  state?: string | null;
  reason?: string | null;
}) {
  const blocked = state === 'blocked';
  const deviceBlocked = blocked && reason === 'device_banned';
  const [device, setDevice] = useState<{ id: string; label: string } | null>(null);

  useEffect(() => {
    const current = getClientDevice();
    setDevice({ id: current.id, label: clientDeviceLabel() });
  }, []);

  const appeal = `mailto:team@cashcade.gg?subject=${encodeURIComponent(
    deviceBlocked ? 'Device block appeal' : 'Access block appeal',
  )}&body=${encodeURIComponent(
    `Block: ${reason ?? 'unknown'}\nDevice: ${device?.label ?? 'unknown'} (${device?.id ?? 'no id'})\n\nWhat I was doing when this appeared:\n`,
  )}`;

  return (
    <div className="shell flex min-h-dvh max-w-lg flex-col justify-center py-16">
      <div className="card p-7 text-center">
        <span
          className={`mx-auto grid h-12 w-12 place-items-center rounded-2xl ${
            blocked ? 'bg-coral/15 text-coral' : 'bg-white/[0.04] text-slate-400'
          }`}
        >
          {blocked ? <ShieldAlert className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
        </span>
        <h1 className="h-display mt-4 text-2xl font-semibold">
          {deviceBlocked ? 'This device is blocked' : blocked ? 'Access is blocked' : 'This account is unavailable'}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">
          {deviceBlocked
            ? 'Offers, cashouts and sign-in are disabled for this browser. Signing out and back in does not lift a device block.'
            : blocked
              ? 'This network or device is blocked for offer-policy reasons. Disconnecting a VPN can unlock it automatically.'
              : 'Sign in to see your account status, or contact support if you think this is a mistake.'}
        </p>

        {blocked && device && (
          <div className="mt-4 rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3 text-left">
            <p className="label">This browser</p>
            <p className="mt-1 text-sm text-white">{device.label}</p>
            <p className="mt-0.5 break-all font-mono text-[10px] text-slate-500">{device.id}</p>
          </div>
        )}

        <div className="mt-5 flex flex-col gap-2">
          <Link href="/login" className={blocked ? 'btn-ghost justify-center py-2.5' : 'btn-primary justify-center py-2.5'}>
            Back to sign in
          </Link>
          <a href={appeal} className="btn-ghost justify-center py-2.5">
            <Mail className="h-4 w-4" /> {blocked ? 'Appeal this block' : 'Contact support'}
          </a>
        </div>
      </div>
      <p className="mt-2 text-center text-[11px] text-slate-600">Cashcade Trust &amp; Safety</p>
    </div>
  );
}
