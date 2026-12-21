import { handler, ok, assertSameOrigin, HttpError } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { query } from '@/lib/db';
import { ensurePasskeySchema, listPasskeysForAccount } from '@/lib/passkeys';

export const dynamic = 'force-dynamic';

export async function GET() {
  return handler(async () => {
    const account = await requireAccount();
    return ok({ passkeys: await listPasskeysForAccount(account.id) });
  });
}

export async function DELETE(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    await ensurePasskeySchema();
    const url = new URL(req.url);
    const id = url.searchParams.get('id');
    if (!id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      throw new HttpError(400, 'Pick a passkey to remove.', 'bad_passkey_id');
    }
    const removed = await query<{ id: string }>(
      `delete from passkeys where id = $1 and account_id = $2 returning id`,
      [id, account.id],
    );
    if (!removed.length) throw new HttpError(404, 'Passkey not found.', 'not_found');
    return ok({ passkeys: await listPasskeysForAccount(account.id) });
  });
}
