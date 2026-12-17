'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  Headphones,
  LifeBuoy,
  Loader2,
  MessageSquarePlus,
  Paperclip,
  Search,
  Send,
  Star,
  X,
} from '@/components/icons';
import { formatCents, formatDateTime } from '@/lib/format';
import { categoryLabel, CATEGORY_TONE, STATUS_LABEL, STATUS_TONE, supportRoleLabel } from '@/lib/support-format';
import type {
  CustomerOffer,
  CustomerWithdrawal,
  SupportBootstrap,
  SupportMessage,
  SupportPresence,
  SupportStreamEvent,
  SupportTicketDetail,
  SupportTicketSummary,
} from '@/lib/support-types';
import { Avatar } from './customer-context-panel';
import { LiveChatThread, type ThreadTyping } from './live-chat-thread';
import { broadcastSupport, playSupportChime, useLiveSupportSync, useTypingHeartbeat } from './use-live-support';

function toSummary(ticket: SupportTicketDetail): SupportTicketSummary {
  const { messages: _messages, presence: _presence, telemetry: _telemetry, customer: _customer, ...summary } = ticket;
  return summary;
}

const CATEGORY_OPTIONS = [
  { id: 'payout', label: 'Payout / Withdrawal' },
  { id: 'offer_dispute', label: 'Offer / Task Dispute' },
  { id: 'account_security', label: 'Account & Security' },
  { id: 'bug_report', label: 'Bug / Other' },
];

export function UserSupportPortal({ bootstrap }: { bootstrap: SupportBootstrap }) {
  const me = bootstrap.account;
  const config = bootstrap.config;
  const siteName = config.siteName;
  const initial = bootstrap.user!;

  const [tickets, setTickets] = useState<SupportTicketSummary[]>(initial.tickets);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<SupportTicketDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [presenceAll, setPresenceAll] = useState<SupportPresence[]>([]);

  const [withdrawals, setWithdrawals] = useState<CustomerWithdrawal[]>(initial.withdrawals);
  const [offers] = useState<CustomerOffer[]>(initial.offers);

  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    category: 'payout',
    subject: '',
    message: '',
    linkedWithdrawalId: '',
    linkedOfferId: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [faqQuery, setFaqQuery] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [composerText, setComposerText] = useState('');
  const [sending, setSending] = useState(false);

  const [csatScore, setCsatScore] = useState<number | null>(null);
  const [csatComment, setCsatComment] = useState('');
  const [csatBusy, setCsatBusy] = useState(false);

  const selectedIdRef = useRef<string | null>(null);
  const meRef = useRef(me.id);
  const refreshTimer = useRef<number | null>(null);
  selectedIdRef.current = selectedId;
  meRef.current = me.id;

  const fetchTickets = useCallback(async () => {
    try {
      const response = await fetch('/api/support/tickets?status=all&limit=60', { cache: 'no-store' });
      if (!response.ok) return;
      const data = await response.json();
      setTickets((data.tickets ?? []) as SupportTicketSummary[]);
    } catch {
      /* keep list */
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
        setPresenceAll((prev) => [...prev.filter((p) => p.ticketId !== id), ...(ticket.presence ?? [])]);
      }
    } catch {
      /* keep previous */
    } finally {
      if (!silent) setDetailLoading(false);
    }
  }, []);

  const selectTicket = useCallback(
    (id: string) => {
      setSelectedId(id);
      selectedIdRef.current = id;
      setCreating(false);
      setDetail(null);
      setCsatScore(null);
      setCsatComment('');
      setComposerText('');
      void fetchDetail(id);
      requestAnimationFrame(() => document.getElementById('user-chat-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    },
    [fetchDetail],
  );

  const handleEvent = useCallback(
    (event: SupportStreamEvent) => {
      if (event.type === 'ticket_updated') {
        const incoming = event.ticket;
        setTickets((prev) => {
          const exists = prev.some((item) => item.id === incoming.id);
          return exists ? prev.map((item) => (item.id === incoming.id ? { ...item, ...incoming } : item)) : [incoming, ...prev];
        });
        if (selectedIdRef.current === incoming.id) {
          setDetail((prev) =>
            prev && prev.id === incoming.id
              ? { ...prev, ...incoming, messages: prev.messages, presence: prev.presence }
              : prev,
          );
        }
        return;
      }
      if (event.type === 'new_message') {
        const message = event.message;
        if (message.messageType === 'internal_note') return;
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
          if (message.senderRole !== 'user') {
            if (refreshTimer.current) window.clearTimeout(refreshTimer.current);
            refreshTimer.current = window.setTimeout(() => void fetchDetail(message.ticketId, true), 450);
          }
        }
        if (message.senderRole !== 'user') {
          if (isSelected && document.visibilityState === 'visible') {
            playSupportChime(/joined/i.test(message.body) ? 'agent_joined' : 'new_message');
          } else {
            playSupportChime('new_message');
          }
        }
        void fetchTickets();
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

  const live = useLiveSupportSync({
    ticketId: selectedId,
    pollMs: 2000,
    onEvent: handleEvent,
    onPoll: () => {
      void fetchTickets();
      if (selectedIdRef.current) void fetchDetail(selectedIdRef.current, true);
      void fetch('/api/support/bootstrap', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.user?.withdrawals) setWithdrawals(data.user.withdrawals as CustomerWithdrawal[]);
        })
        .catch(() => undefined);
    },
    onBroadcast: (payload) => {
      if (payload?.type === 'message_sent' && payload.ticketId) void fetchDetail(payload.ticketId, true);
      void fetchTickets();
    },
  });

  const selectedPresence = useMemo(() => {
    if (!selectedId) return [] as SupportPresence[];
    const fromStream = presenceAll.filter((item) => item.ticketId === selectedId);
    return fromStream.length ? fromStream : detail?.presence ?? [];
  }, [presenceAll, detail, selectedId]);

  const detailPresence = detail?.presence?.length ? detail.presence : selectedPresence;
  const agentTyping = (detailPresence.length ? detailPresence : selectedPresence).filter(
    (item) => item.isTyping && item.userRole !== 'user' && item.typingMode === 'reply',
  );
  const typing: ThreadTyping[] = agentTyping.map((item) => ({
    id: item.userId,
    name: item.userName,
    role: item.userRole,
    mode: 'reply',
  }));
  const staffOnline = selectedPresence.some((item) => item.userRole !== 'user') || bootstrap.onlineAgents > 0;

  const { notifyTyping, stopTyping } = useTypingHeartbeat({
    ticketId: selectedId,
    enabled: Boolean(selectedId && !creating),
    mode: 'reply',
  });

  const filteredFaqs = useMemo(() => {
    const query = faqQuery.trim().toLowerCase();
    if (!query) return config.faqs;
    return config.faqs.filter((item) => `${item.q} ${item.a}`.toLowerCase().includes(query));
  }, [config.faqs, faqQuery]);

  async function createTicket(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      const response = await fetch('/api/support/tickets', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          subject: form.subject,
          message: form.message,
          category: form.category,
          linkedWithdrawalId: form.linkedWithdrawalId || null,
          linkedOfferId: form.linkedOfferId || null,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setFormError(data?.error ?? 'Could not start this conversation.');
        return;
      }
      const ticket = data.ticket as SupportTicketDetail;
      setTickets((prev) => [toSummary(ticket), ...prev.filter((item) => item.id !== ticket.id)]);
      setDetail(ticket);
      setSelectedId(ticket.id);
      selectedIdRef.current = ticket.id;
      setCreating(false);
      setForm({ category: form.category, subject: '', message: '', linkedWithdrawalId: '', linkedOfferId: '' });
      broadcastSupport({ type: 'ticket_refresh', ticketId: ticket.id });
    } catch {
      setFormError('Network error while creating the conversation.');
    } finally {
      setSubmitting(false);
    }
  }

  async function sendMessage() {
    const ticketId = selectedIdRef.current;
    const body = composerText.trim();
    if (!ticketId || !body || sending) return;
    const nonce = crypto.randomUUID();
    const optimistic: SupportMessage = {
      id: `tmp-${nonce}`,
      ticketId,
      senderId: meRef.current,
      senderName: me.username,
      senderRole: me.role,
      messageType: 'text',
      body,
      attachments: [],
      clientNonce: nonce,
      readAt: null,
      createdAt: new Date().toISOString(),
      optimistic: 'sending',
    };
    stopTyping();
    setComposerText('');
    setSending(true);
    setDetail((prev) => (prev && prev.id === ticketId ? { ...prev, messages: [...prev.messages, optimistic] } : prev));
    try {
      const response = await fetch(`/api/support/tickets/${ticketId}/messages`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ body, messageType: 'text', clientNonce: nonce }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.error ?? 'Send failed');
      const message = data.message as SupportMessage;
      const summary = data.ticket as SupportTicketSummary;
      setDetail((prev) =>
        prev && prev.id === ticketId
          ? { ...prev, ...summary, messages: prev.messages.map((item) => (item.clientNonce === nonce ? message : item)) }
          : prev,
      );
      setTickets((prev) => prev.map((item) => (item.id === ticketId ? { ...item, ...summary } : item)));
      broadcastSupport({ type: 'message_sent', ticketId, nonce });
    } catch {
      setDetail((prev) =>
        prev && prev.id === ticketId
          ? { ...prev, messages: prev.messages.map((item) => (item.clientNonce === nonce ? { ...item, optimistic: 'failed' } : item)) }
          : prev,
      );
      setComposerText(body);
    } finally {
      setSending(false);
    }
  }

  async function patchSelected(payload: Record<string, unknown>) {
    const id = selectedIdRef.current;
    if (!id) return;
    setCsatBusy(true);
    try {
      const response = await fetch(`/api/support/tickets/${id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok && data.ticket) {
        const ticket = data.ticket as SupportTicketDetail;
        setDetail(ticket);
        setTickets((prev) => prev.map((item) => (item.id === id ? { ...item, ...toSummary(ticket) } : item)));
      }
    } finally {
      setCsatBusy(false);
    }
  }

  useEffect(() => {
    document.title = `Support · ${siteName}`;
  }, [siteName]);

  const linkedWithdrawalOption = withdrawals.find((item) => item.id === form.linkedWithdrawalId) ?? null;
  const linkedOfferOption = offers.find((item) => item.id === form.linkedOfferId) ?? null;
  const activeSummary = detail ?? tickets.find((ticket) => ticket.id === selectedId) ?? null;
  const assignedAgent = activeSummary?.assignedAgentName
    ? `${activeSummary.assignedAgentRole === 'owner' ? '👑' : '🛡️'} ${activeSummary.assignedAgentName} (${supportRoleLabel(activeSummary.assignedAgentRole)})`
    : null;
  const resolved = activeSummary ? activeSummary.status === 'resolved' || activeSummary.status === 'closed' : false;
  const showCsat = resolved && activeSummary;

  return (
    <div className="space-y-5 pb-10">
      <section className="relative isolate overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-br from-mint-400/[0.08] via-[#0a0d17] to-plum-500/[0.06] px-5 py-5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] sm:p-6">
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-mint-400/70 to-transparent" />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-mint-300">
              <LifeBuoy className="h-3.5 w-3.5 shrink-0" /> Help Center · {siteName}
            </p>
            <h1 className="h-display mt-2 text-2xl font-semibold leading-tight tracking-tight text-white sm:text-3xl">
              Live support &amp; help
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-300">
              Search the answers below or open a live chat. Your recent payouts and offer submissions can be attached in
              one click so support sees the exact record.
            </p>
            <div className="mt-3.5 flex flex-wrap items-center gap-2.5" role="status" aria-live="polite">
              <span
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 text-xs font-medium ${
                  staffOnline
                    ? 'border-mint-400/30 bg-mint-400/10 text-mint-200'
                    : 'border-amber-400/25 bg-amber-400/[0.07] text-amber-200'
                }`}
              >
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${staffOnline ? 'animate-pulse bg-mint-400' : 'bg-amber-400'}`} />
                {staffOnline ? 'Support team online' : 'Support team away · leave a message'}
              </span>
              <span className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 text-xs font-medium text-slate-300">
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    live.connected ? 'animate-pulse bg-mint-400' : live.transport === 'polling' ? 'bg-amber-400' : 'bg-slate-500'
                  }`}
                />
                {live.connected ? 'Live updates on' : live.transport === 'polling' ? 'Auto-refreshing' : 'Offline'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setCreating(true);
              setSelectedId(null);
              selectedIdRef.current = null;
              setDetail(null);
              requestAnimationFrame(() =>
                document.getElementById('user-chat-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
              );
            }}
            className="btn-primary h-12 min-h-[48px] w-full shrink-0 justify-center rounded-xl px-5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b] sm:w-auto"
          >
            <MessageSquarePlus className="h-4 w-4 shrink-0" /> Start new live chat
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-6">
        <div className="min-w-0 space-y-4 lg:col-span-5">
          <section className="card rounded-2xl p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="label text-slate-300">My conversations</h2>
              <span className="text-[11px] font-medium tabular-nums text-slate-400">{tickets.length} total</span>
            </div>
            <div className="mt-4 space-y-2.5">
              {tickets.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/10 p-5 text-center">
                  <p className="text-xs font-medium text-slate-300">No conversations yet</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                    Start a live chat and support will reply right here.
                  </p>
                </div>
              ) : (
                tickets.map((ticket) => {
                  const active = selectedId === ticket.id && !creating;
                  const statusText =
                    ticket.status === 'in_progress' && ticket.assignedAgentName
                      ? 'Agent joined'
                      : STATUS_LABEL[ticket.status] ?? ticket.status;
                  const typingHere = presenceAll.some(
                    (p) => p.ticketId === ticket.id && p.isTyping && p.userRole !== 'user' && p.typingMode === 'reply',
                  );
                  return (
                    <button
                      key={ticket.id}
                      type="button"
                      onClick={() => selectTicket(ticket.id)}
                      aria-label={`Open conversation ${ticket.subject}, ticket #${ticket.ticketNumber}, ${statusText}`}
                      aria-current={active ? 'true' : undefined}
                      className={`block w-full rounded-xl border p-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b] sm:p-5 ${
                        active
                          ? 'border-mint-400/40 bg-mint-400/[0.08]'
                          : 'border-white/[0.08] bg-[#0E1117] hover:border-white/[0.18] hover:bg-white/[0.035]'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <p className="min-w-0 flex-1 truncate text-sm font-semibold text-white">{ticket.subject}</p>
                        {ticket.unreadByUser > 0 && (
                          <span className="grid h-[18px] min-w-[18px] shrink-0 place-items-center rounded-full bg-mint-400 px-1 text-[10px] font-bold tabular-nums text-[#04110d]">
                            {ticket.unreadByUser > 99 ? '99+' : ticket.unreadByUser}
                          </span>
                        )}
                        <span className="shrink-0 font-mono text-xs tabular-nums text-slate-400">
                          #{ticket.ticketNumber}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold ${STATUS_TONE[ticket.status] ?? STATUS_TONE.open}`}>
                            {statusText}
                          </span>
                          <span className={`rounded-full border px-2.5 py-1 text-[10px] ${CATEGORY_TONE[ticket.category] ?? CATEGORY_TONE.general}`}>
                            {categoryLabel(ticket.category)}
                          </span>
                        </span>
                        <span className="text-[11px] tabular-nums text-slate-400">
                          {formatDateTime(ticket.lastMessageAt)}
                        </span>
                      </div>
                      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-300">
                        {typingHere ? (
                          <span className="animate-pulse font-medium text-mint-300">Support is typing…</span>
                        ) : (
                          ticket.lastMessagePreview ?? 'No messages yet'
                        )}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </section>

          <section className="card rounded-2xl p-5 sm:p-6">
            <h2 className="label text-slate-300">Frequently asked</h2>
            <div className="relative mt-3.5">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                className="input h-11 min-h-[44px] w-full rounded-xl py-2 pl-10 pr-11 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
                placeholder="Search payout, offers, fees…"
                value={faqQuery}
                onChange={(event) => setFaqQuery(event.target.value)}
                aria-label="Search frequently asked questions"
              />
              {faqQuery && (
                <button
                  type="button"
                  onClick={() => setFaqQuery('')}
                  aria-label="Clear FAQ search"
                  className="press absolute right-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-slate-400 transition hover:bg-white/[0.05] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <div className="mt-3 divide-y divide-white/[0.06]">
              {filteredFaqs.length === 0 && (
                <p className="py-4 text-xs leading-relaxed text-slate-400">
                  No answer matches that search. Start a chat below.
                </p>
              )}
              {filteredFaqs.map((item, index) => {
                const answerId = `faq-answer-${index}`;
                const open = openFaq === index;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(open ? null : index)}
                      className="flex min-h-[48px] w-full items-center gap-3 py-3.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
                      aria-expanded={open}
                      aria-controls={answerId}
                    >
                      <span className="flex-1 text-left text-sm font-medium leading-snug text-slate-200">{item.q}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                    {open && (
                      <div id={answerId} className="pb-4 pt-1 text-sm leading-relaxed text-slate-400">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => {
                setCreating(true);
                setSelectedId(null);
                setDetail(null);
                requestAnimationFrame(() =>
                  document.getElementById('user-chat-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
                );
              }}
              className="mt-3.5 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-0.5 text-xs font-semibold text-mint-300 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
            >
              Still need help? Start a chat <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </section>
        </div>

        <div id="user-chat-panel" className="min-w-0 scroll-mt-24 lg:col-span-7">
          <section className="card flex min-h-[520px] flex-col overflow-hidden rounded-2xl">
            {creating || !activeSummary ? (
              creating ? (
                <form onSubmit={createTicket} className="flex flex-1 flex-col">
                  <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-4 sm:px-6">
                    <div>
                      <p className="label text-slate-300">New live conversation</p>
                      <h2 className="h-display mt-0.5 text-base font-semibold text-white">How can we help?</h2>
                    </div>
                    {tickets.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setCreating(false)}
                        className="press grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/[0.08] text-slate-400 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
                        aria-label="Close new chat form"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <div className="flex-1 space-y-4 p-4 sm:p-6">
                    <div>
                      <p className="label text-slate-300">Topic</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {CATEGORY_OPTIONS.map((option) => (
                          <button
                            key={option.id}
                            type="button"
                            onClick={() => setForm((prev) => ({ ...prev, category: option.id }))}
                            aria-pressed={form.category === option.id}
                            className={`press inline-flex min-h-[44px] items-center rounded-xl border px-3.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b] ${
                              form.category === option.id
                                ? 'border-mint-400/40 bg-mint-400/10 text-mint-200'
                                : 'border-white/[0.08] bg-white/[0.02] text-slate-400 hover:text-white'
                            }`}
                          >
                            {option.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="label" htmlFor="support-attach-withdrawal">
                          <span className="inline-flex items-center gap-1">
                            <Paperclip className="h-3 w-3" /> Attach a withdrawal
                          </span>
                        </label>
                        <select
                          id="support-attach-withdrawal"
                          className="input mt-1.5 h-11 min-h-[44px] rounded-xl text-xs"
                          value={form.linkedWithdrawalId}
                          onChange={(event) => setForm((prev) => ({ ...prev, linkedWithdrawalId: event.target.value }))}
                        >
                          <option value="">None</option>
                          {withdrawals.map((item) => (
                            <option key={item.id} value={item.id}>
                              {formatCents(item.amountCents)} {item.ticker} · {item.network} · {item.status} · {formatDateTime(item.createdAt)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="label" htmlFor="support-attach-offer">
                          <span className="inline-flex items-center gap-1">
                            <Paperclip className="h-3 w-3" /> Attach an offer submission
                          </span>
                        </label>
                        <select
                          id="support-attach-offer"
                          className="input mt-1.5 h-11 min-h-[44px] rounded-xl text-xs"
                          value={form.linkedOfferId}
                          onChange={(event) => setForm((prev) => ({ ...prev, linkedOfferId: event.target.value }))}
                        >
                          <option value="">None</option>
                          {offers.map((offer) => (
                            <option key={offer.id} value={offer.id}>
                              {offer.offerId} · {offer.status} · {formatCents(offer.payoutCents)}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {(linkedWithdrawalOption || linkedOfferOption) && (
                      <div className="flex flex-wrap items-center gap-2">
                        {linkedWithdrawalOption && (
                          <span className="inline-flex min-h-[36px] items-center gap-2 rounded-full border border-mint-400/25 bg-mint-400/[0.07] pl-3 pr-1 text-[11px] text-mint-100">
                            <Paperclip className="h-3 w-3 shrink-0" />
                            <span className="tabular-nums">
                              Withdrawal · {formatCents(linkedWithdrawalOption.amountCents)} {linkedWithdrawalOption.ticker} ·{' '}
                              {linkedWithdrawalOption.status}
                            </span>
                            <button
                              type="button"
                              onClick={() => setForm((prev) => ({ ...prev, linkedWithdrawalId: '' }))}
                              aria-label="Remove attached withdrawal"
                              className="press grid h-7 w-7 place-items-center rounded-full hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        )}
                        {linkedOfferOption && (
                          <span className="inline-flex min-h-[36px] items-center gap-2 rounded-full border border-sky-400/25 bg-sky-400/[0.07] pl-3 pr-1 text-[11px] text-sky-100">
                            <Paperclip className="h-3 w-3 shrink-0" />
                            <span className="tabular-nums">
                              Offer · {linkedOfferOption.offerId} · {formatCents(linkedOfferOption.payoutCents)} ·{' '}
                              {linkedOfferOption.status}
                            </span>
                            <button
                              type="button"
                              onClick={() => setForm((prev) => ({ ...prev, linkedOfferId: '' }))}
                              aria-label="Remove attached offer record"
                              className="press grid h-7 w-7 place-items-center rounded-full hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        )}
                      </div>
                    )}

                    <div>
                      <label className="label text-slate-300" htmlFor="support-subject">Subject</label>
                      <input
                        id="support-subject"
                        className="input mt-1.5 h-11 min-h-[44px] rounded-xl text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
                        placeholder="Payout stuck in processing"
                        value={form.subject}
                        onChange={(event) => setForm((prev) => ({ ...prev, subject: event.target.value }))}
                        minLength={4}
                        maxLength={160}
                        required
                      />
                    </div>
                    <div>
                      <label className="label text-slate-300" htmlFor="support-message">Message</label>
                      <textarea
                        id="support-message"
                        className="input mt-1.5 min-h-32 rounded-xl text-xs leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
                        placeholder="Tell us what happened. Include what you already tried…"
                        value={form.message}
                        onChange={(event) => setForm((prev) => ({ ...prev, message: event.target.value }))}
                        minLength={10}
                        maxLength={4000}
                        required
                      />
                    </div>
                    {formError && (
                      <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">{formError}</p>
                    )}
                  </div>
                  <div className="border-t border-white/[0.08] p-4 sm:p-6">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="btn-primary h-11 min-h-[44px] w-full justify-center rounded-xl py-3 text-sm font-semibold disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
                    >
                      {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Headphones className="h-4 w-4" />}
                      Start live chat
                    </button>
                    <p className="mt-2 text-center text-[11px] text-slate-500">
                      This opens a live thread. Replies appear in real time and you can close the tab safely.
                    </p>
                  </div>
                </form>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center gap-3.5 px-5 py-8 text-center sm:py-10">
                  <span className="grid h-12 w-12 place-items-center rounded-2xl border border-white/[0.08] bg-[#0E1117] text-mint-300">
                    <Headphones className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="text-sm font-semibold text-white">Start a live chat</h2>
                    <p className="mx-auto mt-1.5 max-w-sm text-xs leading-relaxed text-slate-400">
                      Pick a topic, attach the exact payout or offer record, and support joins this thread.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCreating(true)}
                    className="btn-primary h-11 min-h-[44px] rounded-xl px-5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
                  >
                    <MessageSquarePlus className="h-4 w-4 shrink-0" /> New conversation
                  </button>
                </div>
              )
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.08] px-4 py-3.5 sm:px-6">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="min-w-0 truncate text-sm font-semibold text-white">{activeSummary.subject}</h2>
                      <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-semibold ${STATUS_TONE[activeSummary.status] ?? STATUS_TONE.open}`}>
                        {STATUS_LABEL[activeSummary.status] ?? activeSummary.status}
                      </span>
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-400">
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-400">#{activeSummary.ticketNumber}</span>
                      {assignedAgent ? (
                        <span className="text-mint-200">{assignedAgent} is assisting you</span>
                      ) : (
                        <span>Waiting for an agent to join…</span>
                      )}
                      {assignedAgent && (
                        <span className="inline-flex items-center gap-1 text-[10.5px] text-slate-400">
                          <span className={`h-1.5 w-1.5 rounded-full ${staffOnline ? 'bg-mint-400' : 'bg-slate-600'}`} />
                          {staffOnline ? 'Online' : 'Away'}
                        </span>
                      )}
                    </p>
                  </div>
                  {resolved && (
                    <button
                      type="button"
                      disabled={csatBusy}
                      onClick={() => void patchSelected({ action: 'reopen' })}
                      className="press inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 text-xs font-semibold text-amber-200 disabled:opacity-50"
                    >
                      Reopen ticket
                    </button>
                  )}
                </div>

                {detailLoading && !detail ? (
                  <div className="flex flex-1 items-center justify-center gap-2 text-xs text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin" /> Loading conversation…
                  </div>
                ) : detail ? (
                  <LiveChatThread
                    messages={detail.messages}
                    viewerRole="user"
                    currentUserId={me.id}
                    presence={detailPresence}
                    typing={typing}
                  />
                ) : (
                  <div className="flex flex-1 items-center justify-center text-xs text-slate-500">Could not load this conversation.</div>
                )}

                {showCsat && activeSummary && !activeSummary.csatScore ? (
                  <div className="border-t border-mint-400/20 bg-mint-400/[0.05] px-4 py-4 sm:px-6">
                    <p className="text-xs font-semibold text-white">How was your support experience?</p>
                    <div className="mt-2 flex items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((score) => (
                        <button
                          key={score}
                          type="button"
                          onClick={() => setCsatScore(score)}
                          aria-label={`Rate ${score} out of 5`}
                          aria-pressed={csatScore === score}
                          className={`press grid h-11 w-11 place-items-center rounded-xl border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b] ${
                            csatScore != null && score <= csatScore
                              ? 'border-gold/40 bg-gold/15 text-gold'
                              : 'border-white/10 bg-white/[0.03] text-slate-500 hover:text-gold'
                          }`}
                        >
                          <Star className="h-4 w-4" fill={csatScore != null && score <= csatScore ? 'currentColor' : 'none'} />
                        </button>
                      ))}
                    </div>
                    <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                      <input
                        className="input h-11 min-h-[44px] flex-1 rounded-xl text-xs"
                        placeholder="Add a comment (optional)"
                        aria-label="Rating comment (optional)"
                        value={csatComment}
                        onChange={(event) => setCsatComment(event.target.value)}
                        maxLength={500}
                      />
                      <button
                        type="button"
                        disabled={!csatScore || csatBusy}
                        onClick={() => void patchSelected({ action: 'csat', score: csatScore, comment: csatComment })}
                        className="btn-primary h-11 min-h-[44px] justify-center rounded-xl px-4 text-xs disabled:opacity-50"
                      >
                        {csatBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Submit rating'}
                      </button>
                    </div>
                  </div>
                ) : null}
                {showCsat && activeSummary?.csatScore ? (
                  <div className="border-t border-white/[0.06] px-4 py-3 text-center text-[11px] tabular-nums text-slate-400 sm:px-5">
                    Thanks for rating this conversation {activeSummary.csatScore} / 5.
                  </div>
                ) : null}

                {activeSummary && activeSummary.status !== 'closed' && (
                  <div className="border-t border-white/[0.08] bg-[#0B0D13] px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 sm:px-5">
                    <div className="flex items-end gap-2 rounded-2xl border border-white/[0.08] bg-[#141821] p-1.5 focus-within:border-mint-400/50 focus-within:ring-2 focus-within:ring-mint-400/15">
                      <textarea
                        value={composerText}
                        onChange={(event) => {
                          setComposerText(event.target.value);
                          if (event.target.value.trim()) notifyTyping();
                          else stopTyping();
                        }}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' && !event.shiftKey) {
                            event.preventDefault();
                            void sendMessage();
                          }
                        }}
                        rows={2}
                        placeholder="Write a message to support…"
                        aria-label="Message to support"
                        className="block max-h-32 min-h-[44px] flex-1 resize-none bg-transparent px-2.5 py-2 text-xs text-slate-100 outline-none placeholder:text-slate-500"
                      />
                      <button
                        type="button"
                        onClick={() => void sendMessage()}
                        disabled={sending || !composerText.trim()}
                        className="btn-primary h-11 min-h-[44px] min-w-[44px] shrink-0 justify-center rounded-xl px-3 text-xs disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
                        aria-label="Send message"
                      >
                        {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                        <span className="hidden sm:inline">Send</span>
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </div>

      {/* Helpful context: show the site's real payout rules without hardcoded values. */}
      <p className="text-center text-[11px] leading-relaxed tabular-nums text-slate-400">
        {siteName} support · first cashout {formatCents(config.facts.firstCashoutCents)} · after that{' '}
        {config.facts.laterPercent}% of lifetime earnings ({formatCents(config.facts.laterFloorCents)} floor) ·{' '}
        {config.facts.currencies.length} networks
      </p>
    </div>
  );
}
