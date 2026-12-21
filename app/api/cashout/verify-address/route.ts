import { z } from 'zod';
import { HttpError, assertSameOrigin, handler, ok, readJson } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { verifyAddress } from '@/lib/address-verify';
import { currencyByCode } from '@/lib/currencies';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const schema = z.object({
  currency: z.string().trim().min(1).max(24),
  address: z.string().trim().min(1).max(160),
});

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    await rateLimit(`verify-address:${account.id}`, 60, 60);
    const body = schema.parse(await readJson(req));
    const currency = currencyByCode(body.currency);
    if (!currency) throw new HttpError(400, 'Choose a supported network first.', 'unsupported_currency');
    const result = verifyAddress(currency.code, body.address);
    return ok({ result });
  });
}
