'use client';

import { useState } from 'react';
import { CheckSquare, Search, Square, X } from '@/components/icons';
import { Avatar } from './customer-context-panel';
import {
  categoryLabel,
  CATEGORY_TONE,
  PRIORITY_BAR,
  shortAgo,
  slaTone,
  minutesSince,
  supportRoleLabel,
} from '@/lib/support-format';
import type { SupportTicketSummary } from '@/lib/support-types';

export type QueueTab = 'open' | 'my' | 'unassigned' | 'resolved';
export type QueueCategory = 'all' | 'payout' | 'offer' | 'account';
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
  onBulk: (action: 'resolve' | 'assign' | 'priority') => void;
  typingByTicket: Record<string, { name: string; mode: 'reply' | 'internal_note' }>;
  counts: { open: number; my: number; unassigned: number; resolved: number };
  now: number;
}) {
  const [bulkBusy, setBulkBusy] = useState(false);

  const tabs: Array<{ id: QueueTab; label: string; count: number }> = [
    { id: 'open', label: 'All Open', count: counts.open },
    { id: 'my', label: 'My Chats', count: counts.my },
    { id: 'unassigned', label: 'Unassigned', count: counts.unassigned },
    { id: 'resolved', label: 'Resolved', count: counts.resolved },
  ];
  const categories: Array<{ id: QueueCategory; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'payout', label: 'Payout' },
    { id: 'offer', label: 'Offer' },
    { id: 'account', label: 'Security' },
  ];

  const term = search.trim().toLowerCase();
  const visible = tickets
    .filter((ticket) => {
      if (tab === 'resolved') {
        if (ticket.status !== 'resolved' && ticket.status !== 'closed') return false;
      } else if (ticket.status === 'resolved' || ticket.status === 'closed') {
        return false;
      }
      if (tab === 'my' && ticket.assignedAgentId !== staffId) return false;
      if (tab === 'unassigned' && ticket.assignedAgentId) return false;
      if (category === 'payout' && ticket.category !== 'payout') return false;
      if (category === 'offer' && ticket.category !== 'offer' && ticket.category !== 'offer_dispute') return false;
      if (category === 'account' && ticket.category !== 'account' && ticket.category !== 'account_security') return false;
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

  async function runBulk(action: 'resolve' | 'assign' | 'priority') {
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
      <div className="space-y-2 border-b border-white/[0.07] p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            id="support-queue-search"
            className="input min-h-[44px] w-full py-2 pl-8 pr-8 text-xs"
            placeholder="Search user, #ID, subject, TX hash..."
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            aria-label="Search tickets"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearch('')}
              className="press absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-slate-400 hover:text-white"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <div className="flex gap-1 overflow-x-auto pb-0.5">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onTab(item.id)}
              className={`press inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl border px-2.5 text-[11px] font-medium transition ${
                tab === item.id
                  ? 'border-mint-400/30 bg-mint-400/10 text-mint-200'
                  : 'border-white/[0.06] bg-white/[0.02] text-slate-400 hover:text-white'
              }`}
            >
              {item.label}
              <span className="rounded-md bg-white/[0.07] px-1 text-[10px] tabular-nums">{item.count}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onCategory(item.id)}
              className={`press inline-flex min-h-8 items-center rounded-lg border px-2 text-[10.5px] transition ${
                category === item.id
                  ? 'border-white/20 bg-white/[0.08] text-white'
                  : 'border-white/[0.06] bg-transparent text-slate-400 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
          <select
            aria-label="Sort tickets"
            value={sort}
            onChange={(event) => onSort(event.target.value as QueueSort)}
            className="ml-auto h-8 rounded-lg border border-white/[0.08] bg-[#141821] px-1.5 text-[10.5px] text-slate-300"
          >
            <option value="recent">Newest activity</option>
            <option value="oldest">Oldest waiting</option>
            <option value="priority">Highest priority</option>
          </select>
        </div>
      </div>

      {selectedCount > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-mint-400/20 bg-mint-400/[0.07] px-3 py-2">
          <span className="text-[11px] font-semibold text-mint-200">{selectedCount} selected</span>
          <button
            type="button"
            disabled={bulkBusy}
            onClick={() => void runBulk('resolve')}
            className="press inline-flex min-h-8 items-center rounded-lg border border-mint-400/30 bg-mint-400/10 px-2 text-[10.5px] font-semibold text-mint-200 disabled:opacity-50"
          >
            Resolve selected
          </button>
          <button
            type="button"
            disabled={bulkBusy}
            onClick={() => void runBulk('assign')}
            className="press inline-flex min-h-8 items-center rounded-lg border border-white/10 bg-white/[0.04] px-2 text-[10.5px] text-slate-200 disabled:opacity-50"
          >
            Assign to me
          </button>
          <button
            type="button"
            disabled={bulkBusy}
            onClick={() => void runBulk('priority')}
            className="press inline-flex min-h-8 items-center rounded-lg border border-amber-400/25 bg-amber-400/10 px-2 text-[10.5px] text-amber-200 disabled:opacity-50"
          >
            Mark high
          </button>
          <button type="button" onClick={onClearSelection} className="ml-auto text-[10.5px] text-slate-400 hover:text-white">
            Clear
          </button>
        </div>
      )}

      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2">
        {visible.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/10 p-6 text-center">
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
            const priorityBar =
              ticket.priority === 'urgent'
                ? 'bg-rose-500'
                : ticket.priority === 'high'
                  ? 'bg-amber-400'
                  : active
                    ? 'bg-mint-500'
                    : PRIORITY_BAR[ticket.priority] ?? 'bg-transparent';
            const assignedLabel = ticket.assignedAgentName
              ? `${ticket.assignedAgentRole === 'owner' ? '👑 ' : '🛡️ '}${ticket.assignedAgentName}`
              : 'Unassigned';
            return (
              <div
                key={ticket.id}
                className={`relative flex overflow-hidden rounded-2xl border transition ${
                  active
                    ? 'border-mint-400/30 bg-mint-400/[0.06]'
                    : 'border-white/[0.06] bg-[#0E1117] hover:border-white/[0.14]'
                }`}
              >
                <span className={`w-1 shrink-0 ${priorityBar}`} aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => onToggleSelect(ticket.id)}
                  className="press grid w-9 shrink-0 place-items-center text-slate-500 hover:text-mint-300"
                  aria-label={selected ? 'Deselect ticket' : 'Select ticket'}
                  aria-pressed={selected}
                >
                  {selected ? <CheckSquare className="h-4 w-4 text-mint-300" /> : <Square className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => onSelect(ticket.id)}
                  className="min-w-0 flex-1 py-2.5 pr-2.5 text-left"
                >
                  <div className="flex items-center gap-1.5">
                    <Avatar name={ticket.username} seed={ticket.avatarSeed} size={22} />
                    <span className="truncate text-[11.5px] font-semibold text-slate-100">{ticket.username}</span>
                    {ticket.userRole !== 'user' && (
                      <span className="rounded border border-white/10 bg-white/[0.04] px-1 text-[9px] text-slate-400">
                        {supportRoleLabel(ticket.userRole)}
                      </span>
                    )}
                    <span className="ml-auto shrink-0 tabular-nums text-[10px] text-slate-500">
                      {shortAgo(ticket.lastMessageAt, now)}
                    </span>
                    {waitMinutes != null && (
                      <span
                        className={`shrink-0 rounded-md border px-1 py-0.5 text-[9.5px] font-semibold tabular-nums ${
                          sla === 'bad'
                            ? 'border-rose-400/30 bg-rose-500/10 text-rose-300'
                            : sla === 'warn'
                              ? 'border-amber-400/25 bg-amber-400/10 text-amber-300'
                              : 'border-white/10 bg-white/[0.03] text-slate-400'
                        }`}
                        title="Waiting time since last message"
                      >
                        {waitMinutes}m
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <p className="min-w-0 flex-1 truncate text-xs font-semibold text-white">{ticket.subject}</p>
                    {ticket.unreadByStaff > 0 && (
                      <span className="grid h-4 min-w-4 shrink-0 animate-pulse place-items-center rounded-full bg-mint-400 px-1 text-[9.5px] font-bold text-[#04110d]">
                        {ticket.unreadByStaff}
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <span className={`rounded-md border px-1.5 py-0.5 text-[9.5px] font-medium ${CATEGORY_TONE[ticket.category] ?? CATEGORY_TONE.general}`}>
                      {categoryLabel(ticket.category)}
                    </span>
                    {typing ? (
                      <span className="animate-pulse text-[10px] font-medium text-mint-300">
                        {typing.mode === 'internal_note' ? 'Staff typing a note…' : `${typing.name} is typing…`}
                      </span>
                    ) : (
                      <span className="min-w-0 flex-1 truncate text-[10.5px] text-slate-500">
                        {ticket.lastMessagePreview ?? 'No messages yet'}
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5">
                    <span
                      className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[9.5px] ${
                        ticket.assignedAgentName
                          ? 'border-white/[0.08] bg-white/[0.04] text-slate-300'
                          : 'border-dashed border-amber-400/30 text-amber-300/90'
                      }`}
                    >
                      {assignedLabel}
                    </span>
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
