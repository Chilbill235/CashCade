// Safe NOWPayments payout preflight: validates the API key, which currencies are
// funded, the destination address, the payout JWT login, the 2FA secret and the
// IPN secret. It never creates a payout.
//
//   npm run payout:check
//   npm run payout:check -- --address <wallet> --currency sol
//   npm run payout:check -- --force     always test email/password, even with a JWT set
//
// Exit code 0 means the payout path is ready on this machine.
import { createHash, createHmac } from 'node:crypto';
import { loadEnv } from './env.mjs';

loadEnv();

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name) => {
  const index = args.indexOf(`--${name}`);
  if (index >= 0 && args[index + 1] && !args[index + 1].startsWith('--')) return args[index + 1];
  return undefined;
};
const positional = args.filter((value, index) => !value.startsWith('--') && !(index > 0 && args[index - 1].startsWith('--')));

if (flag('help') || flag('h')) {
  console.log(`Usage: npm run payout:check -- [--address <wallet>] [--currency <code>] [--amount <usd>] [--force]

  --address   destination wallet to validate (also PAYOUT_ADDRESS)
  --currency  payout currency, default sol (also PAYOUT_CURRENCY)
  --amount    payout size in USD to check balance coverage for, default 5 (also PAYOUT_AMOUNT)
  --force     ignore a cached/pasted JWT and test email + password against /auth
`);
  process.exit(0);
}

const key = process.env.NOWPAYMENTS_API_KEY?.trim();
if (!key) {
  console.error('✗ NOWPAYMENTS_API_KEY is missing.');
  process.exit(1);
}

const base = (process.env.NOWPAYMENTS_API_BASE || 'https://api.nowpayments.io/v1').replace(/\/+$/, '');

async function call(path, init = {}) {
  const response = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      'x-api-key': key,
      'content-type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text.slice(0, 200) };
  }
  return { response, data };
}

const envValue = (name) => {
  const raw = process.env[name];
  if (!raw) return undefined;
  let value = raw.trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
  }
  return value || undefined;
};

function totp(secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = secret.replace(/[^A-Z2-7]/gi, '').toUpperCase();
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const character of clean) {
    const index = alphabet.indexOf(character);
    if (index === -1) continue;
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  if (!bytes.length) return null;
  const counter = Math.floor(Date.now() / 1000 / 30);
  const buffer = Buffer.alloc(8);
  buffer.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  buffer.writeUInt32BE(counter % 2 ** 32, 4);
  const digest = createHmac('sha1', Buffer.from(bytes)).update(buffer).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  return ((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).toString().padStart(6, '0');
}

const address = option('address') || positional[0] || process.env.PAYOUT_ADDRESS || '';
const currency = option('currency') || positional[1] || process.env.PAYOUT_CURRENCY || 'sol';
const force = flag('force');

const checks = [];
const record = (ok, label, detail = '') => {
  checks.push({ ok, label, detail });
  console.log(`  ${ok ? '✓' : '✗'} ${label}${detail ? ` — ${detail}` : ''}`);
};

console.log('→ NOWPayments payout preflight');
console.log(`  api base: ${base}${base.includes('sandbox') ? ' (sandbox)' : ''}`);

// Fingerprints, not secrets: they are stable across machines, so a deployment
// whose values differ from a working local .env can be spotted by comparison.
const fingerprint = (value) =>
  value ? createHash('sha256').update(`cashcade:${value}`).digest('hex').slice(0, 10) : null;
const loginEmail = envValue('NOWPAYMENTS_EMAIL');
const loginPassword = envValue('NOWPAYMENTS_PASSWORD');
console.log(
  `  env fingerprint: email ${loginEmail ? `${loginEmail.split('@')[1]} ${fingerprint(loginEmail)}` : 'missing'} · password ${loginPassword ? `${loginPassword.length} chars ${fingerprint(loginPassword)}` : 'missing'} · api key ${fingerprint(key)}`,
);

const balance = await call('/balance');
const available = Number(balance.data?.[currency]?.amount ?? 0);
record(
  balance.response.ok,
  'API key + balance endpoint',
  balance.response.ok
    ? `HTTP 200 · ${currency} balance ${available}`
    : `${balance.response.status} ${JSON.stringify(balance.data).slice(0, 140)}`,
);

if (address) {
  const validation = await call('/payout/validate-address', {
    method: 'POST',
    body: JSON.stringify({ address, currency }),
  });
  const valid =
    validation.response.ok &&
    (validation.data?.status === true ||
      validation.data?.result === true ||
      validation.data?.valid === true ||
      String(validation.data?.raw ?? '').trim().toUpperCase() === 'OK');
  record(valid, `Destination address (${currency})`, valid ? 'allowlisted + valid' : JSON.stringify(validation.data).slice(0, 140));
} else {
  console.log('  • address check skipped — pass --address <wallet> --currency <code>');
}

// A payout only succeeds if the provider balance covers the amount plus the
// network fee. "Any non-zero balance" is not enough: a dust balance makes
// POST /payout fail with "Insufficient balance" after the withdrawal exists.
const amountUsd = Number(option('amount') || process.env.PAYOUT_AMOUNT || 5);
const STABLECOINS = new Set(['usdttrc20', 'usdterc20', 'usdcsol', 'usdcmatic', 'usdcbsc']);
let required = amountUsd;
if (!STABLECOINS.has(currency)) {
  const quote = await call(
    `/estimate?amount=${amountUsd.toFixed(2)}&currency_from=usd&currency_to=${encodeURIComponent(currency)}`,
  );
  required = Number(quote.data?.estimated_amount ?? NaN);
}
if (balance.response.ok && Number.isFinite(required) && required > 0) {
  const covered = available >= required;
  record(
    covered,
    `Payout balance (${currency})`,
    covered
      ? `${available} available · covers ${required} for $${amountUsd.toFixed(2)}`
      : `${available} available · ${required} needed for $${amountUsd.toFixed(2)} plus network fee — top up the NOWPayments balance`,
  );
} else {
  console.log(`  • balance coverage check skipped — could not quote ${currency} for $${amountUsd.toFixed(2)}`);
}

const preset = envValue('NOWPAYMENTS_PAYOUT_TOKEN') ?? envValue('NOWPAYMENTS_PAYOUT_JWT');
const email = envValue('NOWPAYMENTS_EMAIL');
const password = envValue('NOWPAYMENTS_PASSWORD');
const presetIsJwt = preset ? preset.split('.').length === 3 : false;

let tokenExpiry = null;
if (preset && presetIsJwt) {
  try {
    tokenExpiry = JSON.parse(Buffer.from(preset.split('.')[1], 'base64url').toString('utf8')).exp ?? null;
  } catch {
    tokenExpiry = null;
  }
  console.log(`  • payout token: JWT bearer${tokenExpiry ? ` · expires ${new Date(tokenExpiry * 1000).toISOString()}` : ''}`);
} else if (preset) {
  console.log('  • payout token: ignored — not a JWT (this looks like an API key; clear the line)');
}

const presetFresh = Boolean(presetIsJwt && tokenExpiry && tokenExpiry * 1000 > Date.now() + 30_000);
if (presetFresh && !force) {
  console.log('  • payout auth: skipped, a valid JWT is set (use --force to test the login anyway)');
  record(true, 'Payout JWT', 'valid preset token');
} else if (email && password) {
  const auth = await call('/auth', { method: 'POST', body: JSON.stringify({ email, password }) });
  // The throttle can arrive as HTTP 429 or inside the body (`statusCode`), and
  // repeated calls extend it, so never treat it as a credential verdict.
  const rateLimited =
    auth.response.status === 429 ||
    Number(auth.data?.statusCode ?? auth.data?.status_code) === 429 ||
    String(auth.data?.code ?? '').toUpperCase() === 'TOO_MANY_REQUESTS' ||
    /too many requests/i.test(String(auth.data?.message ?? ''));
  if (auth.data?.token) {
    record(true, 'Payout auth', 'JWT minted from NOWPayments login');
  } else if (rateLimited) {
    const retryAfter = Number(auth.response.headers.get('retry-after'));
    record(
      false,
      'Payout auth',
      `rate limited — ${Number.isFinite(retryAfter) && retryAfter > 0 ? `wait ${retryAfter}s` : 'wait ~60s'}, then rerun once (5 failed /auth attempts per minute). Not a credential verdict.`,
    );
  } else {
    record(false, 'Payout auth', `${auth.response.status} ${JSON.stringify(auth.data).slice(0, 140)}`);
    const [name, domain] = email.split('@');
    console.log(`    → sending: ${name.slice(0, 2)}***@${domain} with a ${password.length}-character password.`);
    console.log('    → If that length or domain is not exactly the dashboard login, the value is stale/truncated.');
    console.log('    → NOWPAYMENTS_EMAIL / NOWPAYMENTS_PASSWORD must be the dashboard login (case-sensitive).');
    console.log('    → Google-linked NOWPayments accounts have no password until you set one via "Forgot password".');
  }
} else {
  record(false, 'Payout auth', 'no email/password and no valid JWT');
}

const twoFactor = envValue('NOWPAYMENTS_2FA_SECRET');
if (twoFactor) {
  const code = totp(twoFactor);
  record(Boolean(code), '2FA secret', code ? 'valid base32 · generates 6-digit codes' : 'not valid base32');
} else {
  record(false, '2FA secret', 'NOWPAYMENTS_2FA_SECRET is missing — automatic payout verification will fail');
}

const ipn = envValue('NOWPAYMENTS_IPN_SECRET');
record(Boolean(ipn), 'IPN secret', ipn ? 'set' : 'NOWPAYMENTS_IPN_SECRET is missing — payout status callbacks will be rejected');

const demoMode = envValue('CASHOUT_DEMO_MODE');
record(!(demoMode === 'true' || demoMode === '1'), 'Live mode', demoMode ? `CASHOUT_DEMO_MODE=${demoMode} forces simulated payouts` : 'live payouts enabled');

const failed = checks.filter((check) => !check.ok).length;
console.log('');
console.log(failed === 0 ? '→ READY · this machine can create and verify a live payout.' : `→ NOT READY · ${failed} check${failed === 1 ? '' : 's'} to fix.`);

if (failed === 0) {
  console.log('\nNext: cash out a small amount from /dashboard/cashout and confirm the receipt shows a tx hash.');
}

console.log('\nAlso required in the NOWPayments dashboard:');
console.log('  • payout IP allowlist containing this machine / Vercel egress IP');
console.log('  • wallet address allowlist containing every destination address');
console.log('  • 2FA enabled with NOWPAYMENTS_2FA_SECRET copied from the dashboard');
console.log('  • custody balance in the payout currency (the network fee is deducted on top)');

process.exit(failed === 0 ? 0 : 1);
