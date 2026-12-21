'use client';

import { useState } from 'react';
import { CheckSquare, Search, Square, X } from '@/components/icons';
import { DomainIllustration } from '@/components/brand/DomainIllustrations';
import { Avatar } from './customer-context-panel';
import {
  categoryLabel,
  CATEGORY_TONE,
  shortAgo,
  slaTone,
  minutesSince,
  supportRoleLabel,
} from '@/lib/support-format';
import type { SupportTicketSummary } from '@/lib/support-types';

export type QueueTab = 'open' | 'waiting' | 'my' | 'unassigned' | 'resolved';
export type QueueCategory = 'all' | 'payout' | 'offer' | 'account' | 'technical';
export type QueueSort = 'recent' | 'oldest' | 'priority';

export function TicketQueueSidebar({
  tickets,
  staffId,
  selectedId,
  tab,
  onTab,
  search,
  onSearch,
  category,
  onCategory,
  sort,
  onSort,
  selectedIds,
  onToggleSelect,
  onClearSelection,
  onSelect,
  onBulk,
  typingByTicket,
  counts,
  now,
}: {
  tickets: SupportTicketSummary[];
  staffId: string;
  selectedId: string | null;
  tab: QueueTab;
  onTab: (tab: QueueTab) => void;
  search: string;
  onSearch: (value: string) => void;
  category: QueueCategory;
  onCategory: (category: QueueCategory) => void;
  sort: QueueSort;
  onSort: (sort: QueueSort) => void;
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onClearSelection: () => void;
  onSelect: (id: string) => void;
  onBulk: (action: 'resolve' | 'assign' | 'priority' | 'delete') => void;
  typingByTicket: Record<string, { name: string; mode: 'reply' | 'internal_note' }>;
  counts: { open: number; my: number; unassigned: number; waiting: number; resolved: number };
  now: number;
}) {
  const [bulkBusy, setBulkBusy] = useState(false);

  const tabs: Array<{ id: QueueTab; label: string; count: number }> = [
    { id: 'open', label: 'Open', count: counts.open },
    { id: 'waiting', label: 'Waiting', count: counts.waiting },
    { id: 'my', label: 'Mine', count: counts.my },
    { id: 'unassigned', label: 'Queue', count: counts.unassigned },
    { id: 'resolved', label: 'Done', count: counts.resolved },
  ];
  const categories: Array<{ id: QueueCategory; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'payout', label: 'Payout' },
    { id: 'offer', label: 'Offer' },
    { id: 'account', label: 'Account' },
    { id: 'technical', label: 'Technical' },
  ];

  const term = search.trim().toLowerCase();
  const visible = tickets
    .filter((ticket) => {
      if (tab === 'resolved') {
        if (ticket.status !== 'resolved' && ticket.status !== 'closed') return false;
      } else if (ticket.status === 'resolved' || ticket.status === 'closed') {
        return false;
      }
      if (tab === 'waiting' && ticket.status !== 'waiting_user') return false;
      if (tab === 'my' && ticket.assignedAgentId !== staffId) return false;
      if (tab === 'unassigned' && ticket.assignedAgentId) return false;
      if (category === 'payout' && ticket.category !== 'payout') return false;
      if (category === 'offer' && ticket.category !== 'offer' && ticket.category !== 'offer_dispute') return false;
      if (category === 'account' && ticket.category !== 'account' && ticket.category !== 'account_security') return false;
      if (category === 'technical' && ticket.category !== 'bug_report' && ticket.category !== 'technical') return false;
      if (term) {
        const haystack = `${ticket.ticketNumber} ${ticket.subject} ${ticket.username} ${ticket.lastMessagePreview ?? ''} ${ticket.linkedWithdrawalId ?? ''}`.toLowerCase();
        if (!haystack.includes(term)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (sort === 'oldest') {
        const aWait = minutesSince(a.lastMessageAt, now) ?? 0;
        const bWait = minutesSince(b.lastMessageAt, now) ?? 0;
        return bWait - aWait;
      }
      if (sort === 'priority') {
        const rank: Record<string, number> = { urgent: 0, high: 1, normal: 2, low: 3 };
        const diff = (rank[a.priority] ?? 2) - (rank[b.priority] ?? 2);
        if (diff !== 0) return diff;
      }
      return new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime();
    });

  async function runBulk(action: 'resolve' | 'assign' | 'priority' | 'delete') {
    setBulkBusy(true);
    try {
      await onBulk(action);
      onClearSelection();
    } finally {
      setBulkBusy(false);
    }
  }

  const selectedCount = selectedIds.size;

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-[#0B0D13]">
      <div className="shrink-0 space-y-2 border-b border-white/[0.07] p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            id="support-queue-search"
            className="input h-11 min-h-[44px] w-full rounded-xl py-2 pl-9 pr-10 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
            placeholder="Search user, #ID, subject, TX hash..."
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            aria-label="Search tickets"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearch('')}
              className="press absolute right-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-slate-400 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="no-scrollbar flex gap-1 overflow-x-auto rounded-xl border border-white/[0.08] bg-[#090B10] p-1" role="tablist" aria-label="Ticket status filters">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => onTab(item.id)}
              className={`press inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg border px-2 text-[10.5px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b] ${
                tab === item.id
                  ? 'border-mint-400/30 bg-mint-400/10 text-mint-200'
                  : 'border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-white'
              }`}
            >
              {item.label}
              <span
                className={`rounded px-1 text-[9.5px] tabular-nums ${
                  tab === item.id ? 'bg-mint-400/15 text-mint-200' : 'bg-white/[0.06] text-slate-400'
                }`}
              >
                {item.count}
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="no-scrollbar flex min-w-0 items-center gap-0.5 overflow-x-auto rounded-lg border border-white/[0.08] bg-[#090B10] p-0.5">
            {categories.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={category === item.id}
                onClick={() => onCategory(item.id)}
                className={`press inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-md px-2 text-[10px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b] ${
                  category === item.id
                    ? 'bg-white/[0.09] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <select
            aria-label="Sort tickets"
            value={sort}
            onChange={(event) => onSort(event.target.value as QueueSort)}
            className="input !h-9 !min-h-9 !w-auto shrink-0 !py-1 !pl-2.5 !pr-8 !text-[10.5px]"
          >
            <option value="recent">Newest</option>
            <option value="oldest">Oldest</option>
            <option value="priority">Priority</option>
          </select>
        </div>
      </div>

      {selectedCount > 0 && (
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-mint-400/20 bg-mint-400/[0.07] px-3 py-2">
          <span className="text-[11px] font-semibold tabular-nums text-mint-200">{selectedCount} selected</span>
          <button
            type="button"
            disabled={bulkBusy}
            onClick={() => void runBulk('resolve')}
            className="press inline-flex min-h-9 items-center rounded-lg border border-mint-400/30 bg-mint-400/10 px-2.5 text-[10.5px] font-semibold text-mint-200 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
          >
            Resolve selected
          </button>
          <button
            type="button"
            disabled={bulkBusy}
            onClick={() => void runBulk('assign')}
            className="press inline-flex min-h-9 items-center rounded-lg border border-white/10 bg-white/[0.04] px-2.5 text-[10.5px] text-slate-200 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
          >
            Assign to me
          </button>
          <button
            type="button"
            disabled={bulkBusy}
            onClick={() => void runBulk('priority')}
            className="press inline-flex min-h-9 items-center rounded-lg border border-amber-400/25 bg-amber-400/10 px-2.5 text-[10.5px] text-amber-200 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
          >
            Mark high
          </button>
          <button
            type="button"
            disabled={bulkBusy}
            onClick={() => void runBulk('delete')}
            className="press inline-flex min-h-9 items-center rounded-lg border border-rose-400/25 bg-rose-500/10 px-2.5 text-[10.5px] text-rose-200 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
          >
            Delete
          </button>
          <button type="button" onClick={onClearSelection} className="ml-auto inline-flex min-h-9 items-center px-2 text-[10.5px] text-slate-400 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]">
            Clear
          </button>
        </div>
      )}

      <div className="no-scrollbar min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3">
        {visible.length === 0 ? (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-white/10 p-6 text-center">
            <DomainIllustration kind="tickets" className="mb-2.5 h-14 w-14 drop-shadow-[0_10px_22px_rgba(0,0,0,0.45)]" />
            <p className="text-xs font-medium text-slate-300">No tickets in this view</p>
            <p className="mt-1 text-[11px] text-slate-500">Try another filter or clear the search.</p>
          </div>
        ) : (
          visible.map((ticket) => {
            const typing = typingByTicket[ticket.id];
            const active = selectedId === ticket.id;
            const waitMinutes =
              ticket.status === 'open' || ticket.status === 'in_progress' || ticket.status === 'waiting_user'
                ? minutesSince(ticket.lastMessageAt, now)
                : null;
            const sla = slaTone(waitMinutes);
            const selected = selectedIds.has(ticket.id);
            const accentBar =
              ticket.priority === 'urgent'
                ? 'bg-rose-500'
                : ticket.priority === 'high'
                  ? 'bg-amber-400'
                  : ticket.status === 'waiting_user'
                    ? 'bg-sky-400'
                    : active
                      ? 'bg-mint-400'
                      : ticket.unreadByStaff > 0
                        ? 'bg-mint-500/70'
                        : 'bg-white/10';
            const assignedLabel = ticket.assignedAgentName
              ? `${ticket.assignedAgentRole === 'owner' ? '👑 ' : '🛡️ '}${ticket.assignedAgentName}`
              : 'Unassigned';
            const ago = shortAgo(ticket.lastMessageAt, now);
            const timeLabel = ago === 'now' ? 'now' : `${ago} ago`;
            const timeTone =
              sla === 'bad'
                ? 'border-rose-400/30 bg-rose-500/10 text-rose-300'
                : sla === 'warn'
                  ? 'border-amber-400/25 bg-amber-400/10 text-amber-300'
                  : 'border-white/10 bg-white/[0.03] text-slate-400';
            return (
              <div
                key={ticket.id}
                className={`relative flex overflow-hidden rounded-2xl border transition ${
                  active
                    ? 'border-mint-400/30 bg-mint-400/[0.06]'
                    : 'border-white/[0.06] bg-[#0E1117] hover:border-white/[0.14]'
                }`}
              >
                <span className={`w-1 shrink-0 ${accentBar}`} aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => onToggleSelect(ticket.id)}
                  className="press grid min-h-[44px] w-9 shrink-0 place-items-center text-slate-500 hover:text-mint-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
                  aria-label={selected ? `Deselect ticket ${ticket.subject}` : `Select ticket ${ticket.subject}`}
                  aria-pressed={selected}
                >
                  {selected ? <CheckSquare className="h-4 w-4 text-mint-300" /> : <Square className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => onSelect(ticket.id)}
                  aria-label={`Open ticket #${ticket.ticketNumber}: ${ticket.subject}, ${ticket.username}`}
                  aria-current={active ? 'true' : undefined}
                  className="min-w-0 flex-1 py-2.5 pl-1 pr-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
                >
                  <div className="flex items-center gap-1.5">
                    <Avatar name={ticket.username} seed={ticket.avatarSeed} size={22} />
                    <span className="min-w-0 truncate text-[11.5px] font-semibold text-slate-100">{ticket.username}</span>
                    {ticket.userRole !== 'user' && (
                      <span className="shrink-0 rounded border border-white/10 bg-white/[0.04] px-1 text-[9px] text-slate-400">
                        {supportRoleLabel(ticket.userRole)}
                      </span>
                    )}
                    <span
                      className={`ml-auto inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[9.5px] font-semibold tabular-nums ${timeTone}`}
                      title="Last activity"
                    >
                      {timeLabel}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <p className="min-w-0 flex-1 truncate text-xs font-semibold text-white">{ticket.subject}</p>
                    {ticket.unreadByStaff > 0 && (
                      <span
                        className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-mint-400 shadow-[0_0_8px_rgba(78,242,192,0.8)]"
                        aria-label={`${ticket.unreadByStaff} unread`}
                      />
                    )}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <span className={`rounded-md border px-1.5 py-0.5 text-[9.5px] font-medium ${CATEGORY_TONE[ticket.category] ?? CATEGORY_TONE.general}`}>
                      {categoryLabel(ticket.category)}
                    </span>
                    <span
                      className={`inline-flex max-w-[9.5rem] items-center truncate rounded-md border px-1.5 py-0.5 text-[9.5px] ${
                        ticket.assignedAgentName
                          ? 'border-white/[0.08] bg-white/[0.04] text-slate-300'
                          : 'border-dashed border-amber-400/30 text-amber-300/90'
                      }`}
                    >
                      {assignedLabel}
                    </span>
                  </div>
                  <div className="mt-1.5 min-w-0">
                    {typing ? (
                      <span className="animate-pulse text-[10px] font-medium text-mint-300">
                        {typing.mode === 'internal_note' ? 'Staff typing a note…' : `${typing.name} is typing…`}
                      </span>
                    ) : (
                      <span className="block truncate text-[10.5px] text-slate-500">
                        {ticket.lastMessagePreview ?? 'No messages yet'}
                      </span>
                    )}
                  </div>
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
