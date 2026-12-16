'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, CheckCircle2, Clock4, Loader2, LockKeyhole, ShieldX, X } from '@/components/icons';

export type SignInLockStatus = 'waiting' | 'approved' | 'denied' | 'expired';

export type SignInLockDetails = {
  email: string;
  deviceLabel: string;
  ip: string | null;
  approverLabel: string | null;
  expiresAt: string;
  requestedAt: string;
  status: SignInLockStatus;
};

const DEFAULT_WINDOW_SECONDS = 10 * 60;

function secondsLeft(expiresAt: string): number {
  const ms = Date.parse(expiresAt) - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return 0;
  return Math.ceil(ms / 1000);
}

function clock(total: number): string {
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

/** `payson@mail.com` → `pa••••@mail.com`; this screen is meant to be glanceable. */
function maskEmail(email: string): string {
  const [name, domain] = email.split('@');
  if (!name || !domain) return email;
  const head = name.slice(0, Math.min(2, name.length));
  return `${head}${'•'.repeat(Math.max(2, Math.min(6, name.length - head.length)))}@${domain}`;
}

function DetailRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3 px-3 py-2">
      <dt className="shrink-0 text-slate-500">{label}</dt>
      <dd className={`truncate text-right text-slate-200 ${mono ? 'font-mono text-[10px]' : ''}`}>{value}</dd>
    </div>
  );
}

type Tone = {
  ring: string;
  icon: string;
  iconClass: string;
  eyebrow: string;
  title: string;
  body: React.ReactNode;
};

/**
 * The sign-in page is locked behind this sheet until another device on the same
 * network approves the request. It is deliberately opaque and scroll-blocking:
 * nothing on the site (or behind it) is reachable until the sign-in is either
 * confirmed or cancelled.
 *
 * It is also the only place the waiting device learns the outcome, so approved,
 * denied and expired are first-class screens rather than a passing toast.
 */
export function SignInLock({
  details,
  onCancel,
  onRetry,
}: {
  details: SignInLockDetails;
  onCancel: () => void;
  onRetry?: () => void;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [left, setLeft] = useState(() => secondsLeft(details.expiresAt));
  const status = details.status;

  const total = Math.max(
    60,
    Math.round((Date.parse(details.expiresAt) - Date.parse(details.requestedAt)) / 1000) ||
      DEFAULT_WINDOW_SECONDS,
  );

  useEffect(() => {
    if (status !== 'waiting') return;
    setLeft(secondsLeft(details.expiresAt));
    const timer = window.setInterval(() => setLeft(secondsLeft(details.expiresAt)), 1000);
    return () => window.clearInterval(timer);
  }, [details.expiresAt, status]);

  // The page must not scroll or accept input while the lock is up.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    cardRef.current?.focus();
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const percent = Math.max(0, Math.min(100, (left / total) * 100));
  const approver = details.approverLabel;

  const tone: Tone =
    status === 'approved'
      ? {
          ring: 'border-mint-400/30',
          icon: 'bg-mint-400/12 text-mint-300',
          iconClass: '',
          eyebrow: 'text-mint-300',
          title: 'You’re in',
          body: (
            <>
              <span className="font-medium text-slate-200">{approver ?? 'Your other device'}</span> approved this
              sign-in. Opening your dashboard…
            </>
          ),
        }
      : status === 'denied'
        ? {
            ring: 'border-coral/30',
            icon: 'bg-coral/12 text-coral',
            iconClass: '',
            eyebrow: 'text-coral',
            title: 'Sign-in denied',
            body: (
              <>
                The request was declined on{' '}
                <span className="font-medium text-slate-200">{approver ?? 'your other device'}</span>. Nothing was
                signed in here and no session was created.
              </>
            ),
          }
        : status === 'expired'
          ? {
              ring: 'border-gold/30',
              icon: 'bg-gold/12 text-gold',
              iconClass: '',
              eyebrow: 'text-gold',
              title: 'Request expired',
              body: (
                <>
                  Nobody confirmed this sign-in in time. Start again and approve it from the device that is already
                  signed in.
                </>
              ),
            }
          : {
              ring: 'border-gold/25',
              icon: 'bg-gold/10 text-gold',
              iconClass: '',
              eyebrow: 'text-gold/80',
              title: 'Confirm it’s really you',
              body: (
                <>
                  {approver ? (
                    <>
                      <span className="font-medium text-slate-200">{approver}</span> is already signed in on your
                      network.
                    </>
                  ) : (
                    <>Another device on your network is already signed in.</>
                  )}{' '}
                  Approve the request there — this page unlocks and finishes signing you in on its own.
                </>
              ),
            };

  const statusIcon =
    status === 'approved' ? (
      <CheckCircle2 className="h-6 w-6" />
    ) : status === 'denied' ? (
      <ShieldX className="h-6 w-6" />
    ) : status === 'expired' ? (
      <Clock4 className="h-6 w-6" />
    ) : (
      <LockKeyhole className="h-6 w-6" />
    );

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="signin-lock-title"
      aria-describedby="signin-lock-desc"
      className="fixed inset-0 z-[100] overflow-y-auto overscroll-contain bg-ink-950 backdrop-blur-2xl"
      onKeyDown={(event) => {
        if (event.key !== 'Tab') return;
        const nodes = Array.from(
          cardRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href]') ?? [],
        );
        if (!nodes.length) return;
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (!event.shiftKey && active === last) {
          event.preventDefault();
          first.focus();
        } else if (event.shiftKey && (active === first || !cardRef.current?.contains(active))) {
          event.preventDefault();
          last.focus();
        }
      }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(60%_50%_at_50%_0%,rgba(255,204,102,0.10),transparent_70%)]"
      />

      <div className="relative flex min-h-full items-center justify-center px-4 py-10">
        <div
          ref={cardRef}
          key={status}
          tabIndex={-1}
          className={`w-full max-w-sm animate-pop-in rounded-3xl border ${tone.ring} bg-ink-900/95 p-5 text-center shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)] outline-none sm:p-6`}
        >
          <div className={`relative mx-auto grid h-14 w-14 place-items-center rounded-2xl ${tone.icon}`}>
            {status === 'waiting' && (
              <span
                aria-hidden="true"
                className="absolute inset-0 animate-ping rounded-2xl border border-gold/30"
              />
            )}
            {status === 'approved' && (
              <span aria-hidden="true" className="absolute inset-0 animate-ripple rounded-2xl border border-mint-400/30" />
            )}
            {statusIcon}
          </div>

          <p className={`mt-4 text-[10px] font-semibold uppercase tracking-[0.22em] ${tone.eyebrow}`}>
            {status === 'waiting' ? 'Sign-in locked' : status === 'approved' ? 'Approved' : status === 'denied' ? 'Declined' : 'Timed out'}
          </p>
          <h1 id="signin-lock-title" className="mt-1 text-lg font-semibold text-white">
            {tone.title}
          </h1>
          <p id="signin-lock-desc" aria-live="polite" className="mt-2 text-xs leading-relaxed text-slate-400">
            {tone.body}
          </p>

          <dl className="mt-4 divide-y divide-white/[0.06] rounded-xl border border-white/[0.07] bg-white/[0.02] text-left text-[11px]">
            <DetailRow label="Account" value={maskEmail(details.email)} />
            <DetailRow label="This device" value={details.deviceLabel} />
            {details.ip && <DetailRow label="Network" value={details.ip} mono />}
          </dl>

          {status === 'waiting' && (
            <>
              <div className="mt-4">
                <div className="h-1 overflow-hidden rounded-full bg-white/[0.07]">
                  <div
                    className="h-full rounded-full bg-gold/80 transition-[width] duration-1000 ease-linear"
                    style={{ width: `${percent}%` }}
                  />
                </div>
                <div className="mt-1 flex items-center justify-between text-[10px] text-slate-600">
                  <span>Expires in {clock(left)}</span>
                  <span>Locked until approved</span>
                </div>
              </div>

              <p className="mt-4 flex items-center justify-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2 text-[11px] text-slate-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-mint-300" />
                Waiting for confirmation…
              </p>

              <button type="button" onClick={onCancel} className="btn-ghost btn-sm mt-3 w-full justify-center">
                <X className="h-3.5 w-3.5" />
                Cancel and go back
              </button>

              <p className="mt-3 text-[10px] leading-relaxed text-slate-600">
                On Android or desktop, use the Approve / Deny buttons on the notification. On iPhone, tap the
                notification to open the approval screen.
              </p>
            </>
          )}

          {status === 'approved' && (
            <p className="mt-4 flex items-center justify-center gap-2 rounded-xl border border-mint-400/20 bg-mint-400/[0.06] px-3 py-2.5 text-[11px] text-mint-300">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Signing you in…
            </p>
          )}

          {(status === 'denied' || status === 'expired') && (
            <div className="mt-4 space-y-2">
              <button
                type="button"
                onClick={() => (onRetry ? onRetry() : onCancel())}
                className={`w-full justify-center ${status === 'denied' ? 'btn-ghost' : 'btn-primary'} btn-sm`}
              >
                Try signing in again
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={onCancel} className="btn-ghost btn-sm w-full justify-center">
                Use a different account
              </button>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
