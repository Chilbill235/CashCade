// Safe NOWPayments payout preflight: validates the API key, which currencies are
// funded, the destination address, and whether payout auth is wired. It never
// creates a payout.
//
//   npm run payout:check -- <address> <currency>
//
import { loadEnv } from './env.mjs';

loadEnv();

const key = process.env.NOWPAYMENTS_API_KEY;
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

const address = process.argv[2] || process.env.PAYOUT_ADDRESS || '';
const currency = process.argv[3] || process.env.PAYOUT_CURRENCY || 'sol';

console.log('→ NOWPayments preflight');

const balance = await call('/balance');
console.log(`  balance endpoint: ${balance.response.status}`);
if (balance.response.ok) {
  const funded = Object.entries(balance.data)
    .filter(([, value]) => Number(value?.amount ?? 0) > 0)
    .map(([code]) => code);
  console.log(`  funded currencies: ${funded.join(', ') || 'none'}`);
} else {
  console.log(`  balance error: ${JSON.stringify(balance.data).slice(0, 160)}`);
}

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
  console.log(
    `  address ${currency}: ${validation.response.status} ${valid ? 'valid' : JSON.stringify(validation.data).slice(0, 160)}`,
  );
} else {
  console.log('  address check: skipped (pass an address: npm run payout:check -- <address> <currency>)');
}

if (process.env.NOWPAYMENTS_PAYOUT_TOKEN) {
  const preset = process.env.NOWPAYMENTS_PAYOUT_TOKEN.trim();
  console.log(`  payout token: present (${preset.split('.').length === 3 ? 'JWT bearer' : 'legacy header'})`);
} else if (process.env.NOWPAYMENTS_EMAIL && process.env.NOWPAYMENTS_PASSWORD) {
  const auth = await call('/auth', {
    method: 'POST',
    body: JSON.stringify({
      email: process.env.NOWPAYMENTS_EMAIL,
      password: process.env.NOWPAYMENTS_PASSWORD,
    }),
  });
  console.log(
    `  payout auth: ${auth.response.status} ${auth.data?.token ? 'JWT minted' : JSON.stringify(auth.data).slice(0, 160)}`,
  );
} else {
  console.log('  payout auth: NOT configured — set NOWPAYMENTS_EMAIL + NOWPAYMENTS_PASSWORD, or a JWT in NOWPAYMENTS_PAYOUT_TOKEN');
}

console.log('\nLive payouts also require, in the NOWPayments dashboard:');
console.log('  • payout IP allowlist containing this machine / Vercel egress IP');
console.log('  • wallet address allowlist containing the destination address');
console.log('  • 2FA approval for the payout (Dashboard → payout details)');
console.log('  • custody balance in the payout currency (network fee is deducted on top)');
