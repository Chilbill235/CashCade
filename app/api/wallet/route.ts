import { handler, ok } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { getWalletSnapshot, getLedger } from '@/lib/wallet';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return handler(async () => {
    const account = await requireAccount();
    const url = new URL(req.url);
    const includeLedger = url.searchParams.get('ledger') === '1';
    const snapshot = await getWalletSnapshot(account.id);
    const ledger = includeLedger ? await getLedger(account.id, 60) : undefined;
    return ok({ ...snapshot, ledger });
  });
}
