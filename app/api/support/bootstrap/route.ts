import { handler, ok } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { getBootstrap } from '@/lib/support';

export const dynamic = 'force-dynamic';

export async function GET() {
  return handler(async () => {
    const account = await requireAccount();
    const data = await getBootstrap(account);
    return ok(data);
  });
}
