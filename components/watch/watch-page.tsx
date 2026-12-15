import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { AlertTriangle, ArrowLeft, CheckCircle2, Clock, ShieldCheck } from 'lucide-react';
import { requireEarningPage } from '@/lib/earning-guard';
import { one } from '@/lib/db';
import {
  getVideoSessionByToken,
  publicVideoQuiz,
  VIDEO_LIBRARY,
  videoPayoutCents,
  videoRewardCents,
  videoWatchPath,
  type VideoWatchKind,
} from '@/lib/video';
import { findOffer } from '@/lib/offers/catalog';
import { VideoWatch } from '@/components/video-watch';
import { LiveProvider } from '@/components/live-provider';
import { getWalletSnapshot } from '@/lib/wallet';
import { formatCents, formatDateTime } from '@/lib/format';
import { LiveTime } from '@/components/ui/live-time';

function decodeSegments(path: string[] | undefined): string[] {
  return (path ?? []).map((segment) => {
    try {
      return decodeURIComponent(segment);
    } catch {
      return segment;
    }
  });
}

/** Server route wrapper shared by /watch/video/... and /watch/movie/.... */
export async function WatchRoute({ kind, path }: { kind: VideoWatchKind; path: string[] | undefined }) {
  const segments = decodeSegments(path);
  if (!segments.length || segments.length > 2) notFound();
  const token = segments[segments.length - 1];
  if (!token) notFound();
  const requestedPath = `/watch/${kind}/${segments.join('/')}`;

  // Canonical URLs include the offer name. Short links such as
  // /watch/video/<token> redirect to the full readable form.
  const routeSession = await getVideoSessionByToken(token).catch(() => null);
  const routeOffer = routeSession ? findOffer(String(routeSession.offer_id)) : undefined;
  const canonicalPath = routeSession
    ? videoWatchPath(routeOffer, String(routeSession.offer_id), token)
    : null;
  if (canonicalPath && requestedPath !== canonicalPath) redirect(canonicalPath);

  return <WatchPageContent token={token} nextPath={canonicalPath ?? requestedPath} />;
}

/** Shared tracked watch page for canonical video and movie URLs. */
export async function WatchPageContent({ token, nextPath }: { token: string; nextPath: string }) {
  const account = await requireEarningPage(nextPath);
  const session = await getVideoSessionByToken(token);
  if (!session || session.account_id !== account.id) {
    return (
      <Shell>
        <div className="card glow-ring p-6 text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-gold/25 bg-gold/10 text-gold">
            <AlertTriangle className="h-5 w-5" />
          </span>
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
  const answers =
    session.quiz_answers && typeof session.quiz_answers === 'object'
      ? (session.quiz_answers as Record<string, { option: number; correct: boolean; atSecond: number; shownAt: string | null; answeredAt: string }>)
      : {};
  const payout = videoPayoutCents(offer, required, answers);
  const checkpoints = publicVideoQuiz(offer);

  // The daily offer is credited once a day: a second tracked link from earlier
  // today must not open the player, because nothing could be paid for it.
  const creditedTodayRow =
    offer?.repeatable === 'daily'
      ? await one<{ credited: boolean }>(
          `select exists(
             select 1 from offer_progress
              where account_id = $1 and offer_id = $2 and status = 'completed' and completed_at >= current_date
           ) as credited`,
          [account.id, String(session.offer_id)],
        ).catch(() => null)
      : null;
  const creditedToday = creditedTodayRow?.credited === true;

  if (creditedToday) {
    const resetsAt = new Date();
    resetsAt.setUTCHours(24, 0, 0, 0);
    return (
      <Shell>
        <div className="card glow-ring p-6 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-mint-400/15 text-mint-300">
            <CheckCircle2 className="h-7 w-7" />
          </span>
          <h1 className="h-display mt-4 text-xl font-semibold">Already credited today</h1>
          <p className="mt-2 text-xs leading-relaxed text-slate-500">
            {offer?.title ?? 'This daily offer'} has already been paid on this account today. Watching again would not
            credit anything, so the player is closed.
          </p>
          <p className="mt-3 inline-flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-gold/25 bg-gold/[0.08] px-3 py-1 text-[11px] text-gold">
            <Clock className="h-3 w-3 shrink-0" />
            <span>Next watch unlocks {formatDateTime(resetsAt.toISOString())}</span>
            <span className="text-gold/60">(<LiveTime iso={resetsAt.toISOString()} />)</span>
          </p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link href="/dashboard/offers" className="btn-primary px-5 py-2.5">
              More offers
            </Link>
            <Link href="/dashboard" className="btn-ghost px-5 py-2.5">
              Dashboard
            </Link>
          </div>
        </div>
      </Shell>
    );
  }

  const snapshot = await getWalletSnapshot(account.id);

  if (session.completed_at || session.status === 'completed') {
    const paid = videoRewardCents(required) + Math.max(0, payout - videoRewardCents(required));
    return (
      <Shell>
        <div className="card glow-ring p-6 text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-mint-400/25 bg-mint-400/10 text-mint-300">
            <CheckCircle2 className="h-5 w-5" />
          </span>
          <h1 className="h-display mt-3 text-xl font-semibold">This watch is already credited</h1>
          <p className="mt-2 text-xs text-slate-500">
            {session.video_title} · {required}s verified
            {checkpoints.length ? ` · ${answers && Object.keys(answers).length}/${checkpoints.length} questions answered` : ''} ·{' '}
            {formatCents(paid)} paid.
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
            initialAnswers={answers}
            checkpoints={checkpoints}
            payoutCents={payout}
            maxPayoutCents={videoRewardCents(required) + Math.round(videoRewardCents(required) * 0.5)}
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
      <div className="pointer-events-none absolute left-1/2 top-0 h-72 w-72 -translate-x-1/2 -translate-y-1/3 rounded-full bg-mint-400/[0.10] blur-3xl" aria-hidden="true" />
      <div className="relative mx-auto w-full max-w-3xl px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-6">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-mint-300 to-mint-500 font-display text-lg font-bold text-ink-950 shadow-glow">
            C
          </span>
          <span className="h-display text-lg font-semibold">Cashcade</span>
          <span className="ml-auto flex items-center gap-1.5 text-[10px] text-slate-600">
            <Clock className="h-3 w-3" /> watch verification
          </span>
        </Link>
        <div className="mt-5 sm:mt-8">{children}</div>
      </div>
    </div>
  );
}
