import { handler, ok } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { query } from '@/lib/db';
import { getSecurityOverview } from '@/lib/security';
import { resolvePhoneCountry } from '@/lib/phone-country';
import { firebaseAdminConfigured } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return handler(async () => {
    const account = await requireAccount();
    const rows = await query<any>(
      `select id::float8 as id, action, ip, user_agent, meta, created_at
         from audit_log where account_id = $1
         order by id desc limit 60`,
      [account.id],
    );
    const stats = await query<any>(
      `select
         count(*) filter (where action = 'login')::float8 as logins,
         count(*) filter (where action = 'login_failed')::float8 as failed,
         count(*) filter (where action = 'sessions_revoked')::float8 as revocations
       from audit_log where account_id = $1 and created_at > now() - interval '30 days'`,
      [account.id],
    );

    return ok({
      events: rows.map((row) => ({
        id: Number(row.id),
        action: row.action as string,
        ip: (row.ip as string | null) ?? null,
        userAgent: (row.user_agent as string | null) ?? null,
        meta: row.meta ?? {},
        createdAt: new Date(row.created_at).toISOString(),
      })),
      stats: {
        logins: Number(stats[0]?.logins ?? 0),
        failed: Number(stats[0]?.failed ?? 0),
        revocations: Number(stats[0]?.revocations ?? 0),
      },
      security: await getSecurityOverview(account.id),
      phoneAuth: {
        provider: 'firebase',
        configured: firebaseAdminConfigured(),
      },
      phoneCountry: await resolvePhoneCountry(req, account.country),
    });
  });
}
