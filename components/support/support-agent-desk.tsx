'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Check,
  Copy,
  Info,
  Trash2,
  Keyboard,
  LifeBuoy,
  Loader2,
  UserCheck,
  X,
} from '@/components/icons';
import { formatCents } from '@/lib/format';
import { statusMeta } from '@/lib/currencies';
import {
  categoryLabel,
  CATEGORY_TONE,
  formatDurationMinutes,
  PRIORITY_LABEL,
  PRIORITY_TONE,
  shortAgo,
  STATUS_LABEL,
  STATUS_TONE,
  supportRoleLabel,
  type MacroVars,
} from '@/lib/support-format';
import type {
  SupportAnalytics,
  SupportBootstrap,
  SupportMacro,
  SupportMessage,
  SupportPresence,
  SupportStreamEvent,
  SupportTicketDetail,
  SupportTicketSummary,
  TicketPriority,
  TicketStatus,
} from '@/lib/support-types';
import { AgentComposerDock, type ComposerMode } from './agent-composer-dock';
import { CustomerContextPanel } from './customer-context-panel';
import { LiveChatThread, type ThreadTyping } from './live-chat-thread';
import { MacroManagerModal } from './macro-manager-modal';
import { SupportAnalyticsBar } from './support-analytics-bar';
import { TicketQueueSidebar, type QueueCategory, type QueueSort, type QueueTab } from './ticket-queue-sidebar';
import { broadcastSupport, playSupportChime, useLiveSupportSync, usePresenceHeartbeat } from './use-live-support';

function toSummary(ticket: SupportTicketDetail): SupportTicketSummary {
  const { messages: _messages, presence: _presence, telemetry: _telemetry, customer: _customer, ...summary } = ticket;
  return summary;
}

export function SupportAgentDesk({ bootstrap }: { bootstrap: SupportBootstrap }) {
  const me = bootstrap.account;
  const staff = bootstrap.staff!;
  const siteName = bootstrap.config.siteName;

  const [tickets, setTickets] = useState<SupportTicketSummary[]>([]);
  const [ticketsLoaded, setTicketsLoaded] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<SupportTicketDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [presenceAll, setPresenceAll] = useState<SupportPresence[]>([]);
  const [macros, setMacros] = useState<SupportMacro[]>(staff.macros);
  const [agents] = useState(staff.agents);
  const [analytics, setAnalytics] = useState<SupportAnalytics | null>(null);

  const [tab, setTab] = useState<QueueTab>('open');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<QueueCategory>('all');
  const [sort, setSort] = useState<QueueSort>('recent');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [mobileChat, setMobileChat] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);
  const [contextCollapsed, setContextCollapsed] = useState(false);
  const [composerMode, setComposerMode] = useState<ComposerMode>('reply');
  const [focusSignal, setFocusSignal] = useState<{ mode: ComposerMode; seq: number } | null>(null);
  const [macrosOpen, setMacrosOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [copiedId, setCopiedId] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const selectedIdRef = useRef<string | null>(null);
  const soundRef = useRef(true);
  const meRef = useRef(me.id);
  const refreshTimer = useRef<number | null>(null);
  const didAutoSelect = useRef(false);
  const ticketsRef = useRef<SupportTicketSummary[]>([]);
  ticketsRef.current = tickets;
  selectedIdRef.current = selectedId;
  soundRef.current = soundEnabled;
  meRef.current = me.id;

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem('support_sound_enabled');
      if (stored === '0') {
        setSoundEnabled(false);
        soundRef.current = false;
      }
    } catch {
      /* storage blocked */
    }
  }, []);

  function toggleSound() {
    setSoundEnabled((value) => {
      const next = !value;
      soundRef.current = next;
      try {
        window.localStorage.setItem('support_sound_enabled', next ? '1' : '0');
      } catch {
        /* storage blocked */
      }
      if (next) playSupportChime('new_message');
      return next;
    });
  }

  const fetchTickets = useCallback(async () => {
    try {
      const response = await fetch('/api/support/tickets?status=all&limit=100', { cache: 'no-store' });
      if (!response.ok) return;
      const data = await response.json();
      setTickets((data.tickets ?? []) as SupportTicketSummary[]);
      setTicketsLoaded(true);
    } catch {
      setTicketsLoaded(true);
    }
  }, []);

  const fetchAnalytics = useCallback(async () => {
    try {
      const response = await fetch('/api/support/analytics', { cache: 'no-store' });
      if (!response.ok) return;
      const data = await response.json();
      setAnalytics(data.analytics as SupportAnalytics);
    } catch {
      /* keep previous */
    }
  }, []);

  const fetchDetail = useCallback(async (id: string, silent = false) => {
    if (!silent) setDetailLoading(true);
    try {
      const response = await fetch(`/api/support/tickets/${id}`, { cache: 'no-store' });
      if (!response.ok) return;
      const data = await response.json();
      const ticket = data.ticket as SupportTicketDetail;
      if (selectedIdRef.current !== id) return;
      setDetail(ticket);
      setTickets((prev) => prev.map((item) => (item.id === id ? { ...item, ...toSummary(ticket) } : item)));
      if (ticket.presence?.length) {
        setPresenceAll((prev) => {
          const others = prev.filter((p) => p.ticketId !== id);
          return [...others, ...(ticket.presence ?? [])];
        });
      }
    } catch {
      /* keep previous detail */
    } finally {
      if (!silent) setDetailLoading(false);
    }
  }, []);

  const selectTicket = useCallback(
    (id: string) => {
      setSelectedId(id);
      selectedIdRef.current = id;
      setMobileChat(true);
      setComposerMode('reply');
      setFocusSignal(null);
      setCopiedId(false);
      setDetail(null);
      void fetchDetail(id);
    },
    [fetchDetail],
  );

  useEffect(() => {
    void fetchTickets();
    void fetchAnalytics();
    const analyticsTimer = window.setInterval(() => void fetchAnalytics(), 30_000);
    const clockTimer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      window.clearInterval(analyticsTimer);
      window.clearInterval(clockTimer);
    };
  }, [fetchTickets, fetchAnalytics]);

  useEffect(() => {
    if (didAutoSelect.current || selectedId || !tickets.length) return;
    if (typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches) {
      didAutoSelect.current = true;
      selectTicket(tickets[0].id);
    }
  }, [tickets, selectedId, selectTicket]);

  // Deep link from the command palette: /dashboard/support?ticket=<id>.
  useEffect(() => {
    if (typeof window === 'undefined' || !tickets.length) return;
    const wanted = new URLSearchParams(window.location.search).get('ticket')?.trim();
    if (!wanted) return;
    const needle = wanted.replace(/^#/, '').toLowerCase();
    const match = tickets.find(
      (ticket) =>
        ticket.id === wanted ||
        ticket.ticketNumber.toLowerCase() === needle,
    );
    if (match && selectedIdRef.current !== match.id) {
      didAutoSelect.current = true;
      selectTicket(match.id);
    }
  }, [tickets, selectTicket]);

  const patchTicket = useCallback(
    async (payload: Record<string, unknown>, ticketId?: string) => {
      const id = ticketId ?? selectedIdRef.current;
      if (!id) return;
      try {
        const response = await fetch(`/api/support/tickets/${id}`, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) return;
        const ticket = data.ticket as SupportTicketDetail;
        if (selectedIdRef.current === id) {
          setDetail((prev) => {
            if (prev && prev.id === id) return ticket;
            return prev;
          });
        }
        setTickets((prev) => prev.map((item) => (item.id === id ? { ...item, ...toSummary(ticket) } : item)));
        broadcastSupport({ type: 'ticket_refresh', ticketId: id });
        void fetchAnalytics();
        void fetchTickets();
      } catch {
        /* ignore */
      }
    },
    [fetchAnalytics, fetchTickets],
  );

  const patchRef = useRef(patchTicket);
  patchRef.current = patchTicket;

  const deleteTicket = useCallback(
    async (ticketId?: string) => {
      const id = ticketId ?? selectedIdRef.current;
      if (!id) return;
      if (typeof window !== 'undefined' && !window.confirm('Delete this ticket and all its messages? This cannot be undone.')) return;
      try {
        const response = await fetch(`/api/support/tickets/${id}`, { method: 'DELETE' });
        if (!response.ok) return;
        setTickets((prev) => prev.filter((item) => item.id !== id));
        setSelectedIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        if (selectedIdRef.current === id) {
          selectedIdRef.current = null;
          setSelectedId(null);
          setDetail(null);
          setMobileChat(false);
        }
        broadcastSupport({ type: 'ticket_refresh', ticketId: id });
        void fetchAnalytics();
        void fetchTickets();
      } catch {
        /* ignore */
      }
    },
    [fetchAnalytics, fetchTickets],
  );

  const handleEvent = useCallback(
    (event: SupportStreamEvent) => {
      if (event.type === 'ticket_updated') {
        const incoming = event.ticket;
        setTickets((prev) => {
          const exists = prev.some((item) => item.id === incoming.id);
          if (!exists && soundRef.current) playSupportChime('new_ticket');
          return exists ? prev.map((item) => (item.id === incoming.id ? { ...item, ...incoming } : item)) : [incoming, ...prev];
        });
        if (selectedIdRef.current === incoming.id) {
          setDetail((prev) =>
            prev && prev.id === incoming.id
              ? { ...prev, ...incoming, messages: prev.messages, presence: prev.presence, telemetry: prev.telemetry, customer: prev.customer }
              : prev,
          );
        }
        return;
      }
      if (event.type === 'new_message') {
        const message = event.message;
        const isSelected = selectedIdRef.current === message.ticketId;
        if (isSelected) {
          setDetail((prev) => {
            if (!prev || prev.id !== message.ticketId) return prev;
            if (
              prev.messages.some(
                (item) => item.id === message.id || (message.clientNonce && item.clientNonce === message.clientNonce && !item.optimistic),
              )
            ) {
              return prev;
            }
            const base = message.clientNonce
              ? prev.messages.filter((item) => !(item.optimistic && item.clientNonce === message.clientNonce))
              : prev.messages;
            return { ...prev, messages: [...base, message] };
          });
          if (message.senderId !== meRef.current && message.messageType !== 'internal_note') {
            if (refreshTimer.current) window.clearTimeout(refreshTimer.current);
            refreshTimer.current = window.setTimeout(() => void fetchDetail(message.ticketId, true), 400);
          }
        }
        if (message.senderRole === 'user' && message.senderId !== meRef.current) {
          if (soundRef.current && (!isSelected || document.visibilityState === 'hidden')) {
            playSupportChime('new_message');
          }
          if (!isSelected) void fetchTickets();
        }
        return;
      }
      if (event.type === 'read_receipt') {
        if (selectedIdRef.current !== event.ticketId) return;
        const ids = new Set(event.messageIds);
        const stamp = new Date().toISOString();
        setDetail((prev) =>
          prev && prev.id === event.ticketId
            ? { ...prev, messages: prev.messages.map((item) => (ids.has(item.id) ? { ...item, readAt: item.readAt ?? stamp } : item)) }
            : prev,
        );
        return;
      }
      if (event.type === 'presence_updated') {
        setPresenceAll(event.presence);
      }
    },
    [fetchDetail, fetchTickets],
  );

  usePresenceHeartbeat(selectedId);

  const live = useLiveSupportSync({
    ticketId: null,
    pollMs: 2500,
    onEvent: handleEvent,
    onPoll: () => {
      void fetchTickets();
      if (selectedIdRef.current) void fetchDetail(selectedIdRef.current, true);
    },
    onBroadcast: (payload) => {
      void fetchTickets();
      if (selectedIdRef.current) void fetchDetail(selectedIdRef.current, true);
      if (payload?.type === 'message_sent' && payload.ticketId) void fetchDetail(payload.ticketId, true);
    },
  });

  // Unread document title badge.
  const totalUnread = useMemo(
    () => tickets.reduce((sum, ticket) => sum + (ticket.status === 'closed' ? 0 : ticket.unreadByStaff), 0),
    [tickets],
  );
  useEffect(() => {
    const previous = document.title;
    document.title = totalUnread > 0 ? `(${totalUnread}) Support Desk · ${siteName}` : `Support Desk · ${siteName}`;
    return () => {
      document.title = previous;
    };
  }, [totalUnread, siteName]);

  const counts = useMemo(() => {
    let open = 0;
    let my = 0;
    let unassigned = 0;
    let waiting = 0;
    let resolved = 0;
    let urgent = 0;
    let unread = 0;
    for (const ticket of tickets) {
      const final = ticket.status === 'resolved' || ticket.status === 'closed';
      if (final) {
        resolved += 1;
        continue;
      }
      open += 1;
      if (ticket.status === 'waiting_user') waiting += 1;
      if (ticket.assignedAgentId === me.id) my += 1;
      if (!ticket.assignedAgentId) unassigned += 1;
      if (ticket.priority === 'urgent') urgent += 1;
      unread += ticket.unreadByStaff;
    }
    return { open, my, myChats: my, unassigned, waiting, resolved, urgent, unread };
  }, [tickets, me.id]);

  const activeTicket: SupportTicketSummary | null =
    detail ?? tickets.find((ticket) => ticket.id === selectedId) ?? null;

  const selectedPresence = useMemo(() => {
    if (!selectedId) return [] as SupportPresence[];
    const fromStream = presenceAll.filter((item) => item.ticketId === selectedId);
    if (fromStream.length) return fromStream;
    return detail?.presence ?? [];
  }, [presenceAll, detail, selectedId]);

  const staffTyping = useMemo(
    () =>
      selectedPresence.filter(
        (item) => item.isTyping && item.userRole !== 'user' && item.userId !== me.id,
      ),
    [selectedPresence, me.id],
  );
  const userTyping = useMemo(
    () => selectedPresence.filter((item) => item.isTyping && item.userRole === 'user'),
    [selectedPresence],
  );

  const typingByTicket = useMemo(() => {
    const out: Record<string, { name: string; mode: 'reply' | 'internal_note' }> = {};
    for (const item of presenceAll) {
      if (!item.isTyping || item.userId === me.id) continue;
      out[item.ticketId] = { name: item.userName, mode: item.userRole === 'user' ? 'reply' : item.typingMode };
    }
    return out;
  }, [presenceAll, me.id]);

  const threadTyping: ThreadTyping[] = [
    ...userTyping.map((item) => ({ id: item.userId, name: item.userName, role: 'user', mode: 'reply' as const })),
    ...staffTyping.map((item) => ({ id: item.userId, name: item.userName, role: item.userRole, mode: item.typingMode })),
  ];
  const collision = staffTyping
    .filter((item) => item.typingMode === 'reply')
    .map((item) => ({ name: item.userName, role: item.userRole }));
  const otherNoteTyping = staffTyping
    .filter((item) => item.typingMode === 'internal_note')
    .map((item) => ({ name: item.userName, role: item.userRole, mode: item.typingMode }));

  const customer = detail?.telemetry?.customer ?? detail?.customer ?? null;
  const linkedWithdrawal = useMemo(() => {
    if (!detail?.linkedWithdrawalId || !detail.telemetry) return null;
    return (
      detail.telemetry.withdrawals.find((item) => item.id === detail.linkedWithdrawalId) ??
      detail.telemetry.withdrawals.find((item) => item.id.startsWith(detail.linkedWithdrawalId!)) ??
      null
    );
  }, [detail]);

  const macroVars: MacroVars = {
    'user.name': customer?.username ?? activeTicket?.username ?? 'there',
    'user.balance': customer ? formatCents(customer.balanceCents) : '',
    'ticket.number': activeTicket ? `#${activeTicket.ticketNumber}` : '',
    'agent.name': me.username,
    'agent.role': me.roleLabel,
    'withdrawal.amount': linkedWithdrawal ? formatCents(linkedWithdrawal.amountCents) : '',
    'withdrawal.network': linkedWithdrawal ? `${linkedWithdrawal.ticker} (${linkedWithdrawal.network})` : '',
    'withdrawal.status': linkedWithdrawal ? statusMeta(linkedWithdrawal.status).label : '',
    'site.name': siteName,
  };

  const sendMessage = useCallback(
    async (body: string, messageType: 'text' | 'internal_note', setStatus?: TicketStatus | null) => {
      const ticketId = selectedIdRef.current;
      if (!ticketId) return false;
      const nonce = crypto.randomUUID();
      const optimistic: SupportMessage = {
        id: `tmp-${nonce}`,
        ticketId,
        senderId: meRef.current,
        senderName: me.username,
        senderRole: me.role,
        messageType,
        body,
        attachments: [],
        clientNonce: nonce,
        readAt: null,
        createdAt: new Date().toISOString(),
        optimistic: 'sending',
      };
      setDetail((prev) =>
        prev && prev.id === ticketId ? { ...prev, messages: [...prev.messages, optimistic] } : prev,
      );
      try {
        const response = await fetch(`/api/support/tickets/${ticketId}/messages`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ body, messageType, clientNonce: nonce, setStatus: setStatus ?? undefined }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data?.error ?? 'Message failed');
        const message = data.message as SupportMessage;
        const summary = data.ticket as SupportTicketSummary;
        setDetail((prev) =>
          prev && prev.id === ticketId
            ? {
                ...prev,
                ...summary,
                messages: prev.messages.map((item) => (item.clientNonce === nonce ? message : item)),
              }
            : prev,
        );
        setTickets((prev) => prev.map((item) => (item.id === ticketId ? { ...item, ...summary } : item)));
        broadcastSupport({ type: 'message_sent', ticketId, nonce });
        void fetchTickets();
        void fetchAnalytics();
        return true;
      } catch {
        setDetail((prev) =>
          prev && prev.id === ticketId
            ? {
                ...prev,
                messages: prev.messages.map((item) =>
                  item.clientNonce === nonce ? { ...item, optimistic: 'failed' as const } : item,
                ),
              }
            : prev,
        );
        return false;
      }
    },
    [me.role, me.username, fetchTickets, fetchAnalytics],
  );

  const bulkAction = useCallback(
    async (action: 'resolve' | 'assign' | 'priority' | 'delete') => {
      const ids = [...selectedIds];
      if (!ids.length) return;
      if (
        action === 'delete' &&
        typeof window !== 'undefined' &&
        !window.confirm(`Delete ${ids.length} ticket${ids.length === 1 ? '' : 's'} and all messages? This cannot be undone.`)
      ) {
        return;
      }
      const payload =
        action === 'resolve'
          ? { ids, action: 'resolve' as const }
          : action === 'assign'
            ? { ids, action: 'assign' as const, agentId: me.id }
            : action === 'delete'
              ? { ids, action: 'delete' as const }
              : { ids, action: 'priority' as const, priority: 'high' as const };
      await fetch('/api/support/tickets/bulk', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      }).catch(() => undefined);
      if (action === 'delete' && selectedIdRef.current && ids.includes(selectedIdRef.current)) {
        selectedIdRef.current = null;
        setSelectedId(null);
        setDetail(null);
        setMobileChat(false);
      }
      setSelectedIds(new Set());
      void fetchTickets();
      void fetchAnalytics();
      if (selectedIdRef.current) void fetchDetail(selectedIdRef.current, true);
    },
    [selectedIds, me.id, fetchTickets, fetchAnalytics, fetchDetail],
  );

  // Keyboard shortcuts for power users.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing =
        Boolean(target) &&
        (target!.tagName === 'INPUT' || target!.tagName === 'TEXTAREA' || target!.isContentEditable);
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        document.getElementById('support-queue-search')?.focus();
        return;
      }
      if (event.altKey && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
        event.preventDefault();
        const list = ticketsRef.current;
        if (!list.length) return;
        const current = list.findIndex((ticket) => ticket.id === selectedIdRef.current);
        const nextIndex =
          event.key === 'ArrowDown'
            ? Math.min(list.length - 1, current + 1)
            : Math.max(0, current < 0 ? 0 : current - 1);
        const next = list[nextIndex] ?? list[0];
        if (next) selectTicket(next.id);
        return;
      }
      if (event.altKey && event.key.toLowerCase() === 'r') {
        event.preventDefault();
        setComposerMode('reply');
        setFocusSignal({ mode: 'reply', seq: Date.now() });
        return;
      }
      if (event.altKey && event.key.toLowerCase() === 'n') {
        event.preventDefault();
        setComposerMode('internal_note');
        setFocusSignal({ mode: 'internal_note', seq: Date.now() });
        return;
      }
      if (event.altKey && event.key.toLowerCase() === 'e') {
        event.preventDefault();
        if (selectedIdRef.current) void patchRef.current({ action: 'status', status: 'resolved' });
        return;
      }
      if (event.key === '/' && !typing) {
        event.preventDefault();
        document.getElementById('support-queue-search')?.focus();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectTicket]);

  function copyTicketNumber() {
    if (!activeTicket) return;
    void navigator.clipboard?.writeText(`#${activeTicket.ticketNumber}`).then(
      () => {
        setCopiedId(true);
        window.setTimeout(() => setCopiedId(false), 1500);
      },
      () => undefined,
    );
  }

  function toggleContext() {
    if (typeof window !== 'undefined' && window.matchMedia('(min-width: 1440px)').matches) {
      setContextCollapsed((value) => !value);
    } else {
      setContextOpen(true);
    }
  }

  const viewers = staffTyping.length
    ? selectedPresence.filter((item) => item.userRole !== 'user')
    : selectedPresence.filter((item) => item.userRole !== 'user');
  const userOnline = selectedPresence.some((item) => item.userRole === 'user');

  const contextPanel = detail ? (
    <CustomerContextPanel
      key={detail.id}
      ticket={activeTicket ?? toSummary(detail)}
      customer={detail.telemetry?.customer ?? null}
      withdrawals={detail.telemetry?.withdrawals ?? []}
      offers={detail.telemetry?.offers ?? []}
      previousTickets={detail.telemetry?.previousTickets ?? []}
      onOpenTicket={(id) => {
        setContextOpen(false);
        setMobileChat(true);
        selectTicket(id);
      }}
      onSaveTags={(tags) => patchTicket({ action: 'tags', tags })}
    />
  ) : (
    <div className="p-6 text-center text-[11px] text-slate-500">Select a ticket to load customer telemetry.</div>
  );

  return (
    <div className="-mx-4 -mb-24 -mt-4 flex h-[calc(100dvh-7.25rem)] flex-col overflow-hidden bg-[#07080C] sm:-mx-6 sm:-mt-6 sm:h-[calc(100dvh-7.75rem)] lg:-mx-8 lg:-mb-12 lg:h-[calc(100vh-4rem)]">
      <SupportAnalyticsBar
        counts={counts}
        analytics={analytics}
        connected={live.connected}
        transport={live.transport}
        soundEnabled={soundEnabled}
        onToggleSound={toggleSound}
        onOpenMacros={() => setMacrosOpen(true)}
        onOpenAnalytics={() => setAnalyticsOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />
      <div className="flex min-h-0 flex-1">
        <div
          className={`${mobileChat ? 'hidden md:flex' : 'flex'} min-h-0 w-full shrink-0 flex-col border-r border-white/[0.07] md:w-[280px] min-[1024px]:w-[300px]`}
        >
          <TicketQueueSidebar
            tickets={tickets}
            staffId={me.id}
            selectedId={selectedId}
            tab={tab}
            onTab={(next) => {
              setTab(next);
              if (next !== 'open') setMobileChat(false);
            }}
            search={search}
            onSearch={setSearch}
            category={category}
            onCategory={setCategory}
            sort={sort}
            onSort={setSort}
            selectedIds={selectedIds}
            onToggleSelect={(id) =>
              setSelectedIds((prev) => {
                const next = new Set(prev);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
              })
            }
            onClearSelection={() => setSelectedIds(new Set())}
            onSelect={selectTicket}
            onBulk={bulkAction}
            typingByTicket={typingByTicket}
            counts={{ open: counts.open, my: counts.my, unassigned: counts.unassigned, waiting: counts.waiting, resolved: counts.resolved }}
            now={now}
          />
          {!ticketsLoaded && (
            <div className="flex items-center justify-center gap-2 py-4 text-[11px] text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading queue…
            </div>
          )}
        </div>

        <div className={`${mobileChat ? 'flex' : 'hidden md:flex'} min-h-0 min-w-0 flex-1 flex-col bg-[#07080C]`}>
          {activeTicket ? (
            <>
              <header className="flex h-14 shrink-0 items-center gap-2 border-b border-white/[0.07] bg-[#0B0D13] px-3 md:hidden">
                <button
                  type="button"
                  onClick={() => setMobileChat(false)}
                  className="press grid min-h-[44px] min-w-[44px] shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.03] text-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
                  aria-label="Back to queue"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <p className="min-w-0 flex-1 truncate text-[13px] font-semibold text-white">{activeTicket.subject}</p>
                    <span className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[9.5px] font-semibold ${STATUS_TONE[activeTicket.status] ?? STATUS_TONE.open}`}>
                      {STATUS_LABEL[activeTicket.status] ?? activeTicket.status}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate font-mono text-[10px] text-slate-500">
                    #{activeTicket.ticketNumber} · {activeTicket.username}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void patchTicket({ action: 'status', status: 'resolved' })}
                  disabled={activeTicket.status === 'resolved' || activeTicket.status === 'closed'}
                  className="press grid min-h-[44px] min-w-[44px] shrink-0 place-items-center rounded-xl border border-mint-500/25 bg-mint-500/[0.12] text-mint-200 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
                  aria-label="Resolve ticket"
                  title="Resolve ticket"
                >
                  <Check className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={toggleContext}
                  className="press grid min-h-[44px] min-w-[44px] shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.03] text-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
                  aria-label="User info"
                  title="User info"
                >
                  <Info className="h-4 w-4" />
                </button>
              </header>

              <div className="hidden shrink-0 border-b border-white/[0.07] bg-[#0E1117] px-4 py-2.5 md:block">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <button
                      type="button"
                      onClick={copyTicketNumber}
                      className="press inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2 font-mono text-[11px] tabular-nums text-mint-300 hover:border-mint-400/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
                      title="Copy ticket number"
                      aria-label={`Copy ticket number ${activeTicket.ticketNumber}`}
                    >
                      #{activeTicket.ticketNumber}
                      {copiedId ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3 text-slate-500" />}
                    </button>
                    <h2 className="min-w-0 flex-1 truncate text-base font-bold text-white">{activeTicket.subject}</h2>
                    <span className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${STATUS_TONE[activeTicket.status] ?? STATUS_TONE.open}`}>
                      {STATUS_LABEL[activeTicket.status] ?? activeTicket.status}
                    </span>
                  </div>

                  <div className="flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1.5">
                    {(!activeTicket.assignedAgentId || activeTicket.assignedAgentId !== me.id) &&
                      activeTicket.status !== 'resolved' &&
                      activeTicket.status !== 'closed' && (
                        <button
                          type="button"
                          onClick={() => void patchTicket({ action: activeTicket.assignedAgentId ? 'join' : 'claim' })}
                          className="btn-primary h-10 min-h-10 rounded-xl px-3 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          {activeTicket.assignedAgentId ? 'Join' : 'Take'}
                        </button>
                      )}
                    <select
                      aria-label="Assignee"
                      value={activeTicket.assignedAgentId ?? ''}
                      onChange={(event) => void patchTicket({ action: 'transfer', agentId: event.target.value || null })}
                      className="h-10 max-w-[150px] rounded-xl border border-white/[0.08] bg-[#141821] px-2.5 text-[11px] text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
                    >
                      <option value="">Unassigned</option>
                      {agents.map((agent) => (
                        <option key={agent.id} value={agent.id}>
                          {agent.role === 'owner' ? '👑' : '🛡️'} {agent.username} ({supportRoleLabel(agent.role)})
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Priority"
                      value={activeTicket.priority}
                      onChange={(event) => void patchTicket({ action: 'priority', priority: event.target.value as TicketPriority })}
                      className={`h-10 rounded-xl border bg-[#141821] px-2.5 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b] ${PRIORITY_TONE[activeTicket.priority] ?? PRIORITY_TONE.normal}`}
                    >
                      {(Object.keys(PRIORITY_LABEL) as TicketPriority[]).map((priority) => (
                        <option key={priority} value={priority}>
                          {PRIORITY_LABEL[priority]}
                        </option>
                      ))}
                    </select>
                    <div className="flex h-10 overflow-hidden rounded-xl border border-white/[0.08]">
                      <button
                        type="button"
                        onClick={() => void patchTicket({ action: 'status', status: 'resolved' })}
                        disabled={activeTicket.status === 'resolved' || activeTicket.status === 'closed'}
                        className="press inline-flex items-center gap-1 bg-emerald-500/[0.14] px-3 text-[11px] font-semibold text-emerald-200 transition hover:bg-emerald-500/[0.22] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
                      >
                        <Check className="h-3.5 w-3.5" /> Resolve
                      </button>
                      <select
                        aria-label="Ticket status"
                        value={activeTicket.status}
                        onChange={(event) => void patchTicket({ action: 'status', status: event.target.value as TicketStatus })}
                        className="h-10 border-l border-white/[0.08] bg-[#141821] px-2 text-[11px] text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
                      >
                        {(Object.keys(STATUS_LABEL) as TicketStatus[]).map((status) => (
                          <option key={status} value={status}>
                            {STATUS_LABEL[status]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => void deleteTicket()}
                      title="Delete ticket"
                      aria-label="Delete ticket"
                      className="press grid h-10 min-w-10 place-items-center rounded-xl border border-rose-400/20 bg-rose-500/[0.08] text-rose-300 transition hover:border-rose-400/40 hover:bg-rose-500/[0.16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={toggleContext}
                      aria-expanded={!contextCollapsed || contextOpen}
                      className="press inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 text-[11px] font-medium text-slate-200 hover:border-mint-400/30 hover:text-mint-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
                    >
                      <Info className="h-3.5 w-3.5" /> User Context
                    </button>
                  </div>
                </div>

                <div className="mt-1.5 flex items-center gap-3 overflow-hidden whitespace-nowrap text-xs text-slate-400">
                  <span className="inline-flex shrink-0 items-center gap-1.5">
                    <span className={`h-1.5 w-1.5 rounded-full ${userOnline ? 'bg-mint-400' : 'bg-slate-600'}`} />
                    {activeTicket.username}
                    {userOnline ? ' · Online' : ''}
                  </span>
                  <span className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${CATEGORY_TONE[activeTicket.category] ?? CATEGORY_TONE.general}`}>
                    {categoryLabel(activeTicket.category)}
                  </span>
                  <span className="inline-flex min-w-0 shrink items-center gap-1 truncate">
                    <span className="text-slate-500">Viewing:</span>
                    {viewers.length > 0 ? (
                      viewers.map((viewer, index) => (
                        <span key={viewer.userId} className="shrink-0 text-slate-300">
                          {viewer.userRole === 'owner' ? '👑' : '🛡️'} {viewer.userName}
                          {index < viewers.length - 1 ? ',' : ''}
                        </span>
                      ))
                    ) : (
                      <span className="text-slate-600">—</span>
                    )}
                  </span>
                  {activeTicket.assignedAgentName ? (
                    <span className="inline-flex shrink-0 items-center gap-1 text-slate-300">
                      <span className="text-slate-500">Assigned:</span>
                      {activeTicket.assignedAgentRole === 'owner' ? '👑' : '🛡️'} {activeTicket.assignedAgentName}
                    </span>
                  ) : (
                    <span className="shrink-0 rounded border border-dashed border-amber-400/30 px-1.5 py-0.5 text-[10px] text-amber-300/90">
                      Unassigned
                    </span>
                  )}
                </div>
              </div>

              {detailLoading && !detail ? (
                <div className="flex flex-1 items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading conversation…
                </div>
              ) : detail ? (
                <LiveChatThread
                  key={detail.id}
                  messages={detail.messages}
                  viewerRole="staff"
                  currentUserId={me.id}
                  presence={selectedPresence}
                  typing={threadTyping}
                />
              ) : (
                <div className="flex flex-1 items-center justify-center text-xs text-slate-500">Could not load this ticket.</div>
              )}

              <AgentComposerDock
                key={activeTicket.id}
                ticketId={activeTicket.id}
                macros={macros}
                mode={composerMode}
                onModeChange={setComposerMode}
                vars={macroVars}
                collision={collision}
                otherTyping={otherNoteTyping}
                onSend={sendMessage}
                focusSignal={focusSignal}
              />
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
              <span className="grid h-14 w-14 place-items-center rounded-2xl border border-white/[0.08] bg-[#0E1117] text-mint-300">
                <LifeBuoy className="h-6 w-6" />
              </span>
              <div>
                <p className="text-sm font-semibold text-white">Select a conversation</p>
                <p className="mx-auto mt-1 max-w-xs text-[11px] leading-relaxed text-slate-500">
                  Pick a ticket from the queue to read the thread, take the chat, and inspect customer telemetry.
                </p>
              </div>
              {!ticketsLoaded && <Loader2 className="h-4 w-4 animate-spin text-slate-500" />}
            </div>
          )}
        </div>

        <aside
          className={`${
            contextCollapsed ? 'hidden' : 'hidden min-[1440px]:flex'
          } min-h-0 w-[300px] shrink-0 flex-col border-l border-white/[0.07]`}
        >
          {contextPanel}
        </aside>
      </div>

      {/* Tablet / mobile telemetry slide-over */}
      {contextOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm min-[1440px]:hidden" role="dialog" aria-modal="true">
          <button
            type="button"
            className="absolute inset-0 cursor-default"
            onClick={() => setContextOpen(false)}
            aria-label="Close customer context"
          />
          <div className="relative z-10 flex h-full w-[min(370px,94vw)] flex-col border-l border-white/10 bg-[#0B0E14] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.07] px-3.5 py-3">
              <p className="text-xs font-semibold text-white">Customer telemetry & details</p>
              <button
                type="button"
                onClick={() => setContextOpen(false)}
                className="press grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-slate-400 hover:text-white"
                aria-label="Close customer context"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">{contextPanel}</div>
          </div>
        </div>
      )}

      {macrosOpen && (
        <MacroManagerModal
          macros={macros}
          onClose={() => setMacrosOpen(false)}
          onSaved={(next) => setMacros(next)}
        />
      )}

      {analyticsOpen && (
        <Modal title="Live desk analytics" onClose={() => setAnalyticsOpen(false)} icon={<BarChart3 className="h-4 w-4 text-mint-300" />}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {[
              ['Open tickets', String(counts.open)],
              ['Unassigned', String(counts.unassigned)],
              ['Urgent', String(counts.urgent)],
              ['Median first response', formatDurationMinutes(analytics?.medianFirstResponseMinutes ?? null)],
              ['Median resolution', formatDurationMinutes(analytics?.medianResolutionMinutes ?? null)],
              ['24h volume', String(analytics?.volume24h ?? 0)],
              ['Average CSAT', analytics?.avgCsat != null ? `${analytics.avgCsat.toFixed(2)} / 5` : '—'],
              ['CSAT responses', String(analytics?.csatCount ?? 0)],
              ['Resolved today', String(analytics?.resolvedToday ?? 0)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-white/[0.07] bg-[#141821] p-3">
                <p className="text-[10px] uppercase tracking-[0.1em] text-slate-500">{label}</p>
                <p className="num mt-1 text-lg font-semibold tabular-nums text-white">{value}</p>
              </div>
            ))}
          </div>
          {analytics?.byCategory?.length ? (
            <div className="mt-3 space-y-1.5">
              <p className="label">Open by category</p>
              {analytics.byCategory.map((row) => (
                <div key={row.category} className="flex items-center justify-between rounded-lg border border-white/[0.05] bg-[#141821] px-2.5 py-2 text-[11px]">
                  <span className="text-slate-300">{categoryLabel(row.category)}</span>
                  <span className="tabular-nums text-white">{row.count}</span>
                </div>
              ))}
            </div>
          ) : null}
        </Modal>
      )}

      {shortcutsOpen && (
        <Modal title="Keyboard shortcuts" onClose={() => setShortcutsOpen(false)} icon={<Keyboard className="h-4 w-4 text-mint-300" />}>
          <div className="space-y-2 text-[11.5px]">
            {[
              ['Ctrl / Cmd + K or /', 'Focus ticket search'],
              ['Alt + ↑ / ↓', 'Step through tickets in the queue'],
              ['Alt + R', 'Focus Public Reply composer'],
              ['Alt + N', 'Switch to Internal Note composer'],
              ['Alt + E', 'Mark current ticket Resolved'],
              ['Enter', 'Send message (Shift+Enter for a new line)'],
              ['/', 'Open macro autocomplete in the composer'],
              ['Esc', 'Close macro popover'],
            ].map(([keys, action]) => (
              <div key={keys} className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.05] bg-[#141821] px-2.5 py-2">
                <span className="font-mono text-[10.5px] text-mint-200">{keys}</span>
                <span className="text-slate-300">{action}</span>
              </div>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}

function Modal({
  title,
  icon,
  onClose,
  children,
}: {
  title: string;
  icon?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" className="absolute inset-0 cursor-default" onClick={onClose} aria-label="Close dialog" />
      <div className="relative max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/[0.08] bg-[#0E1117] p-5 shadow-2xl">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-white">
            {icon}
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="press grid h-10 w-10 place-items-center rounded-xl border border-white/10 text-slate-400 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
