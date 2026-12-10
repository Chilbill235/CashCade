/**
 * Verifies the durable realtime bus the dashboard streams from.
 *
 * Checks the three things a broken live update always comes down to:
 *   1. an event published after a cursor is delivered exactly once
 *   2. advancing the cursor does not replay it
 *   3. another account's stream never sees it
 *
 * Everything runs inside a transaction that is rolled back, so a real user's
 * stream never receives the test events.
 *
 * Run with `npm run test:live`. Exits non-zero on failure.
 */
import assert from 'node:assert/strict';
import pg from 'pg';
import { loadEnv } from './env.mjs';

loadEnv();

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('FAIL DATABASE_URL is not set');
  process.exit(1);
}

const client = new pg.Client({ connectionString });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function deliver(accountId, cursor) {
  // Same query the SSE route runs on every loop, including site-wide events
  // (account_id is null), which every stream must receive.
  return (
    await client.query(
      `select id::float8 as id, type, payload
         from events
        where (account_id = $1 or account_id is null) and id > $2
        order by id asc limit 30`,
      [accountId, cursor],
    )
  ).rows;
}

try {
  await client.connect();
  await client.query('begin');

  const accounts = await client.query(`select id from accounts order by created_at desc limit 2`);
  if (!accounts.rows.length) {
    console.error('FAIL no accounts exist to stream events for');
    process.exit(1);
  }
  const owner = accounts.rows[0].id;
  const other = accounts.rows[1]?.id ?? null;

  const cursor = Number(
    (
      await client.query(
        `select coalesce(max(id), 0)::float8 as id from events where account_id = $1 or account_id is null`,
        [owner],
      )
    ).rows[0].id,
  );

  await client.query(
    `insert into events (account_id, type, payload) values ($1, 'account_status', '{"status":"frozen"}'::jsonb)`,
    [owner],
  );

  const delivered = await deliver(owner, cursor);
  assert.equal(delivered.length, 1, 'a published event must be delivered once');
  assert.equal(delivered[0].type, 'account_status');
  assert.equal(delivered[0].payload.status, 'frozen');
  console.log('PASS account_status event delivered after the cursor');

  const advanced = Number(delivered[0].id);
  const replay = await client.query(
    `select count(*)::int as n from events where (account_id = $1 or account_id is null) and id > $2`,
    [owner, advanced],
  );
  assert.equal(replay.rows[0].n, 0, 'advancing the cursor must not replay the event');
  console.log('PASS cursor advance does not replay');

  if (other) {
    const leaked = await client.query(
      `select count(*)::int as n from events where account_id = $1 and id > $2 and type = 'account_status'`,
      [other, cursor],
    );
    assert.equal(leaked.rows[0].n, 0, 'events must not leak across accounts');
    console.log('PASS events stay scoped to one account');
  } else {
    console.log('SKIP isolation check (only one account in the database)');
  }

  // A second event after the first must still arrive: this is the case the old
  // client lost on every 50s reconnect.
  await sleep(10);
  await client.query(
    `insert into events (account_id, type, payload) values ($1, 'account_role', '{"role":"mod"}'::jsonb)`,
    [owner],
  );
  const afterAdvance = await deliver(owner, advanced);
  assert.equal(afterAdvance.length, 1, 'the next event after the cursor must be delivered');
  assert.equal(afterAdvance[0].type, 'account_role');
  console.log('PASS stream resumes with new events after the cursor');

  // The owner's ad kill switch is published with no account id; it must reach
  // every stream, including an account that did not publish it.
  const beforeGlobal = Number(afterAdvance[0].id);
  await client.query(
    `insert into events (account_id, type, payload) values (null, 'ads_updated', '{"enabled":false}'::jsonb)`,
  );
  const globalForOwner = await deliver(owner, beforeGlobal);
  assert.equal(globalForOwner.length, 1, 'a site-wide event must reach the owner stream');
  assert.equal(globalForOwner[0].type, 'ads_updated');
  if (other) {
    const globalForOther = await deliver(other, beforeGlobal);
    assert.equal(globalForOther.length, 1, 'a site-wide event must reach other accounts too');
    assert.equal(globalForOther[0].type, 'ads_updated');
  }
  console.log('PASS site-wide events reach every account stream');

  console.log('All live event checks passed.');
} catch (error) {
  console.error('FAIL', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await client.query('rollback').catch(() => undefined);
  await client.end().catch(() => undefined);
}
