import { handler, ok, readJson, assertSameOrigin, clientIp } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { cashoutSchema } from '@/lib/validation';
import { requestWithdrawal } from '@/lib/withdrawals';
import { rateLimit } from '@/lib/rate-limit';
import { getWalletSnapshot, computeCashoutRule } from '@/lib/wallet';
import { CURRENCIES, currencyByCode } from '@/lib/currencies';
import { query } from '@/lib/db';
import { syncAchievements } from '@/lib/achievements';

export const dynamic = 'force-dynamic';

export async function GET() {
  return handler(async () => {
    const account = await requireAccount();
    const snapshot = await getWalletSnapshot(account.id);
    return ok({
      rule: computeCashoutRule(account),
      balanceCents: account.balance_cents,
      cashoutCount: account.cashout_count,
      lifetimeEarnedCents: account.lifetime_earned_cents,
      providers: snapshot.providers,
      currencies: CURRENCIES.map((currency) => ({
        code: currency.code,
        ticker: currency.ticker,
        name: currency.name,
        network: currency.network,
        icon: currency.icon,
        addressHint: currency.addressHint,
        minCents: currency.minCents,
        feeCents: currency.feeCents,
        arrivalMinutes: currency.arrivalMinutes,
      })),
    });
  });
}

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    await rateLimit(`cashout:${account.id}`, 5, 300);
    const body = cashoutSchema.parse(await readJson(req));

    const result = await requestWithdrawal({
      account,
      amountCents: body.amountCents,
      currencyCode: body.currency,
      address: body.address,
      ip: clientIp(req),
      idempotencyKey: body.idempotencyKey ?? req.headers.get('x-idempotency-key'),
    });

    if (body.saveAddress && !result.warning) {
      const currency = currencyByCode(body.currency);
      if (currency) {
        await query(
          `insert into wallet_addresses (account_id, currency, address, label, is_default)
           values ($1, $2, $3, $4, false)
           on conflict (account_id, currency, address) do update set label = excluded.label`,
          [account.id, currency.code, body.address.trim(), body.addressLabel ?? null],
        ).catch(() => undefined);
      }
    }

    await syncAchievements(account.id);
    const snapshot = await getWalletSnapshot(account.id);
    return ok({ withdrawal: result.withdrawal, warning: result.warning, snapshot }, { status: result.warning ? 202 : 201 });
  });
}
