'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock3,
  Laptop,
  LifeBuoy,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Snowflake,
  WifiOff,
  X,
} from '@/components/icons';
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

type BlockCode = 'device_banned' | 'ip_banned' | 'vpn_blocked';

const BLOCK_COPY: Record<BlockCode, { title: string; body: string; steps: string[] }> = {
  vpn_blocked: {
    title: 'VPN or proxy detected',
    body: 'Offers and cashouts are blocked while this network looks like a VPN, proxy or hosting provider.',
    steps: [
      'Turn off the VPN, proxy or browser extension that changes your location.',
      'Reload this page — the check runs again automatically every few seconds.',
      'On mobile data or another network, access usually returns right away.',
    ],
  },
  device_banned: {
    title: 'This device is blocked',
    body: 'Offers, cashouts and signing in are disabled for this browser. Signing out and back in does not lift a device block.',
    steps: [
      'Another browser on the same device will still be blocked — this is a device-level block.',
      'If this device is shared, check with whoever else uses it before appealing.',
      'Send the appeal below: it opens with this device id already attached.',
    ],
  },
  ip_banned: {
    title: 'This network is blocked',
    body: 'Our fraud-prevention policy blocks this network from earning and cashing out.',
    steps: [
      'Switch off any VPN or proxy first — many networks are flagged through them.',
      'Try a different Wi-Fi network or mobile data to confirm it is the network.',
      'If it is your home connection, appeal with the details below.',
    ],
  },
};

function blockCopy(code: string): { title: string; body: string; steps: string[] } {
  return BLOCK_COPY[(code as BlockCode) in BLOCK_COPY ? (code as BlockCode) : 'ip_banned'];
}

/** "3h 20m" — only rendered after mount, so server and client markup match. */
function remainingLabel(ms: number): string {
  const minutes = Math.max(0, Math.ceil(ms / 60_000));
  if (minutes >= 1_440) {
    const days = Math.floor(minutes / 1_440);
    const hours = Math.floor((minutes % 1_440) / 60);
    return `${days}d${hours ? ` ${hours}h` : ''}`;
  }
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return `${hours}h${rest ? ` ${rest}m` : ''}`;
  }
  return `${minutes}m`;
}

function remainingParts(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

/** Live countdown boxes (days / hours / minutes / seconds), ticking every second. */
function CountdownBoxes({ ms }: { ms: number }) {
  const parts = remainingParts(ms);
  const boxes: Array<[number, string]> = [];
  if (parts.days > 0) boxes.push([parts.days, parts.days === 1 ? 'Day' : 'Days']);
  boxes.push([parts.hours, 'Hours'], [parts.minutes, 'Minutes'], [parts.seconds, 'Seconds']);
  return (
    <div className="mt-3 flex gap-1.5 sm:gap-2.5" role="timer" aria-live="off">
      {boxes.map(([value, label], index) => (
        <div key={label} className="time-box">
          <p
            suppressHydrationWarning
            className={`num text-[1.65rem] font-semibold leading-none tabular-nums sm:text-3xl ${
              index === boxes.length - 1 ? 'mx-tick text-gold' : 'text-white'
            }`}
          >
            {String(value).padStart(2, '0')}
          </p>
          <p className="mt-1.5 text-[8.5px] font-semibold uppercase tracking-[0.16em] text-slate-500 sm:text-[9px]">
            {label}
          </p>
        </div>
      ))}
    </div>
  );
}

function StatusBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <span className="mx-aurora absolute -left-24 top-[-8rem] h-96 w-96 rounded-full bg-mint-400/[0.12] blur-3xl" />
      <span className="mx-aurora-rev absolute -right-24 bottom-[-10rem] h-[26rem] w-[26rem] rounded-full bg-plum-500/[0.16] blur-3xl" />
      <span className="absolute left-1/2 top-1/2 h-[36rem] w-[36rem] -translate-x-1/2 -translate-y-1/2">
        <span className="mx-ring-outer absolute inset-0 rounded-full border border-dashed border-white/[0.04]" />
      </span>
      <span className="absolute left-1/2 top-1/2 h-[52rem] w-[52rem] -translate-x-1/2 -translate-y-1/2">
        <span className="mx-ring-inner absolute inset-0 rounded-full border border-white/[0.02]" />
      </span>
    </div>
  );
}

function StatusRow({
  label,
  value,
  allowed,
}: {
  label: string;
  value: string;
  allowed: boolean;
}) {
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
      <span
        className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full ${
          allowed ? 'bg-mint-400/15 text-mint-300' : 'bg-coral/15 text-coral'
        }`}
      >
        {allowed ? <Check className="h-2.5 w-2.5" /> : <X className="h-2.5 w-2.5" />}
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-medium text-slate-300">{label}</p>
        <p className={`text-[10.5px] leading-snug ${allowed ? 'text-mint-300/80' : 'text-coral/80'}`}>{value}</p>
      </div>
    </div>
  );
}

export function SuspendedView({
  account,
  state,
  reason,
}: {
  account: AccountView;
  state: string | null;
  reason: string | null;
}) {
  const blocked = state === 'blocked';
  const [status, setStatus] = useState(account.status);
  const [statusReason, setStatusReason] = useState(account.statusReason);
  const [statusUntil, setStatusUntil] = useState<string | null>(account.statusUntil ?? null);
  const [blockCode, setBlockCode] = useState<BlockCode | string>(
    blocked ? (reason ?? 'ip_banned') : '',
  );
  const [blockUntil, setBlockUntil] = useState<string | null>(null);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [restored, setRestored] = useState<{ label: string; detail: string } | null>(null);
  const [checking, setChecking] = useState(false);
  const [now, setNow] = useState<number | null>(null);
  const [deviceInfo, setDeviceInfo] = useState<{ id: string; label: string } | null>(null);
  const statusRef = useRef(account.status);
  const restoredRef = useRef(false);
  const expiryCheckedRef = useRef(false);

  statusRef.current = status;

  // Client-only identity, read after mount so the server render stays stable.
  // The countdown ticks every second so the boxes never sit frozen.
  useEffect(() => {
    const device = getClientDevice();
    setDeviceInfo({ id: device.id, label: clientDeviceLabel() });
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, []);

  const leave = useCallback(() => {
    // Full load so the restored account lands on a clean dashboard with all
    // styles and chunks, instead of reusing stale client router state.
    window.location.replace('/dashboard');
  }, []);

  const markRestored = useCallback(
    (kind: 'account' | 'device') => {
      if (restoredRef.current) return;
      restoredRef.current = true;
      const previous = statusRef.current;
      const label =
        kind === 'device'
          ? "You're unblocked"
          : previous === 'banned'
            ? "You're unbanned"
            : previous === 'suspended'
              ? "You're reinstated"
              : previous === 'timeout'
                ? "You're off timeout"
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
          payload?: { status?: string; reason?: string | null; statusUntil?: string | null };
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
        setStatusUntil(typeof frame.payload?.statusUntil === 'string' ? frame.payload.statusUntil : null);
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
    // Account status first. A frozen or banned account is not "unblocked" just
    // because the device/network gate passes — that check used to win and show
    // the restore card to accounts that were still restricted.
    const session = await fetch('/api/auth/session', { cache: 'no-store' }).catch(() => null);
    if (session?.ok) {
      const data = await session.json().catch(() => null);
      if (data?.authenticated) {
        const next = String(data.account?.status ?? '');
        if (next && next !== 'active') {
          setStatus(next);
          setStatusReason(data.account?.statusReason ?? null);
          setStatusUntil(
            typeof data.account?.statusUntil === 'string' ? data.account.statusUntil : null,
          );
          setCheckedAt(new Date().toISOString());
          setChecking(false);
          return;
        }
      }
    }

    // Same identity the dashboard sends, so the two gates can never disagree
    // about whether this browser is blocked.
    const device = getClientDevice();
    const query = new URLSearchParams({ device: device.id, fingerprint: device.fingerprint });
    const response = await fetch(`/api/device?${query.toString()}`, { cache: 'no-store' }).catch(() => null);
    setChecking(false);
    setCheckedAt(new Date().toISOString());
    if (restoredRef.current) return;
    if (response?.ok) {
      // The gate passed and the account is active: this is a real restore.
      markRestored(statusRef.current === 'active' ? 'device' : 'account');
      return;
    }
    const body = await response?.json().catch(() => null);
    if (body?.code && typeof body.code === 'string') setBlockCode(body.code);
    setBlockUntil(typeof body?.expiresAt === 'string' ? body.expiresAt : null);
  }, [markRestored]);

  // Poll fallback for a dropped stream, plus the network/device gate. Re-runs
  // immediately when the tab becomes visible or the connection comes back, so
  // turning off a VPN restores access without staring at a 5s timer.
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
          const next = String(data.account?.status ?? '');
          if (next && next !== 'active') {
            setStatus(next);
            setStatusReason(data.account?.statusReason ?? null);
            setStatusUntil(
              typeof data.account?.statusUntil === 'string' ? data.account.statusUntil : null,
            );
          }
          if (next === 'active' && !blocked) {
            setCheckedAt(new Date().toISOString());
            markRestored('account');
            return;
          }
        }
      }

      if (blocked) await checkAccess();
      else setCheckedAt(new Date().toISOString());

      if (!stopped) timer = setTimeout(tick, blocked ? 5_000 : 8_000);
    }

    const kick = () => {
      if (document.visibilityState !== 'visible' || stopped || restoredRef.current) return;
      void tick();
    };

    void tick();
    document.addEventListener('visibilitychange', kick);
    window.addEventListener('online', kick);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', kick);
      window.removeEventListener('online', kick);
    };
  }, [blocked, checkAccess, markRestored]);

  const banned = status === 'banned';
  const frozen = status === 'frozen';
  const suspended = status === 'suspended';
  const timeout = status === 'timeout';
  const active = status === 'active';
  const locked = banned || suspended;
  const copy = blockCopy(String(blockCode || 'ip_banned'));
  const until = blocked ? blockUntil : statusUntil;
  const remainingMs = now && until ? new Date(until).getTime() - now : null;
  const expired = remainingMs != null && remainingMs <= 0;

  // The moment a temporary restriction runs out, ask the server once more so
  // access comes back on its own instead of waiting for the next poll.
  useEffect(() => {
    if (!until || !expired) {
      expiryCheckedRef.current = false;
      return;
    }
    if (expiryCheckedRef.current || restoredRef.current) return;
    expiryCheckedRef.current = true;
    const timer = window.setTimeout(() => void checkAccess(), 600);
    return () => window.clearTimeout(timer);
  }, [until, expired, checkAccess]);

  // A block can coexist with an active account, so it is the headline and the
  // account status is the secondary line.
  const eyebrow = blocked
    ? 'Access restricted'
    : active
      ? 'Restored'
      : banned
        ? 'Account banned'
        : suspended
          ? 'Account suspended'
          : timeout
            ? 'Account timeout'
            : 'Account frozen';

  const title = blocked
    ? copy.title
    : active
      ? 'Your account is active'
      : banned
        ? 'Your account is banned'
        : suspended
          ? 'Your account is suspended'
          : timeout
            ? 'Your account is on a timeout'
            : 'Your account is frozen';

  const lead = blocked
    ? copy.body
    : banned
      ? 'This account can no longer complete offers or request payouts. Your balance is held, not deleted.'
      : suspended
        ? 'Sign-in and earning are paused while staff review this account. Your balance is held, not deleted.'
        : timeout
          ? 'Earning and cashouts are paused for a short time. Your dashboard stays open and access returns automatically.'
          : active
            ? 'Everything is available again.'
            : 'Earning and cashouts are paused while we review your account. You can still browse your dashboard.';

  // Prefill everything support needs so the user is not asked to retype ids.
  const appealParams = new URLSearchParams({
    subject: blocked ? (blockCode === 'device_banned' ? 'Device block appeal' : 'Access block appeal') : 'Account appeal',
    body: [
      `Username: ${account.username}`,
      `Email: ${account.email}`,
      blocked ? `Block: ${blockCode || 'unknown'}` : `Account status: ${status}`,
      statusReason ? `Reason on record: ${statusReason}` : null,
      blocked && deviceInfo ? `Device: ${deviceInfo.label} (${deviceInfo.id})` : null,
      '',
      'What I was doing when this appeared:',
      '',
    ]
      .filter((line) => line !== null)
      .join('\n'),
  });
  const appealHref = `mailto:team@cashcade.gg?${appealParams.toString()}`;

  if (restored) {
    return (
      <div className="relative isolate flex min-h-dvh justify-center overflow-hidden py-16">
        <StatusBackdrop />
        <div
          className="card glow-ring mx-card-in relative mx-auto w-[calc(100%_-_2.5rem)] max-w-lg border border-mint-400/30 p-7 text-center"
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

  const accent = blocked ? 'gold' : active ? 'mint' : banned || suspended ? 'coral' : timeout ? 'gold' : 'sky';

  return (
    <div className="relative isolate flex min-h-dvh justify-center overflow-hidden py-8 sm:py-16">
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[420px] grid-lines opacity-20" aria-hidden="true" />
      <StatusBackdrop />
      <div className="relative mx-auto flex w-[calc(100%_-_1.5rem)] max-w-xl flex-col justify-center sm:w-[calc(100%_-_2.5rem)]">
      <div
        className={`card glow-ring mx-card-in relative overflow-hidden border backdrop-blur-xl ${
          accent === 'coral'
            ? 'border-coral/25'
            : accent === 'sky'
              ? 'border-sky-400/20'
              : accent === 'gold'
                ? 'border-gold/25'
                : 'border-mint-400/25'
        }`}
      >
        <div
          aria-hidden="true"
          className={`h-1 w-full bg-gradient-to-r ${
            accent === 'coral'
              ? 'from-coral/70 via-rose-400/50 to-plum-500/40'
              : accent === 'sky'
                ? 'from-sky-400/70 via-cyan-300/50 to-mint-400/40'
                : accent === 'gold'
                  ? 'from-gold/80 via-amber-300/50 to-mint-400/40'
                  : 'from-mint-400/80 via-emerald-300/50 to-plum-400/40'
          }`}
        />
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-8 top-0 z-10 h-px bg-gradient-to-r from-transparent to-transparent ${
            accent === 'coral'
              ? 'via-coral/60'
              : accent === 'sky'
                ? 'via-sky-400/60'
                : accent === 'gold'
                  ? 'via-gold/60'
                  : 'via-mint-400/60'
          }`}
        />
        <div
          className={`flex flex-wrap items-start gap-3 border-b px-5 py-5 sm:px-6 ${
            accent === 'coral'
              ? 'border-coral/15 bg-coral/[0.06]'
              : accent === 'sky'
                ? 'border-sky-400/10 bg-sky-400/[0.05]'
                : accent === 'gold'
                  ? 'border-gold/15 bg-gold/[0.05]'
                  : 'border-mint-400/15 bg-mint-400/[0.05]'
          }`}
        >
          <span
            className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${
              !active ? 'mx-ping-ring' : ''
            } ${
              accent === 'coral'
                ? 'bg-coral/15 text-coral'
                : accent === 'sky'
                  ? 'bg-sky-400/15 text-sky-300'
                  : accent === 'gold'
                    ? 'bg-gold/15 text-gold'
                    : 'bg-mint-400/15 text-mint-300'
            }`}
          >
            {active ? (
              <CheckCircle2 className="h-5 w-5" />
            ) : banned || suspended ? (
              <ShieldAlert className="h-5 w-5" />
            ) : timeout ? (
              <Clock3 className="h-5 w-5" />
            ) : frozen ? (
              <Snowflake className="h-5 w-5" />
            ) : blockCode === 'vpn_blocked' ? (
              <WifiOff className="h-5 w-5" />
            ) : (
              <Lock className="h-5 w-5" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p
              className={`text-[10px] font-semibold uppercase tracking-[0.18em] ${
                accent === 'coral'
                  ? 'text-coral'
                  : accent === 'sky'
                    ? 'text-sky-300'
                    : accent === 'gold'
                      ? 'text-gold'
                      : 'text-mint-300'
              }`}
            >
              {eyebrow}
            </p>
            <h1 className="h-display mt-0.5 text-lg font-semibold leading-snug sm:text-xl">{title}</h1>
            <p className="mt-1 truncate text-[11px] text-slate-400">
              {account.username} · {account.email}
            </p>
          </div>
          <span
            className={`ml-auto shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ring-1 ${
              accent === 'coral'
                ? 'bg-coral/10 text-coral ring-coral/25'
                : accent === 'sky'
                  ? 'bg-sky-400/10 text-sky-300 ring-sky-400/25'
                  : accent === 'gold'
                    ? 'bg-gold/10 text-gold ring-gold/25'
                    : 'bg-mint-400/10 text-mint-300 ring-mint-400/25'
            }`}
          >
            {blocked
              ? 'Restricted'
              : active
                ? 'Active'
                : banned
                  ? 'Banned'
                  : suspended
                    ? 'Suspended'
                    : timeout
                      ? 'Timeout'
                      : 'Frozen'}
          </span>
        </div>

        <div className="space-y-3.5 px-5 py-5 sm:px-6 sm:py-6">
          <p className="text-sm leading-relaxed text-slate-300">{lead}</p>

          <div className="grid gap-2 sm:grid-cols-2">
            <StatusRow
              label="Offers & earning"
              value={blocked || !active ? 'Paused' : 'Available'}
              allowed={!(blocked || !active)}
            />
            <StatusRow
              label="Cashouts"
              value={blocked || !active ? 'Paused' : 'Available'}
              allowed={!(blocked || !active)}
            />
            <StatusRow label="Dashboard" value={locked ? 'Locked' : 'Browsable'} allowed={!locked} />
            <StatusRow label="Appeals" value="Open to everyone" allowed />
          </div>

          <div className="rounded-xl border border-white/[0.07] bg-ink-950/60 px-4 py-3">
            <div className="flex items-start justify-between gap-3">
              <p className="label">{blocked ? 'Why this is blocked' : 'Reason on record'}</p>
              <span className="shrink-0 rounded-md bg-white/[0.05] px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-wide text-slate-500">
                {blocked ? blockCode || 'blocked' : status}
              </span>
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-white">
              {blocked
                ? copy.body
                : statusReason ||
                  (banned
                    ? 'Offer policy violation.'
                    : suspended
                      ? 'Account suspended for review.'
                      : timeout
                        ? 'Temporary timeout.'
                        : frozen
                          ? 'Manual review in progress.'
                          : 'Access restored.')}
            </p>
            {!blocked && !active && (
              <p className="mt-2 text-[10.5px] leading-relaxed text-slate-500">
                Recorded by Trust &amp; Safety. Notes are kept for 12 months and reviewed by a person.
              </p>
            )}
          </div>

          {until && (!active || blocked) && (
            <div
              className={`rounded-2xl border px-3.5 py-3.5 sm:px-4 ${
                expired ? 'border-mint-400/25 bg-mint-400/[0.06]' : 'border-gold/25 bg-gold/[0.06]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className={`label flex items-center gap-1.5 ${expired ? 'text-mint-300' : 'text-gold/90'}`}>
                  <Clock3 className="h-3 w-3" />
                  {expired ? 'Lifting now' : 'Temporary restriction'}
                </p>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.12em] ${
                    expired ? 'bg-mint-400/15 text-mint-300' : 'bg-gold/10 text-gold'
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${expired ? 'animate-ping bg-mint-400' : 'animate-pulse bg-gold'}`} />
                  {expired ? 'Checking access' : 'Live countdown'}
                </span>
              </div>
              {expired ? (
                <p className="mt-2 flex items-center gap-2 text-sm text-white">
                  <Loader2 className="h-4 w-4 animate-spin text-mint-300" />
                  This restriction has ended — checking access now.
                </p>
              ) : (
                <>
                  {remainingMs != null && <CountdownBoxes ms={remainingMs} />}
                  <p suppressHydrationWarning className="mt-2.5 text-[11.5px] leading-relaxed text-slate-400">
                    Lifts automatically on <span className="text-slate-200">{formatDateTime(until)}</span>
                    {remainingMs != null && <span className="text-slate-500"> · about {remainingLabel(remainingMs)} left</span>}.
                    No action needed — this page checks by itself every few seconds.
                  </p>
                </>
              )}
            </div>
          )}

          {blocked && (
            <>
              <dl
                className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.07] bg-white/[0.02] text-[11px]"
                aria-label="Block details"
              >
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <dt className="flex items-center gap-1.5 text-slate-500">
                    <Laptop className="h-3 w-3" /> Device
                  </dt>
                  <dd className="truncate text-right text-slate-200">{deviceInfo?.label ?? 'This browser'}</dd>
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
                    {blockCode === 'device_banned'
                      ? 'Device ban'
                      : blockCode === 'vpn_blocked'
                        ? 'VPN / proxy'
                        : 'Network ban'}
                  </dd>
                </div>
              </dl>

              <ol className="space-y-1.5 rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3">
                <p className="label">Try this first</p>
                {copy.steps.map((step, index) => (
                  <li key={step} className="flex gap-2 text-[11px] leading-relaxed text-slate-400">
                    <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-white/[0.06] text-[9px] font-semibold text-slate-300">
                      {index + 1}
                    </span>
                    {step}
                  </li>
                ))}
              </ol>
            </>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-2.5">
            <span className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <RefreshCw className={`h-3 w-3 ${checking ? 'animate-spin' : ''}`} />
              {checkedAt ? (
                <>
                  Checked <LiveTime iso={checkedAt} /> · {blocked ? 'live every 5s' : 'live'}
                </>
              ) : (
                'Checking this device…'
              )}
            </span>
            <button
              type="button"
              onClick={() => void checkAccess()}
              disabled={checking}
              className="btn-ghost btn-sm justify-center"
            >
              <RefreshCw className={`h-3 w-3 ${checking ? 'animate-spin' : ''}`} />
              {checking ? 'Checking…' : 'Check again'}
            </button>
          </div>

          <div className="rounded-xl border border-mint-400/20 bg-mint-400/[0.05] px-4 py-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-mint-200">
              <LifeBuoy className="h-3.5 w-3.5" />
              {active ? 'Need help?' : 'Think this is a mistake?'}
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              {blocked
                ? 'The appeal opens with your device id, block type and reason already filled in. A human reviews every one.'
                : 'The appeal opens with your username, status and the reason on record. One account, one appeal — a human replies.'}
            </p>
            <a
              href={appealHref}
              className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-mint-300 hover:text-mint-200"
            >
              <Mail className="h-3.5 w-3.5" />
              {blocked ? 'Appeal with these details' : 'Appeal at team@cashcade.gg'}
              <ArrowRight className="h-3 w-3" />
            </a>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            {!locked && (
              <Link href="/dashboard" className="btn-ghost flex-1 justify-center py-2.5">
                <ArrowLeft className="h-4 w-4" /> Dashboard
              </Link>
            )}
            {locked && (
              <span className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-white/[0.06] px-4 py-2.5 text-xs text-slate-600">
                <Lock className="h-4 w-4" /> Dashboard locked
              </span>
            )}
            <div className="flex-1">
              <SuspendedActions />
            </div>
          </div>
        </div>
      </div>
      <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-[11px] text-slate-600">
        <ShieldCheck className="h-3 w-3" /> Cashcade Trust &amp; Safety
      </p>
      </div>
    </div>
  );
}

export function SuspendedSignedOut({
  state,
  reason,
  until,
}: {
  state?: string | null;
  reason?: string | null;
  until?: string | null;
}) {
  const requestedBlock = state === 'blocked';
  const banned = state === 'banned';
  const frozen = state === 'frozen';
  const suspended = state === 'suspended';
  const timeout = state === 'timeout';
  const accountState = banned || frozen || suspended || timeout;
  const stateLabel = banned ? 'banned' : suspended ? 'suspended' : timeout ? 'on a timeout' : 'frozen';
  const [device, setDevice] = useState<{ id: string; label: string } | null>(null);
  const [checking, setChecking] = useState(false);
  // A device ban drops the session, so this page has no account to read. Ask the
  // public status route instead of guessing from the URL, which keeps the page
  // honest after an unblock (or when the link was shared with someone else).
  const [live, setLive] = useState<{ blocked: boolean; code: string; expiresAt: string | null } | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const expiryDoneRef = useRef(false);

  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const current = getClientDevice();
    setDevice({ id: current.id, label: clientDeviceLabel() });
    const params = new URLSearchParams({ device: current.id, fingerprint: current.fingerprint });
    let active = true;
    fetch(`/api/device/status?${params.toString()}`, { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setLive({
          blocked: Boolean(data.blocked),
          code: String(data.code ?? reason ?? 'ip_banned'),
          expiresAt: typeof data.expiresAt === 'string' ? data.expiresAt : null,
        });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [reason]);

  const blocked = live ? live.blocked : requestedBlock;
  const code = live?.code ?? reason ?? 'ip_banned';
  const copy = blockCopy(code);

  const appeal = `mailto:team@cashcade.gg?${new URLSearchParams({
    subject: blocked
      ? code === 'device_banned'
        ? 'Device block appeal'
        : 'Access block appeal'
      : accountState
        ? banned
          ? 'Account ban appeal'
          : suspended
            ? 'Suspended account appeal'
            : timeout
              ? 'Timeout appeal'
              : 'Account freeze appeal'
        : 'Support request',
    body: blocked
      ? [
          `Block: ${code}`,
          `Device: ${device?.label ?? 'unknown'} (${device?.id ?? 'no id'})`,
          '',
          'What I was doing when this appeared:',
          '',
        ].join('\n')
      : accountState
        ? [
            `Account state: ${stateLabel}`,
            `Reason: ${reason || 'not provided'}`,
            `Until: ${until ? formatDateTime(until) : 'no automatic end date'}`,
            '',
            'Why I think this should be reviewed:',
            '',
          ].join('\n')
        : ['Hi Cashcade team,', '', 'I need help with my account:', ''].join('\n'),
  }).toString()}`;

  async function recheck() {
    setChecking(true);
    // Ask the status route instead of reloading: a reload kept whichever answer
    // the URL implied, and the route used to only look at device bans, so an
    // IP or VPN block was reported as "not blocked".
    const current = getClientDevice();
    const params = new URLSearchParams({ device: current.id, fingerprint: current.fingerprint });
    const response = await fetch(`/api/device/status?${params.toString()}`, { cache: 'no-store' }).catch(() => null);
    const data = response?.ok ? await response.json().catch(() => null) : null;
    setChecking(false);
    if (!data) return;
    setLive({
      blocked: Boolean(data.blocked),
      code: String(data.code ?? 'ip_banned'),
      expiresAt: typeof data.expiresAt === 'string' ? data.expiresAt : null,
    });
  }

  const untilIso = blocked ? live?.expiresAt ?? null : accountState ? until ?? null : null;
  const remainingMs = now && untilIso ? new Date(untilIso).getTime() - now : null;
  const expired = remainingMs != null && remainingMs <= 0;

  // A block or temporary restriction lifts by itself: poll the public gate
  // while visible and re-check the moment its countdown hits zero.
  useEffect(() => {
    if (!blocked) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void recheck();
    }, 10_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocked]);

  useEffect(() => {
    if (!expired || expiryDoneRef.current) return;
    expiryDoneRef.current = true;
    if (blocked) {
      const timer = window.setTimeout(() => void recheck(), 700);
      return () => window.clearTimeout(timer);
    }
    if (accountState) {
      const timer = window.setTimeout(() => window.location.replace('/login'), 1_100);
      return () => window.clearTimeout(timer);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expired, blocked, accountState]);

  return (
    <div className="relative isolate flex min-h-dvh justify-center overflow-hidden py-10 sm:py-16">
      <StatusBackdrop />
      <div className="relative mx-auto flex w-[calc(100%_-_1.5rem)] max-w-lg flex-col justify-center sm:w-[calc(100%_-_2.5rem)]">
      <div className={`card glow-ring mx-card-in relative overflow-hidden p-5 text-center backdrop-blur-xl sm:p-7 ${blocked ? 'border border-coral/20' : ''}`}>
        <div
          aria-hidden="true"
          className={`h-1 w-full bg-gradient-to-r ${
            blocked
              ? 'from-coral/70 via-rose-400/50 to-plum-500/40'
              : banned || suspended
                ? 'from-coral/60 via-gold/40 to-plum-500/40'
                : timeout
                  ? 'from-gold/70 via-amber-300/50 to-mint-400/40'
                  : 'from-plum-400/70 via-sky-400/50 to-mint-400/40'
          }`}
        />
        <span
          className={`relative mx-auto grid h-14 w-14 place-items-center rounded-2xl ${
            !requestedBlock || (live && live.blocked) ? 'mx-ping-ring' : ''
          } ${
            blocked ? 'bg-coral/15 text-coral' : banned || suspended ? 'bg-coral/10 text-coral' : timeout ? 'bg-gold/15 text-gold' : 'bg-sky-400/10 text-sky-300'
          }`}
        >
          {blocked ? <ShieldAlert className="h-6 w-6" /> : banned || suspended ? <ShieldAlert className="h-6 w-6" /> : timeout ? <Clock3 className="h-6 w-6" /> : <Lock className="h-6 w-6" />}
        </span>
        <h1 className="h-display mt-4 text-2xl font-semibold">
          {requestedBlock && live && !live.blocked
            ? 'This browser is not blocked'
            : blocked
              ? copy.title
              : accountState
                ? banned
                  ? 'Your account is banned'
                  : suspended
                    ? 'Your account is suspended'
                    : timeout
                      ? 'Your account is on a timeout'
                      : 'Your account is frozen'
                : 'This account is unavailable'}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">
          {requestedBlock && live && !live.blocked
            ? 'Whatever blocked this browser earlier is gone. Sign in again to continue — your account and balance are untouched.'
            : blocked
              ? copy.body
              : accountState
                ? banned
                  ? 'Sign-in is blocked while this ban is active. Your balance stays on the account, and you can appeal below.'
                  : suspended
                    ? 'Sign-in is paused while this suspension is active. Your balance stays on the account, and you can appeal below.'
                    : timeout
                      ? 'Sign-in works, but earning and cashouts are paused until the timeout ends. It lifts by itself.'
                      : 'Sign-in may work, but earning, tracking links and cashouts are paused while this freeze is active.'
                : 'Sign in to see your account status, or contact support if you think this is a mistake.'}
        </p>

        {accountState && (
          <div className="mt-4 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 text-left">
            <div className="flex items-center justify-between gap-2">
              <p className="label">Reason</p>
              <span className="rounded-md bg-white/[0.05] px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-wide text-slate-500">
                {state || 'restricted'}
              </span>
            </div>
            <p className="mt-1 break-words text-sm leading-relaxed text-slate-200">
              {reason || 'No reason was included with this restriction.'}
            </p>
            {untilIso && expired ? (
              <p suppressHydrationWarning className="mt-3 flex items-center gap-2 rounded-xl border border-mint-400/25 bg-mint-400/[0.06] px-3 py-2 text-[11.5px] text-mint-200">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                This restriction has ended — returning you to sign in…
              </p>
            ) : untilIso && remainingMs != null ? (
              <>
                <CountdownBoxes ms={remainingMs} />
                <p suppressHydrationWarning className="mt-2.5 text-[11px] leading-relaxed text-slate-400">
                  Lifts automatically on <span className="text-slate-200">{formatDateTime(untilIso)}</span>. This page
                  checks by itself — no reload needed.
                </p>
              </>
            ) : (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-gold/25 bg-gold/[0.08] px-3 py-1 text-[11px] text-gold">
                <Clock3 className="h-3 w-3" /> This restriction has no automatic end date.
              </p>
            )}
          </div>
        )}

        {blocked && untilIso && (
          <div className="mt-4 rounded-2xl border border-gold/25 bg-gold/[0.06] p-4 text-left">
            <div className="flex items-center justify-between gap-2">
              <p className="label flex items-center gap-1.5 text-gold/90">
                <Clock3 className="h-3 w-3" /> Temporary block
              </p>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-gold/10 px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.12em] text-gold">
                <span className={`h-1.5 w-1.5 rounded-full ${expired ? 'animate-ping bg-mint-400' : 'animate-pulse bg-gold'}`} />
                {expired ? 'Checking access' : 'Live countdown'}
              </span>
            </div>
            {expired ? (
              <p className="mt-2 flex items-center gap-2 text-sm text-white">
                <Loader2 className="h-4 w-4 animate-spin text-mint-300" />
                This block has ended — checking access now.
              </p>
            ) : remainingMs != null ? (
              <>
                <CountdownBoxes ms={remainingMs} />
                <p suppressHydrationWarning className="mt-2.5 text-[11px] leading-relaxed text-slate-400">
                  Lifts automatically on <span className="text-slate-200">{formatDateTime(untilIso)}</span>. This page
                  re-checks on its own — no reload needed.
                </p>
              </>
            ) : null}
          </div>
        )}

        {blocked && device && (
          <div className="mt-4 rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3 text-left">
            <p className="label">This browser</p>
            <p className="mt-1 text-sm text-white">{device.label}</p>
            <p className="mt-0.5 break-all font-mono text-[10px] text-slate-500">{device.id}</p>
          </div>
        )}

        {blocked && !(requestedBlock && live && !live.blocked) && (
          <ul className="mt-3 space-y-1.5 rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3 text-left">
            {copy.steps.map((step) => (
              <li key={step} className="flex gap-2 text-[11px] leading-relaxed text-slate-400">
                <ArrowRight className="mt-0.5 h-3 w-3 shrink-0 text-slate-600" />
                {step}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-5 flex flex-col gap-2">
          {blocked ? (
            <button type="button" onClick={recheck} disabled={checking} className="btn-primary justify-center py-2.5">
              {checking ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              {checking ? 'Checking…' : 'Check this device again'}
            </button>
          ) : (
            <Link href="/login" className="btn-primary justify-center py-2.5">
              Back to sign in
            </Link>
          )}
          {blocked ? (
            <a href={appeal} className="btn-ghost justify-center py-2.5">
              <Mail className="h-4 w-4" /> Appeal this block
            </a>
          ) : accountState ? (
            <a href={appeal} className="btn-ghost justify-center py-2.5">
              <Mail className="h-4 w-4" /> Appeal this {banned ? 'ban' : suspended ? 'suspension' : timeout ? 'timeout' : 'freeze'}
            </a>
          ) : (
            <a href={appeal} className="btn-ghost justify-center py-2.5">
              <Mail className="h-4 w-4" /> Contact support
            </a>
          )}
          {requestedBlock && live && !live.blocked ? null : blocked ? (
            <Link href="/login" className="btn-ghost justify-center py-2.5">
              Try signing in
            </Link>
          ) : null}
        </div>
      </div>
      <p className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-slate-600">
        <ShieldCheck className="h-3 w-3" /> Cashcade Trust &amp; Safety
      </p>
      </div>
    </div>
  );
}
