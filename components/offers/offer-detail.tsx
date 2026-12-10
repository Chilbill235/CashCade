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
} from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { Badge } from '@/components/ui';
import { Confetti } from '@/components/confetti';
import { AppInstallPanel, VideoOfferPanel } from '@/components/offers/special-offer-panels';
import { CATEGORY_LABEL, DIFFICULTY_TONE, type PublicOffer, type PublicStep } from '@/lib/offer-ui';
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
  const [error, setError] = useState<string | null>(null);
  const [resumed, setResumed] = useState(false);
  const restoredRef = useRef(false);
  const [result, setResult] = useState<{
    payoutCents: number;
    streakBonusCents: number;
    streakDays: number;
    balanceCents: number;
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
    if (!current || current.type !== 'wait') return;
    setRemaining(current.seconds);
    const started = Date.now();
    const timer = setInterval(() => {
      const left = Math.max(0, current.seconds - Math.floor((Date.now() - started) / 1000));
      setRemaining(left);
      if (left === 0) clearInterval(timer);
    }, 250);
    return () => clearInterval(timer);
  }, [stage, stepIndex, steps]);

  const canAdvance = useMemo(() => {
    if (!step) return false;
    if (step.type === 'wait') return remaining === 0;
    return answers[step.id] !== undefined;
  }, [step, remaining, answers]);

  async function start() {
    setError(null);
    try {
      const response = await fetch(`/api/offers/${slug}/start`, { method: 'POST' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.error ?? 'Could not start this offer.');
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
      setProgress({ status: 'completed', completedAt: new Date().toISOString() });
      await refresh();
      toast(`+${formatCents(data.result.payoutCents)} credited`, 'success', 'Offer approved', undefined, `offer-credit:${slug}`);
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
  // A video session assigns 20–90 seconds at 3¢/second, so a single number in
  // the header would be wrong for almost every watch.
  const payoutLabel =
    offer.kind === 'video' ? `${formatCents(60)}–${formatCents(270)}` : formatCents(offer.payoutCents);

  return (
    <div className="space-y-5">
      <Link href="/dashboard/offers" className="inline-flex items-center gap-1.5 text-xs text-slate-500 transition hover:text-white">
        <ArrowLeft className="h-3.5 w-3.5" /> Offer wall
      </Link>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="flex min-w-0 items-start gap-3 sm:gap-4">
          <span
            className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-xl sm:h-14 sm:w-14 sm:text-2xl"
            style={{ background: `${offer.accent}1f`, color: offer.accent }}
          >
            {offer.glyph}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="slate">{CATEGORY_LABEL[offer.category] ?? offer.category}</Badge>
              <Badge tone={DIFFICULTY_TONE[offer.difficulty] ?? 'slate'}>{offer.difficulty}</Badge>
              {offer.repeatable && <Badge tone="blue">Daily</Badge>}
              {offer.premium && <Badge tone="gold">Premium</Badge>}
              {alreadyCompleted && <Badge tone="mint">Credited</Badge>}
            </div>
            <h1 className="h-display mt-1.5 text-xl font-semibold leading-tight sm:mt-2 sm:text-3xl">{offer.title}</h1>
            <p className="mt-1 truncate text-[12px] text-slate-500 sm:text-sm">
              {offer.brand} · {offer.minutes} min · {offer.platform}
            </p>
          </div>
        </div>

        {/* The payout sits in its own bordered row on phones instead of being
            squeezed beside the title, so the amount never truncates. */}
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-2.5 sm:block sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0 sm:text-right">
          <p className="label">Payout</p>
          <div className="text-right">
            <p className="num text-2xl font-semibold leading-none text-mint-300 sm:text-3xl">{payoutLabel}</p>
            <p className="mt-1 text-[10px] text-slate-600 sm:text-[11px]">
              {offer.kind === 'video' ? '3¢ per second watched' : `+${Math.round(offer.payoutCents / 10)} XP`}
            </p>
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
              {(offer.kind === 'app_store'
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
              {offer.kind === 'app_store'
                ? 'Tracked install'
                : offer.kind === 'video'
                  ? 'Tracked watch'
                  : stage === 'running'
                    ? `${stepIndex + 1} / ${totalSteps}`
                    : `Task · ${totalSteps} steps`}
            </span>
          </div>

          {stage === 'running' && <div className="h-0.5 bg-white/[0.06]"><div className="h-full bg-mint-400 transition-all" style={{ width: `${progressPercent}%` }} /></div>}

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
                    <button type="button" onClick={start} className="btn-primary mt-4 w-full py-3">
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

                {/* Step rail: every stage of the task stays visible while it runs. */}
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  {steps.map((item, index) => (
                    <span
                      key={item.id}
                      className={`h-1 flex-1 rounded-full transition-all duration-500 ${
                        index < stepIndex
                          ? 'bg-mint-400/60'
                          : index === stepIndex
                            ? 'bg-mint-400 animate-glow'
                            : 'bg-white/10'
                      }`}
                    />
                  ))}
                </div>

                <div className="mt-3 flex items-center gap-2 text-[11px] text-slate-500">
                  {step.type === 'wait' ? <Clock className="h-3.5 w-3.5" /> : <BadgeCheck className="h-3.5 w-3.5" />}
                  Step {stepIndex + 1} of {totalSteps}
                  <span className="ml-auto text-[10px] text-slate-600">saved automatically</span>
                </div>
                <h2 className="mt-2 text-base font-medium leading-snug text-white">{step.prompt}</h2>

                {step.type === 'wait' ? (
                  <div className="mt-6 flex flex-col items-center">
                    <div className="relative grid h-28 w-28 place-items-center">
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
                          className="transition-all duration-300"
                        />
                      </svg>
                      <span className="num text-2xl font-semibold text-white">{remaining}s</span>
                    </div>
                    <p className="mt-4 text-center text-[11px] text-slate-500">
                      {remaining > 0 ? 'Keep this tab open — tracking is active.' : 'Verified. Continue when ready.'}
                    </p>
                  </div>
                ) : (
                  <div className="mt-4 space-y-2">
                    {step.options.map((option, index) => {
                      const selected = answers[step.id] === index;
                      return (
                        <button
                          key={option}
                          type="button"
                          onClick={() => setAnswers((prev) => ({ ...prev, [step.id]: index }))}
                          className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-left text-sm transition ${
                            selected
                              ? 'border-mint-400/60 bg-mint-400/10 text-white'
                              : 'border-white/[0.08] bg-white/[0.02] text-slate-300 hover:border-white/20'
                          }`}
                        >
                          <span
                            className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[10px] ${
                              selected ? 'border-mint-400 bg-mint-400 text-ink-950' : 'border-white/20 text-transparent'
                            }`}
                          >
                            <Check className="h-3 w-3" />
                          </span>
                          {option}
                        </button>
                      );
                    })}
                  </div>
                )}

                {error && (
                  <div className="mt-4 rounded-xl border border-coral/30 bg-coral/10 px-3 py-2.5 text-[11px] leading-relaxed text-coral">
                    {error}
                  </div>
                )}

                <button type="button" onClick={next} disabled={!canAdvance} className="btn-primary mt-5 w-full py-2.5">
                  {stepIndex + 1 >= totalSteps ? (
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
                <Confetti />
                <div className="flex flex-col items-center text-center">
                  <span className="grid h-14 w-14 place-items-center rounded-2xl bg-mint-400/15 text-mint-300 animate-pulse-ring">
                    <PartyPopper className="h-6 w-6" />
                  </span>
                  <h2 className="h-display mt-4 text-xl font-semibold">Credited instantly</h2>
                  <p className="num mt-1 text-3xl font-semibold text-mint-300">
                    +{formatCents(result.payoutCents + result.streakBonusCents)}
                  </p>
                  {result.streakBonusCents > 0 && (
                    <p className="mt-1 text-[11px] text-gold">
                      includes {formatCents(result.streakBonusCents)} for a {result.streakDays}-day streak
                    </p>
                  )}
                  <p className="mt-2 text-xs text-slate-500">
                    New balance: {formatCents(result.balanceCents)} · {result.streakDays} day streak
                  </p>
                </div>

                <div className="mt-5 space-y-2">
                  <Link href="/dashboard/cashout" className="btn-primary w-full py-2.5">
                    Cash out in crypto
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/dashboard/offers" className="btn-ghost w-full py-2.5">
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
