import { one, query, tx } from './db';
import { HttpError } from './api';
import { accountSelect, mapAccount, type Account } from './auth';
import { computeCashoutRule, creditAccount } from './wallet';
import { currencyByCode, explorerFor, statusMeta } from './currencies';
import {
  createPayout,
  demoPayoutsEnabled,
  demoProgress,
  demoTxHash,
  getPayoutStatus,
  mapPayoutStatus,
  stageForStatus,
} from './nowpayments';
import { notify } from './notify';
import { publish } from './realtime';
import { formatCents, shortId } from './format';
import type { WithdrawalDetailView, WithdrawalEventView, WithdrawalView } from './view-types';
import { queueWithdrawalEmail } from './account-emails';
import { appBaseUrl } from './apps';
import { receiptToken } from './receipt';
import { raiseOwnerAlert } from './alerts';
import { verifyAddress } from './address-verify';

export function mapWithdrawal(row: any): WithdrawalView {
  const currency = currencyByCode(row.currency);
  return {
    id: row.id,
    shortId: shortId(row.id),
    amountCents: Number(row.amount_cents),
    currency: row.currency,
    ticker: currency?.ticker ?? row.currency.toUpperCase(),
    network: row.network,
    address: row.address,
    status: row.status,
    txHash: row.tx_hash ?? null,
    explorerUrl: row.tx_hash ? explorerFor(row.currency, row.tx_hash) : null,
    cryptoAmount: row.crypto_amount != null ? Number(row.crypto_amount) : null,
    feeCents: Number(row.fee_cents ?? 0),
    demo: Boolean(row.demo),
    failureReason: row.failure_reason ?? null,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
    completedAt: row.completed_at ? new Date(row.completed_at).toISOString() : null,
  };
}

function mapEvent(row: any): WithdrawalEventView {
  return {
    id: Number(row.id),
    status: row.status,
    message: row.message,
    source: row.source,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export async function listWithdrawals(accountId: string, limit = 25): Promise<WithdrawalView[]> {
  const rows = await query<any>(
    `select * from withdrawals where account_id = $1 order by created_at desc limit $2`,
    [accountId, limit],
  );
  return rows.map(mapWithdrawal);
}

async function loadWithdrawal(accountId: string, id: string) {
  return one<any>(`select * from withdrawals where id = $1 and account_id = $2`, [id, accountId]);
}

export async function getWithdrawalDetail(accountId: string, id: string): Promise<WithdrawalDetailView | null> {
  const row = await one<any>(
    `select w.*, (select coalesce(json_agg(json_build_object(
        'id', e.id, 'status', e.status, 'message', e.message, 'source', e.source, 'created_at', e.created_at
      ) order by e.id), '[]'::json) from withdrawal_events e where e.withdrawal_id = w.id) as events
       from withdrawals w
      where w.id = $1 and w.account_id = $2`,
    [id, accountId],
  );
  if (!row) return null;
  const events: WithdrawalEventView[] = (row.events ?? []).map(mapEvent);
  return {
    ...mapWithdrawal(row),
    events,
    nowpaymentsPayoutId: row.nowpayments_payout_id ?? null,
    requestedIp: row.requested_ip ?? null,
    receiptUrl: `${appBaseUrl()}/receipt/${receiptToken(row.id)}`,
  };
}

async function addEvent(withdrawalId: string, status: string, message: string, source = 'system') {
  const rows = await query<{ id: number }>(
    `insert into withdrawal_events (withdrawal_id, status, message, source)
     values ($1, $2, $3, $4) returning id::float8 as id`,
    [withdrawalId, status, message, source],
  );
  return Number(rows[0]?.id ?? 0);
}

export async function requestWithdrawal(input: {
  account: Account;
  amountCents: number;
  currencyCode: string;
  address: string;
  ip: string;
  idempotencyKey?: string | null;
}) {
  const currency = currencyByCode(input.currencyCode);
  if (!currency) throw new HttpError(400, 'Choose a supported crypto currency.', 'unsupported_currency');

  const address = input.address.trim();
  const addressCheck = verifyAddress(currency.code, address);
  if (!addressCheck.valid) {
    throw new HttpError(
      422,
      `That does not look like a valid ${currency.ticker} (${currency.network}) address. ${currency.addressHint}.`,
      'bad_address',
    );
  }

  const amountCents = Math.round(Number(input.amountCents));
  if (!Number.isFinite(amountCents) || amountCents <= 0) {
    throw new HttpError(400, 'Enter a valid withdrawal amount.', 'bad_amount');
  }

  if (input.idempotencyKey) {
    const existing = await one<{ id: string }>(
      `select id from withdrawals where account_id = $1 and idempotency_key = $2`,
      [input.account.id, input.idempotencyKey],
    );
    if (existing) {
      const detail = await getWithdrawalDetail(input.account.id, existing.id);
      return { withdrawal: detail!, warning: null as string | null, pendingVerification: false, replayed: true };
    }
  }

  const prepared = await tx(async (client) => {
    const locked = await client.query(
      `select ${accountSelect('accounts')} from accounts where id = $1 for update`,
      [input.account.id],
    );
    const fresh = mapAccount(locked.rows[0]);
    const rule = computeCashoutRule(fresh);
    // The account rule ($10 first, then 5% of lifetime with a $5 floor) is the
    // product contract; a network's own floor must not raise it above that.
    const minimum = rule.minCents;
    if (amountCents < minimum) {
      throw new HttpError(
        400,
        `The minimum for this withdrawal is ${formatCents(minimum)}. ${rule.firstCashout ? 'Your first cashout needs $10.00; after that the 5% rule applies.' : ''}`.trim(),
        'below_minimum',
      );
    }
    // A payout that is the same as or smaller than the network fee would send
    // nothing to the wallet, so block it before any balance is held.
    if (currency.feeCents > 0 && amountCents <= currency.feeCents) {
      throw new HttpError(
        400,
        `The amount must be more than the ${formatCents(currency.feeCents)} network fee for ${currency.ticker} on ${currency.network}.`,
        'below_fee',
      );
    }
    if (amountCents > fresh.balance_cents) {
      throw new HttpError(
        400,
        `You only have ${formatCents(fresh.balance_cents)} available. Earn a little more or lower the amount.`,
        'insufficient_funds',
      );
    }

    const inserted = await client.query(
      `insert into withdrawals (account_id, amount_cents, currency, network, address, status, stage,
                                idempotency_key, requested_ip, demo)
       values ($1, $2, $3, $4, $5, 'queued', 'requested', $6, $7, $8)
       returning *`,
      [
        input.account.id,
        amountCents,
        currency.code,
        currency.network,
        address,
        input.idempotencyKey ?? null,
        input.ip,
        demoPayoutsEnabled(),
      ],
    );
    const withdrawal = inserted.rows[0];

    const balanceRows = await client.query(
      `update accounts
          set balance_cents = balance_cents - $2::bigint,
              total_cashed_out_cents = total_cashed_out_cents + $2::bigint,
              cashout_count = cashout_count + 1,
              updated_at = now()
        where id = $1
        returning balance_cents::float8 as balance_cents`,
      [input.account.id, amountCents],
    );
    const balance = Number(balanceRows.rows[0].balance_cents);

    await client.query(
      `insert into ledger (account_id, kind, amount_cents, balance_after_cents, description, ref_id, meta)
       values ($1, 'cashout', $2, $3, $4, $5, $6::jsonb)`,
      [
        input.account.id,
        -amountCents,
        balance,
        `Crypto cashout · ${currency.ticker} ${currency.network}`,
        withdrawal.id,
        JSON.stringify({ currency: currency.code, address }),
      ],
    );
    await client.query(
      `insert into withdrawal_events (withdrawal_id, status, message, source)
       values ($1, 'queued', $2, 'system')`,
      [withdrawal.id, `Withdrawal requested for ${formatCents(amountCents)} in ${currency.ticker} (${currency.network}).`],
    );

    return { withdrawal, balance, rule, minimum };
  });

  const withdrawalId = prepared.withdrawal.id as string;
  let warning: string | null = null;
  let pendingVerification = false;

  await raiseOwnerAlert({
    kind: 'cashout',
    severity: amountCents >= 10_000 ? 'warning' : 'info',
    title: `Cashout request · ${formatCents(amountCents)}`,
    body: `${input.account.username} requested ${currency.ticker} (${currency.network}). Balance after: ${formatCents(prepared.balance)}.`,
    url: `/dashboard/withdrawals/${withdrawalId}`,
    accountId: input.account.id,
    meta: {
      actor: input.account.username,
      actorId: input.account.id,
      action: 'cashout_requested',
      amountCents,
      currency: currency.ticker,
      network: currency.network,
      balanceAfterCents: prepared.balance,
      ip: input.ip,
      withdrawalId,
    },
    // The owner's phone must buzz even when the owner is the one cashing out.
    includeAccount: true,
  });

  let payout: Awaited<ReturnType<typeof createPayout>> | null = null;
  try {
    payout = await createPayout({
      amountCents,
      currency: currency.code,
      address,
      externalId: withdrawalId,
      // Always use the public production origin. An unset or localhost APP_URL
      // made NOWPayments post IPN callbacks to localhost, so payout status and
      // payout emails never arrived on the live site.
      ipnUrl: `${appBaseUrl()}/api/nowpayments/ipn`,
      label: `Cashcade payout ${shortId(withdrawalId)}`,
    });
  } catch (error) {
    // createPayout only throws when no provider batch exists. From this point
    // on a batch may be live, so later tracking errors must never refund.
    const raw = error instanceof Error ? error.message : 'Payout engine rejected the request.';
    const message = /[.!?]$/.test(raw.trim()) ? raw.trim() : `${raw.trim()}.`;
    await failAndRefund(withdrawalId, input.account.id, amountCents, message);
    warning = `${message} Your balance was refunded.`;
  }

  if (!payout) {
    const detail = await getWithdrawalDetail(input.account.id, withdrawalId);
    return { withdrawal: detail!, warning, pendingVerification, replayed: false };
  }

  pendingVerification = payout.requiresVerification;
  const status = payout.requiresVerification ? 'queued' : payout.status;

  try {
    await query(
      `update withdrawals
          set nowpayments_payout_id = $2,
              nowpayments_withdrawal_id = $3,
              status = $4,
              stage = $5,
              tx_hash = $6,
              crypto_amount = $7,
              demo = $8,
              updated_at = now()
        where id = $1`,
      [
        withdrawalId,
        payout.payoutId,
        payout.withdrawalId,
        status,
        stageForStatus(status),
        payout.txHash,
        payout.cryptoAmount,
        payout.demo,
      ],
    );
    await addEvent(
      withdrawalId,
      status,
      payout.requiresVerification
        ? `NOWPayments created payout batch ${payout.payoutId ?? '—'} and is waiting for 2FA verification. No funds were refunded.`
        : payout.demo
          ? `Demo payout engine accepted the request (${payout.cryptoAmount} ${currency.ticker}).`
          : `NOWPayments accepted the payout batch (${payout.cryptoAmount} ${currency.ticker}).`,
      'nowpayments',
    );

    if (payout.requiresVerification) {
      await raiseOwnerAlert({
        kind: 'payout_verification',
        severity: 'critical',
        title: `Payout needs 2FA verification · ${formatCents(amountCents)}`,
        body: `${input.account.username}'s payout batch ${payout.payoutId ?? '—'} was created but not verified. ${payout.verificationError ?? 'Add NOWPAYMENTS_2FA_SECRET so future payouts verify automatically.'}`,
        url: `/dashboard/withdrawals/${withdrawalId}`,
        accountId: input.account.id,
        meta: {
          actor: input.account.username,
          actorId: input.account.id,
          action: 'payout_verification',
          amountCents,
          currency: currency.ticker,
          network: currency.network,
          payoutId: payout.payoutId,
          reason: payout.verificationError ?? null,
          withdrawalId,
        },
        dedupeKey: `payout-verification:${withdrawalId}`,
        includeAccount: true,
      });
    }

    await notify({
      accountId: input.account.id,
      type: 'cashout',
      title: payout.requiresVerification ? 'Withdrawal created · verification pending' : 'Withdrawal submitted',
      body: payout.requiresVerification
        ? `${formatCents(amountCents)} in ${currency.ticker} is queued. The payout provider is verifying the batch; funds are not refunded.`
        : `${formatCents(amountCents)} in ${currency.ticker} is on its way to your ${currency.network} wallet.`,
      url: `/dashboard/withdrawals/${withdrawalId}`,
      toastKey: `withdrawal-submitted:${withdrawalId}`,
      // A payout that is waiting on verification is time-sensitive: it must
      // reach the phone even inside quiet hours.
      priority: payout.requiresVerification ? 'high' : 'normal',
      actions: [
        { action: 'open', title: payout.requiresVerification ? 'Verify payout' : 'Track payout' },
        { action: 'mark_read', title: 'Got it' },
      ],
    });
    void queueWithdrawalEmail({
      accountId: input.account.id,
      title: payout.requiresVerification ? 'Withdrawal created · verification pending' : 'Withdrawal submitted',
      message: payout.requiresVerification
        ? `${formatCents(amountCents)} in ${currency.ticker} is queued while the payout provider verifies the batch. No funds were refunded.`
        : `${formatCents(amountCents)} in ${currency.ticker} is on its way to your ${currency.network} wallet. Track each stage from your withdrawals page.`,
      withdrawalId,
      amount: formatCents(amountCents),
      currency: currency.ticker,
      status,
    }).catch(() => undefined);
    await publish(input.account.id, 'withdrawal_created', {
      id: withdrawalId,
      amountCents,
      balanceCents: prepared.balance,
      status,
      currency: currency.code,
    });
  } catch (error) {
    console.error('[withdrawal] provider batch created but tracking update failed', error);
    await raiseOwnerAlert({
      kind: 'payout_tracking',
      severity: 'critical',
      title: `Payout batch created but tracking failed · ${formatCents(amountCents)}`,
      body: `${input.account.username}'s batch ${payout.payoutId ?? '—'} exists at the provider, but the local tracker could not be updated. Do not refund; reconcile it manually.`,
      url: `/dashboard/withdrawals/${withdrawalId}`,
      accountId: input.account.id,
      meta: {
        actor: input.account.username,
        actorId: input.account.id,
        action: 'payout_tracking_failed',
        amountCents,
        currency: currency.ticker,
        network: currency.network,
        payoutId: payout.payoutId,
        withdrawalId,
      },
      dedupeKey: `payout-tracking:${withdrawalId}`,
    }).catch(() => undefined);
    pendingVerification = true;
  }

  const detail = await getWithdrawalDetail(input.account.id, withdrawalId);
  return { withdrawal: detail!, warning, pendingVerification, replayed: false };
}

async function failAndRefund(withdrawalId: string, accountId: string, amountCents: number, reason: string): Promise<boolean> {
  // IPN retries and the reconciliation cron can race. Only the transaction that
  // actually flips the row out of a live status may refund and notify.
  const refundedBalance = await tx<number | null>(async (client) => {
    const updated = await client.query(
      `update withdrawals
          set status = 'failed', stage = 'failed', failure_reason = $2, updated_at = now()
        where id = $1 and status not in ('failed', 'cancelled')
        returning id`,
      [withdrawalId, reason.slice(0, 500)],
    );
    if (!updated.rows.length) return null;
    await client.query(
      `update accounts
          set balance_cents = balance_cents + $2::bigint,
              total_cashed_out_cents = greatest(0, total_cashed_out_cents - $2::bigint),
              cashout_count = greatest(0, cashout_count - 1),
              updated_at = now()
        where id = $1`,
      [accountId, amountCents],
    );
    const balanceRows = await client.query(
      `select balance_cents::float8 as balance_cents from accounts where id = $1`,
      [accountId],
    );
    const newBalance = Number(balanceRows.rows[0]?.balance_cents ?? 0);
    await client.query(
      `insert into ledger (account_id, kind, amount_cents, balance_after_cents, description, ref_id)
       values ($1, 'adjustment', $2, $3, $4, $5)`,
      [
        accountId,
        amountCents,
        newBalance,
        'Withdrawal refunded',
        withdrawalId,
      ],
    );
    await client.query(
      `insert into withdrawal_events (withdrawal_id, status, message, source)
       values ($1, 'failed', $2, 'system')`,
      [withdrawalId, `Payout failed: ${reason.slice(0, 300)}. Funds were returned to your balance.`],
    );
    return newBalance;
  });

  if (refundedBalance === null) return false;

  await notify({
    accountId,
    type: 'cashout',
    title: 'Withdrawal refunded',
    body: `${formatCents(amountCents)} was returned to your balance. ${reason.slice(0, 160)}`,
    url: `/dashboard/withdrawals/${withdrawalId}`,
    priority: 'high',
    dedupeKey: `withdrawal-refunded:${withdrawalId}`,
    toastKey: `withdrawal-refunded:${withdrawalId}`,
  });
  void queueWithdrawalEmail({
    accountId,
    title: 'Withdrawal refunded',
    message: `${formatCents(amountCents)} was returned to your Cashcade balance. ${reason.slice(0, 200)}`,
    withdrawalId,
    amount: formatCents(amountCents),
    status: 'failed · refunded',
  }).catch(() => undefined);
  const actorRow = await one<{ username: string }>(
    `select username from accounts where id = $1`,
    [accountId],
  ).catch(() => null);
  await raiseOwnerAlert({
    kind: 'payout_failed',
    severity: 'critical',
    title: `Payout failed · ${formatCents(amountCents)} refunded`,
    body: reason.slice(0, 300),
    url: `/dashboard/withdrawals/${withdrawalId}`,
    accountId,
    meta: {
      actor: actorRow?.username ?? null,
      actorId: accountId,
      action: 'payout_failed',
      amountCents,
      reason: reason.slice(0, 300),
      withdrawalId,
    },
    dedupeKey: `payout-failed:${withdrawalId}`,
  });
  await publish(accountId, 'withdrawal_failed', {
    id: withdrawalId,
    reason,
    balanceCents: refundedBalance,
  });
  return true;
}

const FINAL_STATUSES = new Set(['completed', 'failed', 'cancelled']);

async function applyStatus(
  row: any,
  next: { status: string; txHash?: string | null; failureReason?: string | null; rawStatus?: string },
  source: string,
) {
  const rowFinal = FINAL_STATUSES.has(row.status);

  if (rowFinal && !FINAL_STATUSES.has(next.status)) {
    // IPNs are delivered at least once and can arrive out of order. Never move
    // a finished payout backwards, but do capture a hash that lands late.
    if (next.txHash && !row.tx_hash) {
      await query(`update withdrawals set tx_hash = $2, updated_at = now() where id = $1`, [row.id, next.txHash]);
      await publish(row.account_id, 'withdrawal_updated', {
        id: row.id,
        status: row.status,
        txHash: next.txHash,
      });
      return true;
    }
    return false;
  }

  // A paid payout is never clawed back by a late failure callback; that needs
  // manual review, and refunding here would pay the user twice.
  if (row.status === 'completed' && next.status === 'failed') return false;

  if (next.status === 'failed') {
    // A failed payout always returns the funds, whether the failure comes from
    // the payout call, a status poll or a NOWPayments IPN callback.
    if (row.status === 'failed') return false;
    return failAndRefund(
      row.id,
      row.account_id,
      Number(row.amount_cents),
      next.failureReason ?? 'The payout provider reported a failure.',
    );
  }

  if (next.status === row.status && (next.txHash ?? row.tx_hash) === row.tx_hash) {
    return false;
  }
  const meta = statusMeta(next.status);
  await query(
    `update withdrawals
        set status = $2,
            stage = $3,
            tx_hash = coalesce($4, tx_hash),
            failure_reason = coalesce($5, failure_reason),
            updated_at = now(),
            completed_at = case when $2 = 'completed' then coalesce(completed_at, now()) else completed_at end
      where id = $1`,
    [row.id, next.status, stageForStatus(next.status), next.txHash ?? null, next.failureReason ?? null],
  );
  await addEvent(row.id, next.status, meta.note, source);

  if (next.status === 'completed') {
    await notify({
      accountId: row.account_id,
      type: 'cashout',
      title: 'Cashout confirmed on-chain',
      body: `${formatCents(Number(row.amount_cents))} in ${row.currency.toUpperCase()} reached your wallet.`,
      url: `/dashboard/withdrawals/${row.id}`,
      priority: 'high',
    });
    void queueWithdrawalEmail({
      accountId: row.account_id,
      title: 'Cashout confirmed on-chain',
      message: `${formatCents(Number(row.amount_cents))} in ${row.currency.toUpperCase()} reached your wallet.`,
      withdrawalId: row.id,
      amount: formatCents(Number(row.amount_cents)),
      currency: row.currency.toUpperCase(),
      status: 'completed',
    }).catch(() => undefined);
  } else if (next.status === 'sent') {
    await notify({
      accountId: row.account_id,
      type: 'cashout',
      title: 'Payout broadcast',
      body: 'Your transaction is now on the blockchain and awaiting confirmations.',
      url: `/dashboard/withdrawals/${row.id}`,
    });
    void queueWithdrawalEmail({
      accountId: row.account_id,
      title: 'Payout broadcast',
      message: 'Your payout transaction is now on the blockchain and awaiting confirmations.',
      withdrawalId: row.id,
      amount: formatCents(Number(row.amount_cents)),
      currency: row.currency.toUpperCase(),
      status: 'sent',
    }).catch(() => undefined);
  }

  await publish(row.account_id, 'withdrawal_updated', {
    id: row.id,
    status: next.status,
    txHash: next.txHash ?? row.tx_hash ?? null,
  });
  return true;
}

/**
 * Pulls the authoritative payout state for one raw `withdrawals` row. Used by
 * the per-withdrawal tracker poll and by the reconciliation cron, so a missed
 * IPN still reaches the timeline on its own.
 */
async function refreshWithdrawalRow(row: any): Promise<boolean> {
  if (row.demo) {
    const progress = demoProgress(row.created_at);
    const txHash =
      progress.status === 'sent' || progress.status === 'completed'
        ? row.tx_hash ?? demoTxHash(row.currency)
        : null;
    return applyStatus(row, { status: progress.status, txHash }, 'demo');
  }

  if (!row.nowpayments_payout_id && !row.nowpayments_withdrawal_id) return false;

  const live = await getPayoutStatus(row.nowpayments_payout_id, row.nowpayments_withdrawal_id);
  return applyStatus(
    row,
    { status: live.status, txHash: live.txHash, failureReason: live.failureReason, rawStatus: live.rawStatus },
    'nowpayments',
  );
}

export async function syncWithdrawal(
  accountId: string,
  id: string,
  options: { force?: boolean } = {},
): Promise<WithdrawalDetailView | null> {
  const row = await loadWithdrawal(accountId, id);
  if (!row) return null;

  const staleMs = Date.now() - new Date(row.updated_at).getTime();
  if (!FINAL_STATUSES.has(row.status) && (options.force || staleMs >= 3_000)) {
    try {
      await refreshWithdrawalRow(row);
    } catch (error) {
      console.warn('[withdrawal] sync failed', error);
    }
  }

  return getWithdrawalDetail(accountId, id);
}

/** Staff (owner, admin, mod) may view any payout; normal users stay scoped to their own. */
async function loadWithdrawalForViewer(
  viewer: { id: string; role: string },
  id: string,
): Promise<{ row: any; isStaff: boolean } | null> {
  const isStaff = viewer.role === 'owner' || viewer.role === 'admin' || viewer.role === 'mod';
  const row = isStaff
    ? await one<any>(`select * from withdrawals where id = $1`, [id])
    : await loadWithdrawal(viewer.id, id);
  if (!row) return null;
  return { row, isStaff };
}

export async function getWithdrawalDetailForViewer(
  viewer: { id: string; role: string },
  id: string,
): Promise<WithdrawalDetailView | null> {
  const access = await loadWithdrawalForViewer(viewer, id);
  if (!access) return null;
  return access.isStaff ? getWithdrawalDetail(access.row.account_id, id) : getWithdrawalDetail(viewer.id, id);
}

export async function syncWithdrawalForViewer(
  viewer: { id: string; role: string },
  id: string,
  options: { force?: boolean } = {},
): Promise<WithdrawalDetailView | null> {
  const access = await loadWithdrawalForViewer(viewer, id);
  if (!access) return null;
  const { row } = access;

  const staleMs = Date.now() - new Date(row.updated_at).getTime();
  if (!FINAL_STATUSES.has(row.status) && (options.force || staleMs >= 3_000)) {
    try {
      await refreshWithdrawalRow(row);
    } catch (error) {
      console.warn('[withdrawal] sync failed', error);
    }
  }

  return access.isStaff
    ? getWithdrawalDetail(row.account_id, id)
    : getWithdrawalDetail(viewer.id, id);
}

/**
 * Refresh the newest in-flight payouts before the list is rendered. Without
 * this the history could show "processing" after the wallet had already been
 * credited, because only the detail page ever asked the provider for an update.
 */
export async function syncActiveWithdrawals(accountId: string, limit = 3): Promise<void> {
  const rows = await query<any>(
    `select * from withdrawals
      where account_id = $1 and status in ('queued', 'processing', 'sent')
      order by created_at desc
      limit $2`,
    [accountId, limit],
  ).catch(() => [] as any[]);
  await Promise.allSettled(
    rows.map(async (row) => {
      const staleMs = Date.now() - new Date(row.updated_at).getTime();
      if (staleMs < 3_000) return;
      try {
        await refreshWithdrawalRow(row);
      } catch (error) {
        console.warn('[withdrawal] list sync failed', row.id, error);
      }
    }),
  );
}

/**
 * Safety net for lost IPNs (blocked firewall, secret mismatch, downtime):
 * re-reads every live payout that has not settled yet.
 */
export async function reconcileWithdrawals(limit = 25): Promise<{ checked: number; updated: number }> {
  const rows = await query<any>(
    `select * from withdrawals
      where demo = false
        and status in ('queued', 'processing', 'sent')
        and (nowpayments_payout_id is not null or nowpayments_withdrawal_id is not null)
        and updated_at < now() - interval '45 seconds'
      order by updated_at asc
      limit $1`,
    [limit],
  );

  let updated = 0;
  for (const row of rows) {
    try {
      if (await refreshWithdrawalRow(row)) updated += 1;
    } catch (error) {
      console.warn('[withdrawal] reconcile failed', row.id, error);
    }
  }
  return { checked: rows.length, updated };
}

export type IpnUpdateResult = {
  found: boolean;
  applied: boolean;
  withdrawalId: string | null;
  status: string | null;
};

/**
 * Applies one payout IPN. NOWPayments describes a payout as a single withdrawal:
 * `{ id, batch_withdrawal_id, status, hash, error, unique_external_id, ... }`,
 * where `batch_withdrawal_id` is the id `POST /payout` returned (stored as
 * `nowpayments_payout_id`) and `id` is the withdrawal id. Older bodies wrap the
 * same fields in `withdrawals[]`; both are matched here.
 */
export async function applyIpnUpdate(input: {
  payoutId?: string | null;
  withdrawalId?: string | null;
  externalId?: string | null;
  status?: string | null;
  txHash?: string | null;
  failureReason?: string | null;
}): Promise<IpnUpdateResult> {
  const none: IpnUpdateResult = { found: false, applied: false, withdrawalId: null, status: null };
  if (!input.payoutId && !input.withdrawalId && !input.externalId) return none;

  const row = await one<any>(
    `select * from withdrawals
      where ($1::text is not null and nowpayments_payout_id = $1)
         or ($2::text is not null and nowpayments_withdrawal_id = $2)
         or ($3::text is not null and nowpayments_payout_id = $3)
         or ($3::text is not null and nowpayments_withdrawal_id = $3)
         or ($4::text is not null and id::text = $4)
      order by updated_at desc
      limit 1`,
    [input.payoutId ?? null, input.withdrawalId ?? null, input.externalId ?? null, input.externalId ?? null],
  );
  if (!row) return none;

  if (input.withdrawalId && input.withdrawalId !== row.nowpayments_withdrawal_id) {
    // Backfill the withdrawal id the first time it shows up in a callback.
    await query(
      `update withdrawals set nowpayments_withdrawal_id = $2 where id = $1 and nowpayments_withdrawal_id is null`,
      [row.id, input.withdrawalId],
    );
  }

  const status = mapPayoutStatus(input.status);
  const applied = await applyStatus(
    row,
    { status, txHash: input.txHash ?? null, failureReason: input.failureReason ?? null, rawStatus: input.status ?? undefined },
    'ipn',
  );
  return { found: true, applied, withdrawalId: row.id, status };
}
