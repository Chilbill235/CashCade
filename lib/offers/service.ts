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
import { assertAccountActive, assertAccountIdActive } from '../account-status';
import { consumeOfferBoost, ensurePromoSchema } from '../promo-perks';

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
        where account_id = $1 and offer_id = $2 and status = 'completed' and completed_at >= current_date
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
  /** Who completed it and from where, so API clients can see the device. */
  device: { label: string; ip: string; userAgent: string };
};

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
            extract(epoch from (now() - started_at))::float8 as server_elapsed_seconds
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
  if (progress.status === 'completed' && !offer.repeatable) {
    throw new HttpError(409, 'You have already been credited for this offer.', 'already_completed');
  }
  if (offer.repeatable === 'daily' && (await completedToday(input.account.id, offer.slug))) {
    throw new HttpError(429, 'This daily offer is already credited today.', 'daily_locked');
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
      where account_id = $1 and offer_id = $2 and status = 'completed'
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

  const promoReady = await ensurePromoSchema().then(() => true).catch(() => false);
  const outcome = await tx(async (client) => {
    const locked = await client.query(
      `select referred_by, referral_rewarded, streak_days from accounts where id = $1 for update`,
      [input.account.id],
    );
    const accountRow = locked.rows[0];
    if (!accountRow) throw new HttpError(404, 'Account not found.', 'not_found');

    const marked = await client.query(
      `update offer_progress
          set status = 'completed',
              completed_at = now(),
              payout_cents = $2,
              meta = $3::jsonb
        where id = $1
          and (status <> 'completed' or completed_at is null or completed_at::date < current_date)
        returning id`,
      [
        progress.id,
        payoutCents,
        JSON.stringify({ answers: input.answers, elapsedMs: trustedElapsedMs, clientElapsedMs: input.elapsedMs, device }),
      ],
    );
    if (!marked.rows.length) {
      throw new HttpError(429, 'This offer was already credited today.', 'daily_locked');
    }

    const balance = await creditAccount(
      client,
      input.account.id,
      payoutCents,
      'earning',
      `${offer.title} · ${offer.brand}`,
      offer.slug,
      { brand: offer.brand, category: offer.category },
    );

    const previousStreak = Number(accountRow.streak_days ?? 0);
    const streak = await touchStreak(client, input.account.id);
    let streakBonus = 0;
    if (STREAK_BONUSES[streak] && streak !== previousStreak) {
      streakBonus = STREAK_BONUSES[streak];
      await creditAccount(
        client,
        input.account.id,
        streakBonus,
        'bonus',
        `${streak}-day streak bonus`,
        `streak-${streak}`,
      );
    }
    // A claimed offer boost pays on top of the next approved offer.
    const offerBoost = promoReady ? await consumeOfferBoost(client, input.account.id) : 0;
    let finalBalance = balance;
    if (offerBoost > 0) {
      finalBalance = await creditAccount(
        client,
        input.account.id,
        offerBoost,
        'bonus',
        `Offer boost · ${offer.title}`,
        offer.slug,
        { promoType: 'offer_boost' },
      );
    }

    if (accountRow.referred_by && !accountRow.referral_rewarded) {
      await client.query(`update accounts set referral_rewarded = true where id = $1`, [input.account.id]);
      await creditAccount(
        client,
        accountRow.referred_by,
        50,
        'referral',
        'Referral completed their first offer',
        input.account.id,
      );
      await notify({
        accountId: accountRow.referred_by,
        type: 'bonus',
        title: 'Referral bonus unlocked',
        body: 'Someone you invited completed their first offer. +$0.50 credited.',
        url: '/dashboard/rewards',
      });
    }

    return { balance: finalBalance, streak, streakBonus, offerBoost };
  });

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

  const sameNetworkAccounts = input.ip ? await offerIpRisk(input.account.id, offer.slug, input.ip) : 0;
  await recordOfferEvent({
    accountId: input.account.id,
    offerId: offer.slug,
    kind: sameNetworkAccounts > 0 ? 'fraud_flag' : 'complete',
    ip: input.ip,
    userAgent: input.userAgent,
    meta: { payoutCents, sameNetworkAccounts },
  });
  if (sameNetworkAccounts > 0) {
    // Shared connections are common (families, campuses), so one flag only
    // raises the risk score. Repeated flags in one day trigger a short hold for
    // review instead of a permanent ban.
    await query(`update accounts set risk_score = risk_score + 10, updated_at = now() where id = $1`, [
      input.account.id,
    ]).catch(() => undefined);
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
    if (flagCount >= 3) {
      const hold = await one<{ id: string; username: string; status_until: string }>(
        `update accounts
            set status = 'frozen',
                status_reason = $2,
                status_until = now() + interval '24 hours',
                updated_at = now()
          where id = $1 and status = 'active' and role = 'user'
          returning id, username, status_until`,
        [input.account.id, 'Automatic 24-hour hold: repeated shared-network offer flags'],
      ).catch(() => null);
      if (hold) {
        const until = new Date(hold.status_until).toISOString();
        const reason = 'Automatic 24-hour hold: repeated shared-network offer flags';
        await publish(input.account.id, 'account_status', { status: 'frozen', reason, until });
        await notify({
          accountId: input.account.id,
          type: 'system',
          title: 'Account on a 24-hour hold',
          body: `${reason}. Offers and cashouts are paused while we review the shared network. This lifts automatically.`,
          url: '/suspended?state=frozen',
          priority: 'high',
          toastKey: 'account-status:frozen',
          bypassPrefs: true,
        });
        await raiseOwnerAlert({
          kind: 'fraud',
          severity: 'critical',
          title: `Auto-hold · ${hold.username}`,
          body: `${flagCount} shared-network offer flags in 24h. The account is frozen until ${until}. Review the IP and device before lifting the hold.`,
          url: '/dashboard/admin/users',
          accountId: input.account.id,
          meta: {
            actor: hold.username,
            actorId: input.account.id,
            action: 'auto_hold',
            reason,
            flagCount,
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
  await syncAchievements(input.account.id);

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

  const account = await one<{ id: string }>(
    `select id from accounts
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

  const outcome = await tx(async (client): Promise<PostbackOutcome> => {
    // Serialize per account so two postbacks can never both pay for the same
    // non-repeatable offer.
    const locked = await client.query(`select id from accounts where id = $1 for update`, [account.id]);
    if (!locked.rows.length) throw new HttpError(404, 'Account not found.', 'not_found');

    // Any completed row counts, including a previous postback's own row.
    const completed = await client.query(
      `select completed_at from offer_progress
        where account_id = $1 and offer_id = $2 and status = 'completed'
        order by completed_at desc limit 1`,
      [account.id, offer.slug],
    );
    if (completed.rows.length) {
      if (!offer.repeatable) return { credited: false, reason: 'already_completed' };
      if (
        offer.repeatable === 'daily' &&
        completed.rows[0].completed_at &&
        new Date(completed.rows[0].completed_at).toDateString() === new Date().toDateString()
      ) {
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

export async function getOfferProgress(accountId: string) {
  const rows = await query<any>(
    `select offer_id, status, started_at, completed_at, payout_cents::float8 as payout_cents,
            (status = 'completed' and completed_at >= current_date) as completed_today
       from offer_progress where account_id = $1`,
    [accountId],
  );
  return rows.map((row) => ({
    offerId: row.offer_id as string,
    status: row.status as string,
    startedAt: new Date(row.started_at).toISOString(),
    completedAt: row.completed_at ? new Date(row.completed_at).toISOString() : null,
    payoutCents: Number(row.payout_cents ?? 0),
    // Decided by Postgres, the same clock the credit uses. The offers API used
    // to compare `toDateString()` in Node, which disagreed with the database
    // around midnight and left daily cards locked or unlocked at the wrong time.
    completedToday: Boolean(row.completed_today),
  }));
}
