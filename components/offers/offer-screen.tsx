'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Check,
  Clock,
  Loader2,
  Lock,
  ShieldCheck,
} from '@/components/icons';
import { Badge } from '@/components/ui';
import { CATEGORY_LABEL, type PublicOffer } from '@/lib/offer-ui';
import { formatCents } from '@/lib/format';

/**
 * Dedicated qualification page. It owns the URL while the user answers the
 * screener, then either sends them into the offer (offer page, watch page or
 * tracked store link) or to the disqualified page.
 */
export function OfferScreen({ slug, from }: { slug: string; from: string }) {
  const router = useRouter();
  const [offer, setOffer] = useState<PublicOffer | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState('');
  const [error, setError] = useState<string | null>(null);

  const questions = useMemo(() => offer?.qualify ?? [], [offer]);
  const total = questions.length;
  const question = questions[step];
  const selected = question ? answers[question.id] : undefined;

  const disqualifiedUrl = (reason: string) =>
    `/dashboard/offers/${slug}/disqualified?from=${encodeURIComponent(from)}&reason=${encodeURIComponent(reason)}`;

  useEffect(() => {
    let active = true;
    fetch(`/api/offers/${slug}`, { cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data?.error ?? 'Offer not found.');
        return data;
      })
      .then((data) => {
        if (!active) return;
        const nextOffer = data.offer as PublicOffer;
        if (data.qualification === 'disqualified') {
          router.replace(disqualifiedUrl('cooldown'));
          return;
        }
        if (!nextOffer.qualify?.length) {
          router.replace(`/dashboard/offers/${slug}`);
          return;
        }
        setOffer(nextOffer);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Could not load this offer.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  async function continueToOffer() {
    if (!offer) return;
    setBusy(true);
    setError(null);
    try {
      // Video and App Store offers start a tracked session here, so the user
      // lands straight on the watch page or the tracked store redirect.
      if (offer.kind === 'video' || offer.kind === 'app_store') {
        setBusyLabel('Connecting you to the offer…');
        const response = await fetch(`/api/offers/${slug}/start`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({}),
          signal: AbortSignal.timeout(25_000),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          const code = String(data?.code ?? '');
          if (code === 'disqualified_cooldown') {
            router.replace(disqualifiedUrl('cooldown'));
            return;
          }
          if (code === 'qualification_required') {
            setError('Your qualification expired. Submit the check again.');
            setBusy(false);
            return;
          }
          setError(data?.error ?? 'Could not start this offer. Try again.');
          setBusy(false);
          return;
        }
        if (offer.kind === 'app_store') {
          const token = data.sessionToken as string | undefined;
          const url = data.trackingUrl as string | undefined;
          if (!url) {
            setError('The tracked store link was not created. Try again.');
            setBusy(false);
            return;
          }
          if (token) {
            try {
              localStorage.setItem(
                `cashcade.app-session.${slug}`,
                JSON.stringify({ token, url }),
              );
            } catch {
              /* storage blocked */
            }
          }
          window.location.assign(url);
          return;
        }
        const watchUrl = data.watchUrl as string | undefined;
        if (!watchUrl) {
          setError('The watch page was not created. Try again.');
          setBusy(false);
          return;
        }
        window.location.assign(watchUrl);
        return;
      }

      setBusyLabel('Opening your task…');
      router.replace(`/dashboard/offers/${slug}?qualified=1`);
    } catch (err) {
      const timedOut =
        err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
      setError(
        timedOut
          ? 'The request timed out. Check your connection and try again.'
          : 'Network error. Try again.',
      );
      setBusy(false);
    }
  }

  async function submit() {
    if (!offer || !question || selected === undefined || busy) return;
    const missing = questions.some((item) => answers[item.id] === undefined);
    if (missing) {
      setError('Answer every question before you continue.');
      return;
    }
    setBusy(true);
    setBusyLabel('Checking your answers…');
    setError(null);
    try {
      const response = await fetch(`/api/offers/${slug}/qualify`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ qualify: answers }),
        signal: AbortSignal.timeout(25_000),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const code = String(data?.code ?? '');
        if (code === 'disqualified_cooldown') {
          router.replace(disqualifiedUrl('cooldown'));
          return;
        }
        if (response.status === 401) {
          window.location.assign(`/login?next=${encodeURIComponent(`/dashboard/offers/${slug}/screen`)}`);
          return;
        }
        setError(data?.error ?? 'Could not check your answers. Try again.');
        setBusy(false);
        return;
      }
      if (data?.qualified === false) {
        router.replace(disqualifiedUrl('not_match'));
        return;
      }
      await continueToOffer();
    } catch (err) {
      const timedOut =
        err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
      setError(
        timedOut
          ? 'The request timed out. Check your connection and try again.'
          : 'Network error while checking your answers. Try again.',
      );
      setBusy(false);
    }
  }

  function next() {
    if (selected === undefined || busy) return;
    if (step + 1 >= total) {
      void submit();
      return;
    }
    setError(null);
    setStep((value) => value + 1);
  }

  if (loading) {
    return (
      <div className="mx-auto flex min-h-[50vh] w-full max-w-2xl flex-col items-center justify-center gap-3 text-center">
        <Loader2 className="h-6 w-6 animate-spin text-mint-300" />
        <p className="text-sm text-slate-400">Loading qualification check…</p>
      </div>
    );
  }

  if (loadError || !offer || !question) {
    return (
      <div className="mx-auto w-full max-w-2xl">
        <div className="card p-8 text-center">
          <p className="text-sm font-semibold text-white">{loadError ?? 'This offer is not available.'}</p>
          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            Go back to the offer wall to pick a different task.
          </p>
          <Link href="/dashboard/offers" className="btn-primary mt-5 inline-flex">
            <ArrowLeft className="h-4 w-4" /> Back to offers
          </Link>
        </div>
      </div>
    );
  }

  const progressPercent = Math.round((step / total) * 100);
  const payoutLabel =
    offer.kind === 'video'
      ? `up to ${formatCents(Math.round(Math.max(30, Math.min(900, Math.round((offer.videoSeconds ?? 90) * 3))) * 1.5))}`
      : formatCents(offer.payoutCents);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={from}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 transition hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back
        </Link>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
          <Lock className="h-3 w-3 text-mint-300" /> Secure qualification
        </span>
      </div>

      {/* Offer header */}
      <div className="card relative overflow-hidden p-5 sm:p-6">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full opacity-25 blur-3xl"
          style={{ background: offer.accent }}
        />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3.5">
            <span
              className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-2xl shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12)] ring-1 ring-white/10"
              style={{ background: `${offer.accent}24`, color: offer.accent }}
            >
              {offer.glyph}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone="plum">Qualification check</Badge>
                <Badge tone="slate">{CATEGORY_LABEL[offer.category] ?? offer.category}</Badge>
              </div>
              <h1 className="h-display mt-2 text-xl font-semibold leading-tight text-white sm:text-2xl">
                {offer.title}
              </h1>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-slate-400">
                <span>{offer.brand}</span>
                <span className="h-1 w-1 rounded-full bg-slate-700" aria-hidden="true" />
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" /> {offer.minutes} min
                </span>
                <span className="h-1 w-1 rounded-full bg-slate-700" aria-hidden="true" />
                <span>{total} question{total === 1 ? '' : 's'}</span>
              </p>
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-mint-400/20 bg-gradient-to-br from-mint-400/[0.10] to-transparent px-4 py-3 sm:min-w-[9.5rem] sm:flex-col sm:items-end sm:text-right">
            <p className="label !mb-0">Reward</p>
            <p className="num text-xl font-semibold leading-none text-mint-300 sm:text-2xl">{payoutLabel}</p>
          </div>
        </div>
      </div>

      {/* Progress */}
      <div className="card p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3 text-[11px] font-medium text-slate-400">
          <span>
            Question <span className="text-white">{step + 1}</span> of {total}
          </span>
          <span className="tabular-nums text-slate-500">{progressPercent}% complete</span>
        </div>
        <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-mint-500 via-mint-300 to-plum-300 transition-[width] duration-500 ease-out"
            style={{ width: `${Math.max(6, progressPercent)}%` }}
          />
        </div>
        <div className="mt-3 flex items-center gap-1.5" aria-hidden="true">
          {questions.map((item, index) => (
            <span
              key={item.id}
              className={`h-1.5 flex-1 rounded-full transition ${
                index < step
                  ? 'bg-mint-400/70'
                  : index === step
                    ? 'bg-mint-300'
                    : 'bg-white/[0.08]'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Question card */}
      <div key={question.id} className="card animate-fade-up p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-plum-500/25 bg-plum-500/10 text-plum-300">
            <ShieldCheck className="h-[18px] w-[18px]" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="label !mb-1">Question {step + 1}</p>
            <h2 className="text-[16px] font-semibold leading-snug text-white sm:text-[17px]">
              {question.prompt}
            </h2>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-500">
              Select one answer. You must answer every question to continue.
            </p>

            <div className="mt-4 grid gap-2.5" role="radiogroup" aria-label={question.prompt}>
              {question.options.map((option, index) => {
                const active = selected === index;
                return (
                  <button
                    key={`${question.id}-${option}`}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={busy}
                    onClick={() => {
                      setAnswers((prev) => ({ ...prev, [question.id]: index }));
                      setError(null);
                    }}
                    className={`group flex min-h-[52px] w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#080b12] disabled:opacity-70 ${
                      active
                        ? 'border-mint-400/60 bg-mint-400/[0.12] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),0_0_28px_-14px_rgba(78,242,192,0.9)]'
                        : 'border-white/[0.08] bg-white/[0.025] hover:border-white/20 hover:bg-white/[0.05]'
                    }`}
                  >
                    <span
                      className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border text-[10px] font-bold transition ${
                        active
                          ? 'border-mint-300 bg-mint-400 text-ink-950'
                          : 'border-white/15 bg-white/[0.04] text-slate-400 group-hover:border-white/30'
                      }`}
                    >
                      {active ? <Check className="h-3.5 w-3.5" /> : String.fromCharCode(65 + index)}
                    </span>
                    <span
                      className={`min-w-0 flex-1 text-[13.5px] leading-snug ${
                        active ? 'font-semibold text-white' : 'font-medium text-slate-300'
                      }`}
                    >
                      {option}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-coral/30 bg-coral/10 px-3.5 py-3 text-[11.5px] leading-relaxed text-coral">
            {error}
          </div>
        )}

        <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center">
          {step > 0 ? (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep((value) => Math.max(0, value - 1));
              }}
              disabled={busy}
              className="btn-ghost min-h-[48px] justify-center px-4 disabled:opacity-60 sm:w-auto"
            >
              <ArrowLeft className="h-4 w-4" /> Previous
            </button>
          ) : (
            <Link
              href={from}
              className="btn-ghost min-h-[48px] justify-center px-4 sm:w-auto"
            >
              <ArrowLeft className="h-4 w-4" /> Cancel
            </Link>
          )}
          <button
            type="button"
            onClick={next}
            disabled={selected === undefined || busy}
            className="btn-primary min-h-[48px] flex-1 justify-center py-3"
          >
            {busy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {busyLabel || 'Checking your answers…'}
              </>
            ) : step + 1 >= total ? (
              <>
                Check eligibility &amp; continue
                <ArrowRight className="h-4 w-4" />
              </>
            ) : (
              <>
                Next question
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2.5 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-start gap-2 text-[11px] leading-relaxed text-slate-500">
          <BadgeCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint-400/80" />
          Answers are checked on the server. A profile that does not match goes to a result page and this offer
          closes for 24 hours.
        </p>
        <span className="inline-flex shrink-0 items-center gap-1.5 text-[10px] font-medium text-slate-600">
          <Lock className="h-3 w-3" /> Answers never shown to the brand
        </span>
      </div>
    </div>
  );
}
