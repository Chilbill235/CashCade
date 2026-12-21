import { one, query, tx } from '../db';
import { HttpError } from '../api';
import { creditAccount, touchStreak } from '../wallet';
import { notify } from '../notify';
import { publish } from '../realtime';
import { deviceLabel, logAudit, type Account } from '../auth';
import { syncAchievements } from '../achievements';
import { formatCents } from '../format';
import { offerIpRisk, recordOfferEvent } from '../moderation';
import { raiseOwnerAlert } from '../alerts';
import { findOffer, requiredSeconds, type Offer } from './catalog';
import { createAppInstallSession } from '../apps';
import { createVideoSession } from '../video';
import { assertAccountActive, assertAccountIdActive, statusViewFor } from '../account-status';
import { consumeOfferBoost, ensurePromoSchema } from '../promo-perks';
import {
  canReviewOffers,
  getModerationSettings,
  normalizeModerationSettings,
  offerNeedsReview,
  statusForAction,
} from '../moderation-settings';
import type { Runner } from '../db';

export { findOffer };

const STREAK_BONUSES: Record<number, number> = { 3: 50, 7: 150, 14: 300, 30: 750 };

/**
 * Is this offer already credited today? Answered by Postgres so the gate uses
 * the same day boundary as `completed_at` — comparing `toDateString()` in Node
 * used the server's local timezone and disagreed with the database for part of
 * every day, which let a daily offer be watched twice.
 */
async function completedToday(accountId: string, offerSlug: string): Promise<boolean> {
  const row = await one<{ ok: boolean }>(
    `select exists(
       select 1 from offer_progress
        where account_id = $1 and offer_id = $2
          and status in ('completed', 'pending_review') and completed_at >= current_date
     ) as ok`,
    [accountId, offerSlug],
  ).catch(() => null);
  return Boolean(row?.ok);
}

export type SubmissionResult = {
  payoutCents: number;
  balanceCents: number;
  streakDays: number;
  streakBonusCents: number;
  offerBoostCents?: number;
  offer: { slug: string; title: string; brand: string };
  /** True when the payout is held until a mod/owner approves it. */
  pendingReview?: boolean;
  /** Who completed it and from where, so API clients can see the device. */
  device: { label: string; ip: string; userAgent: string };
};

/**
 * Applies an offer payout inside an open transaction: the credit, streak bonus,
 * claimed offer boost and first-offer referral reward. Shared by instant
 * completions and moderator-approved completions so both pay the same way.
 */
async function creditOfferRewards(
  client: Runner,
  accountId: string,
  offer: Offer,
  payoutCents: number,
  meta: Record<string, unknown>,
  promoReady = false,
): Promise<{ balance: number; streak: number; streakBonus: number; offerBoost: number; referralAccountId: string | null }> {
  const locked = await client.query(
    `select referred_by, referral_rewarded, streak_days from accounts where id = $1 for update`,
    [accountId],
  );
  const accountRow = locked.rows[0];
  if (!accountRow) throw new HttpError(404, 'Account not found.', 'not_found');

  const balance = await creditAccount(
    client,
    accountId,
    payoutCents,
    'earning',
    `${offer.title} · ${offer.brand}`,
    offer.slug,
    { brand: offer.brand, category: offer.category, ...meta },
  );

  const previousStreak = Number(accountRow.streak_days ?? 0);
  const streak = await touchStreak(client, accountId);
  let streakBonus = 0;
  if (STREAK_BONUSES[streak] && streak !== previousStreak) {
    streakBonus = STREAK_BONUSES[streak];
    await creditAccount(
      client,
      accountId,
      streakBonus,
      'bonus',
      `${streak}-day streak bonus`,
      `streak-${streak}`,
    );
  }
  const offerBoost = promoReady ? await consumeOfferBoost(client, accountId) : 0;
  let finalBalance = balance;
  if (offerBoost > 0) {
    finalBalance = await creditAccount(
      client,
      accountId,
      offerBoost,
      'bonus',
      `Offer boost · ${offer.title}`,
      offer.slug,
      { promoType: 'offer_boost' },
    );
  }

  let referralAccountId: string | null = null;
  if (accountRow.referred_by && !accountRow.referral_rewarded) {
    await client.query(`update accounts set referral_rewarded = true where id = $1`, [accountId]);
    await creditAccount(
      client,
      accountRow.referred_by,
      50,
      'referral',
      'Referral completed their first offer',
      accountId,
    );
    // Notified after commit so a pool wait inside the transaction can never
    // stall the payout.
    referralAccountId = String(accountRow.referred_by);
  }

  return { balance: finalBalance, streak, streakBonus, offerBoost, referralAccountId };
}

/** Fires the deferred referral notification after the payout committed. */
async function notifyReferral(referralAccountId: string | null): Promise<void> {
  if (!referralAccountId) return;
  await notify({
    accountId: referralAccountId,
    type: 'bonus',
    title: 'Referral bonus unlocked',
    body: 'Someone you invited completed their first offer. +$0.50 credited.',
    url: '/dashboard/rewards',
    toastKey: `referral:${referralAccountId}`,
  }).catch(() => undefined);
}

export function evaluateSubmission(
  offer: Offer,
  answers: Record<string, number>,
  elapsedMs: number,
): { ok: true } | { ok: false; reason: string } {
  for (const step of offer.steps) {
    if (step.type === 'wait') continue;
    const answer = answers[step.id];
    if (typeof answer !== 'number' || Number.isNaN(answer) || answer < 0 || answer >= step.options.length) {
      return { ok: false, reason: 'Please answer every question before submitting.' };
    }
    if (step.type === 'quiz' && answer !== step.answer) {
      return { ok: false, reason: 'One or more quiz answers were incorrect. Give it another try.' };
    }
  }
  // 80% of the stated read time: the runner also holds each question for
  // QUESTION_SECONDS, so a fast click-through cannot pass and a real read-through
  // always clears the bar even with a slow network.
  const minimum = requiredSeconds(offer) * 1000 * 0.8;
  if (elapsedMs < minimum) {
    return {
      ok: false,
      reason: 'That was a little too fast to be a real read-through. Take your time and retry.',
    };
  }
  return { ok: true };
}

type QualificationOutcome =
  | { ok: true }
  | { ok: false; lockedOut: true }
  | { ok: false; lockedOut?: false; message: string; questionId: string };

/**
 * Shared screener check for every offer type (surveys, games, videos and
 * installs). Records `disqualified` or `qualified` in offer_events. A passed
 * check is good for 30 minutes so the kind-specific start call can follow.
 */
async function evaluateQualification(
  accountId: string,
  offer: NonNullable<ReturnType<typeof findOffer>>,
  answers: Record<string, number> | undefined,
  source: string,
  context: { ip?: string; userAgent?: string },
): Promise<QualificationOutcome> {
  const lockedOut = await one(
    `select 1 from offer_events
      where account_id = $1 and offer_id = $2 and kind = 'disqualified'
        and created_at > now() - interval '24 hours'
      limit 1`,
    [accountId, offer.slug],
  ).catch(() => null);
  if (lockedOut) return { ok: false, lockedOut: true };

  const provided = answers ?? {};
  let failedQuestion: string | null = null;
  for (const question of offer.qualify ?? []) {
    const answer = provided[question.id];
    if (
      typeof answer !== 'number' ||
      !Number.isInteger(answer) ||
      Number.isNaN(answer) ||
      answer < 0 ||
      answer >= question.options.length
    ) {
      throw new HttpError(422, 'Answer the screening questions before starting.', 'qualification_required');
    }
    if (!question.allow.includes(answer)) failedQuestion = question.id;
  }
  if (failedQuestion) {
    await recordOfferEvent({
      accountId,
      offerId: offer.slug,
      kind: 'disqualified',
      ip: context.ip,
      userAgent: context.userAgent,
      meta: { questionId: failedQuestion, source },
    });
    await publish(accountId, 'offer_disqualified', { slug: offer.slug, title: offer.title });
    return {
      ok: false,
      questionId: failedQuestion,
      message:
        'Thanks for your answers. This study needs a different profile, so it is not available to you today. Try another offer.',
    };
  }
  await recordOfferEvent({
    accountId,
    offerId: offer.slug,
    kind: 'qualified',
    ip: context.ip,
    userAgent: context.userAgent,
    meta: { source },
  });
  return { ok: true };
}

/** Server-side screener state for an offer: recent pass, 24h lockout, or not screened yet. */
export async function getOfferQualificationState(
  accountId: string,
  offerSlug: string,
): Promise<'none' | 'qualified' | 'disqualified'> {
  const offer = findOffer(offerSlug);
  if (!offer?.qualify?.length) return 'none';
  const lockedOut = await one(
    `select 1 from offer_events
      where account_id = $1 and offer_id = $2 and kind = 'disqualified'
        and created_at > now() - interval '24 hours'
      limit 1`,
    [accountId, offer.slug],
  ).catch(() => null);
  if (lockedOut) return 'disqualified';
  const recent = await one(
    `select 1 from offer_events
      where account_id = $1 and offer_id = $2 and kind = 'qualified'
        and created_at > now() - interval '30 minutes'
      limit 1`,
    [accountId, offer.slug],
  ).catch(() => null);
  if (recent) return 'qualified';
  return 'none';
}

/** Screen an account for an offer before any kind-specific start call. */
export async function checkOfferQualification(
  account: Account,
  offerSlug: string,
  answers: Record<string, number> | undefined,
  context: { ip?: string; userAgent?: string } = {},
  source = 'web',
) {
  const offer = findOffer(offerSlug);
  if (!offer) throw new HttpError(404, 'Offer not found.', 'offer_not_found');
  if (!offer.qualify?.length) return { qualified: true as const };
  if (offer.repeatable === 'daily' && (await completedToday(account.id, offer.slug))) {
    throw new HttpError(429, 'This daily offer is already credited today. It resets at midnight UTC.', 'daily_locked');
  }
  const outcome = await evaluateQualification(account.id, offer, answers, source, context);
  if ('lockedOut' in outcome) {
    throw new HttpError(
      429,
      'This study needs a different profile, so it is closed for you today. Try another offer.',
      'disqualified_cooldown',
    );
  }
  if (!outcome.ok) return { qualified: false as const, message: outcome.message };
  return { qualified: true as const };
}

export async function startOffer(
  account: Account,
  offerSlug: string,
  source = 'web',
  context: { ip?: string; userAgent?: string } = {},
  qualifyAnswers?: Record<string, number>,
) {
  const offer = findOffer(offerSlug);
  if (!offer) throw new HttpError(404, 'Offer not found.', 'offer_not_found');

  // Checked before any session is created, so a daily offer that is already
  // credited today never reaches the task or the video watch screen at all.
  if (offer.repeatable === 'daily' && (await completedToday(account.id, offer.slug))) {
    throw new HttpError(
      429,
      'This daily offer is already credited today. It resets at midnight UTC.',
      'daily_locked',
    );
  }

  // Pre-qualification screener, the way real survey panels screen out
  // profiles that do not match the study. Answer keys stay on the server and a
  // screened-out account cannot keep retrying the same offer for 24 hours.
  if (offer.qualify?.length) {
    // A failed check locks the offer for 24 hours even if an older pass is still
    // inside its 30-minute window.
    const lockedOut = await one(
      `select 1 from offer_events
        where account_id = $1 and offer_id = $2 and kind = 'disqualified'
          and created_at > now() - interval '24 hours'
        limit 1`,
      [account.id, offer.slug],
    ).catch(() => null);
    if (lockedOut) {
      throw new HttpError(
        429,
        'This study needs a different profile, so it is closed for you today. Try another offer.',
        'disqualified_cooldown',
      );
    }
    let alreadyQualified = false;
    if (!qualifyAnswers) {
      const recent = await one(
        `select 1 from offer_events
          where account_id = $1 and offer_id = $2 and kind = 'qualified'
            and created_at > now() - interval '30 minutes'
          limit 1`,
        [account.id, offer.slug],
      ).catch(() => null);
      alreadyQualified = Boolean(recent);
    }
    if (!alreadyQualified) {
      const outcome = await evaluateQualification(account.id, offer, qualifyAnswers, source, context);
      if ('lockedOut' in outcome) {
        throw new HttpError(
          429,
          'This study needs a different profile, so it is closed for you today. Try another offer.',
          'disqualified_cooldown',
        );
      }
      if (!outcome.ok) {
        return {
          startedAt: null,
          payoutCents: offer.payoutCents,
          qualified: false as const,
          message: outcome.message,
        };
      }
    }
  }

  const existing = await one<any>(
    `select id, status, completed_at from offer_progress
      where account_id = $1 and offer_id = $2 and external_txn_id is null`,
    [account.id, offer.slug],
  );

  if (existing) {
    if (existing.status === 'completed' && !offer.repeatable) {
      throw new HttpError(409, 'You have already completed this offer.', 'already_completed');
    }
    if (existing.status === 'pending_review') {
      throw new HttpError(
        409,
        'This offer is waiting for a moderator to confirm it. You can try again after it is approved or rejected.',
        'pending_review',
      );
    }
    await query(
      `update offer_progress set status = 'started', started_at = now(), source = $2, payout_cents = $3 where id = $1`,
      [existing.id, source, offer.payoutCents],
    );
  } else {
    // A double-click can fire two starts at once; the unique index keeps one
    // row and the loser of the race falls through to the update path.
    const inserted = await query<{ id: string }>(
      `insert into offer_progress (account_id, offer_id, status, source, payout_cents)
       values ($1, $2, 'started', $3, $4)
       on conflict do nothing
       returning id`,
      [account.id, offer.slug, source, offer.payoutCents],
    );
    if (!inserted.length) {
      await query(
        `update offer_progress set status = 'started', started_at = now(), source = $3, payout_cents = $4
          where account_id = $1 and offer_id = $2 and external_txn_id is null and status <> 'completed'`,
        [account.id, offer.slug, source, offer.payoutCents],
      );
    }
  }

  await recordOfferEvent({
    accountId: account.id,
    offerId: offer.slug,
    kind: 'start',
    ip: context.ip,
    userAgent: context.userAgent,
    meta: { source, kind: offer.kind ?? 'task' },
  });
  await publish(account.id, 'offer_started', { slug: offer.slug, title: offer.title });

  // App Store and video offers hand back a Cashcade-hosted tracking URL. The
  // task itself is completed by those servers, never by a client claim.
  if (offer.kind === 'app_store') {
    const session = await createAppInstallSession({
      accountId: account.id,
      offer,
      ip: context.ip,
      userAgent: context.userAgent,
    });
    return {
      startedAt: new Date().toISOString(),
      payoutCents: offer.payoutCents,
      trackingUrl: session.trackingUrl,
      sessionToken: session.token,
      verifySeconds: session.verifySeconds,
    };
  }

  if (offer.kind === 'video') {
    const session = await createVideoSession({
      accountId: account.id,
      offer,
      ip: context.ip,
      userAgent: context.userAgent,
    });
    return {
      startedAt: new Date().toISOString(),
      // The session's own payout: the clip length is randomised per start.
      payoutCents: session.payoutCents,
      watchUrl: session.watchUrl,
      requiredSeconds: session.requiredSeconds,
      video: session.video,
    };
  }

  return { startedAt: new Date().toISOString(), payoutCents: offer.payoutCents };
}

export async function submitOffer(input: {
  account: Account;
  offerSlug: string;
  answers: Record<string, number>;
  /** Kept for diagnostics only; the server clock below is authoritative. */
  elapsedMs: number;
  ip: string;
  userAgent: string;
  /** A signed partner postback can confirm before the UI timer would allow. */
  authoritative?: boolean;
  /**
   * Server-side payout for this completion (used by variable-length video
   * watches). Never taken from the client — the watch route computes it from the
   * stored session length.
   */
  payoutCents?: number;
}): Promise<SubmissionResult> {
  // Every credit path (web, video, partner postback, SDK) funnels through here,
  // so this is the last line of defence against paying a banned/frozen account.
  assertAccountActive(input.account);
  const offer = findOffer(input.offerSlug);
  if (!offer) throw new HttpError(404, 'Offer not found.', 'offer_not_found');
  const device = {
    label: deviceLabel(input.userAgent),
    ip: input.ip,
    userAgent: input.userAgent.slice(0, 400),
  };

  const progress = await one<any>(
    `select id, status, completed_at, started_at,
            extract(epoch from (now() - started_at))::float8 as server_elapsed_seconds,
            (select risk_score from accounts where id = $1) as risk_score,
            (select to_jsonb(accounts)->>'hold_offers' from accounts where id = $1) as hold_offers
       from offer_progress
      where account_id = $1 and offer_id = $2 and external_txn_id is null`,
    [input.account.id, offer.slug],
  );
  if (!progress) {
    throw new HttpError(409, 'Start the offer before submitting it.', 'not_started');
  }
  if (!progress.started_at) {
    throw new HttpError(409, 'Start the offer again before submitting it.', 'not_started');
  }
  if (progress.status === 'pending_review') {
    throw new HttpError(
      409,
      'This offer is already waiting for a moderator to confirm it.',
      'pending_review',
    );
  }
  if (progress.status === 'completed' && !offer.repeatable) {
    throw new HttpError(409, 'You have already been credited for this offer.', 'already_completed');
  }
  if (offer.repeatable === 'daily' && (await completedToday(input.account.id, offer.slug))) {
    throw new HttpError(429, 'This daily offer is already credited or waiting for review today.', 'daily_locked');
  }

  // A variable-length video watch pays for the length that was assigned to its
  // session; every other offer pays its catalog amount.
  const payoutCents =
    Number.isFinite(input.payoutCents) && Number(input.payoutCents) > 0
      ? Math.max(1, Math.min(100_000, Math.round(Number(input.payoutCents))))
      : offer.payoutCents;

  // A partner postback completes an offer in its own row, so the whole offer
  // history has to be checked here too — otherwise the client path could pay a
  // second time for an offer that was already credited.
  const completedAnywhere = await one<{ completed_at: string | null }>(
    `select completed_at from offer_progress
      where account_id = $1 and offer_id = $2 and status in ('completed', 'pending_review')
      order by completed_at desc nulls last
      limit 1`,
    [input.account.id, offer.slug],
  );
  if (completedAnywhere && !offer.repeatable) {
    throw new HttpError(409, 'You already completed this offer.', 'already_completed');
  }

  // Timing is measured by Postgres from the stored start time, so a modified
  // client payload cannot fast-forward a task. Signed partner confirmations are
  // trusted to have already happened and get the minimum required duration.
  const serverElapsedMs = Math.max(
    0,
    Math.round(Number(progress.server_elapsed_seconds ?? 0) * 1000),
  );
  const trustedElapsedMs = input.authoritative
    ? Math.max(serverElapsedMs, requiredSeconds(offer) * 1000)
    : serverElapsedMs;

  const verdict = evaluateSubmission(offer, input.answers ?? {}, trustedElapsedMs);
  if (!verdict.ok) {
    await recordOfferEvent({
      accountId: input.account.id,
      offerId: offer.slug,
      kind: 'rejected',
      ip: input.ip,
      userAgent: input.userAgent,
      meta: { reason: verdict.reason, serverElapsedMs, clientElapsedMs: input.elapsedMs },
    });
    await logAudit(input.account.id, 'offer_rejected', {
      ip: input.ip,
      userAgent: input.userAgent,
      offer: offer.slug,
      reason: verdict.reason,
    });
    await publish(input.account.id, 'offer_rejected', { slug: offer.slug, reason: verdict.reason });
    throw new HttpError(422, verdict.reason, 'verification_failed');
  }

  const submissionMeta = {
    answers: input.answers,
    elapsedMs: trustedElapsedMs,
    clientElapsedMs: input.elapsedMs,
    device,
  };

  // Held completions: the task is valid, but the payout waits in the review
  // queue until a moderator or owner confirms it. Nothing is credited here.
  const moderation = await getModerationSettings().catch(() => normalizeModerationSettings({}));
  if (
    offerNeedsReview(moderation, payoutCents, {
      riskScore: Number(progress.risk_score ?? 0),
      role: input.account.role,
      holdOffers: progress.hold_offers === true || progress.hold_offers === 'true',
    })
  ) {
    const held = await query<{ id: string }>(
      `update offer_progress
          set status = 'pending_review',
              completed_at = now(),
              payout_cents = $2,
              meta = $3::jsonb
        where id = $1 and status = 'started'
        returning id`,
      [progress.id, payoutCents, JSON.stringify({ ...submissionMeta, heldReason: 'moderation_review' })],
    );
    if (!held.length) {
      throw new HttpError(409, 'This offer is already waiting for a moderator to confirm it.', 'pending_review');
    }
    const accountRow = await one<{ balance_cents: number; streak_days: number }>(
      `select balance_cents::float8 as balance_cents, streak_days from accounts where id = $1`,
      [input.account.id],
    );
    // Notifications and alerts are side effects: the hold is already saved, so
    // a failure here must never turn it into a 500 for the user.
    try {
      await recordOfferEvent({
        accountId: input.account.id,
        offerId: offer.slug,
        kind: 'pending_review',
        ip: input.ip,
        userAgent: input.userAgent,
        meta: { payoutCents, progressId: held[0].id, sameNetworkAccounts: 0 },
      });
      await logAudit(input.account.id, 'offer_pending_review', {
        ip: input.ip,
        userAgent: input.userAgent,
        offer: offer.slug,
        payoutCents,
        progressId: held[0].id,
      });
      await publish(input.account.id, 'offer_pending_review', {
        slug: offer.slug,
        title: offer.title,
        payoutCents,
        status: 'pending_review',
      });
      await notify({
        accountId: input.account.id,
        type: 'offer',
        title: 'Offer submitted for review',
        body: `${offer.title} passed verification and is waiting for a moderator to confirm the ${formatCents(payoutCents)} credit.`,
        url: '/dashboard/offers',
        toastKey: `offer-pending:${offer.slug}`,
      });
      await raiseOwnerAlert({
        kind: 'offer_review',
        severity: 'info',
        title: `Offer waiting for review · ${input.account.username}`,
        body: `${offer.title} (${formatCents(payoutCents)}) is held until a ${moderation.reviewMinRole === 'mod' ? 'moderator' : moderation.reviewMinRole} confirms it.`,
        url: '/dashboard/admin/review',
        accountId: input.account.id,
        meta: {
          actor: input.account.username,
          actorId: input.account.id,
          action: 'offer_pending_review',
          offer: offer.title,
          offerSlug: offer.slug,
          payoutCents,
          progressId: held[0].id,
        },
        dedupeKey: `offer-review:${held[0].id}`,
      });
    } catch (error) {
      console.warn('[offers] held offer notifications failed', error);
    }
    return {
      payoutCents,
      balanceCents: Number(accountRow?.balance_cents ?? 0),
      streakDays: Number(accountRow?.streak_days ?? 0),
      streakBonusCents: 0,
      offerBoostCents: 0,
      pendingReview: true,
      offer: { slug: offer.slug, title: offer.title, brand: offer.brand },
      device,
    };
  }

  const promoReady = await ensurePromoSchema().then(() => true).catch(() => false);
  const outcome = await tx(async (client) => {
    const marked = await client.query(
      `update offer_progress
          set status = 'completed',
              completed_at = now(),
              payout_cents = $2,
              meta = $3::jsonb
        where id = $1
          and (status <> 'completed' or completed_at is null or completed_at::date < current_date)
        returning id`,
      [progress.id, payoutCents, JSON.stringify(submissionMeta)],
    );
    if (!marked.rows.length) {
      throw new HttpError(429, 'This offer was already credited today.', 'daily_locked');
    }

    return creditOfferRewards(client, input.account.id, offer, payoutCents, {}, promoReady);
  });
  await notifyReferral(outcome.referralAccountId);

  await notify({
    accountId: input.account.id,
    type: 'offer',
    title: `+${formatCents(payoutCents + outcome.streakBonus + outcome.offerBoost)} credited`,
    body:
      outcome.streakBonus > 0 || outcome.offerBoost > 0
        ? `${offer.title} approved${outcome.streakBonus > 0 ? `, plus a ${outcome.streak}-day streak bonus of ${formatCents(outcome.streakBonus)}` : ''}${outcome.offerBoost > 0 ? `${outcome.streakBonus > 0 ? ' and' : ','} an offer boost of ${formatCents(outcome.offerBoost)}` : ''}.`
        : `${offer.title} was approved by ${offer.brand}.`,
    url: '/dashboard/rewards',
    icon: offer.glyph,
    toastKey: `offer-credit:${offer.slug}`,
  });

  const sameNetworkAccounts = input.ip
    ? await offerIpRisk(input.account.id, offer.slug, input.ip).catch(() => 0)
    : 0;
  await recordOfferEvent({
    accountId: input.account.id,
    offerId: offer.slug,
    kind: sameNetworkAccounts > 0 ? 'fraud_flag' : 'complete',
    ip: input.ip,
    userAgent: input.userAgent,
    meta: { payoutCents, sameNetworkAccounts },
  });
  let riskScoreAfter = 0;
  if (sameNetworkAccounts > 0) {
    // Shared connections are common (families, campuses), so one flag only
    // raises the risk score. Repeated flags in one day trigger the automatic
    // action configured in the moderation controls.
    const riskRow = await query<{ risk_score: number }>(
      `update accounts set risk_score = risk_score + 10, updated_at = now() where id = $1 returning risk_score`,
      [input.account.id],
    ).catch(() => [] as Array<{ risk_score: number }>);
    riskScoreAfter = Number(riskRow[0]?.risk_score ?? 0);
    await raiseOwnerAlert({
      kind: 'fraud',
      severity: 'warning',
      title: `Shared-network offer · ${offer.title}`,
      body: `${input.account.username} completed ${offer.slug} from ${input.ip}, which ${sameNetworkAccounts} other account${sameNetworkAccounts === 1 ? '' : 's'} used in the last 24h.`,
      url: '/dashboard/admin/reports',
      accountId: input.account.id,
      meta: {
        actor: input.account.username,
        actorId: input.account.id,
        action: 'shared_network_offer',
        offer: offer.title,
        offerSlug: offer.slug,
        ip: input.ip,
        sameNetworkAccounts,
        payoutCents,
      },
      dedupeKey: `fraud:${input.ip}:${offer.slug}:${new Date().toISOString().slice(0, 10)}`,
    });

    const flagRow = await one<{ count: number }>(
      `select count(*)::int as count from offer_events
        where account_id = $1 and kind = 'fraud_flag'
          and created_at > now() - interval '24 hours'`,
      [input.account.id],
    ).catch(() => null);
    const flagCount = Number(flagRow?.count ?? 0);

    // Pick the first rule that fires: shared-network flag limit, then risk score.
    let autoAction: ReturnType<typeof statusForAction> | null = null;
    let autoReason = '';
    let autoUntil: Date | null = null;
    if (
      moderation.autoModerationEnabled &&
      moderation.autoHoldSharedNetwork &&
      flagCount >= moderation.sharedNetworkFlagLimit
    ) {
      autoAction = statusForAction(moderation.autoAction);
      autoReason = moderation.autoActionReason;
      const minutes =
        autoAction === 'timeout'
          ? moderation.autoActionHours > 0
            ? moderation.autoActionHours * 60
            : moderation.defaultTimeoutMinutes
          : moderation.autoActionHours * 60;
      autoUntil = minutes > 0 ? new Date(Date.now() + minutes * 60_000) : null;
    } else if (
      moderation.autoModerationEnabled &&
      moderation.autoRiskScore > 0 &&
      riskScoreAfter >= moderation.autoRiskScore
    ) {
      autoAction = statusForAction(moderation.autoRiskAction);
      autoReason = moderation.autoActionReason;
      const minutes =
        autoAction === 'timeout'
          ? moderation.autoRiskActionHours > 0
            ? moderation.autoRiskActionHours * 60
            : moderation.defaultTimeoutMinutes
          : moderation.autoRiskActionHours * 60;
      autoUntil = minutes > 0 ? new Date(Date.now() + minutes * 60_000) : null;
    }

    if (autoAction) {
      const hold = await one<{ id: string; username: string; status_until: string | null }>(
        `update accounts
            set status = $2,
                status_reason = $3,
                status_until = $4,
                updated_at = now()
          where id = $1 and status = 'active' and role = 'user'
          returning id, username, status_until`,
        [input.account.id, autoAction, autoReason, autoUntil],
      ).catch(() => null);
      if (hold) {
        const until = hold.status_until ? new Date(hold.status_until).toISOString() : null;
        const state = statusViewFor(autoAction).state;
        await publish(input.account.id, 'account_status', {
          status: autoAction,
          reason: autoReason,
          until,
          statusUntil: until,
        });
        await notify({
          accountId: input.account.id,
          type: 'system',
          title: `Account restricted: ${autoAction === 'banned' ? 'banned' : autoAction === 'suspended' ? 'suspended' : autoAction === 'timeout' ? 'timeout' : 'frozen'}`,
          body: `${autoReason}. Offers and cashouts are paused${until ? ` until ${until.slice(0, 16).replace('T', ' ')} UTC` : ''}.`,
          url: `/suspended?state=${state}`,
          priority: 'high',
          toastKey: `account-status:${autoAction}`,
          bypassPrefs: true,
        });
        await raiseOwnerAlert({
          kind: 'fraud',
          severity: autoAction === 'banned' ? 'critical' : 'warning',
          title: `Auto-${autoAction} · ${hold.username}`,
          body: `${flagCount} shared-network flag${flagCount === 1 ? '' : 's'} in 24h, risk score ${riskScoreAfter}. The account is ${autoAction}${until ? ` until ${until}` : ' with no end date'}. Review the IP and device before lifting it.`,
          url: '/dashboard/admin/users',
          accountId: input.account.id,
          meta: {
            actor: hold.username,
            actorId: input.account.id,
            action: 'auto_hold',
            autoStatus: autoAction,
            reason: autoReason,
            flagCount,
            riskScore: riskScoreAfter,
            until,
            ip: input.ip,
            offer: offer.slug,
          },
          dedupeKey: `auto-hold:${input.account.id}:${new Date().toISOString().slice(0, 10)}`,
        });
        await logAudit(input.account.id, 'auto_hold', {
          ip: input.ip,
          userAgent: input.userAgent,
          offer: offer.slug,
          flagCount,
          riskScore: riskScoreAfter,
          status: autoAction,
          reason: autoReason,
          until,
        });
      }
    }
  }

  await publish(input.account.id, 'offer_completed', {
    slug: offer.slug,
    title: offer.title,
    payoutCents,
    balanceCents: outcome.balance,
    streakDays: outcome.streak,
  });
  await syncAchievements(input.account.id).catch(() => undefined);

  return {
    payoutCents,
    balanceCents: outcome.balance,
    streakDays: outcome.streak,
    streakBonusCents: outcome.streakBonus,
    offerBoostCents: outcome.offerBoost,
    offer: { slug: offer.slug, title: offer.title, brand: offer.brand },
    device,
  };
}

export type PostbackDevice = {
  ip?: string | null;
  userAgent?: string | null;
  /** Client-supplied device id, when a native build reports one. */
  id?: string | null;
  label?: string | null;
};

type PostbackOutcome =
  | { credited: true; balanceCents: number; offerBoostCents: number }
  | { credited: false; reason: 'already_completed' | 'daily_locked' };

/** Server-to-server postback from an offer partner. Idempotent on txn id. */
export async function awardPostback(input: {
  offerSlug: string;
  accountRef: string;
  txnId: string;
  payoutCents?: number;
  status?: string;
  device?: PostbackDevice;
}) {
  const offer = findOffer(input.offerSlug);
  if (!offer) throw new HttpError(404, 'Unknown offer.', 'offer_not_found');

  // Who completed it and from where: persisted with the credit and returned to
  // the caller, so an API integration can see the device behind a conversion.
  const device = {
    label:
      input.device?.label?.slice(0, 120) ||
      (input.device?.userAgent ? deviceLabel(input.device.userAgent) : null),
    deviceId: input.device?.id ?? null,
    ip: input.device?.ip ?? null,
    userAgent: input.device?.userAgent?.slice(0, 400) ?? null,
  };

  if (input.status && !['completed', 'approved', '1'].includes(input.status.toLowerCase())) {
    return {
      credited: false,
      reason: 'ignored_status' as const,
      message: 'That postback status does not credit anything.',
      device,
    };
  }

  const account = await one<{
    id: string;
    risk_score: number | null;
    role: string | null;
    hold_offers: boolean | string | null;
  }>(
    `select id, risk_score, role, (to_jsonb(accounts)->>'hold_offers') as hold_offers from accounts
      where id::text = $1 or referral_code = upper($1) or lower(username) = lower($1)
      limit 1`,
    [input.accountRef],
  );
  if (!account) throw new HttpError(404, 'Unknown account reference.', 'account_not_found');
  await assertAccountIdActive(account.id);

  const existing = await one(
    `select 1 from offer_progress where offer_id = $1 and external_txn_id = $2`,
    [offer.slug, input.txnId],
  );
  if (existing) {
    return {
      credited: false,
      duplicate: true,
      reason: 'already_completed' as const,
      message: 'You already completed this offer.',
      accountId: account.id,
      device,
    };
  }

  const payout = Math.max(1, Math.min(input.payoutCents ?? offer.payoutCents, 100_000));
  const promoReady = await ensurePromoSchema().then(() => true).catch(() => false);

  // Partner postbacks follow the same hold policy as in-app completions: when
  // holds are on, the conversion waits in the review queue instead of paying.
  const postbackModeration = await getModerationSettings().catch(() => normalizeModerationSettings({}));
  if (
    offerNeedsReview(postbackModeration, payout, {
      riskScore: Number(account.risk_score ?? 0),
      role: account.role,
      holdOffers: account.hold_offers === true || account.hold_offers === 'true',
    })
  ) {
    const held = await query<{ id: string }>(
      `insert into offer_progress (account_id, offer_id, status, source, external_txn_id, started_at, completed_at, payout_cents, meta)
       values ($1, $2, 'pending_review', 'postback', $3, now(), now(), $4, $5::jsonb)
       on conflict do nothing
       returning id`,
      [account.id, offer.slug, input.txnId, payout, JSON.stringify({ txnId: input.txnId, device, heldReason: 'moderation_review' })],
    );
    if (!held.length) {
      return {
        credited: false,
        duplicate: true,
        reason: 'already_completed' as const,
        message: 'You already completed this offer.',
        accountId: account.id,
        device,
      };
    }
    try {
      await recordOfferEvent({
        accountId: account.id,
        offerId: offer.slug,
        kind: 'pending_review',
        ip: device.ip,
        userAgent: device.userAgent,
        meta: { txnId: input.txnId, payoutCents: payout, progressId: held[0].id, source: 'postback' },
      });
      await notify({
        accountId: account.id,
        type: 'offer',
        title: 'Offer submitted for review',
        body: `${offer.title} was reported by ${offer.brand} and is waiting for a moderator to confirm the ${formatCents(payout)} credit.`,
        url: '/dashboard/offers',
        toastKey: `offer-pending:${offer.slug}`,
      });
      await raiseOwnerAlert({
        kind: 'offer_review',
        severity: 'info',
        title: `Offer waiting for review · ${account.id}`,
        body: `${offer.title} postback (${formatCents(payout)}) is held until a moderator confirms it.`,
        url: '/dashboard/admin/review',
        accountId: account.id,
        meta: { offer: offer.title, offerSlug: offer.slug, payoutCents: payout, progressId: held[0].id, txnId: input.txnId },
        dedupeKey: `offer-review:${held[0].id}`,
      });
      await logAudit(account.id, 'offer_pending_review', {
        offer: offer.slug,
        txnId: input.txnId,
        payoutCents: payout,
        progressId: held[0].id,
      });
      await publish(account.id, 'offer_pending_review', {
        slug: offer.slug,
        title: offer.title,
        payoutCents: payout,
        status: 'pending_review',
      });
    } catch (error) {
      console.warn('[offers] held postback notifications failed', error);
    }
    return {
      credited: false,
      pendingReview: true,
      reason: 'pending_review' as const,
      message: 'Offer submitted for moderator review.',
      accountId: account.id,
      device,
    };
  }

  const outcome = await tx(async (client): Promise<PostbackOutcome> => {
    // Serialize per account so two postbacks can never both pay for the same
    // non-repeatable offer.
    const locked = await client.query(`select id from accounts where id = $1 for update`, [account.id]);
    if (!locked.rows.length) throw new HttpError(404, 'Account not found.', 'not_found');

    // Any completed or held row counts, including a previous postback's own row.
    // The day check uses the database clock so it agrees with the ledger.
    const completed = await client.query(
      `select (completed_at >= current_date) as today from offer_progress
        where account_id = $1 and offer_id = $2 and status in ('completed', 'pending_review')
        order by completed_at desc nulls last limit 1`,
      [account.id, offer.slug],
    );
    if (completed.rows.length) {
      if (!offer.repeatable) return { credited: false, reason: 'already_completed' };
      if (offer.repeatable === 'daily' && completed.rows[0].today) {
        return { credited: false, reason: 'daily_locked' };
      }
    }

    const inserted = await client.query(
      `insert into offer_progress (account_id, offer_id, status, source, external_txn_id, completed_at, payout_cents, meta)
       values ($1, $2, 'completed', 'postback', $3, now(), $4, $5::jsonb)
       on conflict do nothing
       returning id`,
      [account.id, offer.slug, input.txnId, payout, JSON.stringify({ txnId: input.txnId, device })],
    );
    if (!inserted.rows.length) return { credited: false, reason: 'already_completed' };

    let balance = await creditAccount(
      client,
      account.id,
      payout,
      'earning',
      `${offer.title} · ${offer.brand} (postback)`,
      offer.slug,
      { txnId: input.txnId, device },
    );
    await touchStreak(client, account.id);
    const offerBoost = promoReady ? await consumeOfferBoost(client, account.id) : 0;
    if (offerBoost > 0) {
      balance = await creditAccount(
        client,
        account.id,
        offerBoost,
        'bonus',
        `Offer boost · ${offer.title}`,
        offer.slug,
        { promoType: 'offer_boost' },
      );
    }
    return { credited: true, balanceCents: balance, offerBoostCents: offerBoost };
  });

  if (!outcome.credited) {
    return {
      credited: false,
      duplicate: outcome.reason === 'already_completed',
      reason: outcome.reason,
      message:
        outcome.reason === 'already_completed'
          ? 'You already completed this offer.'
          : 'This daily offer is already credited today.',
      accountId: account.id,
      device,
    };
  }

  await notify({
    accountId: account.id,
    type: 'offer',
    title: `+${formatCents(payout + outcome.offerBoostCents)} credited`,
    body:
      outcome.offerBoostCents > 0
        ? `${offer.brand} confirmed "${offer.title}", plus an offer boost of ${formatCents(outcome.offerBoostCents)}.`
        : `${offer.brand} confirmed "${offer.title}".`,
    url: '/dashboard/rewards',
    toastKey: `offer-credit:${offer.slug}`,
  });
  await publish(account.id, 'offer_completed', {
    slug: offer.slug,
    title: offer.title,
    payoutCents: payout,
    balanceCents: outcome.balanceCents,
  });
  await recordOfferEvent({
    accountId: account.id,
    offerId: offer.slug,
    kind: 'postback',
    ip: device.ip,
    userAgent: device.userAgent,
    meta: { txnId: input.txnId, payoutCents: payout, device },
  });
  await logAudit(account.id, 'postback_credited', {
    ip: device.ip ?? undefined,
    userAgent: device.userAgent ?? undefined,
    offer: offer.slug,
    txnId: input.txnId,
    payoutCents: payout,
    device,
  });
  await syncAchievements(account.id);

  return {
    credited: true,
    balanceCents: outcome.balanceCents,
    accountId: account.id,
    device,
    message: 'Offer credited.',
  };
}

export type OfferReviewResult =
  | { ok: true; decision: 'approve'; progressId: string; payoutCents: number; balanceCents: number; username: string }
  | { ok: true; decision: 'reject'; progressId: string; payoutCents: number; username: string };

/**
 * Moderator/owner decision on a held offer completion. Approving credits the
 * payout through the same reward path as an instant completion; rejecting
 * closes the submission without paying. Both are written to the mod log.
 */
export async function reviewOfferSubmission(input: {
  admin: Account;
  progressId: string;
  decision: 'approve' | 'reject';
  reason?: string;
}): Promise<OfferReviewResult> {
  const settings = await getModerationSettings().catch(() => normalizeModerationSettings({}));
  if (!canReviewOffers(input.admin.role, settings)) {
    throw new HttpError(
      403,
      `Only a ${settings.reviewMinRole === 'mod' ? 'moderator' : settings.reviewMinRole} or above can confirm held offers.`,
      'forbidden',
    );
  }
  const row = await one<any>(
    `select p.id, p.account_id, p.offer_id, p.status, p.payout_cents::float8 as payout_cents, p.meta,
            a.username
       from offer_progress p
       join accounts a on a.id = p.account_id
      where p.id = $1`,
    [input.progressId],
  );
  if (!row) throw new HttpError(404, 'That offer submission was not found.', 'not_found');
  if (row.status !== 'pending_review') {
    throw new HttpError(409, 'That offer is no longer waiting for review.', 'not_pending');
  }
  const storedMeta = row.meta && typeof row.meta === 'object' ? (row.meta as Record<string, unknown>) : {};
  const catalogOffer = findOffer(String(row.offer_id));
  const storedTitle =
    (typeof storedMeta.offer === 'string' && storedMeta.offer.trim()) || String(row.offer_id);
  // A held completion must stay approvable even if its catalog entry was
  // renamed or removed after the user completed it. The payout and title were
  // saved with the submission, so use a safe stand-in offer instead of failing.
  const offer: Offer = catalogOffer ?? {
    slug: String(row.offer_id),
    title: storedTitle,
    brand: typeof storedMeta.brand === 'string' ? storedMeta.brand : 'Cashcade partner',
    glyph: '🎁',
    accent: 'mint',
    category: (['survey', 'shopping', 'gaming', 'finance', 'apps', 'video', 'daily'].includes(String(storedMeta.category))
      ? String(storedMeta.category)
      : 'shopping') as Offer['category'],
    payoutCents: Math.max(1, Number(row.payout_cents ?? 0) || 1),
    minutes: 0,
    difficulty: 'Easy',
    tagline: '',
    description: '',
    requirements: [],
    platform: 'Any',
    steps: [],
  };
  const payoutCents = Math.max(1, Math.round(Number(row.payout_cents ?? offer.payoutCents) || offer.payoutCents));
  const reviewMeta = {
    reviewedBy: input.admin.username,
    reviewedById: input.admin.id,
    reviewedAt: new Date().toISOString(),
    decision: input.decision,
    reviewReason: input.reason?.trim() || null,
  };
  const reason =
    input.reason?.trim() ||
    (input.decision === 'approve' ? 'Offers approved after review' : 'Offers rejected after review');

  if (input.decision === 'reject') {
    const updated = await query(
      `update offer_progress
          set status = 'rejected',
              meta = $2::jsonb
        where id = $1 and status = 'pending_review'
        returning id`,
      [input.progressId, JSON.stringify({ ...storedMeta, ...reviewMeta })],
    );
    if (!updated.length) throw new HttpError(409, 'That offer is no longer waiting for review.', 'not_pending');
    try {
      await notify({
        accountId: row.account_id,
        type: 'offer',
        title: 'Offer not approved',
        body: `${offer.title} was reviewed and not approved${reviewMeta.reviewReason ? `: ${reviewMeta.reviewReason}` : '.'}`,
        url: '/dashboard/offers',
        toastKey: `offer-rejected:${offer.slug}:${input.progressId}`,
        bypassPrefs: true,
      }).catch(() => undefined);
      await publish(row.account_id, 'offer_reviewed', {
        slug: offer.slug,
        status: 'rejected',
        payoutCents,
        reason: reviewMeta.reviewReason,
      }).catch(() => undefined);
      await recordOfferEvent({
        accountId: row.account_id,
        offerId: offer.slug,
        kind: 'rejected',
        meta: { progressId: input.progressId, reviewed: true, ...reviewMeta },
      }).catch(() => undefined);
    } catch (error) {
      console.warn('[offers] reject side effects failed', error);
    }
    return { ok: true, decision: 'reject', progressId: input.progressId, payoutCents, username: row.username };
  }

  const promoReady = await ensurePromoSchema().then(() => true).catch(() => false);
  let outcome: Awaited<ReturnType<typeof creditOfferRewards>>;
  try {
    outcome = await tx(async (client) => {
      const updated = await client.query(
        `update offer_progress
            set status = 'completed',
                completed_at = now(),
                meta = $2::jsonb
          where id = $1 and status = 'pending_review'
          returning id`,
        [input.progressId, JSON.stringify({ ...storedMeta, ...reviewMeta })],
      );
      if (!updated.rows.length) {
        throw new HttpError(409, 'That offer is no longer waiting for review.', 'not_pending');
      }
      return creditOfferRewards(client, row.account_id, offer, payoutCents, { reviewed: true }, promoReady);
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('[offers] approval credit transaction failed', error);
    throw new HttpError(
      500,
      'The payout could not be saved, so nothing was changed. Check the database connection and try again.',
      'approval_failed',
    );
  }

  // The credit is committed. Side effects must never turn a successful
  // approval into a server error or a duplicate retry.
  try {
    await notifyReferral(outcome.referralAccountId);
    await notify({
      accountId: row.account_id,
      type: 'offer',
      title: `+${formatCents(payoutCents + outcome.streakBonus + outcome.offerBoost)} credited`,
      body: `${offer.title} was confirmed by a moderator${outcome.streakBonus > 0 ? `, plus a ${outcome.streak}-day streak bonus of ${formatCents(outcome.streakBonus)}` : ''}${outcome.offerBoost > 0 ? `${outcome.streakBonus > 0 ? ' and' : ','} an offer boost of ${formatCents(outcome.offerBoost)}` : ''}.`,
      url: '/dashboard/rewards',
      icon: offer.glyph,
      toastKey: `offer-credit:${offer.slug}`,
      bypassPrefs: true,
    }).catch(() => undefined);
    await recordOfferEvent({
      accountId: row.account_id,
      offerId: offer.slug,
      kind: 'complete',
      meta: { payoutCents, progressId: input.progressId, reviewed: true, ...reviewMeta },
    }).catch(() => undefined);
    await publish(row.account_id, 'offer_reviewed', {
      slug: offer.slug,
      status: 'completed',
      payoutCents,
      balanceCents: outcome.balance,
    }).catch(() => undefined);
    await publish(row.account_id, 'offer_completed', {
      slug: offer.slug,
      title: offer.title,
      payoutCents,
      balanceCents: outcome.balance,
      streakDays: outcome.streak,
    }).catch(() => undefined);
    await syncAchievements(row.account_id).catch(() => undefined);
  } catch (error) {
    console.warn('[offers] approve side effects failed', error);
  }
  return {
    ok: true,
    decision: 'approve',
    progressId: input.progressId,
    payoutCents,
    balanceCents: outcome.balance,
    username: row.username,
  };
}

export async function getOfferProgress(accountId: string) {
  const rows = await query<any>(
    `select offer_id, status, started_at, completed_at, payout_cents::float8 as payout_cents,
            (status = 'completed' and completed_at >= current_date) as completed_today
       from offer_progress where account_id = $1`,
    [accountId],
  );
  const toIso = (value: unknown): string | null => {
    if (!value) return null;
    const date = new Date(value as string);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  };
  return rows.map((row) => ({
    offerId: row.offer_id as string,
    status: row.status as string,
    pendingReview: row.status === 'pending_review',
    startedAt: toIso(row.started_at) ?? toIso(row.completed_at) ?? new Date().toISOString(),
    completedAt: toIso(row.completed_at),
    payoutCents: Number(row.payout_cents ?? 0),
    // Decided by Postgres, the same clock the credit uses. The offers API used
    // to compare `toDateString()` in Node, which disagreed with the database
    // around midnight and left daily cards locked or unlocked at the wrong time.
    completedToday: Boolean(row.completed_today),
  }));
}
