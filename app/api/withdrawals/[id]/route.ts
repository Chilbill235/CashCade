import { handler, ok, HttpError } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { syncWithdrawalForViewer } from '@/lib/withdrawals';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handler(async () => {
    const account = await requireAccount();
    const { id } = await params;
    const force = new URL(req.url).searchParams.get('force') === '1';
    const synced = await syncWithdrawalForViewer({ id: account.id, role: account.role }, id, { force });
    if (!synced) throw new HttpError(404, 'Withdrawal not found.', 'not_found');
    return ok({ withdrawal: synced });
  });
}

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handler(async () => {
    const account = await requireAccount();
    const { id } = await params;
    const synced = await syncWithdrawalForViewer({ id: account.id, role: account.role }, id, { force: true });
    if (!synced) throw new HttpError(404, 'Withdrawal not found.', 'not_found');
    return ok({ withdrawal: synced });
  });
}

export async function HEAD() {
  return new Response(null, { status: 204 });
}
