// End-to-end payout IPN check. Builds a real NOWPayments payout callback
// (single withdrawal with `batch_withdrawal_id`), signs it exactly the way
// NOWPayments does, posts it to the app, and asserts the tracker reflects the
// new status, tx hash and explorer link. No funds move and no live payout is
// created: it inserts a throwaway withdrawal row and deletes it afterwards.
//
//   node scripts/ipn-check.mjs [baseUrl]     (default http://localhost:3100)
//
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { loadEnv } from './env.mjs';

loadEnv();

const BASE = (process.argv[2] || process.env.IPN_CHECK_URL || 'http://localhost:3100').replace(/\/+$/, '');
const secret = process.env.NOWPAYMENTS_IPN_SECRET?.trim();
if (!secret) {
  console.error('✗ NOWPAYMENTS_IPN_SECRET is missing; a signed callback cannot be built.');
  process.exit(1);
}
if (!process.env.SESSION_SECRET) {
  console.error('✗ SESSION_SECRET is missing; a test session cannot be signed.');
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error('✗ DATABASE_URL is missing.');
  process.exit(1);
}

const sortKeys = (value) => {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === 'object') {
    return Object.keys(value)
      .sort()
      .reduce((acc, key) => {
        acc[key] = sortKeys(value[key]);
        return acc;
      }, {});
  }
  return value;
};

const sign = (payload) => createHmac('sha512', secret).update(JSON.stringify(sortKeys(payload))).digest('hex');

const client = new Client({
  connectionString: process.env.DATABASE_URL,
  ssl:
    process.env.DATABASE_URL.includes('sslmode=require') || process.env.DATABASE_URL.includes('neon.tech')
      ? { rejectUnauthorized: false }
      : undefined,
});

let failures = 0;
const check = (label, condition, detail) => {
  if (condition) {
    console.log(`  ✓ ${label}`);
  } else {
    failures += 1;
    console.log(`  ✗ ${label}${detail ? ` — ${detail}` : ''}`);
  }
};

const suffix = randomBytes(4).toString('hex');
const accountId = randomUUID();
const withdrawalId = randomUUID();
const token = randomBytes(32).toString('base64url');
const batchId = `ipn_batch_${suffix}`;
const npWithdrawalId = `ipn_wd_${suffix}`;
const txHash = `${randomBytes(32).toString('hex')}`;
const cookie = `cashcade_session=${token}`;

const post = async (payload, { signature } = {}) => {
  const body = JSON.stringify(payload);
  const response = await fetch(`${BASE}/api/nowpayments/ipn`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-nowpayments-sig': signature ?? sign(payload) },
    body,
  });
  const data = await response.json().catch(() => ({}));
  return { status: response.status, data };
};

const tracker = async () => {
  const response = await fetch(`${BASE}/api/withdrawals/${withdrawalId}`, {
    headers: { cookie },
    cache: 'no-store',
  });
  const data = await response.json().catch(() => ({}));
  return { status: response.status, withdrawal: data.withdrawal ?? null };
};

/** Shaped like the documented payout IPN, keys deliberately unsorted. */
const payoutIpn = (overrides = {}) => ({
  status: 'FINISHED',
  hash: txHash,
  batch_withdrawal_id: batchId,
  id: npWithdrawalId,
  currency: 'sol',
  amount: '0.05000000',
  address: 'So11111111111111111111111111111111111111112',
  error: null,
  fee: null,
  extra_id: null,
  ipn_callback_url: `${BASE}/api/nowpayments/ipn`,
  unique_external_id: withdrawalId,
  created_at: new Date().toISOString(),
  requested_at: null,
  updated_at: null,
  ...overrides,
});

console.log(`→ payout IPN check against ${BASE}`);

try {
  await client.connect();

  await client.query(
    `insert into accounts (id, email, username, password_hash, referral_code)
     values ($1, $2, $3, 'not-used-in-this-check', $4)`,
    [accountId, `ipn-${suffix}@example.com`, `ipn${suffix}`, `IPN${suffix.toUpperCase()}`],
  );
  await client.query(
    `insert into sessions (account_id, token_hash, device_label, expires_at)
     values ($1, $2, 'ipn-check', now() + interval '1 hour')`,
    [accountId, createHmac('sha256', process.env.SESSION_SECRET).update(token).digest('hex')],
  );
  await client.query(
    `insert into withdrawals (id, account_id, amount_cents, currency, network, address, status, stage,
                              nowpayments_payout_id, nowpayments_withdrawal_id, demo)
     values ($1, $2, 1000, 'sol', 'Solana', 'So11111111111111111111111111111111111111112',
             'processing', 'processing', $3, $4, false)`,
    [withdrawalId, accountId, batchId, npWithdrawalId],
  );

  const before = await tracker();
  check('tracker loads the test withdrawal', before.status === 200 && before.withdrawal?.status === 'processing');

  const first = await post(payoutIpn(), {});
  check('signed payout IPN accepted', first.status === 200 && first.data?.ok === true, JSON.stringify(first.data));
  check('callback matched the stored payout', first.data?.matched === 1, JSON.stringify(first.data));
  check('callback applied a change', first.data?.applied === true, JSON.stringify(first.data));

  const after = await tracker();
  check('tracker status is completed', after.withdrawal?.status === 'completed', after.withdrawal?.status);
  check('tracker received the tx hash', after.withdrawal?.txHash === txHash);
  check(
    'tracker built the explorer link',
    String(after.withdrawal?.explorerUrl ?? '').includes(`solscan.io/tx/${txHash}`),
    after.withdrawal?.explorerUrl,
  );

  const events = await client.query(
    `select source, status from withdrawal_events where withdrawal_id = $1 order by id`,
    [withdrawalId],
  );
  check(
    'timeline has an ipn event',
    events.rows.some((row) => row.source === 'ipn' && row.status === 'completed'),
    JSON.stringify(events.rows),
  );

  const live = await client.query(
    `select type, payload from events
      where account_id = $1 and type = 'withdrawal_updated' and payload->>'id' = $2`,
    [accountId, withdrawalId],
  );
  check('live update was published for the tracker', live.rows.length > 0, JSON.stringify(live.rows));

  const notification = await client.query(
    `select title from notifications where account_id = $1 and url = $2`,
    [accountId, `/dashboard/withdrawals/${withdrawalId}`],
  );
  check('completion notification was created', notification.rows.length > 0);

  // NOWPayments retries and can reorder callbacks: a stale WAITING must not
  // roll the tracker back.
  const stale = await post(payoutIpn({ status: 'WAITING', hash: null }), {});
  check('stale callback is accepted but ignored', stale.status === 200 && stale.data?.applied === false, JSON.stringify(stale.data));

  const afterStale = await tracker();
  check('tracker stays completed after a stale callback', afterStale.withdrawal?.status === 'completed');
  check('tx hash survives the stale callback', afterStale.withdrawal?.txHash === txHash);

  const unsigned = await post(payoutIpn(), { signature: 'a'.repeat(128) });
  check('bad signature is rejected', unsigned.status === 401, String(unsigned.status));

  const unknown = await post(
    payoutIpn({ batch_withdrawal_id: `unknown_${suffix}`, id: `unknown_${suffix}`, unique_external_id: null }),
  );
  check('unknown payout asks for a retry', unknown.status === 404 && unknown.data?.reason === 'unknown_withdrawal', JSON.stringify(unknown.data));
} catch (error) {
  failures += 1;
  console.error('✗ check crashed:', error instanceof Error ? error.message : error);
} finally {
  try {
    await client.query(`delete from audit_log where action = 'nowpayments_ipn' and meta->>'payoutId' = $1`, [batchId]);
    await client.query(`delete from accounts where id = $1`, [accountId]);
    console.log('  · test account and withdrawal removed');
  } catch (error) {
    console.warn('  ! cleanup failed:', error instanceof Error ? error.message : error);
  }
  await client.end().catch(() => undefined);
}

console.log(failures === 0 ? '\n✓ payout IPN → tracker wiring verified' : `\n✗ ${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
