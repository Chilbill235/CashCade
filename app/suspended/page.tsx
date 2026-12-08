import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, LifeBuoy, Lock, Mail, ShieldAlert, Snowflake } from 'lucide-react';
import { getSessionAccount } from '@/lib/auth';
import { SuspendedActions } from '@/components/auth/suspended-actions';
import { SuspendedWatcher } from '@/components/auth/suspended-watcher';

export const metadata: Metadata = { title: 'Account unavailable', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function SuspendedPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string; reason?: string }>;
}) {
  const account = await getSessionAccount().catch(() => null);
  const query = await searchParams;
  const blocked = query.state === 'blocked';

  if (!account) {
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

  if (account.status === 'active' && !blocked) redirect('/dashboard');

  const banned = account.status === 'banned' || query.state === 'banned';
  const blockReason =
    query.reason === 'vpn_blocked'
      ? 'VPN, proxy or hosting network detected. Disconnect the VPN and retry.'
      : query.reason === 'device_banned'
        ? 'This device or browser is blocked for offer-policy violations.'
        : query.reason === 'ip_banned'
          ? 'This network is blocked by our fraud-prevention policy.'
          : 'Access from this network was blocked by our fraud-prevention policy.';
  const reason = blocked ? blockReason : account.status_reason;

  return (
    <div className="shell flex min-h-dvh max-w-lg flex-col justify-center py-16">
      <div
        className={`card overflow-hidden border ${
          banned ? 'border-coral/25' : 'border-sky-400/20'
        }`}
      >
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
            <p className={`text-[10px] font-semibold uppercase tracking-[0.18em] ${banned ? 'text-coral' : 'text-sky-300'}`}>
              {blocked ? 'Access restricted' : banned ? 'Account banned' : 'Account frozen'}
            </p>
            <h1 className="h-display text-xl font-semibold">
              {blocked ? 'Earning access is blocked' : banned ? 'Your account is banned' : 'Your account is frozen'}
            </h1>
          </div>
        </div>

        <div className="space-y-4 px-6 py-6">
          <p className="text-sm leading-relaxed text-slate-300">
            {blocked
              ? `Signed in as ${account.username} (${account.email}). Offers and cashouts are blocked until the network or device issue is resolved.`
              : banned
                ? `Signed in as ${account.username} (${account.email}). This account can no longer complete offers or request payouts.`
                : `Signed in as ${account.username} (${account.email}). Earning and cashouts are paused while we review your account, but you can still browse your dashboard.`}
          </p>

          <div className="rounded-xl border border-white/[0.07] bg-ink-950/60 px-4 py-3">
            <p className="label">Reason on record</p>
            <p className="mt-1 text-sm text-white">
              {reason || (blocked ? blockReason : banned ? 'Offer policy violation.' : 'Manual review in progress.')}
            </p>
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
      <SuspendedWatcher status={account.status} statusReason={reason} blocked={blocked} />
      <p className="mt-2 text-center text-[11px] text-slate-600">
        Cashcade Trust &amp; Safety · case notes are kept for 12 months
      </p>
    </div>
  );
}
