import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Clock4, Info, ShieldAlert, ShieldCheck, ShieldX, Smartphone } from 'lucide-react';
import { getSessionAccount } from '@/lib/auth';
import { getApprovalByToken } from '@/lib/approvals';
import { ApprovalActions } from '@/components/auth/approval-actions';
import { formatDateTime } from '@/lib/format';

export const metadata: Metadata = {
  title: 'Approve sign-in',
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3 px-3.5 py-2.5">
      <dt className="shrink-0 text-[11px] text-slate-500">{label}</dt>
      <dd className="truncate text-right text-[12px] font-medium text-slate-200">{value}</dd>
    </div>
  );
}

/**
 * Landing page for a sign-in approval. This is what tapping the push opens on
 * iPhone, where Safari never renders notification action buttons — so this
 * screen has to be as fast and as obvious as a native confirm dialog.
 */
export default async function ApprovePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const account = await getSessionAccount().catch(() => null);
  if (!account) redirect(`/login?next=${encodeURIComponent(`/approve/${token}`)}`);

  const approval = await getApprovalByToken(token).catch(() => null);
  const wrongAccount = approval && approval.accountId !== account.id;

  return (
    <main className="relative flex min-h-dvh w-full flex-col items-center justify-center overflow-hidden px-4 py-8 pb-[max(2rem,env(safe-area-inset-bottom))]">
      <div className="pointer-events-none absolute inset-0 grid-lines opacity-20" aria-hidden="true" />
      <div
        className="pointer-events-none absolute left-1/2 top-0 h-72 w-72 -translate-x-1/2 -translate-y-1/3 rounded-full bg-mint-400/[0.12] blur-3xl"
        aria-hidden="true"
      />

      <div className="relative w-full max-w-sm">
        <Link
          href="/dashboard"
          className="mb-4 inline-flex items-center gap-1.5 rounded-xl px-1 py-1 text-[12px] text-slate-500 transition hover:text-slate-300"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to dashboard
        </Link>

        <div className="animate-pop-in rounded-[26px] border border-white/[0.08] bg-ink-900/85 p-5 shadow-[0_36px_100px_-46px_rgba(0,0,0,0.95)] backdrop-blur-xl">
          <div className="flex items-center gap-2.5">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-mint-400/10 text-mint-300">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white">Sign-in approval</p>
              <p className="truncate text-[11px] text-slate-500">
                Signed in as {account.username} · this device
              </p>
            </div>
          </div>

          {!approval ? (
            <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.02] px-3.5 py-3.5 text-[12px] leading-relaxed text-slate-400">
              This request no longer exists, or it was already used. If you are still trying to sign in on another
              device, start again there.
            </div>
          ) : wrongAccount ? (
            <div className="mt-4 flex items-start gap-2 rounded-2xl border border-coral/30 bg-coral/10 px-3.5 py-3.5 text-[12px] leading-relaxed text-coral">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              This request belongs to a different account. Sign in as the account that requested it.
            </div>
          ) : approval.status === 'pending' ? (
            <>
              <h1 className="h-display mt-4 text-xl font-semibold leading-tight text-white">Approve this sign-in?</h1>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-400">
                A device on your network wants to sign in as you. Approving lets it in immediately.
              </p>

              <dl className="mt-4 divide-y divide-white/[0.06] rounded-2xl border border-white/[0.07] bg-white/[0.02]">
                <Row label="Device" value={approval.label} />
                <Row label="Network" value={approval.ip ?? 'Unknown'} />
                <Row label="Requested" value={formatDateTime(approval.createdAt)} />
                <Row label="Expires" value={formatDateTime(approval.expiresAt)} />
              </dl>

              <div className="mt-4">
                <ApprovalActions approvalId={approval.id} />
              </div>

              <p className="mt-4 flex items-start gap-2 rounded-xl border border-gold/25 bg-gold/[0.07] px-3 py-2.5 text-[11px] leading-relaxed text-gold">
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Only approve if you started this sign-in. Denying keeps the other device signed out.
              </p>
            </>
          ) : (
            <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-white/10 bg-white/[0.02] px-3.5 py-3.5">
              {approval.status === 'approved' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-mint-300" />
              ) : approval.status === 'expired' ? (
                <Clock4 className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
              ) : (
                <ShieldX className="mt-0.5 h-4 w-4 shrink-0 text-coral" />
              )}
              <p className="text-[12px] leading-relaxed text-slate-300">
                {approval.status === 'approved'
                  ? 'This sign-in was already approved. The other device is signing in now.'
                  : approval.status === 'denied'
                    ? 'This sign-in was denied. The other device stayed signed out.'
                    : approval.status === 'cancelled'
                      ? 'The device that requested this sign-in cancelled it.'
                      : 'This request expired before it was confirmed. Ask the other device to try again.'}
              </p>
            </div>
          )}

          <Link
            href="/dashboard/security"
            className="mt-4 inline-flex items-center gap-1 text-[11px] text-mint-300/80 transition hover:text-mint-300"
          >
            Open security center →
          </Link>
        </div>

        <div className="mt-4 space-y-2 px-1">
          <p className="flex items-start gap-1.5 text-[10px] leading-relaxed text-slate-600">
            <Smartphone className="mt-0.5 h-3 w-3 shrink-0" />
            iOS never shows buttons on a web notification. Tap the notification (or long-press → View) to land on this
            screen; Android and desktop show Approve / Deny directly.
          </p>
          <p className="flex items-start gap-1.5 text-[10px] leading-relaxed text-slate-600">
            <Info className="mt-0.5 h-3 w-3 shrink-0" />
            Nothing is shared with the other device until you approve here.
          </p>
        </div>
      </div>
    </main>
  );
}
