import { handler, ok } from '@/lib/api';
import { requireModerator } from '@/lib/auth';
import { query } from '@/lib/db';
import type { AdminSearchResults } from '@/lib/admin';

export const dynamic = 'force-dynamic';

const iso = (value: unknown) => (value ? new Date(value as string).toISOString() : new Date().toISOString());

export async function GET(req: Request) {
  return handler(async () => {
    await requireModerator();
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get('q') ?? '').trim().slice(0, 120);
    if (!q) {
      return ok<AdminSearchResults>({ q, users: [], withdrawals: [], ips: [], tickets: [] });
    }
    // Only search tables that exist on older databases without failing the whole request.
    const pattern = `%${q.replace(/[%_]/g, '')}%`;
    const looksLikeIp = /^[0-9a-fA-F:.]+$/.test(q) && (q.includes('.') || q.includes(':'));

    const [users, withdrawals, ips, tickets] = await Promise.all([
      query<any>(
        `select a.id, a.username, a.email, a.role, a.status,
                a.balance_cents::float8 as balance_cents,
                (select s.ip from sessions s where s.account_id = a.id order by s.last_seen_at desc limit 1) as last_ip,
                a.created_at
           from accounts a
          where a.role <> 'owner'
            and (a.username ilike $1 or a.email ilike $1 or a.id::text = $2
                 or exists (select 1 from wallet_addresses w where w.account_id = a.id and w.address ilike $1))
          order by a.created_at desc
          limit 5`,
        [pattern, q],
      ).catch(() => []),
      query<any>(
        `select w.id, u.username, w.amount_cents::float8 as amount_cents, w.currency, w.network,
                w.status, w.tx_hash, w.created_at
           from withdrawals w
           left join accounts u on u.id = w.account_id
          where w.id::text = $1 or w.id::text ilike $2 or coalesce(w.tx_hash, '') ilike $2
          order by w.created_at desc
          limit 5`,
        [q, pattern],
      ).catch(() => []),
      looksLikeIp
        ? query<any>(
            `select ip, bool_or(banned) as banned, count(distinct account_id)::int as accounts
               from (
                 select ip, true as banned, null::uuid as account_id from ip_bans where ip ilike $1
                 union all
                 select ip, false, account_id from sessions where ip ilike $1
                 union all
                 select ip, false, account_id from offer_events where ip ilike $1
               ) found
              group by ip
              order by banned desc, accounts desc
              limit 5`,
            [pattern],
          ).catch(() => [])
        : Promise.resolve([]),
      query<any>(
        `select t.id, t.ticket_number, t.subject, t.status, t.category, t.updated_at,
                coalesce(t.last_message_at, t.created_at) as touched_at,
                u.username
           from support_tickets t
           left join accounts u on u.id = coalesce(t.user_id, t.account_id)
          where t.ticket_number ilike $1 or t.subject ilike $1 or t.id::text = $2
          order by touched_at desc
          limit 5`,
        [pattern, q],
      ).catch(() => []),
    ]);

    return ok<AdminSearchResults>({
      q,
      users: users.map((row) => ({
        id: row.id,
        username: row.username,
        email: row.email,
        role: row.role,
        status: row.status,
        balanceCents: Number(row.balance_cents ?? 0),
        lastIp: row.last_ip ?? null,
        createdAt: iso(row.created_at),
      })),
      withdrawals: withdrawals.map((row) => ({
        id: row.id,
        username: row.username ?? null,
        amountCents: Number(row.amount_cents ?? 0),
        currency: String(row.currency ?? ''),
        network: String(row.network ?? ''),
        status: String(row.status ?? ''),
        txHash: row.tx_hash ?? null,
        createdAt: iso(row.created_at),
      })),
      ips: ips.map((row) => ({
        ip: String(row.ip),
        banned: Boolean(row.banned),
        accounts: Number(row.accounts ?? 0),
      })),
      tickets: tickets.map((row) => ({
        id: row.id,
        ticketNumber: row.ticket_number ?? null,
        subject: row.subject ?? '',
        status: row.status ?? 'open',
        category: row.category ?? 'general',
        username: row.username ?? null,
        updatedAt: iso(row.touched_at ?? row.updated_at),
      })),
    });
  });
}
