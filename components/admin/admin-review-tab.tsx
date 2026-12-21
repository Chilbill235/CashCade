'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, Clock3, Eye, Loader2, ShieldAlert, XCircle } from '@/components/icons';
import type { AdminSummary, AdminOfferReview } from '@/lib/admin';
import { formatCents } from '@/lib/format';
import { RelativeTime, StatusPill } from './admin-ui';
import { DEFAULT_MODERATION_SETTINGS } from '@/lib/moderation-defaults';
import type { DrawerTarget } from './user-inspector-drawer';

export function AdminReviewTab({
  data,
  busy,
  runAction,
  onOpenUser,
}: {
  data: AdminSummary;
  busy: string | null;
  runAction: (body: Record<string, unknown>, successText: string) => Promise<boolean>;
  onOpenUser: (target: DrawerTarget) => void;
}) {
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const reviews = data.offerReviews ?? [];
  const moderation = data.moderation ?? DEFAULT_MODERATION_SETTINGS;
  const holdMode = moderation.holdMode ?? 'off';
  const holdRiskScore = Number(moderation.holdRiskScore ?? 0);

  async function decide(review: AdminOfferReview, decision: 'approve' | 'reject') {
    const reason = (reasons[review.id] ?? '').trim();
    if (decision === 'reject' && !window.confirm(`Reject ${review.offerTitle} for ${review.username}? No credit will be paid.`)) {
      return;
    }
    if (decision === 'approve' && !window.confirm(`Approve ${formatCents(review.payoutCents)} for ${review.username} (${review.offerTitle})?`)) {
      return;
    }
    const ok = await runAction(
      {
        action: 'review_offer',
        progressId: review.id,
        decision,
        reason: reason || undefined,
      },
      decision === 'approve'
        ? `${review.offerTitle} approved — ${formatCents(review.payoutCents)} credited to ${review.username}.`
        : `${review.offerTitle} rejected for ${review.username}.`,
    );
    if (ok) {
      setReasons((prev) => {
        const next = { ...prev };
        delete next[review.id];
        return next;
      });
    }
  }

  return (
    <div className="space-y-3">
      <section className="rounded-2xl border border-white/[0.07] bg-[#0E1117] p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-amber-500/10 text-amber-300">
            <Clock3 className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white">Offer review queue</p>
            <p className="text-[10px] leading-relaxed text-slate-500">
              Completed offers held for confirmation. Approving pays the payout, streak bonus and any claimed offer boost.
            </p>
          </div>
          <span className="pill border-amber-500/30 bg-amber-500/10 text-amber-300 tabular-nums">
            {reviews.length} waiting
          </span>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
          <span className="admin-chip !text-[10px]">
            Holds: {holdRiskScore > 0 ? `Risk score ${holdRiskScore}+` : 'Risky accounts off'}
            {holdMode === 'high_value' ? ` · ${formatCents(moderation.holdMinCents)}+ offers` : ''}
          </span>
          <span className="admin-chip !text-[10px]">Approvals: {moderation.reviewMinRole === 'mod' ? 'Moderators and above' : moderation.reviewMinRole === 'admin' ? 'Admins and owners' : 'Owners only'}</span>
          <Link href="/dashboard/admin/moderation" className="font-semibold text-emerald-300 hover:text-emerald-200">
            Change rules →
          </Link>
        </div>
      </section>

      {reviews.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.07] bg-[#0E1117] px-4 py-12 text-center">
          <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl border border-dashed border-white/15 bg-white/[0.02] text-slate-500">
            <Check className="h-5 w-5" />
          </span>
          <p className="mt-3 text-sm font-medium text-white">Nothing is waiting for review</p>
          <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
            {holdMode === 'off' && holdRiskScore <= 0
              ? 'Offer holds are off, so completions credit instantly. Set a risk-score hold threshold in Moderation to review risky accounts only.'
              : 'Only risky accounts (or the optional high-value rule) are held. Normal users are credited instantly.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {reviews.map((review) => {
            const working = busy === `review_offer${review.id}`;
            const answerCount =
              review.meta && typeof review.meta.answers === 'object' && review.meta.answers
                ? Object.keys(review.meta.answers as Record<string, unknown>).length
                : 0;
            const device =
              review.meta && typeof review.meta.device === 'object' && review.meta.device
                ? (review.meta.device as { label?: string; ip?: string })
                : null;
            return (
              <section key={review.id} className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0E1117]">
                <div className="flex flex-wrap items-start gap-3 border-b border-white/[0.07] px-3.5 py-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-500/10 font-display text-sm font-semibold text-amber-300">
                    {review.username.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">{review.offerTitle}</p>
                    <p className="truncate text-[10.5px] text-slate-500">
                      {review.brand} · {review.category} · {review.payoutCents ? formatCents(review.payoutCents) : '$0.00'}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenUser({ userId: review.accountId })}
                        className="text-[11px] font-semibold text-emerald-300 hover:text-emerald-200"
                      >
                        {review.username}
                      </button>
                      <StatusPill status={review.accountStatus} />
                      {review.riskScore > 0 && (
                        <span className="pill border-rose-500/25 bg-rose-500/10 !text-[9px] text-rose-300">
                          Risk {review.riskScore}
                        </span>
                      )}
                      {review.sameNetworkFlags > 0 && (
                        <span className="pill border-amber-500/25 bg-amber-500/10 !text-[9px] text-amber-300">
                          <ShieldAlert className="h-2.5 w-2.5" /> {review.sameNetworkFlags} shared-network flag{review.sameNetworkFlags === 1 ? '' : 's'}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="ml-auto shrink-0 text-right">
                    <p className="num text-lg font-semibold tabular-nums text-amber-300">{formatCents(review.payoutCents)}</p>
                    <p className="text-[10px] text-slate-500">
                      Submitted <RelativeTime iso={review.submittedAt} />
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 border-b border-white/[0.05] bg-white/[0.012] px-3.5 py-2.5 text-[10px] text-slate-500">
                  <span className="admin-chip !text-[10px]">Source · {review.source}</span>
                  {answerCount > 0 && <span className="admin-chip !text-[10px]">{answerCount} answers</span>}
                  {device?.label && (
                    <span className="admin-chip !text-[10px]">
                      {device.label}
                      {device.ip ? ` · ${device.ip}` : ''}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenUser({ userId: review.accountId })}
                    className="admin-action admin-action-sky ml-auto min-h-[32px] !text-[10px]"
                  >
                    <Eye className="h-3 w-3" /> Inspect account
                  </button>
                </div>

                <div className="space-y-2.5 p-3.5">
                  <label className="block">
                    <span className="label">Review note (optional)</span>
                    <input
                      value={reasons[review.id] ?? ''}
                      onChange={(event) => setReasons((prev) => ({ ...prev, [review.id]: event.target.value }))}
                      placeholder="Why this is approved or rejected"
                      maxLength={200}
                      className="input mt-1.5 min-h-[44px] text-xs"
                    />
                  </label>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      disabled={Boolean(busy)}
                      onClick={() => void decide(review, 'approve')}
                      className="admin-action admin-action-mint min-h-[46px] w-full justify-center text-xs"
                    >
                      {working ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                      Approve &amp; pay {formatCents(review.payoutCents)}
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(busy)}
                      onClick={() => void decide(review, 'reject')}
                      className="admin-action admin-action-danger min-h-[46px] w-full justify-center text-xs"
                    >
                      {working ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <XCircle className="h-3.5 w-3.5" />}
                      Reject
                    </button>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
