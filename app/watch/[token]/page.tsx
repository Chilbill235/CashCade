import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AlertTriangle, ArrowLeft, CheckCircle2, Clock, ShieldCheck } from 'lucide-react';
import { requireEarningPage } from '@/lib/earning-guard';
import { getVideoSessionByToken, VIDEO_LIBRARY } from '@/lib/video';
import { findOffer } from '@/lib/offers/catalog';
import { VideoWatch } from '@/components/video-watch';
import { LiveProvider } from '@/components/live-provider';
import { getWalletSnapshot } from '@/lib/wallet';
import { formatCents } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Tracked watch', robots: { index: false, follow: false } };

export default async function WatchPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const account = await requireEarningPage(`/watch/${token}`);

  const session = await getVideoSessionByToken(token);
  if (!session || session.account_id !== account.id) {
    return (
      <Shell>
        <div className="card p-6 text-center">
          <AlertTriangle className="mx-auto h-6 w-6 text-gold" />
          <h1 className="h-display mt-3 text-xl font-semibold">This watch link is not valid</h1>
          <p className="mt-2 text-xs leading-relaxed text-slate-500">
            It may have expired, or it belongs to another account. Start the video offer from your own offer wall to
            get a fresh tracked link.
          </p>
          <Link href="/dashboard/offers" className="btn-primary mt-4 px-5 py-2.5">
            Back to offers
          </Link>
        </div>
      </Shell>
    );
  }

  const offer = findOffer(String(session.offer_id));
  const clip = VIDEO_LIBRARY.find((video) => video.id === String(session.video_id));
  const required = Number(session.required_seconds ?? 30);
  const watched = Number(session.watched_seconds ?? 0);
  const snapshot = await getWalletSnapshot(account.id);

  if (session.completed_at || session.status === 'completed') {
    return (
      <Shell>
        <div className="card p-6 text-center">
          <CheckCircle2 className="mx-auto h-6 w-6 text-mint-300" />
          <h1 className="h-display mt-3 text-xl font-semibold">This watch is already credited</h1>
          <p className="mt-2 text-xs text-slate-500">
            {session.video_title} · {required}s verified
            {offer ? ` · ${formatCents(offer.payoutCents)} paid` : ''}.
          </p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link href="/dashboard/rewards" className="btn-primary px-5 py-2.5">
              View ledger
            </Link>
            <Link href="/dashboard/offers" className="btn-ghost px-5 py-2.5">
              More offers
            </Link>
          </div>
        </div>
      </Shell>
    );
  }

  return (
    <LiveProvider initial={snapshot}>
      <Shell>
        <div className="mx-auto max-w-2xl">
        <div className="mb-3 flex items-center justify-between">
          <Link
            href={`/dashboard/offers/${session.offer_id}`}
            className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 transition hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Offer details
          </Link>
          <span className="flex items-center gap-1.5 text-[10px] text-slate-600">
            <ShieldCheck className="h-3 w-3" /> tracked by Cashcade
          </span>
        </div>
          <VideoWatch
            token={token}
            videoId={String(session.video_id)}
            title={String(session.video_title)}
            channel={clip?.channel ?? 'YouTube'}
            requiredSeconds={required}
            initialWatched={watched}
            payoutCents={offer?.payoutCents ?? 0}
          />
        </div>
      </Shell>
    </LiveProvider>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-dvh overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] grid-lines opacity-25" />
      <div className="relative mx-auto w-full max-w-3xl px-4 py-6 sm:px-6">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-mint-400 font-display text-lg font-bold text-ink-950">
            C
          </span>
          <span className="h-display text-lg font-semibold">Cashcade</span>
          <span className="ml-auto flex items-center gap-1.5 text-[10px] text-slate-600">
            <Clock className="h-3 w-3" /> watch verification
          </span>
        </Link>
        <div className="mt-8">{children}</div>
      </div>
    </div>
  );
}
