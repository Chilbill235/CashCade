import { missingColumns, one, query, relationExists, tx } from './db';
import { HttpError } from './api';
import type { Account } from './auth';
import { CURRENCIES } from './currencies';
import { demoPayoutsEnabled } from './nowpayments';
import { formatCents, formatCryptoAmount, shortId } from './format';
import { listWithdrawals } from './withdrawals';
import {
  FIRST_CASHOUT_MIN_CENTS,
  LATER_CASHOUT_FLOOR_CENTS,
  LATER_CASHOUT_PERCENT,
} from './wallet';
import {
  categoryLabel,
  isSupportStaffRole,
  normalizePriority,
  normalizeStatus,
  normalizeTypingMode,
  supportRoleLabel,
  STATUS_LABEL,
} from './support-format';
import type {
  CustomerOffer,
  CustomerTelemetry,
  CustomerWithdrawal,
  MessageType,
  StaffAgentOption,
  SupportAnalytics,
  SupportAttachment,
  SupportBootstrap,
  SupportCategory,
  SupportConfig,
  SupportFaq,
  SupportMacro,
  SupportMessage,
  SupportPresence,
  SupportQueueCounts,
  SupportTicketDetail,
  SupportTicketSummary,
  TicketCustomer,
  TicketPriority,
  TicketStatus,
  TypingMode,
} from './support-types';

export function supportSiteName(): string {
  return (
    process.env.SUPPORT_SITE_NAME ||
    process.env.NEXT_PUBLIC_SITE_NAME ||
    process.env.SITE_NAME ||
    process.env.BREVO_FROM_NAME ||
    process.env.EMAIL_FROM_NAME ||
    'Cashcade'
  ).trim();
}

export function isSupportStaff(account: Pick<Account, 'role'> | { role: string } | null | undefined): boolean {
  return Boolean(account && isSupportStaffRole(account.role));
}

export function requireStaffRole(account: Account): void {
  if (!isSupportStaff(account)) {
    throw new HttpError(403, 'Staff access required for this action.', 'forbidden');
  }
}

const SUPPORT_DDL: string[] = [
  `create table if not exists support_tickets (
    id uuid primary key default gen_random_uuid(),
    ticket_number text,
    user_id uuid not null references accounts(id) on delete cascade,
    account_id uuid references accounts(id) on delete cascade,
    subject text not null,
    message text not null default '',
    category text not null default 'general',
    status text not null default 'open',
    priority text not null default 'normal',
    assigned_agent_id uuid references accounts(id) on delete set null,
    assigned_agent_name text,
    assigned_agent_role text,
    linked_withdrawal_id uuid,
    linked_offer_id text,
    tags jsonb not null default '[]'::jsonb,
    first_response_at timestamptz,
    resolved_at timestamptz,
    last_message_at timestamptz not null default now(),
    last_message_preview text,
    unread_by_staff integer not null default 1,
    unread_by_user integer not null default 0,
    csat_score smallint,
    csat_comment text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`,
  `alter table support_tickets add column if not exists ticket_number text`,
  `alter table support_tickets add column if not exists user_id uuid references accounts(id) on delete cascade`,
  `alter table support_tickets add column if not exists priority text not null default 'normal'`,
  `alter table support_tickets add column if not exists assigned_agent_id uuid references accounts(id) on delete set null`,
  `alter table support_tickets add column if not exists assigned_agent_name text`,
  `alter table support_tickets add column if not exists assigned_agent_role text`,
  `alter table support_tickets add column if not exists linked_withdrawal_id uuid`,
  `alter table support_tickets add column if not exists linked_offer_id text`,
  `alter table support_tickets add column if not exists tags jsonb not null default '[]'::jsonb`,
  `alter table support_tickets add column if not exists first_response_at timestamptz`,
  `alter table support_tickets add column if not exists resolved_at timestamptz`,
  `alter table support_tickets add column if not exists closed_at timestamptz`,
  `alter table support_tickets add column if not exists last_message_at timestamptz not null default now()`,
  `alter table support_tickets add column if not exists last_message_preview text`,
  `alter table support_tickets add column if not exists unread_by_staff integer not null default 1`,
  `alter table support_tickets add column if not exists unread_by_user integer not null default 0`,
  `alter table support_tickets add column if not exists csat_score smallint`,
  `alter table support_tickets add column if not exists csat_comment text`,
  `update support_tickets set user_id = account_id where user_id is null and account_id is not null`,
  `update support_tickets set message = '' where message is null`,
  `update support_tickets
      set ticket_number = 'SUP-' || upper(substr(replace(id::text, '-', ''), 1, 6))
    where ticket_number is null`,
  `alter table support_tickets alter column account_id drop not null`,
  `alter table support_tickets alter column message drop not null`,
  `alter table support_tickets alter column message set default ''`,
  `create unique index if not exists support_tickets_number_key on support_tickets (ticket_number) where ticket_number is not null`,
  `create index if not exists support_tickets_user_idx on support_tickets (user_id, created_at desc)`,
  `create index if not exists support_tickets_last_message_idx on support_tickets (last_message_at desc)`,
  `create index if not exists support_tickets_status_idx on support_tickets (status, last_message_at desc)`,
  `create index if not exists support_tickets_assigned_idx on support_tickets (assigned_agent_id, status)`,
  `create table if not exists support_messages (
    id uuid primary key default gen_random_uuid(),
    ticket_id uuid not null references support_tickets(id) on delete cascade,
    sender_id uuid references accounts(id) on delete set null,
    sender_name text not null default 'System',
    sender_role text not null default 'system',
    message_type text not null default 'text',
    body text not null,
    attachments jsonb not null default '[]'::jsonb,
    meta jsonb not null default '{}'::jsonb,
    client_nonce text,
    read_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`,
  `alter table support_messages add column if not exists meta jsonb not null default '{}'::jsonb`,
  `alter table support_messages add column if not exists updated_at timestamptz not null default now()`,
  `create index if not exists support_messages_ticket_idx on support_messages (ticket_id, created_at asc)`,
  `create index if not exists support_messages_delta_idx on support_messages (updated_at)`,
  `create unique index if not exists support_messages_nonce_key on support_messages (ticket_id, client_nonce) where client_nonce is not null`,
  `insert into support_messages (ticket_id, sender_id, sender_name, sender_role, message_type, body, created_at, updated_at)
   select t.id, t.user_id, coalesce(a.username, 'User'), 'user', 'text', t.message, t.created_at, t.created_at
     from support_tickets t
     left join accounts a on a.id = t.user_id
    where coalesce(t.message, '') <> ''
      and not exists (select 1 from support_messages m where m.ticket_id = t.id)`,
  `update support_tickets t
      set last_message_preview = coalesce((
            select left(m.body, 120) from support_messages m
             where m.ticket_id = t.id and m.message_type in ('text', 'context_card')
             order by m.created_at desc limit 1
          ), left(coalesce(t.subject, ''), 120))
    where t.last_message_preview is null`,
  `create table if not exists support_presence (
    ticket_id uuid not null references support_tickets(id) on delete cascade,
    user_id uuid not null references accounts(id) on delete cascade,
    user_name text not null,
    user_role text not null,
    is_typing boolean not null default false,
    typing_mode text not null default 'reply',
    last_seen_at timestamptz not null default now(),
    primary key (ticket_id, user_id)
  )`,
  `create index if not exists support_presence_seen_idx on support_presence (last_seen_at desc)`,
  `create table if not exists support_macros (
    id uuid primary key default gen_random_uuid(),
    shortcut text unique not null,
    title text not null,
    category text not null default 'General',
    body_template text not null,
    set_status text,
    created_by uuid references accounts(id) on delete set null,
    updated_at timestamptz not null default now()
  )`,
  `insert into support_macros (shortcut, title, category, body_template, set_status)
   values
     ('/tx-check', 'Payout status check', 'Payout',
      'Hi {{user.name}}, I checked your payout for {{withdrawal.amount}} on {{withdrawal.network}}. It is currently {{withdrawal.status}}. If it is still moving, it usually settles within the network window; the tracker updates on its own. — {{agent.name}}, {{site.name}}',
      'waiting_user'),
     ('/refunded', 'Refund confirmation', 'Payout',
      'Hi {{user.name}}, the {{withdrawal.amount}} payout failed and the full amount was returned to your balance. Nothing left your wallet. You can request a new payout from Cash out whenever you are ready. — {{agent.name}}, {{site.name}}',
      'waiting_user'),
     ('/postback-wait', 'Offer postback wait', 'Offers',
      'Hi {{user.name}}, thanks for your patience on this offer. Partner postbacks can take a little while to arrive, and credit is applied automatically once the signed confirmation is verified. We are watching ticket {{ticket.number}} for you. — {{agent.name}}, {{site.name}}',
      'waiting_user'),
     ('/verify-network', 'Network check', 'Payout',
      'Hi {{user.name}}, please confirm the network and address before the next payout. Sending to the wrong network cannot be reversed. You currently have {{user.balance}} available. — {{agent.name}}, {{site.name}}',
      'waiting_user')
   on conflict (shortcut) do nothing`,
  `create table if not exists support_audit_logs (
    id bigserial primary key,
    ticket_id uuid not null references support_tickets(id) on delete cascade,
    actor_id uuid references accounts(id) on delete set null,
    actor_name text not null,
    actor_role text not null,
    action text not null,
    metadata jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now()
  )`,
  `create index if not exists support_audit_ticket_idx on support_audit_logs (ticket_id, created_at desc)`,
];

let schemaPromise: Promise<void> | null = null;

/** Heals the support schema in place so legacy tickets survive the upgrade. */
export function ensureSupportSchema(): Promise<void> {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      const tables = [
        'public.support_tickets',
        'public.support_messages',
        'public.support_presence',
        'public.support_macros',
        'public.support_audit_logs',
      ];
      const indexes = [
        'public.support_tickets_number_key',
        'public.support_tickets_user_idx',
        'public.support_messages_ticket_idx',
        'public.support_presence_seen_idx',
        'public.support_audit_ticket_idx',
      ];
      const [tableFlags, indexFlags, ticketColumns, messageColumns] = await Promise.all([
        Promise.all(tables.map((name) => relationExists(name))),
        Promise.all(indexes.map((name) => relationExists(name))),
        missingColumns('support_tickets', [
          'ticket_number',
          'user_id',
          'priority',
          'assigned_agent_id',
          'linked_offer_id',
          'tags',
          'closed_at',
          'unread_by_staff',
          'csat_score',
        ]),
        missingColumns('support_messages', ['meta', 'updated_at']),
      ]);
      // On a healthy database skip all ~45 DDL statements. Running them on
      // every cold start locked the support tables and slowed requests down.
      if (
        tableFlags.every(Boolean) &&
        indexFlags.every(Boolean) &&
        !ticketColumns.length &&
        !messageColumns.length
      ) {
        return;
      }
      for (const statement of SUPPORT_DDL) {
        await query(statement).catch(() => undefined);
      }
    })().catch((error) => {
      schemaPromise = null;
      throw error;
    });
  }
  return schemaPromise;
}

let lastSupportSweepAt = 0;

/**
 * Automatic ticket housekeeping. Resolved tickets close after a set time and
 * closed tickets are deleted after the retention window. Tunable with
 * SUPPORT_AUTO_CLOSE_HOURS (default 72) and SUPPORT_RETENTION_DAYS (default 30).
 */
async function sweepSupportTickets(): Promise<void> {
  if (Date.now() - lastSupportSweepAt < 5 * 60_000) return;
  lastSupportSweepAt = Date.now();
  const closeHours = Math.max(1, Math.round(Number(process.env.SUPPORT_AUTO_CLOSE_HOURS || 72)));
  const retentionDays = Math.max(1, Math.round(Number(process.env.SUPPORT_RETENTION_DAYS || 30)));
  await query(
    `update support_tickets
        set status = 'closed', closed_at = coalesce(closed_at, now()), updated_at = now()
      where status = 'resolved'
        and coalesce(resolved_at, updated_at) < now() - make_interval(hours => $1)`,
    [closeHours],
  ).catch(() => undefined);
  await query(
    `delete from support_tickets
      where status = 'closed'
        and coalesce(closed_at, updated_at) < now() - make_interval(days => $1)`,
    [retentionDays],
  ).catch(() => undefined);
}

const iso = (value: unknown): string | null => (value ? new Date(value as string).toISOString() : null);

function parseTags(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string');
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
    } catch {
      return [];
    }
  }
  return [];
}

function parseAttachments(value: unknown): SupportAttachment[] {
  if (Array.isArray(value)) return value as SupportAttachment[];
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? (parsed as SupportAttachment[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function mapSupportMessage(row: any): SupportMessage {
  return {
    id: row.id,
    ticketId: row.ticket_id,
    senderId: row.sender_id ?? null,
    senderName: row.sender_name,
    senderRole: row.sender_role,
    messageType: (row.message_type ?? 'text') as MessageType,
    body: row.body,
    attachments: parseAttachments(row.attachments),
    clientNonce: row.client_nonce ?? null,
    readAt: iso(row.read_at),
    createdAt: iso(row.created_at) ?? new Date().toISOString(),
  };
}

export function mapSupportTicket(row: any, viewerIsStaff = true): SupportTicketSummary {
  return {
    id: row.id,
    ticketNumber: row.ticket_number || `SUP-${String(row.id).replace(/-/g, '').slice(0, 6).toUpperCase()}`,
    subject: row.subject,
    category: row.category ?? 'general',
    status: normalizeStatus(row.status),
    priority: normalizePriority(row.priority),
    userId: row.user_id ?? row.account_id,
    username: row.username ?? 'Unknown user',
    avatarSeed: row.avatar_seed ?? 'mint',
    userRole: row.user_role ?? 'user',
    assignedAgentId: row.assigned_agent_id ?? null,
    assignedAgentName: row.assigned_agent_name ?? null,
    assignedAgentRole: row.assigned_agent_role ?? null,
    linkedWithdrawalId: row.linked_withdrawal_id ?? null,
    linkedOfferId: row.linked_offer_id ?? null,
    tags: viewerIsStaff ? parseTags(row.tags) : [],
    firstResponseAt: iso(row.first_response_at),
    resolvedAt: iso(row.resolved_at),
    lastMessageAt: iso(row.last_message_at) ?? iso(row.updated_at) ?? new Date().toISOString(),
    lastMessagePreview: row.last_message_preview ?? null,
    unreadByStaff: Number(row.unread_by_staff ?? 0),
    unreadByUser: Number(row.unread_by_user ?? 0),
    csatScore: row.csat_score != null ? Number(row.csat_score) : null,
    csatComment: row.csat_comment ?? null,
    createdAt: iso(row.created_at) ?? new Date().toISOString(),
    updatedAt: iso(row.updated_at) ?? new Date().toISOString(),
  };
}

const TICKET_SELECT = `select t.*, a.username, a.avatar_seed, a.role as user_role
  from support_tickets t
  join accounts a on a.id = t.user_id`;

export function getSupportConfig(): SupportConfig {
  const siteName = supportSiteName();
  const currencies = CURRENCIES.map((currency) => ({
    code: currency.code,
    ticker: currency.ticker,
    network: currency.network,
    feeCents: currency.feeCents,
    arrivalMinutes: currency.arrivalMinutes,
  }));
  const fastest = [...currencies].sort((a, b) => a.arrivalMinutes - b.arrivalMinutes)[0];
  const cheapest = [...currencies].sort((a, b) => a.feeCents - b.feeCents)[0];
  const slowest = [...currencies].sort((a, b) => b.arrivalMinutes - a.arrivalMinutes)[0];
  const demo = demoPayoutsEnabled();

  const categories: SupportCategory[] = [
    { id: 'payout', label: 'Payout / Withdrawal' },
    { id: 'offer_dispute', label: 'Offer / Task Dispute' },
    { id: 'account_security', label: 'Account & Security' },
    { id: 'bug_report', label: 'Bug / Other' },
  ];

  const faqs: SupportFaq[] = [
    {
      q: 'When can I cash out?',
      a: `Crypto cashouts unlock at ${formatCents(FIRST_CASHOUT_MIN_CENTS)} for your first payout. After that, the minimum is ${LATER_CASHOUT_PERCENT}% of lifetime earnings, with a ${formatCents(LATER_CASHOUT_FLOOR_CENTS)} floor. Your exact minimum is shown on the Cash out page.`,
    },
    {
      q: 'Which crypto networks are supported?',
      a: `You can choose from ${currencies.length} payout routes, including ${currencies
        .slice(0, 4)
        .map((c) => `${c.ticker} on ${c.network}`)
        .join(', ')}. Each network shows its own fee and typical arrival time in Cash out.`,
    },
    {
      q: 'What fees and arrival times should I expect?',
      a: `Network fees start at ${formatCents(cheapest?.feeCents ?? 0)} (${cheapest?.ticker ?? ''} on ${cheapest?.network ?? ''}). Typical arrival is ${fastest?.arrivalMinutes ?? 0}–${slowest?.arrivalMinutes ?? 0} minutes depending on the network. Fees are deducted from the payout amount before it is sent.`,
    },
    {
      q: 'Why is my payout still processing?',
      a: 'Payouts move through four steps: requested, processing, broadcast, and confirmed. On-chain confirmation depends on the network. A transaction hash and explorer link appear on the payout tracker as soon as the payout is broadcast.',
    },
    {
      q: 'Why was an offer or task rejected?',
      a: 'The verification engine checks quiz answers, elapsed time, and duplicate credits. Rushing a task or missing a question fails the check. Open the offer again carefully, or attach the submission here and support will review it.',
    },
    {
      q: 'Who is sending my payout?',
      a: demo
        ? `${siteName} is currently running the demo payout engine in this environment. No real blockchain transfer is sent while demo mode is on.`
        : `${siteName} sends crypto payouts through NOWPayments and tracks each payout on-chain until it confirms.`,
    },
  ];

  return {
    siteName,
    categories,
    faqs,
    facts: {
      firstCashoutCents: FIRST_CASHOUT_MIN_CENTS,
      laterPercent: LATER_CASHOUT_PERCENT,
      laterFloorCents: LATER_CASHOUT_FLOOR_CENTS,
      demoEngine: demo,
      currencies,
    },
  };
}

async function activePresence(ticketId: string, viewerIsStaff: boolean): Promise<SupportPresence[]> {
  const rows = await query<any>(
    `select ticket_id, user_id, user_name, user_role, is_typing, typing_mode, last_seen_at
       from support_presence
      where ticket_id = $1 and last_seen_at > now() - interval '8 seconds'
      order by last_seen_at desc`,
    [ticketId],
  );
  return rows.map((row) => {
    const typingMode =
      !viewerIsStaff && row.typing_mode === 'internal_note' ? ('reply' as TypingMode) : normalizeTypingMode(row.typing_mode);
    return {
      ticketId: row.ticket_id,
      userId: row.user_id,
      userName: row.user_name,
      userRole: row.user_role,
      // A user must never learn that staff are writing a private internal note.
      isTyping: !viewerIsStaff && row.typing_mode === 'internal_note' ? false : Boolean(row.is_typing),
      typingMode,
      lastSeenAt: iso(row.last_seen_at) ?? new Date().toISOString(),
    };
  });
}

/** Active staff members currently online on the desk (last 8 seconds). */
export async function countOnlineStaff(): Promise<number> {
  const row = await one<{ count: number }>(
    `select count(distinct user_id)::int as count
       from support_presence
      where last_seen_at > now() - interval '8 seconds'
        and user_role in ('owner', 'admin', 'mod')`,
  ).catch(() => null);
  return Number(row?.count ?? 0);
}

export async function listStaffAgents(): Promise<StaffAgentOption[]> {
  const rows = await query<any>(
    `select id, username, role from accounts
      where role in ('owner', 'admin', 'mod')
      order by case role when 'owner' then 0 when 'admin' then 1 else 2 end, username asc`,
  );
  return rows.map((row) => ({ id: row.id, username: row.username, role: row.role }));
}

export async function getQueueCounts(accountId: string): Promise<SupportQueueCounts> {
  const row = await one<any>(
    `select
       (select count(*) from support_tickets where status in ('open', 'in_progress', 'waiting_user'))::int as open,
       (select count(*) from support_tickets where assigned_agent_id = $1 and status not in ('closed'))::int as my_chats,
       (select count(*) from support_tickets where assigned_agent_id is null and status in ('open', 'in_progress', 'waiting_user'))::int as unassigned,
       (select count(*) from support_tickets where priority = 'urgent' and status not in ('resolved', 'closed'))::int as urgent,
       (select count(*) from support_tickets where status in ('resolved', 'closed'))::int as resolved,
       (select coalesce(sum(unread_by_staff), 0) from support_tickets where status not in ('closed'))::int as unread`,
    [accountId],
  );
  return {
    open: Number(row?.open ?? 0),
    myChats: Number(row?.my_chats ?? 0),
    unassigned: Number(row?.unassigned ?? 0),
    urgent: Number(row?.urgent ?? 0),
    resolved: Number(row?.resolved ?? 0),
    unread: Number(row?.unread ?? 0),
  };
}

export async function listTickets(
  account: Account,
  opts: {
    status?: string;
    assignedTo?: string;
    category?: string;
    priority?: string;
    search?: string;
    limit?: number;
  } = {},
): Promise<SupportTicketSummary[]> {
  await ensureSupportSchema();
  await sweepSupportTickets();
  const staff = isSupportStaff(account);
  const where: string[] = [];
  const params: unknown[] = [];
  const push = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };

  if (!staff) {
    where.push(`t.user_id = ${push(account.id)}`);
  } else {
    if (opts.assignedTo === 'me') where.push(`t.assigned_agent_id = ${push(account.id)}`);
    else if (opts.assignedTo === 'none') where.push(`t.assigned_agent_id is null`);
    else if (opts.assignedTo) where.push(`t.assigned_agent_id = ${push(opts.assignedTo)}`);
  }
  if (opts.status === 'resolved') where.push(`t.status in ('resolved', 'closed')`);
  else if (opts.status === 'open' || !opts.status) where.push(`t.status in ('open', 'in_progress', 'waiting_user')`);
  else if (opts.status !== 'all') where.push(`t.status = ${push(opts.status)}`);
  if (opts.category && opts.category !== 'all') {
    const category = opts.category;
    if (category === 'offer') where.push(`t.category in ('offer', 'offer_dispute')`);
    else if (category === 'account') where.push(`t.category in ('account', 'account_security')`);
    else if (category === 'payout') where.push(`t.category = 'payout'`);
    else where.push(`t.category = ${push(category)}`);
  }
  if (opts.priority && opts.priority !== 'all') where.push(`t.priority = ${push(opts.priority)}`);
  if (opts.search?.trim()) {
    const term = `%${opts.search.trim().replace(/[%_]/g, '')}%`;
    const numberTerm = `%${opts.search.trim().replace(/^#/, '').replace(/[%_]/g, '')}%`;
    where.push(
      `(a.username ilike ${push(term)} or t.subject ilike $${params.length} or t.ticket_number ilike ${push(numberTerm)}
        or exists (select 1 from withdrawals w where w.id = t.linked_withdrawal_id and w.tx_hash ilike $${params.length - 1}))`,
    );
  }
  const limit = push(Math.min(200, Math.max(1, opts.limit ?? 100)));
  const rows = await query<any>(
    `${TICKET_SELECT}
     ${where.length ? `where ${where.join(' and ')}` : ''}
     order by t.last_message_at desc
     limit ${limit}`,
    params,
  );
  return rows.map((row) => mapSupportTicket(row, staff));
}

export async function getTicketDetail(
  account: Account,
  ticketId: string,
): Promise<SupportTicketDetail> {
  await ensureSupportSchema();
  await sweepSupportTickets();
  const staff = isSupportStaff(account);
  const row = await one<any>(`${TICKET_SELECT} where t.id = $1`, [ticketId]);
  if (!row) throw new HttpError(404, 'Ticket not found.', 'not_found');
  const owned = row.user_id === account.id || row.account_id === account.id;
  if (!staff && !owned) throw new HttpError(404, 'Ticket not found.', 'not_found');

  // Mark the counterparty's messages as read and clear the viewer's badge.
  if (staff) {
    await query(
      `update support_messages
          set read_at = now(), updated_at = now()
        where ticket_id = $1 and read_at is null
          and sender_role not in ('system', 'mod', 'owner', 'admin')`,
      [ticketId],
    );
    await query(`update support_tickets set unread_by_staff = 0 where id = $1 and unread_by_staff <> 0`, [ticketId]);
  } else {
    await query(
      `update support_messages
          set read_at = now(), updated_at = now()
        where ticket_id = $1 and read_at is null
          and message_type <> 'internal_note'
          and (sender_id is null or sender_id <> $2)`,
      [ticketId, account.id],
    );
    await query(`update support_tickets set unread_by_user = 0 where id = $1 and unread_by_user <> 0`, [ticketId]);
  }

  const messageRows = await query<any>(
    `select id, ticket_id, sender_id, sender_name, sender_role, message_type, body, attachments, meta,
            client_nonce, read_at, created_at
       from support_messages
      where ticket_id = $1 ${staff ? '' : "and message_type <> 'internal_note'"}
      order by created_at asc, id asc
      limit 500`,
    [ticketId],
  );

  // Record that the viewer is on this ticket (presence heartbeat).
  await query(
    `insert into support_presence (ticket_id, user_id, user_name, user_role, is_typing, typing_mode, last_seen_at)
     values ($1, $2, $3, $4, false, 'reply', now())
     on conflict (ticket_id, user_id) do update
       set last_seen_at = now(), user_name = excluded.user_name, user_role = excluded.user_role`,
    [ticketId, account.id, account.username, account.role],
  ).catch(() => undefined);

  // Re-read the ticket row so unread counters reflect the reset.
  const fresh = (await one<any>(`${TICKET_SELECT} where t.id = $1`, [ticketId])) ?? row;
  const presence = await activePresence(ticketId, staff);
  const detail: SupportTicketDetail = {
    ...mapSupportTicket(fresh, staff),
    messages: messageRows.map(mapSupportMessage),
    presence,
  };

  if (staff) {
    detail.telemetry = await getCustomerTelemetry(fresh.user_id ?? fresh.account_id, ticketId).catch(() => null);
    detail.customer = detail.telemetry?.customer ?? null;
  }
  return detail;
}

export async function getCustomerTelemetry(
  userId: string,
  excludeTicketId?: string,
): Promise<CustomerTelemetry | null> {
  const account = await one<any>(
    `select id, username, avatar_seed, role, status, created_at, last_login_at,
            balance_cents::float8 as balance_cents,
            lifetime_earned_cents::float8 as lifetime_earned_cents,
            total_cashed_out_cents::float8 as total_cashed_out_cents
       from accounts where id = $1`,
    [userId],
  );
  if (!account) return null;
  const customer: TicketCustomer = {
    id: account.id,
    username: account.username,
    avatarSeed: account.avatar_seed ?? 'mint',
    role: account.role ?? 'user',
    status: account.status ?? 'active',
    createdAt: iso(account.created_at) ?? new Date().toISOString(),
    lastLoginAt: iso(account.last_login_at),
    balanceCents: Number(account.balance_cents ?? 0),
    lifetimeEarnedCents: Number(account.lifetime_earned_cents ?? 0),
    totalCashedOutCents: Number(account.total_cashed_out_cents ?? 0),
  };
  const [withdrawals, offerRows, ticketRows] = await Promise.all([
    listWithdrawals(userId, 5).catch(() => [] as CustomerWithdrawal[]),
    query<any>(
      `select id, offer_id, status, payout_cents::float8 as payout_cents, started_at, completed_at
         from offer_progress where account_id = $1
        order by coalesce(completed_at, started_at) desc limit 6`,
      [userId],
    ).catch(() => [] as any[]),
    query<any>(
      `select id, ticket_number, subject, status, created_at
         from support_tickets where user_id = $1 and ($2::uuid is null or id <> $2::uuid)
        order by created_at desc limit 8`,
      [userId, excludeTicketId ?? null],
    ).catch(() => [] as any[]),
  ]);
  const offers: CustomerOffer[] = offerRows.map((row) => ({
    id: row.id,
    offerId: row.offer_id,
    status: row.status,
    payoutCents: Number(row.payout_cents ?? 0),
    startedAt: iso(row.started_at) ?? new Date().toISOString(),
    completedAt: iso(row.completed_at),
  }));
  return {
    customer,
    withdrawals,
    offers,
    previousTickets: ticketRows.map((row) => ({
      id: row.id,
      ticketNumber: row.ticket_number || `SUP-${String(row.id).replace(/-/g, '').slice(0, 6).toUpperCase()}`,
      subject: row.subject,
      status: normalizeStatus(row.status),
      createdAt: iso(row.created_at) ?? new Date().toISOString(),
    })),
  };
}

export async function getUserContextOptions(userId: string) {
  const [withdrawals, offerRows] = await Promise.all([
    listWithdrawals(userId, 8).catch(() => [] as CustomerWithdrawal[]),
    query<any>(
      `select id, offer_id, status, payout_cents::float8 as payout_cents, started_at, completed_at
         from offer_progress where account_id = $1
        order by coalesce(completed_at, started_at) desc limit 8`,
      [userId],
    ).catch(() => [] as any[]),
  ]);
  return {
    withdrawals,
    offers: offerRows.map((row) => ({
      id: row.id,
      offerId: row.offer_id,
      status: row.status,
      payoutCents: Number(row.payout_cents ?? 0),
      startedAt: iso(row.started_at) ?? new Date().toISOString(),
      completedAt: iso(row.completed_at),
    })) as CustomerOffer[],
  };
}

export async function getBootstrap(account: Account): Promise<SupportBootstrap> {
  await ensureSupportSchema();
  const staff = isSupportStaff(account);
  const config = getSupportConfig();
  const onlineAgents = await countOnlineStaff();
  const base: SupportBootstrap = {
    account: {
      id: account.id,
      username: account.username,
      role: account.role,
      avatarSeed: account.avatar_seed,
      isStaff: staff,
      roleLabel: supportRoleLabel(account.role),
    },
    config,
    onlineAgents,
  };
  if (staff) {
    const [counts, macros, agents] = await Promise.all([
      getQueueCounts(account.id),
      getMacros(),
      listStaffAgents(),
    ]);
    base.staff = { counts, macros, agents };
  } else {
    const [tickets, context] = await Promise.all([
      listTickets(account, { status: 'all', limit: 60 }),
      getUserContextOptions(account.id),
    ]);
    base.user = { tickets, ...context };
  }
  return base;
}

async function insertSystemEvent(
  client: { query: (text: string, params?: unknown[]) => Promise<{ rows: any[] }> },
  ticketId: string,
  body: string,
  meta: Record<string, unknown> = {},
) {
  await client.query(
    `insert into support_messages (ticket_id, sender_id, sender_name, sender_role, message_type, body, meta)
     values ($1, null, 'System', 'system', 'system_event', $2, $3::jsonb)`,
    [ticketId, body, JSON.stringify(meta)],
  );
}

async function writeAudit(
  client: { query: (text: string, params?: unknown[]) => Promise<{ rows: any[] }> } | null,
  ticketId: string,
  actor: Account,
  action: string,
  metadata: Record<string, unknown> = {},
) {
  const run = client ?? { query: (text: string, params?: unknown[]) => query(text, params) };
  await run
    .query(
      `insert into support_audit_logs (ticket_id, actor_id, actor_name, actor_role, action, metadata)
       values ($1, $2, $3, $4, $5, $6::jsonb)`,
      [ticketId, actor.id, actor.username, actor.role, action, JSON.stringify(metadata)],
    )
    .catch(() => undefined);
}

export function agentRoleLabel(role: string | null | undefined): string {
  return supportRoleLabel(role);
}

export const SUPPORT_CATEGORY_IDS = ['payout', 'offer_dispute', 'account_security', 'bug_report'] as const;

export async function createTicket(
  account: Account,
  input: {
    subject: string;
    category: string;
    message: string;
    priority?: TicketPriority;
    linkedWithdrawalId?: string | null;
    linkedOfferId?: string | null;
  },
): Promise<{ ticket: SupportTicketDetail }> {
  await ensureSupportSchema();
  const subject = input.subject.trim().slice(0, 160);
  const body = input.message.trim().slice(0, 4000);
  if (subject.length < 4) throw new HttpError(422, 'Add a short subject.', 'validation_error');
  if (body.length < 10) throw new HttpError(422, 'Add a little more detail to your message.', 'validation_error');
  const category = (SUPPORT_CATEGORY_IDS as readonly string[]).includes(input.category) ? input.category : 'general';
  const priority = normalizePriority(input.priority ?? 'normal');

  let withdrawal: any = null;
  if (input.linkedWithdrawalId) {
    withdrawal = await one<any>(
      `select * from withdrawals where id = $1 and account_id = $2`,
      [input.linkedWithdrawalId, account.id],
    );
    if (!withdrawal) throw new HttpError(404, 'That withdrawal was not found on your account.', 'not_found');
  }
  let offer: any = null;
  if (input.linkedOfferId) {
    offer = await one<any>(
      `select * from offer_progress where id = $1 and account_id = $2`,
      [input.linkedOfferId, account.id],
    );
    if (!offer) throw new HttpError(404, 'That offer submission was not found on your account.', 'not_found');
  }

  const created = await tx(async (client) => {
    const inserted = await client.query(
      `insert into support_tickets
         (ticket_number, user_id, account_id, subject, message, category, status, priority,
          linked_withdrawal_id, linked_offer_id, last_message_at, last_message_preview, unread_by_staff, unread_by_user)
       values ('SUP-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)),
               $1, $1, $2, '', $3, 'open', $4, $5, $6, now(), $7, 1, 0)
       returning id`,
      [
        account.id,
        subject,
        category,
        priority,
        input.linkedWithdrawalId || null,
        input.linkedOfferId || null,
        body.slice(0, 120),
      ],
    );
    const ticketId = inserted.rows[0].id as string;
    await client.query(
      `insert into support_messages (ticket_id, sender_id, sender_name, sender_role, message_type, body, read_at)
       values ($1, $2, $3, $4, 'text', $5, now())`,
      [ticketId, account.id, account.username, account.role, body],
    );
    if (withdrawal) {
      const amountCents = Number(withdrawal.amount_cents);
      const attachments: SupportAttachment[] = [
        {
          kind: 'withdrawal',
          id: withdrawal.id,
          amountCents,
          ticker: String(withdrawal.currency || '').toUpperCase(),
          network: withdrawal.network,
          status: withdrawal.status,
          title: 'Linked withdrawal',
          url: `/dashboard/withdrawals/${withdrawal.id}`,
        },
      ];
      await client.query(
        `insert into support_messages (ticket_id, sender_id, sender_name, sender_role, message_type, body, attachments)
         values ($1, $2, $3, $4, 'context_card', $5, $6::jsonb)`,
        [
          ticketId,
          account.id,
          account.username,
          account.role,
          `Linked withdrawal ${formatCents(amountCents)} · ${String(withdrawal.currency).toUpperCase()} (${withdrawal.network}) · ${withdrawal.status}`,
          JSON.stringify(attachments),
        ],
      );
      await client.query(`update support_tickets set last_message_at = now() where id = $1`, [ticketId]);
    }
    if (offer) {
      const attachments: SupportAttachment[] = [
        {
          kind: 'offer',
          id: offer.id,
          status: offer.status,
          title: `Linked offer: ${offer.offer_id}`,
          subtitle: `${formatCryptoAmount(Number(offer.payout_cents ?? 0) / 100, 'USD')} reward · ${offer.status}`,
          url: '/dashboard/offers',
        },
      ];
      await client.query(
        `insert into support_messages (ticket_id, sender_id, sender_name, sender_role, message_type, body, attachments)
         values ($1, $2, $3, $4, 'context_card', $5, $6::jsonb)`,
        [
          ticketId,
          account.id,
          account.username,
          account.role,
          `Linked offer submission ${offer.offer_id} · ${offer.status} · ${formatCents(Number(offer.payout_cents ?? 0))}`,
          JSON.stringify(attachments),
        ],
      );
      await client.query(`update support_tickets set last_message_at = now() where id = $1`, [ticketId]);
    }
    return ticketId;
  });

  const ticket = await getTicketDetail(account, created);
  return { ticket };
}

export async function addSupportMessage(
  account: Account,
  ticketId: string,
  input: {
    body: string;
    messageType?: 'text' | 'internal_note';
    attachments?: SupportAttachment[];
    clientNonce?: string | null;
    setStatus?: TicketStatus | null;
  },
): Promise<{ message: SupportMessage; ticket: SupportTicketSummary; duplicate: boolean }> {
  await ensureSupportSchema();
  const staff = isSupportStaff(account);
  const body = input.body.trim().slice(0, 4000);
  if (!body) throw new HttpError(422, 'Write a message first.', 'validation_error');
  const messageType: 'text' | 'internal_note' = input.messageType === 'internal_note' ? 'internal_note' : 'text';
  if (messageType === 'internal_note' && !staff) {
    throw new HttpError(403, 'Internal notes are staff-only.', 'forbidden');
  }
  const ticketRow = await one<any>(`select * from support_tickets where id = $1`, [ticketId]);
  if (!ticketRow) throw new HttpError(404, 'Ticket not found.', 'not_found');
  if (!staff && ticketRow.user_id !== account.id) throw new HttpError(404, 'Ticket not found.', 'not_found');
  if (!staff && ticketRow.status === 'closed') {
    throw new HttpError(400, 'This ticket is closed. Start a new conversation instead.', 'ticket_closed');
  }
  if (input.clientNonce) {
    const existing = await one<any>(
      `select * from support_messages where ticket_id = $1 and client_nonce = $2`,
      [ticketId, input.clientNonce],
    );
    if (existing) {
      const row = await one<any>(`${TICKET_SELECT} where t.id = $1`, [ticketId]);
      return { message: mapSupportMessage(existing), ticket: mapSupportTicket(row, staff), duplicate: true };
    }
  }

  const result = await tx(async (client) => {
    const current = await client.query(`select * from support_tickets where id = $1 for update`, [ticketId]);
    const ticket = current.rows[0];
    let assignedToSelf = false;

    if (staff && messageType === 'text' && !ticket.assigned_agent_id) {
      assignedToSelf = true;
      await client.query(
        `update support_tickets
            set assigned_agent_id = $2, assigned_agent_name = $3, assigned_agent_role = $4,
                status = case when status = 'open' then 'in_progress' else status end,
                first_response_at = coalesce(first_response_at, now()), updated_at = now()
          where id = $1`,
        [ticketId, account.id, account.username, account.role],
      );
      await insertSystemEvent(client, ticketId, `${account.username} (${agentRoleLabel(account.role)}) joined the chat`, {
        event: 'agent_joined',
        agentId: account.id,
        agentName: account.username,
        agentRole: account.role,
      });
      await writeAudit(client, ticketId, account, 'joined', { agent: account.username });
    }

    const inserted = await client.query(
      `insert into support_messages
         (ticket_id, sender_id, sender_name, sender_role, message_type, body, attachments, client_nonce)
       values ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)
       returning id, ticket_id, sender_id, sender_name, sender_role, message_type, body, attachments, meta,
                 client_nonce, read_at, created_at`,
      [
        ticketId,
        account.id,
        account.username,
        account.role,
        messageType,
        body,
        JSON.stringify(input.attachments ?? []),
        input.clientNonce ?? null,
      ],
    );

    if (staff && messageType === 'text' && ticket.first_response_at == null) {
      await client.query(`update support_tickets set first_response_at = coalesce(first_response_at, now()) where id = $1`, [
        ticketId,
      ]);
    }

    let nextStatus: TicketStatus | null = null;
    if (staff && input.setStatus) nextStatus = normalizeStatus(input.setStatus);
    if (!staff && (ticket.status === 'waiting_user' || ticket.status === 'resolved')) nextStatus = 'open';

    if (staff) {
      await client.query(
        `update support_tickets
            set status = coalesce($2, status),
                resolved_at = case when $2 = 'resolved' then coalesce(resolved_at, now()) when $2 in ('open', 'in_progress', 'waiting_user') then null else resolved_at end,
                closed_at = case when $2 = 'closed' then coalesce(closed_at, now()) when $2 in ('open', 'in_progress', 'waiting_user') then null else closed_at end,
                last_message_at = now(),
                last_message_preview = case when $3 = 'text' then $4 else last_message_preview end,
                unread_by_staff = 0,
                unread_by_user = case when $3 = 'text' then unread_by_user + 1 else unread_by_user end,
                updated_at = now()
          where id = $1`,
        [ticketId, nextStatus, messageType, body.slice(0, 120)],
      );
      if (messageType === 'internal_note') {
        await writeAudit(client, ticketId, account, 'internal_note_added', { preview: body.slice(0, 80) });
      }
    } else {
      await client.query(
        `update support_tickets
            set status = coalesce($2, status),
                resolved_at = case when $2 = 'open' then null else resolved_at end,
                last_message_at = now(),
                last_message_preview = $3,
                unread_by_staff = unread_by_staff + 1,
                unread_by_user = 0,
                updated_at = now()
          where id = $1`,
        [ticketId, nextStatus, body.slice(0, 120)],
      );
      await client.query(
        `update support_messages
            set read_at = coalesce(read_at, now()), updated_at = now()
          where ticket_id = $1 and sender_id is distinct from $2 and message_type <> 'internal_note' and read_at is null`,
        [ticketId, account.id],
      );
    }

    if (nextStatus && nextStatus !== normalizeStatus(ticket.status)) {
      const label = STATUS_LABEL[nextStatus] ?? nextStatus;
      await insertSystemEvent(
        client,
        ticketId,
        nextStatus === 'open' && !staff
          ? `${account.username} reopened the conversation`
          : `Status changed to ${label}`,
        { event: 'status_changed', status: nextStatus },
      );
      await writeAudit(client, ticketId, account, nextStatus === 'resolved' ? 'resolved' : nextStatus === 'open' ? 'reopened' : 'status_changed', {
        from: ticket.status,
        to: nextStatus,
        auto: assignedToSelf ? false : true,
      });
    }

    await client.query(
      `update support_presence set is_typing = false, last_seen_at = now()
        where ticket_id = $1 and user_id = $2`,
      [ticketId, account.id],
    );

    return inserted.rows[0];
  });

  const mappedTicket = await one<any>(`${TICKET_SELECT} where t.id = $1`, [ticketId]);
  return {
    message: mapSupportMessage(result),
    ticket: mapSupportTicket(mappedTicket, staff),
    duplicate: false,
  };
}

async function loadTicketForAction(account: Account, ticketId: string) {
  const ticket = await one<any>(`select * from support_tickets where id = $1`, [ticketId]);
  if (!ticket) throw new HttpError(404, 'Ticket not found.', 'not_found');
  const staff = isSupportStaff(account);
  if (!staff && ticket.user_id !== account.id) throw new HttpError(404, 'Ticket not found.', 'not_found');
  return { ticket, staff };
}

export async function patchTicket(
  account: Account,
  ticketId: string,
  input: {
    action: 'claim' | 'join' | 'transfer' | 'status' | 'priority' | 'tags' | 'csat' | 'reopen';
    status?: string;
    priority?: string;
    agentId?: string | null;
    tags?: string[];
    score?: number;
    comment?: string;
  },
): Promise<SupportTicketDetail> {
  await ensureSupportSchema();
  const { ticket, staff } = await loadTicketForAction(account, ticketId);

  if (!staff) {
    const allowed = input.action === 'csat' || input.action === 'reopen';
    if (!allowed) throw new HttpError(403, 'Staff access required for this action.', 'forbidden');
  }

  switch (input.action) {
    case 'claim':
    case 'join': {
      requireStaffRole(account);
      const already = ticket.assigned_agent_id === account.id;
      await tx(async (client) => {
        await client.query(
          `update support_tickets
              set assigned_agent_id = $2, assigned_agent_name = $3, assigned_agent_role = $4,
                  status = case when status = 'open' then 'in_progress' else status end,
                  updated_at = now()
            where id = $1`,
          [ticketId, account.id, account.username, account.role],
        );
        if (!already) {
          await insertSystemEvent(client, ticketId, `${account.username} (${agentRoleLabel(account.role)}) joined the chat`, {
            event: 'agent_joined',
            agentId: account.id,
            agentName: account.username,
            agentRole: account.role,
          });
        }
        await writeAudit(client, ticketId, account, input.action === 'claim' ? 'claimed' : 'joined', {
          previousAgentId: ticket.assigned_agent_id ?? null,
        });
      });
      break;
    }
    case 'transfer': {
      requireStaffRole(account);
      const targetId = input.agentId ?? null;
      let targetName: string | null = null;
      let targetRole: string | null = null;
      if (targetId) {
        const target = await one<any>(`select id, username, role from accounts where id = $1`, [targetId]);
        if (!target || !isSupportStaffRole(target.role)) {
          throw new HttpError(422, 'Choose a support team member.', 'validation_error');
        }
        targetName = target.username;
        targetRole = target.role;
      }
      await tx(async (client) => {
        await client.query(
          `update support_tickets
              set assigned_agent_id = $2, assigned_agent_name = $3, assigned_agent_role = $4, updated_at = now()
            where id = $1`,
          [ticketId, targetId, targetName, targetRole],
        );
        await insertSystemEvent(
          client,
          ticketId,
          targetName ? `Ticket assigned to ${targetName}` : 'Ticket unassigned',
          { event: targetId ? 'assigned' : 'unassigned', agentId: targetId, agentName: targetName },
        );
        await writeAudit(client, ticketId, account, 'transferred', {
          from: ticket.assigned_agent_id ?? null,
          to: targetId,
        });
      });
      break;
    }
    case 'status': {
      requireStaffRole(account);
      const next = normalizeStatus(input.status);
      await tx(async (client) => {
        await client.query(
          `update support_tickets
              set status = $2,
                  resolved_at = case when $2 = 'resolved' then coalesce(resolved_at, now()) when $2 in ('open', 'in_progress', 'waiting_user') then null else resolved_at end,
                  closed_at = case when $2 = 'closed' then coalesce(closed_at, now()) else null end,
                  updated_at = now()
            where id = $1`,
          [ticketId, next],
        );
        await insertSystemEvent(client, ticketId, `Status changed to ${STATUS_LABEL[next] ?? next}`, {
          event: 'status_changed',
          status: next,
        });
        await writeAudit(client, ticketId, account, next === 'resolved' ? 'resolved' : 'status_changed', {
          from: ticket.status,
          to: next,
        });
      });
      break;
    }
    case 'priority': {
      requireStaffRole(account);
      const next = normalizePriority(input.priority);
      await tx(async (client) => {
        await client.query(`update support_tickets set priority = $2, updated_at = now() where id = $1`, [ticketId, next]);
        await insertSystemEvent(
          client,
          ticketId,
          `${next === 'urgent' || next === 'high' ? 'Priority elevated' : 'Priority changed'} to ${next}`,
          { event: 'priority_changed', priority: next },
        );
        await writeAudit(client, ticketId, account, 'priority_changed', { from: ticket.priority, to: next });
      });
      break;
    }
    case 'tags': {
      requireStaffRole(account);
      const tags = [...new Set((input.tags ?? []).map((tag) => tag.trim().toLowerCase().slice(0, 24)).filter(Boolean))].slice(0, 12);
      await query(`update support_tickets set tags = $2::jsonb, updated_at = now() where id = $1`, [
        ticketId,
        JSON.stringify(tags),
      ]);
      await writeAudit(null, ticketId, account, 'tag_added', { tags });
      break;
    }
    case 'reopen': {
      if (!staff && ticket.user_id !== account.id) throw new HttpError(404, 'Ticket not found.', 'not_found');
      await tx(async (client) => {
        await client.query(
          `update support_tickets set status = 'open', resolved_at = null, closed_at = null, updated_at = now() where id = $1`,
          [ticketId],
        );
        await insertSystemEvent(client, ticketId, `${account.username} reopened the conversation`, {
          event: 'reopened',
          by: staff ? 'staff' : 'user',
        });
        await writeAudit(client, ticketId, account, 'reopened', {});
      });
      break;
    }
    case 'csat': {
      if (!staff && ticket.user_id !== account.id) throw new HttpError(404, 'Ticket not found.', 'not_found');
      const score = Math.round(Number(input.score));
      if (!Number.isFinite(score) || score < 1 || score > 5) {
        throw new HttpError(422, 'Choose a rating from 1 to 5.', 'validation_error');
      }
      if (!ticket.resolved_at && ticket.status !== 'resolved' && ticket.status !== 'closed') {
        throw new HttpError(400, 'You can rate the support experience after the ticket is resolved.', 'not_resolved');
      }
      const comment = (input.comment ?? '').trim().slice(0, 500) || null;
      await query(
        `update support_tickets set csat_score = $2, csat_comment = $3, updated_at = now() where id = $1`,
        [ticketId, score, comment],
      );
      await writeAudit(null, ticketId, account, 'resolved', { csat: score, comment });
      break;
    }
    default:
      throw new HttpError(400, 'Unknown action.', 'unknown_action');
  }

  return getTicketDetail(account, ticketId);
}

export async function deleteSupportTicket(account: Account, ticketId: string): Promise<{ deleted: boolean }> {
  requireStaffRole(account);
  await ensureSupportSchema();
  const rows = await query<{ id: string }>(
    `delete from support_tickets where id = $1 returning id`,
    [ticketId],
  );
  if (!rows.length) throw new HttpError(404, 'Ticket not found.', 'not_found');
  return { deleted: true };
}

export async function setSupportTyping(
  account: Account,
  ticketId: string,
  input: { isTyping?: boolean; mode?: TypingMode; heartbeat?: boolean },
): Promise<{ presence: SupportPresence[] }> {
  await ensureSupportSchema();
  const staff = isSupportStaff(account);
  const { ticket } = await loadTicketForAction(account, ticketId);
  const typingMode: TypingMode = staff ? normalizeTypingMode(input.mode) : 'reply';
  const isTyping = Boolean(input.isTyping);
  if (input.heartbeat && !isTyping) {
    // Presence heartbeat: keep the viewer listed without changing typing state.
    await query(
      `insert into support_presence (ticket_id, user_id, user_name, user_role, is_typing, typing_mode, last_seen_at)
       values ($1, $2, $3, $4, false, $5, now())
       on conflict (ticket_id, user_id) do update
         set user_name = excluded.user_name,
             user_role = excluded.user_role,
             last_seen_at = now()`,
      [ticketId, account.id, account.username, account.role, typingMode],
    );
  } else {
    await query(
      `insert into support_presence (ticket_id, user_id, user_name, user_role, is_typing, typing_mode, last_seen_at)
       values ($1, $2, $3, $4, $5, $6, now())
       on conflict (ticket_id, user_id) do update
         set is_typing = excluded.is_typing,
             typing_mode = excluded.typing_mode,
             user_name = excluded.user_name,
             user_role = excluded.user_role,
             last_seen_at = now()`,
      [ticketId, account.id, account.username, account.role, isTyping, typingMode],
    );
  }
  // Keep the queue ticket timestamp fresh only when someone is actively typing.
  if (isTyping) {
    await query(`update support_tickets set updated_at = updated_at where id = $1`, [ticket.id]).catch(() => undefined);
  }
  const presence = await activePresence(ticketId, staff);
  return { presence };
}

export async function bulkUpdateTickets(
  account: Account,
  input: {
    ids: string[];
    action: 'resolve' | 'close' | 'assign' | 'priority' | 'delete';
    agentId?: string | null;
    priority?: string;
  },
): Promise<{ updated: number }> {
  requireStaffRole(account);
  await ensureSupportSchema();
  const ids = [...new Set(input.ids)].slice(0, 50);
  if (!ids.length) throw new HttpError(422, 'Select at least one ticket.', 'validation_error');

  if (input.action === 'delete') {
    const rows = await query<{ id: string }>(
      `delete from support_tickets where id = any($1::uuid[]) returning id`,
      [ids],
    );
    return { updated: rows.length };
  }

  if (input.action === 'assign') {
    let targetName: string | null = null;
    let targetRole: string | null = null;
    if (input.agentId) {
      const target = await one<any>(`select id, username, role from accounts where id = $1`, [input.agentId]);
      if (!target || !isSupportStaffRole(target.role)) {
        throw new HttpError(422, 'Choose a support team member.', 'validation_error');
      }
      targetName = target.username;
      targetRole = target.role;
    }
    const rows = await query<{ id: string }>(
      `update support_tickets
          set assigned_agent_id = $2, assigned_agent_name = $3, assigned_agent_role = $4, updated_at = now()
        where id = any($1::uuid[]) returning id`,
      [ids, input.agentId ?? null, targetName, targetRole],
    );
    for (const row of rows) {
      await insertSystemEvent(
        { query: async (text, params) => ({ rows: await query(text, params) }) },
        row.id,
        targetName ? `Ticket assigned to ${targetName}` : 'Ticket unassigned',
        { event: 'assigned', agentId: input.agentId ?? null, agentName: targetName },
      );
      await writeAudit(null, row.id, account, 'transferred', { to: input.agentId ?? null, bulk: true });
    }
    return { updated: rows.length };
  }

  if (input.action === 'priority') {
    const priority = normalizePriority(input.priority);
    const rows = await query<{ id: string }>(
      `update support_tickets set priority = $2, updated_at = now() where id = any($1::uuid[]) returning id`,
      [ids, priority],
    );
    for (const row of rows) {
      await writeAudit(null, row.id, account, 'priority_changed', { to: priority, bulk: true });
    }
    return { updated: rows.length };
  }

  const status: TicketStatus = input.action === 'resolve' ? 'resolved' : 'closed';
  const rows = await query<{ id: string }>(
    `update support_tickets
        set status = $2,
            resolved_at = coalesce(resolved_at, now()),
            closed_at = case when $2 = 'closed' then coalesce(closed_at, now()) else null end,
            updated_at = now()
      where id = any($1::uuid[]) returning id`,
    [ids, status],
  );
  for (const row of rows) {
    await insertSystemEvent({ query: async (text, params) => ({ rows: await query(text, params) }) }, row.id, `Status changed to ${STATUS_LABEL[status]}`, {
      event: 'status_changed',
      status,
      bulk: true,
    });
    await writeAudit(null, row.id, account, status === 'resolved' ? 'resolved' : 'status_changed', {
      to: status,
      bulk: true,
    });
  }
  return { updated: rows.length };
}

export function mapSupportMacro(row: any): SupportMacro {
  return {
    id: row.id,
    shortcut: String(row.shortcut),
    title: row.title,
    category: row.category ?? 'General',
    bodyTemplate: row.body_template,
    setStatus: row.set_status ? normalizeStatus(row.set_status) : null,
    updatedAt: iso(row.updated_at) ?? new Date().toISOString(),
  };
}

export async function getMacros(): Promise<SupportMacro[]> {
  await ensureSupportSchema();
  const rows = await query<any>(
    `select id, shortcut, title, category, body_template, set_status, updated_at
       from support_macros order by category asc, shortcut asc`,
  );
  return rows.map(mapSupportMacro);
}

export async function getSupportAnalytics(): Promise<SupportAnalytics> {
  await ensureSupportSchema();
  const row = await one<any>(
    `select
       (select count(*) from support_tickets where status in ('open', 'in_progress', 'waiting_user'))::int as open,
       (select count(*) from support_tickets where assigned_agent_id is null and status in ('open', 'in_progress', 'waiting_user'))::int as unassigned,
       (select count(*) from support_tickets where priority = 'urgent' and status not in ('resolved', 'closed'))::int as urgent,
       (select count(*) from support_tickets where resolved_at >= date_trunc('day', now()))::int as resolved_today,
       (select count(*) from support_tickets where created_at >= now() - interval '24 hours')::int as volume_24h,
       (select percentile_cont(0.5) within group (order by extract(epoch from (first_response_at - created_at)) / 60.0)
          from support_tickets where first_response_at is not null)::float8 as median_frt,
       (select percentile_cont(0.5) within group (order by extract(epoch from (resolved_at - created_at)) / 60.0)
          from support_tickets where resolved_at is not null)::float8 as median_resolution,
       (select avg(csat_score)::float8 from support_tickets where csat_score is not null) as avg_csat,
       (select count(*) from support_tickets where csat_score is not null)::int as csat_count`,
  );
  const categories = await query<any>(
    `select category, count(*)::int as count
       from support_tickets
      where status in ('open', 'in_progress', 'waiting_user')
      group by category order by count desc`,
  ).catch(() => [] as any[]);
  return {
    open: Number(row?.open ?? 0),
    unassigned: Number(row?.unassigned ?? 0),
    urgent: Number(row?.urgent ?? 0),
    resolvedToday: Number(row?.resolved_today ?? 0),
    volume24h: Number(row?.volume_24h ?? 0),
    medianFirstResponseMinutes: row?.median_frt != null ? Number(row.median_frt) : null,
    medianResolutionMinutes: row?.median_resolution != null ? Number(row.median_resolution) : null,
    avgCsat: row?.avg_csat != null ? Number(row.avg_csat) : null,
    csatCount: Number(row?.csat_count ?? 0),
    byCategory: categories.map((item) => ({ category: item.category ?? 'general', count: Number(item.count ?? 0) })),
  };
}

/** Stream delta payloads used by GET /api/support/stream. */
export async function streamDelta(
  account: Account,
  since: string,
  ticketId?: string | null,
): Promise<{
  tickets: SupportTicketSummary[];
  newMessages: SupportMessage[];
  readReceipts: Array<{ ticketId: string; messageId: string; readAt: string }>;
  presence: SupportPresence[];
  presenceKey: string;
}> {
  const staff = isSupportStaff(account);
  const params: unknown[] = [since];
  const ticketFilter: string[] = [];
  if (ticketId) {
    params.push(ticketId);
    ticketFilter.push(`t.id = $${params.length}`);
  }
  if (!staff) {
    params.push(account.id);
    ticketFilter.push(`t.user_id = $${params.length}`);
  }
  const ticketWhere = ticketFilter.length ? `and ${ticketFilter.join(' and ')}` : '';

  const ticketRows = await query<any>(
    `${TICKET_SELECT}
      where t.updated_at > $1 ${ticketWhere}
      order by t.updated_at asc
      limit 60`,
    params,
  );

  const messageParams: unknown[] = [since];
  const messageFilter: string[] = [];
  if (ticketId) {
    messageParams.push(ticketId);
    messageFilter.push(`m.ticket_id = $${messageParams.length}`);
  }
  if (!staff) {
    messageParams.push(account.id);
    messageFilter.push(`t.user_id = $${messageParams.length}`);
    messageFilter.push(`m.message_type <> 'internal_note'`);
  }
  const messageWhere = messageFilter.length ? `and ${messageFilter.join(' and ')}` : '';
  const messageRows = await query<any>(
    `select m.id, m.ticket_id, m.sender_id, m.sender_name, m.sender_role, m.message_type, m.body,
            m.attachments, m.client_nonce, m.read_at, m.created_at
       from support_messages m
       join support_tickets t on t.id = m.ticket_id
      where m.updated_at > $1 ${messageWhere}
      order by m.updated_at asc
      limit 200`,
    messageParams,
  );

  const newMessages: SupportMessage[] = [];
  const readReceipts: Array<{ ticketId: string; messageId: string; readAt: string }> = [];
  for (const row of messageRows) {
    const message = mapSupportMessage(row);
    // Messages created after the cursor are new; older rows that just changed
    // are read-receipt updates.
    if (message.createdAt > since) newMessages.push(message);
    else if (message.readAt) readReceipts.push({ ticketId: message.ticketId, messageId: message.id, readAt: message.readAt });
  }

  const presenceParams: unknown[] = [];
  const presenceWhere: string[] = [];
  if (ticketId) {
    presenceParams.push(ticketId);
    presenceWhere.push(`p.ticket_id = $${presenceParams.length}`);
  } else if (!staff) {
    presenceParams.push(account.id);
    presenceWhere.push(`p.ticket_id in (select id from support_tickets where user_id = $${presenceParams.length})`);
  }
  const presenceRows = await query<any>(
    `select p.ticket_id, p.user_id, p.user_name, p.user_role, p.is_typing, p.typing_mode, p.last_seen_at
       from support_presence p
      where p.last_seen_at > now() - interval '8 seconds'
        ${presenceWhere.length ? `and ${presenceWhere.join(' and ')}` : ''}
      order by p.last_seen_at desc
      limit 120`,
    presenceParams,
  );
  const presence: SupportPresence[] = presenceRows
    .filter((row) => staff || row.user_role !== 'user' || row.user_id === account.id)
    .map((row) => ({
      ticketId: row.ticket_id,
      userId: row.user_id,
      userName: row.user_name,
      userRole: row.user_role,
      isTyping:
        !staff && row.typing_mode === 'internal_note' ? false : Boolean(row.is_typing),
      typingMode: !staff && row.typing_mode === 'internal_note' ? 'reply' : normalizeTypingMode(row.typing_mode),
      lastSeenAt: iso(row.last_seen_at) ?? new Date().toISOString(),
    }));

  return {
    tickets: ticketRows.map((row) => mapSupportTicket(row, staff)),
    newMessages,
    readReceipts,
    presence,
    presenceKey: JSON.stringify(
      presence.map((p) => [p.ticketId, p.userId, p.isTyping, p.typingMode]),
    ),
  };
}

export function ticketNumberFor(id: string): string {
  return `SUP-${String(id).replace(/-/g, '').slice(0, 6).toUpperCase()}`;
}

export { categoryLabel, shortId };
