import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { CheckCircle2, ShieldAlert, ShieldCheck, ShieldX } from 'lucide-react';
import { getSessionAccount } from '@/lib/auth';
import { getApprovalByToken } from '@/lib/approvals';
import { ApprovalActions } from '@/components/auth/approval-actions';
import { formatDateTime } from '@/lib/format';

export const metadata: Metadata = {
  title: 'Approve sign-in',
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';

/**
 * Landing page for a sign-in approval. This is what a long-pressed push
 * notification opens on iPhone, where Safari does not render action buttons.
 */
export default async function ApprovePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const account = await getSessionAccount().catch(() => null);
  if (!account) redirect(`/login?next=${encodeURIComponent(`/approve/${token}`)}`);

  const approval = await getApprovalByToken(token).catch(() => null);

  const wrongAccount = approval && approval.accountId !== account.id;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-10">
      <div className="rounded-3xl border border-white/[0.08] bg-ink-900/70 p-5 shadow-[0_30px_90px_-50px_rgba(0,0,0,0.9)] backdrop-blur-sm">
        <div className="flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-mint-400/10 text-mint-300">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-semibold text-white">Sign-in approval</p>
            <p className="text-[11px] text-slate-500">Signed in as {account.username}</p>
          </div>
        </div>

        {!approval ? (
          <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-3 text-xs leading-relaxed text-slate-400">
            This request no longer exists. If you are still trying to sign in on another device, go back there and try
            again.
          </div>
        ) : wrongAccount ? (
          <div className="mt-4 rounded-xl border border-coral/30 bg-coral/10 px-3 py-3 text-xs leading-relaxed text-coral">
            This request belongs to a different account. Sign in as the account that requested it.
          </div>
        ) : approval.status === 'pending' ? (
          <>
            <p className="mt-4 text-sm leading-relaxed text-slate-300">
              {approval.label} is trying to sign in from{' '}
              <span className="text-white">{approval.ip ?? 'an unknown address'}</span>.
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Requested {formatDateTime(approval.createdAt)} · expires {formatDateTime(approval.expiresAt)}
            </p>
            <div className="mt-4">
              <ApprovalActions approvalId={approval.id} />
            </div>
            <p className="mt-4 flex items-start gap-2 rounded-xl border border-gold/25 bg-gold/[0.07] px-3 py-2.5 text-[11px] leading-relaxed text-gold">
              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Only approve if you started this sign-in. Denying it keeps the new device signed out.
            </p>
          </>
        ) : (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-3 text-xs leading-relaxed text-slate-400">
            {approval.status === 'approved' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-mint-300" />
            ) : (
              <ShieldX className="mt-0.5 h-4 w-4 shrink-0 text-coral" />
            )}
            {approval.status === 'approved'
              ? 'This sign-in was already approved.'
              : approval.status === 'denied'
                ? 'This sign-in was denied.'
                : approval.status === 'cancelled'
                  ? 'The device that requested this sign-in cancelled it.'
                  : 'This request expired before it was confirmed.'}
          </div>
        )}

        <Link
          href="/dashboard/security"
          className="mt-4 inline-flex text-[11px] text-mint-300/80 hover:text-mint-300"
        >
          Open security center →
        </Link>
      </div>
    </main>
  );
}
