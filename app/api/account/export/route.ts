import { handler } from '@/lib/api';
import { requireAccount, accountSelect, mapAccount } from '@/lib/auth';
import { one, query } from '@/lib/db';
import { getAchievements } from '@/lib/achievements';
import { getDailyState } from '@/lib/daily';
import { getMissionState } from '@/lib/missions';

export const dynamic = 'force-dynamic';

export async function GET() {
  return handler(async () => {
    const account = await requireAccount();
    const [profile, ledger, withdrawals, offers, notifications, addresses, achievements, daily, missions] =
      await Promise.all([
        one<any>(`select ${accountSelect('a')} from accounts a where a.id = $1`, [account.id]),
        query<any>(`select * from ledger where account_id = $1 order by id`, [account.id]),
        query<any>(`select * from withdrawals where account_id = $1 order by created_at`, [account.id]),
        query<any>(`select * from offer_progress where account_id = $1 order by started_at`, [account.id]),
        query<any>(`select * from notifications where account_id = $1 order by created_at`, [account.id]),
        query<any>(`select currency, address, label, is_default, created_at from wallet_addresses where account_id = $1`, [account.id]),
        getAchievements(account.id),
        getDailyState(account.id),
        getMissionState(account.id),
      ]);

    const payload = {
      exportedAt: new Date().toISOString(),
      account: { ...mapAccount(profile), password_hash: undefined },
      ledger,
      withdrawals,
      offers,
      notifications,
      walletAddresses: addresses,
      achievements,
      daily,
      missions,
    };

    return new Response(JSON.stringify(payload, null, 2), {
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'content-disposition': `attachment; filename="cashcade-account-${account.id.slice(0, 8)}.json"`,
        'cache-control': 'no-store',
      },
    });
  });
}
