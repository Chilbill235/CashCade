'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  PartyPopper,
  ShieldCheck,
  Sparkles,
} from '@/components/icons';
import { useLive } from '@/components/live-provider';
import { Badge } from '@/components/ui';
import { Confetti } from '@/components/confetti';
import { AppInstallPanel, VideoOfferPanel } from '@/components/offers/special-offer-panels';
import { GameOfferPanel } from '@/components/offers/game-offer-panel';
import { CATEGORY_LABEL, DIFFICULTY_TONE, QUESTION_SECONDS, type PublicOffer, type PublicStep } from '@/lib/offer-ui';
import { formatCents } from '@/lib/format';

type Stage = 'idle' | 'running' | 'submitting' | 'done';

/** Snapshot of an in-progress task so a reload never loses the runner state. */
type SavedTask = {
  stepIndex: number;
  answers: Record<string, number>;
  startedAt: number;
};

const taskKey = (slug: string) => `cashcade.task.${slug}`;

export function OfferDetail({ slug }: { slug: string }) {
  const { toast, refresh } = useLive();
  const [offer, setOffer] = useState<PublicOffer | null>(null);
  const [progress, setProgress] = useState<{ status: string; completedAt: string | null } | null>(null);
  const [loading, setLoading] = useState(true);
  const [stage, setStage] = useState<Stage>('idle');
  const [stepIndex, setStepIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [readLeft, setReadLeft] = useState(QUESTION_SECONDS);
  const [error, setError] = useState<string | null>(null);
  const [resumed, setResumed] = useState(false);
  const [qualified, setQualified] = useState(false);
  const [qualifyOpen, setQualifyOpen] = useState(false);
  const [qualifyAnswers, setQualifyAnswers] = useState<Record<string, number>>({});
  const [disqualified, setDisqualified] = useState<string | null>(null);
  const restoredRef = useRef(false);
  const [result, setResult] = useState<{
    payoutCents: number;
    streakBonusCents: number;
    streakDays: number;
    balanceCents: number;
    pendingReview?: boolean;
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/offers/${slug}`, { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error((await response.json().catch(() => ({})))?.error ?? 'Offer not found');
        return response.json();
      })
      .then((data) => {
        if (!active) return;
        setOffer(data.offer);
        setProgress(data.progress ?? null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  // Resume a task the server already sees as started (page reload, app switch,
  // back-navigation). Only a snapshot the server agrees with is restored.
  useEffect(() => {
    if (restoredRef.current) return;
    if (!offer || progress?.status !== 'started') return;
    restoredRef.current = true;
    try {
      const raw = localStorage.getItem(taskKey(slug));
      if (!raw) return;
      const saved = JSON.parse(raw) as SavedTask;
      if (typeof saved?.stepIndex !== 'number' || typeof saved?.startedAt !== 'number') return;
      if (saved.stepIndex < 0 || saved.stepIndex >= offer.steps.length) return;
      setStepIndex(saved.stepIndex);
      setAnswers(saved.answers && typeof saved.answers === 'object' ? saved.answers : {});
      setStartedAt(saved.startedAt);
      setStage('running');
      setResumed(true);
    } catch {
      /* corrupt snapshot — start fresh */
    }
  }, [offer, progress, slug]);

  // Persist the runner while it runs so tracking survives a reload.
  useEffect(() => {
    if (stage !== 'running' || !startedAt) return;
    try {
      localStorage.setItem(
        taskKey(slug),
        JSON.stringify({ stepIndex, answers, startedAt } satisfies SavedTask),
      );
    } catch {
      /* storage blocked */
    }
  }, [stage, startedAt, stepIndex, answers, slug]);

  const steps = offer?.steps ?? [];
  const step = steps[stepIndex];
  const totalSteps = steps.length;
  const progressPercent = totalSteps ? Math.round((stepIndex / totalSteps) * 100) : 0;

  useEffect(() => {
    if (stage !== 'running') return;
    const current = steps[stepIndex];
    if (!current) return;
    if (current.type === 'wait') {
      setRemaining(current.seconds);
      const started = Date.now();
      const timer = setInterval(() => {
        const left = Math.max(0, current.seconds - Math.floor((Date.now() - started) / 1000));
        setRemaining(left);
        if (left === 0) clearInterval(timer);
      }, 250);
      return () => clearInterval(timer);
    }
    // Every question holds for a short read-through so a quiz really takes the
    // time the offer card states instead of letting fast click-throughs pass.
    setReadLeft(QUESTION_SECONDS);
    const started = Date.now();
    const timer = setInterval(() => {
      const left = Math.max(0, QUESTION_SECONDS - Math.floor((Date.now() - started) / 1000));
      setReadLeft(left);
      if (left === 0) clearInterval(timer);
    }, 250);
    return () => clearInterval(timer);
  }, [stage, stepIndex, steps]);

  const canAdvance = useMemo(() => {
    if (!step) return false;
    if (step.type === 'wait') return remaining === 0;
    return answers[step.id] !== undefined && readLeft === 0;
  }, [step, remaining, readLeft, answers]);

  async function submitQualify() {
    if (!offer) return;
    setError(null);
    try {
      const response = await fetch(`/api/offers/${slug}/qualify`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ qualify: qualifyAnswers }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (String(data?.code ?? '') === 'disqualified_cooldown') {
          setDisqualified(
            data?.error ?? 'This study needs a different profile, so it is closed for you today.',
          );
          setQualifyOpen(false);
        }
        setError(data?.error ?? 'Could not check your answers.');
        return;
      }
      if (data?.qualified === false) {
        setDisqualified(
          data?.message ?? 'This study needs a different profile, so it is not available to you today.',
        );
        setQualifyOpen(false);
        return;
      }
      setQualified(true);
      const isTaskOffer = offer.kind !== 'game' && offer.kind !== 'app_store' && offer.kind !== 'video';
      if (isTaskOffer) void start();
    } catch {
      setError('Network error while checking your answers.');
    }
  }

  async function start(qualify?: Record<string, number>) {
    setError(null);
    try {
      const response = await fetch(`/api/offers/${slug}/start`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(qualify ? { qualify } : {}),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (String(data?.code ?? '') === 'disqualified_cooldown') {
          setDisqualified(data?.error ?? 'This study needs a different profile, so it is closed for you today.');
          setQualifyOpen(false);
        }
        setError(data?.error ?? 'Could not start this offer.');
        return;
      }
      if (data?.qualified === false) {
        setDisqualified(
          data?.message ?? 'This study needs a different profile, so it is not available to you today.',
        );
        setQualifyOpen(false);
        return;
      }
      try {
        localStorage.removeItem(taskKey(slug));
      } catch {
        /* storage blocked */
      }
      setStartedAt(Date.now());
      setStepIndex(0);
      setAnswers({});
      setStage('running');
      setResumed(false);
      toast('Task started. Take your time — fast submissions get rejected.', 'info', 'Good luck');
    } catch {
      setError('Network error. Try again.');
    }
  }

  async function submit() {
    if (!startedAt) return;
    setStage('submitting');
    setError(null);
    try {
      const response = await fetch(`/api/offers/${slug}/complete`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ answers, elapsedMs: Date.now() - startedAt }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.error ?? 'Verification failed. Please retry.');
        setStage('running');
        return;
      }
      try {
        localStorage.removeItem(taskKey(slug));
      } catch {
        /* storage blocked */
      }
      setResult(data.result);
      setStage('done');
      setResumed(false);
      setProgress({
        status: data.result.pendingReview ? 'pending_review' : 'completed',
        completedAt: new Date().toISOString(),
      });
      await refresh();
      if (data.result.pendingReview) {
        toast(
          `Submitted for review · ${formatCents(data.result.payoutCents)} pending`,
          'info',
          'Waiting for moderator',
          undefined,
          `offer-pending:${slug}`,
        );
      } else {
        toast(`+${formatCents(data.result.payoutCents)} credited`, 'success', 'Offer approved', undefined, `offer-credit:${slug}`, false, 'reward');
      }
    } catch {
      setError('Network error while submitting. Your task is still open — retry.');
      setStage('running');
    }
  }

  function next() {
    if (!canAdvance) return;
    if (stepIndex + 1 >= totalSteps) {
      void submit();
      return;
    }
    setStepIndex((index) => index + 1);
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-20 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading offer…
      </div>
    );
  }

  if (!offer) {
    return (
      <div className="card p-8 text-center">
        <p className="text-sm text-white">{error ?? 'Offer not found.'}</p>
        <Link href="/dashboard/offers" className="btn-ghost btn-sm mt-4">
          Back to the wall
        </Link>
      </div>
    );
  }

  const alreadyCompleted = progress?.status === 'completed' && !offer.repeatable;
  const pendingReview = progress?.status === 'pending_review';
  // A video session assigns 90–180 seconds at 3¢/second, so a single number in
  // the header would be wrong for almost every watch.
  const quizCount = offer.videoQuiz?.length ?? 0;
  const videoBaseCents = Math.max(30, Math.min(900, Math.round((offer.videoSeconds ?? 90) * 3)));
  const videoMaxCents = quizCount ? Math.round(videoBaseCents * 1.5) : 540;
  const payoutLabel =
    offer.kind === 'video'
      ? quizCount
        ? `up to ${formatCents(videoMaxCents)}`
        : `${formatCents(270)}–${formatCents(540)}`
      : formatCents(offer.payoutCents);

  return (
    <div className="space-y-5">
      <Link href="/dashboard/offers" className="inline-flex items-center gap-1.5 text-xs text-slate-500 transition hover:text-white">
        <ArrowLeft className="h-3.5 w-3.5" /> Offer wall
      </Link>

      <div className="card relative overflow-hidden p-4 sm:p-5">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full opacity-25 blur-3xl"
          style={{ background: offer.accent }}
        />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-5">
          <div className="flex min-w-0 items-start gap-3.5 sm:gap-4">
            <span
              className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-2xl shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12)] ring-1 ring-white/10 sm:h-16 sm:w-16 sm:text-3xl"
              style={{ background: `${offer.accent}24`, color: offer.accent }}
            >
              {offer.glyph}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone="slate">{CATEGORY_LABEL[offer.category] ?? offer.category}</Badge>
                <Badge tone={DIFFICULTY_TONE[offer.difficulty] ?? 'slate'}>{offer.difficulty}</Badge>
                {offer.repeatable && <Badge tone="blue">Daily</Badge>}
                {offer.premium && <Badge tone="gold">Premium</Badge>}
                {offer.hot && <Badge tone="coral">Hot</Badge>}
                {alreadyCompleted && <Badge tone="mint">Credited</Badge>}
                {pendingReview && <Badge tone="gold">Pending review</Badge>}
              </div>
              <h1 className="h-display mt-2 text-xl font-semibold leading-tight sm:text-[1.75rem]">{offer.title}</h1>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-slate-500 sm:text-sm">
                <span>{offer.brand}</span>
                <span className="h-1 w-1 rounded-full bg-slate-700" aria-hidden="true" />
                <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {offer.minutes} min</span>
                <span className="h-1 w-1 rounded-full bg-slate-700" aria-hidden="true" />
                <span>{offer.platform}</span>
              </p>
            </div>
          </div>

          {/* The payout sits in its own bordered row on phones instead of being
              squeezed beside the title, so the amount never truncates. */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-mint-400/15 bg-gradient-to-br from-mint-400/[0.09] to-transparent px-4 py-3 sm:min-w-[9.5rem] sm:flex-col sm:items-end sm:justify-center sm:rounded-2xl sm:border sm:px-4 sm:py-3 sm:text-right">
            <p className="label">Payout</p>
            <div className="text-right">
              <p className="num text-2xl font-semibold leading-none text-mint-300 sm:text-[1.9rem]">{payoutLabel}</p>
              <p className="mt-1.5 text-[10px] text-slate-500 sm:text-[11px]">
                {offer.kind === 'video'
                  ? quizCount
                    ? `base ${formatCents(videoBaseCents)} + up to 50% quiz bonus`
                    : '3¢ per second watched'
                  : `+${Math.round(offer.payoutCents / 10)} XP`}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-5 grid-cols-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <div className="card p-5">
            <p className="label">About this offer</p>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">{offer.description}</p>

            <div className="mt-5">
              <p className="label">Requirements</p>
              <ul className="mt-2 space-y-2">
                {offer.requirements.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-xs text-slate-400">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint-400/80" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="card p-5">
            <p className="label">How verification works</p>
            <div className="mt-3 space-y-3">
              {(offer.kind === 'game'
                ? [
                    ['Built-in game', 'The game runs inside Cashcade — no App Store download or Apple SDK is needed.'],
                    ['Server-tracked progress', 'Install, open and every level completion are recorded by our server with real elapsed play time.'],
                    ['Ordered levels', 'Levels must be completed in order; skipped or instant levels are rejected.'],
                    ['Idempotent credit', 'One credit per offer, enforced in Postgres.'],
                  ]
                : offer.kind === 'app_store'
                ? [
                    ['Tracked redirect', 'The App Store link is issued by Cashcade and logs the click before leaving.'],
                    [
                      'Signed install report',
                      'The app (signed SDK) or its attribution partner reports the install and first open. A store click alone is not an install.',
                    ],
                    ['No browser claims', 'Nothing the browser sends can unlock the payout, so claiming without installing fails verification.'],
                    ['Idempotent credit', 'One credit per offer, enforced in Postgres.'],
                  ]
                : offer.kind === 'video'
                  ? [
                      ['Server wall clock', 'Watched time is measured against real elapsed server time.'],
                      ['Player heartbeats', 'Only forward playback while the tab is visible counts.'],
                      ['Anti-seek', 'Position jumps and background playback never add time.'],
                      ['Automatic credit', 'Completion fires on the server the moment both clocks are satisfied.'],
                    ]
                  : [
                      ['Server-side answer keys', 'Quiz keys never reach the browser. The API grades your submission.'],
                      ['Elapsed-time checks', 'Completions faster than a real read-through are rejected automatically.'],
                      ['Idempotent credit', 'One credit per offer (or per day for daily offers), enforced in Postgres.'],
                      ['Instant ledger entry', 'Your balance, XP and notification update over the live stream.'],
                    ]
              ).map(([title, body]) => (
                <div key={title} className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-plum-300" />
                  <div>
                    <p className="text-xs font-medium text-white">{title}</p>
                    <p className="text-[11px] leading-relaxed text-slate-500">{body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div data-tour="offer-start" className="card h-fit overflow-hidden lg:sticky lg:top-20">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-3.5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-mint-300" />
              <p className="text-sm font-semibold text-white">Task runner</p>
            </div>
            <span className="text-[11px] text-slate-500">
              {offer.kind === 'game'
                ? 'Built-in game'
                : offer.kind === 'app_store'
                ? 'Tracked install'
                : offer.kind === 'video'
                  ? 'Tracked watch'
                  : stage === 'running'
                    ? `${stepIndex + 1} / ${totalSteps}`
                    : `Task · ${totalSteps} steps`}
            </span>
          </div>

          {stage === 'running' && (
            <div className="h-1 bg-white/[0.05]">
              <div
                className="h-full rounded-r-full bg-gradient-to-r from-mint-500 via-mint-300 to-plum-300 transition-[width] duration-500 ease-out"
                style={{ width: `${Math.max(5, progressPercent)}%` }}
              />
            </div>
          )}

          <div className="p-5">
            {stage === 'idle' && (
              <div>
                {alreadyCompleted ? (
                  <div className="rounded-xl border border-mint-400/25 bg-mint-400/[0.07] p-4">
                    <div className="flex items-center gap-2 text-mint-300">
                      <BadgeCheck className="h-4 w-4" />
                      <p className="text-sm font-semibold">Already credited</p>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-400">
                      You completed this offer{progress?.completedAt ? ` on ${new Date(progress.completedAt).toLocaleDateString()}` : ''}.
                      Try a daily offer to keep your streak alive.
                    </p>
                    <Link href="/dashboard/offers" className="btn-ghost btn-sm mt-3">
                      Find another offer
                    </Link>
                  </div>
                ) : pendingReview ? (
                  <div className="rounded-xl border border-gold/25 bg-gold/[0.07] p-4">
                    <div className="flex items-center gap-2 text-gold">
                      <BadgeCheck className="h-4 w-4" />
                      <p className="text-sm font-semibold">Submitted — waiting for review</p>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                      Your submission passed verification. A moderator will confirm it and the{' '}
                      {formatCents(offer.payoutCents)} credit will land in your balance. You can browse other offers while
                      it is reviewed.
                    </p>
                    <Link href="/dashboard/offers" className="btn-ghost btn-sm mt-3">
                      Find another offer
                    </Link>
                  </div>
                ) : offer.qualify?.length && !qualified ? (
                  <div>
                    {disqualified ? (
                      <div className="rounded-xl border border-gold/25 bg-gold/[0.07] p-4">
                        <p className="text-sm font-semibold text-gold">Not a match for this study</p>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{disqualified}</p>
                        <Link href="/dashboard/offers" className="btn-ghost btn-sm mt-3">
                          Browse other offers
                        </Link>
                      </div>
                    ) : !qualifyOpen ? (
                      <>
                        <div className="flex items-start gap-2.5 rounded-xl border border-plum-500/25 bg-plum-500/[0.07] px-3.5 py-3">
                          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-plum-300" />
                          <p className="text-[11px] leading-relaxed text-slate-400">
                            This offer starts with a short{' '}
                            <span className="font-semibold text-slate-200">pre-qualification check</span> (
                            {(offer.qualify ?? []).length} questions), just like a real survey panel. Matching
                            profiles continue straight into the offer.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setQualifyOpen(true)}
                          className="btn-primary mt-4 w-full py-3"
                        >
                          Start screening check
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      </>
                    ) : (
                      <div className="animate-fade-up">
                        <div className="flex items-center justify-between gap-2">
                          <p className="label">Pre-qualification</p>
                          <button
                            type="button"
                            onClick={() => {
                              setQualifyOpen(false);
                              setError(null);
                            }}
                            className="text-[11px] font-medium text-slate-400 hover:text-white"
                          >
                            Cancel
                          </button>
                        </div>
                        <div className="mt-3 space-y-3">
                          {(offer.qualify ?? []).map((question) => (
                            <div key={question.id}>
                              <p className="text-[12.5px] font-medium text-slate-200">{question.prompt}</p>
                              <div className="mt-2 space-y-1.5">
                                {question.options.map((option, index) => {
                                  const selected = qualifyAnswers[question.id] === index;
                                  return (
                                    <button
                                      key={option}
                                      type="button"
                                      aria-pressed={selected}
                                      onClick={() =>
                                        setQualifyAnswers((prev) => ({ ...prev, [question.id]: index }))
                                      }
                                      className={`quiz-option !py-2.5 ${selected ? 'quiz-option-active' : 'quiz-option-idle'}`}
                                    >
                                      <span className={`quiz-check ${selected ? 'quiz-check-on' : 'quiz-check-off'}`}>
                                        <Check className="h-3 w-3" />
                                      </span>
                                      <span className="min-w-0 flex-1 text-[12.5px]">{option}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                        {error && (
                          <div className="mt-3 rounded-xl border border-coral/30 bg-coral/10 px-3 py-2.5 text-[11px] leading-relaxed text-coral">
                            {error}
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => void submitQualify()}
                          disabled={(offer.qualify ?? []).some(
                            (question) => qualifyAnswers[question.id] === undefined,
                          )}
                          className="btn-primary mt-4 w-full py-3"
                        >
                          Check eligibility &amp; continue
                          <ArrowRight className="h-4 w-4" />
                        </button>
                        <p className="mt-2.5 text-center text-[10px] leading-relaxed text-slate-600">
                          Answers are checked on the server. A profile that does not match is closed for this offer.
                        </p>
                      </div>
                    )}
                  </div>
                ) : offer.kind === 'game' ? (
                  <GameOfferPanel offer={offer} />
                ) : offer.kind === 'app_store' ? (
                  <AppInstallPanel offer={offer} />
                ) : offer.kind === 'video' ? (
                  <VideoOfferPanel offer={offer} />
                ) : (
                  <>
                    <p className="text-sm leading-relaxed text-slate-400">
                      This task is verified server-side. Answers are graded in the API, timing is checked, and the
                      credit lands in your ledger the moment it passes.
                    </p>
                    <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                      {[
                        ['Payout', formatCents(offer.payoutCents)],
                        ['Time', `${offer.minutes} min`],
                        ['XP', `+${Math.round(offer.payoutCents / 10)}`],
                      ].map(([label, value]) => (
                        <div key={label} className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-2 py-2.5">
                          <p className="text-[10px] uppercase tracking-[0.1em] text-slate-600">{label}</p>
                          <p className="num mt-0.5 text-xs font-semibold text-white">{value}</p>
                        </div>
                      ))}
                    </div>
                    {error && (
                      <div className="mt-4 rounded-xl border border-coral/30 bg-coral/10 px-3 py-2.5 text-[11px] leading-relaxed text-coral">
                        {error}
                      </div>
                    )}
                    <button type="button" onClick={() => void start()} className="btn-primary mt-4 w-full py-3">
                      Start task
                      <ArrowRight className="h-4 w-4" />
                    </button>
                    <p className="mt-3 flex items-center justify-center gap-1.5 text-[10px] text-slate-600">
                      <Lock className="h-3 w-3" /> Answers are graded server-side
                    </p>
                  </>
                )}
              </div>
            )}

            {stage === 'running' && step && (
              <div key={`${step.id}-${stepIndex}`} className="animate-step-in">
                {resumed && (
                  <p className="mb-3 flex items-center gap-1.5 rounded-lg border border-mint-400/25 bg-mint-400/[0.07] px-2.5 py-1.5 text-[10px] font-medium text-mint-300">
                    <Check className="h-3 w-3 shrink-0" />
                    Resumed where you left off — step {stepIndex + 1} of {totalSteps}
                  </p>
                )}

                {/* Step rail: numbered dots show progress through the whole task. */}
                <div className="flex items-center" aria-hidden="true">
                  {steps.map((item, index) => (
                    <div key={item.id} className="flex flex-1 items-center last:flex-none">
                      <span
                        className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[10px] font-semibold transition-all duration-300 ${
                          index < stepIndex
                            ? 'border-mint-400/60 bg-mint-400/20 text-mint-300'
                            : index === stepIndex
                              ? 'border-mint-400 bg-mint-400 text-ink-950 shadow-[0_0_0_4px_rgba(78,242,192,0.14)]'
                              : 'border-white/10 bg-white/[0.03] text-slate-600'
                        }`}
                      >
                        {index < stepIndex ? <Check className="h-3 w-3" /> : index + 1}
                      </span>
                      {index < steps.length - 1 && (
                        <span
                          className={`mx-1.5 h-px flex-1 transition-colors duration-500 ${
                            index < stepIndex ? 'bg-mint-400/50' : 'bg-white/10'
                          }`}
                        />
                      )}
                    </div>
                  ))}
                </div>

                <div className="mt-3.5 flex items-center gap-2 text-[11px] text-slate-500">
                  {step.type === 'wait' ? <Clock className="h-3.5 w-3.5" /> : <BadgeCheck className="h-3.5 w-3.5" />}
                  Step {stepIndex + 1} of {totalSteps}
                  <span className="ml-auto text-[10px] text-slate-600">saved automatically</span>
                </div>
                <h2 className="mt-2 text-[15px] font-medium leading-snug text-white sm:text-base">{step.prompt}</h2>

                {step.type === 'wait' ? (
                  <div className="mt-6 flex flex-col items-center">
                    <div className="relative grid h-32 w-32 place-items-center">
                      <span
                        aria-hidden="true"
                        className="absolute inset-3 rounded-full bg-mint-400/10 blur-xl animate-glow-breathe"
                      />
                      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
                        <circle cx="50" cy="50" r="44" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="5" />
                        <circle
                          cx="50"
                          cy="50"
                          r="44"
                          fill="none"
                          stroke="#4ef2c0"
                          strokeWidth="5"
                          strokeLinecap="round"
                          strokeDasharray={2 * Math.PI * 44}
                          strokeDashoffset={2 * Math.PI * 44 * (1 - (step.seconds - remaining) / step.seconds)}
                          className="transition-all duration-300 ease-linear"
                        />
                      </svg>
                      <span className="num relative text-3xl font-semibold text-white">{remaining}s</span>
                    </div>
                    <p className="mt-4 text-center text-[11px] text-slate-500">
                      {remaining > 0 ? 'Keep this tab open — tracking is active.' : 'Verified. Continue when ready.'}
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="mt-4 space-y-2">
                      {step.options.map((option, index) => {
                        const selected = answers[step.id] === index;
                        return (
                          <button
                            key={option}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => setAnswers((prev) => ({ ...prev, [step.id]: index }))}
                            className={`quiz-option ${selected ? 'quiz-option-active' : 'quiz-option-idle'}`}
                          >
                            <span className={`quiz-check ${selected ? 'quiz-check-on' : 'quiz-check-off'}`}>
                              <Check className="h-3 w-3" />
                            </span>
                            <span className="min-w-0 flex-1">{option}</span>
                          </button>
                        );
                      })}
                    </div>
                    {readLeft > 0 && (
                      <div className="mt-3 flex items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2 text-[11px] text-slate-400">
                        <Clock className="h-3.5 w-3.5 shrink-0 text-mint-300/80" />
                        <span className="min-w-0 flex-1">Take a moment to read — {readLeft}s</span>
                        <span className="h-1 w-16 overflow-hidden rounded-full bg-white/10">
                          <span
                            className="block h-full rounded-full bg-mint-400 transition-[width] duration-300"
                            style={{ width: `${Math.round(((QUESTION_SECONDS - readLeft) / QUESTION_SECONDS) * 100)}%` }}
                          />
                        </span>
                      </div>
                    )}
                  </>
                )}

                {error && (
                  <div className="mt-4 rounded-xl border border-coral/30 bg-coral/10 px-3 py-2.5 text-[11px] leading-relaxed text-coral">
                    {error}
                  </div>
                )}

                <button type="button" onClick={next} disabled={!canAdvance} className="btn-primary mt-5 w-full py-3">
                  {step.type !== 'wait' && readLeft > 0 ? (
                    <>
                      <Clock className="h-4 w-4" />
                      Read for {readLeft}s
                    </>
                  ) : stepIndex + 1 >= totalSteps ? (
                    <>
                      Submit for review
                      <ArrowRight className="h-4 w-4" />
                    </>
                  ) : (
                    <>
                      Continue
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            )}

            {stage === 'submitting' && (
              <div className="flex flex-col items-center py-10">
                <Loader2 className="h-6 w-6 animate-spin text-mint-300" />
                <p className="mt-3 text-sm text-white">Verifying with the offer engine…</p>
                <p className="mt-1 text-[11px] text-slate-500">Checking answers, timing and duplicate credits</p>
              </div>
            )}

            {stage === 'done' && result && (
              <div className="relative animate-fade-up">
                {!result.pendingReview && <Confetti />}
                <div className="flex flex-col items-center text-center">
                  <span
                    className={`grid h-14 w-14 place-items-center rounded-2xl animate-pulse-ring ${
                      result.pendingReview ? 'bg-gold/15 text-gold' : 'bg-mint-400/15 text-mint-300'
                    }`}
                  >
                    {result.pendingReview ? <ShieldCheck className="h-6 w-6" /> : <PartyPopper className="h-6 w-6" />}
                  </span>
                  <h2 className="h-display mt-4 text-xl font-semibold">
                    {result.pendingReview ? 'Submitted for review' : 'Credited instantly'}
                  </h2>
                  <p className={`num mt-1 text-3xl font-semibold ${result.pendingReview ? 'text-gold' : 'text-mint-300'}`}>
                    {result.pendingReview ? formatCents(result.payoutCents) : `+${formatCents(result.payoutCents + result.streakBonusCents)}`}
                  </p>
                  {result.pendingReview ? (
                    <p className="mt-2 max-w-xs text-xs leading-relaxed text-slate-400">
                      Pending moderator confirmation. The credit lands automatically once it is approved; no balance was
                      added yet.
                    </p>
                  ) : (
                    <>
                      {result.streakBonusCents > 0 && (
                        <p className="mt-1 text-[11px] text-gold">
                          includes {formatCents(result.streakBonusCents)} for a {result.streakDays}-day streak
                        </p>
                      )}
                      <p className="mt-2 text-xs text-slate-500">
                        New balance: {formatCents(result.balanceCents)} · {result.streakDays} day streak
                      </p>
                    </>
                  )}
                </div>

                <div className="mt-5 space-y-2">
                  {!result.pendingReview && (
                    <Link href="/dashboard/cashout" className="btn-primary w-full py-2.5">
                      Cash out in crypto
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  )}
                  <Link href="/dashboard/offers" className={`${result.pendingReview ? 'btn-primary' : 'btn-ghost'} w-full py-2.5`}>
                    Next offer
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
