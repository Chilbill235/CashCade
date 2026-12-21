import type { Metadata } from 'next';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, ArrowRight, Clock, ShieldCheck } from '@/components/icons';
import { requireEarningPage } from '@/lib/earning-guard';
import { findOffer } from '@/lib/offers/catalog';
import { CATEGORY_LABEL } from '@/lib/offer-ui';
import { formatCents } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Not eligible' };

function safeFrom(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) {
    return '/dashboard/offers';
  }
  if (raw.includes('/screen') || raw.includes('/disqualified')) return '/dashboard/offers';
  return raw.slice(0, 300);
}

export default async function DisqualifiedPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ from?: string | string[]; reason?: string | string[] }>;
}) {
  const { slug } = await params;
  await requireEarningPage(`/dashboard/offers/${slug}/disqualified`);
  const query = await searchParams;
  const from = safeFrom(query.from);
  const reasonValue = Array.isArray(query.reason) ? query.reason[0] : query.reason;
  const cooldown = reasonValue === 'cooldown';
  const offer = findOffer(slug);
  const reward = offer ? formatCents(offer.payoutCents) : null;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5 py-2 sm:py-4">
      <Link
        href="/dashboard/offers"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 transition hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Offer wall
      </Link>

      <div className="card relative overflow-hidden p-5 sm:p-7">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-coral/20 blur-3xl"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-gold/10 blur-3xl"
        />

        <div className="relative">
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <span className="grid h-16 w-16 shrink-0 place-items-center rounded-3xl border border-coral/30 bg-gradient-to-br from-coral/25 to-coral/5 text-coral shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12),0_18px_40px_-24px_rgba(255,107,107,0.9)]">
              <AlertTriangle className="h-8 w-8" />
            </span>
            <div className="min-w-0">
              <p className="label !mb-1 text-coral/90">Qualification result</p>
              <h1 className="h-display text-2xl font-semibold leading-tight text-white sm:text-3xl">
                {cooldown ? 'This offer is closed for 24 hours' : 'You did not qualify for this offer'}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                {cooldown
                  ? 'A recent qualification check did not match this study. You can try this offer again after 24 hours, or pick another offer now.'
                  : 'Your answers did not match the profile this study needs. This is normal on survey panels — your account is not penalised.'}
              </p>
            </div>
          </div>

          {offer && (
            <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-xl ring-1 ring-white/10"
                  style={{ background: `${offer.accent}24`, color: offer.accent }}
                >
                  {offer.glyph}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-white">{offer.title}</p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500">
                    {offer.brand} · {CATEGORY_LABEL[offer.category] ?? offer.category}
                    {reward ? ` · ${reward}` : ''}
                  </p>
                </div>
              </div>
              <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-coral/25 bg-coral/[0.08] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-coral">
                <Clock className="h-3 w-3" /> Locked 24 hours
              </span>
            </div>
          )}

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {[
              ['No credit taken', 'Nothing was started, so no reward or streak is lost.'],
              ['Server-checked', 'Every answer is graded on the server against the study profile.'],
              ['Try another offer', 'Other surveys, games and videos are open right now.'],
            ].map(([title, body]) => (
              <div
                key={title}
                className="rounded-2xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-3"
              >
                <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-white">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-mint-400/80" /> {title}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{body}</p>
              </div>
            ))}
          </div>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <Link href="/dashboard/offers" className="btn-primary min-h-[48px] justify-center px-5 py-3">
              <ArrowLeft className="h-4 w-4" /> Back to offers
            </Link>
            {from !== '/dashboard/offers' && (
              <Link href={from} className="btn-ghost min-h-[48px] justify-center px-5 py-3">
                Go back to the last page <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>

          <p className="mt-4 text-[11px] leading-relaxed text-slate-500">
            This result is saved to your account for 24 hours. If you think this is a mistake, contact support from
            the help menu.
          </p>
        </div>
      </div>
    </div>
  );
}
