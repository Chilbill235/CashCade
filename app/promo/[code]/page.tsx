import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Clock3, Gift, ShieldAlert } from '@/components/icons';
import { getSessionAccount } from '@/lib/auth';
import { getPromoCampaign, hasClaimedPromo } from '@/lib/promo';
import { promoRewardCta, promoRewardDetail, promoRewardDisplay, promoRewardLabel } from '@/lib/promo-shared';
import { ClaimRewardButton } from '@/components/promo/claim-button';
import { BrandMark } from '@/components/brand-mark';

export const metadata: Metadata = {
  title: 'Claim your reward',
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';

export default async function PromoClaimPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const account = await getSessionAccount().catch(() => null);
  if (!account) redirect(`/login?next=${encodeURIComponent(`/promo/${code}`)}`);

  const campaign = await getPromoCampaign(code).catch(() => null);
  const expired = Boolean(campaign?.expiresAt && new Date(campaign.expiresAt).getTime() < Date.now());
  const full = Boolean(campaign?.maxClaims != null && campaign.claimsCount >= campaign.maxClaims);
  const claimed = campaign ? await hasClaimedPromo(campaign.id, account.id).catch(() => false) : false;
  const label = campaign ? promoRewardLabel(campaign.type) : 'Reward';
  const amountLabel = campaign ? promoRewardDisplay(campaign.type, campaign.amountCents) : '';
  const detail = campaign ? promoRewardDetail(campaign.type) : '';

  return (
    <main className="relative flex min-h-dvh w-full flex-col items-center justify-center overflow-hidden px-4 py-8 pb-[max(2rem,env(safe-area-inset-bottom))]">
      <div className="pointer-events-none absolute inset-0 grid-lines opacity-20" aria-hidden="true" />
      <div className="pointer-events-none absolute left-1/2 top-0 h-80 w-80 -translate-x-1/2 -translate-y-1/3 rounded-full bg-mint-400/[0.13] blur-3xl" aria-hidden="true" />
      <div className="pointer-events-none absolute -bottom-24 right-0 h-64 w-64 rounded-full bg-gold/[0.08] blur-3xl" aria-hidden="true" />

      <div className="relative w-full max-w-sm">
        <Link href="/dashboard" className="mb-4 inline-flex items-center gap-1.5 rounded-xl px-1 py-1 text-[12px] text-slate-500 transition hover:text-slate-300">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to dashboard
        </Link>

        <div className="relative animate-pop-in overflow-hidden rounded-[26px] border border-white/[0.09] bg-gradient-to-b from-ink-900/95 via-ink-900/85 to-ink-900/80 p-5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),0_36px_100px_-46px_rgba(0,0,0,0.95)] backdrop-blur-xl">
          <span className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-gold/60 to-transparent" aria-hidden="true" />
          <div className="flex items-center gap-2.5">
            <BrandMark className="h-10 w-10" title="Cashcade" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white">Cashcade reward</p>
              <p className="truncate text-[11px] text-slate-500">Signed in as {account.username}</p>
            </div>
          </div>

          {!campaign ? (
            <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-4 text-center">
              <ShieldAlert className="mx-auto h-7 w-7 text-slate-500" />
              <p className="mt-2 text-sm font-semibold text-white">This reward link is not valid</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">Ask the sender for a new link, or check your dashboard for other rewards.</p>
            </div>
          ) : claimed ? (
            <div className="mt-5 rounded-2xl border border-mint-400/25 bg-mint-400/[0.08] px-4 py-4 text-center">
              <CheckCircle2 className="mx-auto h-7 w-7 text-mint-300" />
              <p className="mt-2 text-sm font-semibold text-white">You already claimed this {label.toLowerCase()}</p>
              <p className="mt-1 text-[11px] text-slate-400">{amountLabel} was added to your balance.</p>
            </div>
          ) : expired ? (
            <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-4 text-center">
              <Clock3 className="mx-auto h-7 w-7 text-slate-500" />
              <p className="mt-2 text-sm font-semibold text-white">This reward link expired</p>
              <p className="mt-1 text-[11px] text-slate-500">Ask the sender for a new link.</p>
            </div>
          ) : full ? (
            <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-4 text-center">
              <Gift className="mx-auto h-7 w-7 text-slate-500" />
              <p className="mt-2 text-sm font-semibold text-white">This reward is fully claimed</p>
              <p className="mt-1 text-[11px] text-slate-500">This promo reached its claim limit.</p>
            </div>
          ) : (
            <>
              <div className="mt-5 rounded-2xl border border-gold/25 bg-gradient-to-br from-gold/[0.12] to-transparent p-4 text-center">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/25 bg-gold/10 px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-[0.13em] text-gold">
                  <Gift className="h-3 w-3" /> {label}
                </span>
                <p className="num mt-3 break-words text-3xl font-semibold leading-tight text-white sm:text-4xl">{amountLabel}</p>
                <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
                  {campaign.subject || 'Your reward is ready to claim.'}
                </p>
                {detail && <p className="mt-2 text-[10.5px] leading-relaxed text-gold/85">{detail}</p>}
              </div>
              <div className="mt-4">
                <ClaimRewardButton
                  code={campaign.code}
                  amountLabel={amountLabel}
                  label={label}
                  ctaLabel={promoRewardCta(campaign.type, campaign.amountCents)}
                />
              </div>
              <p className="mt-2 text-center text-[10px] leading-relaxed text-slate-600">
                One claim per account. The reward is linked to your Cashcade account.
              </p>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
