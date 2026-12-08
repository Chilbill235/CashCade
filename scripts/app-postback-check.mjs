/**
 * App tracking operator tool.
 *
 *   npm run app:postback                 -> secrets + recent install sessions
 *   npm run app:postback -- --send <token> [--event approved|install|open]
 *
 * <token> is the install token from a /go/app/<token> link (only its hash is
 * stored, so it cannot be recovered from the session id). Sending a signed
 * postback exercises the exact path an attribution partner uses, and
 * `approved` records every required event before crediting.
 */
import { createHmac } from 'node:crypto';
import pg from 'pg';
import { loadEnv } from './env.mjs';

loadEnv();

const args = process.argv.slice(2);
const sendAt = args.indexOf('--send');
const eventAt = args.indexOf('--event');
const token = sendAt >= 0 ? args[sendAt + 1] : null;
const event = eventAt >= 0 ? (args[eventAt + 1] ?? 'approved') : 'approved';
const base = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
const postbackSecret = process.env.APP_POSTBACK_SECRET ?? '';
const sdkSecret = process.env.APP_SDK_SECRET ?? '';

function fingerprint(value) {
  if (!value) return 'not set';
  const hash = createHmac('sha256', 'cashcade').update(value).digest('hex').slice(0, 8);
  return `${value.length} chars · #${hash}`;
}

console.log(`APP_URL              ${base}`);
console.log(`APP_POSTBACK_SECRET  ${fingerprint(postbackSecret)}`);
console.log(`APP_SDK_SECRET       ${sdkSecret ? fingerprint(sdkSecret) : 'not set (falls back to the postback secret)'}`);

async function listSessions() {
  if (!process.env.DATABASE_URL) {
    console.error('\nFAIL DATABASE_URL is not set, so sessions cannot be listed.');
    process.exitCode = 1;
    return;
  }

  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  try {
    await client.connect();
    const rows = await client.query(`
      select s.offer_id, s.status, s.clicked_at, s.verified_at, a.username,
             (select count(*)::int from app_events e
               where e.account_id = s.account_id and e.campaign = s.offer_id) as event_count
        from app_install_sessions s
        join accounts a on a.id = s.account_id
       order by s.started_at desc
       limit 10`);

    console.log('\nRecent install sessions (send a postback with the token from its /go/app/<token> link):');
    if (!rows.rows.length) console.log('  none yet — start an App Store offer first');
    for (const row of rows.rows) {
      console.log(
        `  ${String(row.status).padEnd(9)} ${String(row.offer_id).padEnd(24)} ${String(row.username).padEnd(18)} ` +
          `click=${row.clicked_at ? 'yes' : 'no '} events=${row.event_count} verified=${row.verified_at ? 'yes' : 'no'}`,
      );
    }
    console.log('\nNo --send flag, so nothing was sent.');
  } catch (error) {
    console.error('FAIL', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await client.end().catch(() => undefined);
  }
}

if (!token) {
  await listSessions();
} else if (postbackSecret.length < 16) {
  console.error('\nFAIL APP_POSTBACK_SECRET must be set (16+ chars) to sign a postback.');
  process.exitCode = 1;
} else {
  const txid = `check-${Date.now()}`;
  const sig = createHmac('sha256', postbackSecret).update(`${token}:${event}:${txid}`).digest('hex');
  const url = `${base}/api/postback/app?token=${encodeURIComponent(token)}&event=${encodeURIComponent(event)}&txid=${txid}&sig=${sig}`;
  console.log(`\nPOST /api/postback/app (event=${event})`);
  try {
    const response = await fetch(url);
    const text = await response.text();
    console.log(`${response.status} ${text.slice(0, 500)}`);
    // Let Node close the fetch socket itself; process.exit() here crashes libuv
    // on Windows while the connection handle is still open.
    process.exitCode = response.ok ? 0 : 1;
  } catch (error) {
    console.error(`FAIL ${error instanceof Error ? error.message : error}`);
    process.exitCode = 1;
  }
}
