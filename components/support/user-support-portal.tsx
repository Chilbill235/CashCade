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

  const activeSummary = detail ?? tickets.find((ticket) => ticket.id === selectedId) ?? null;
  const assignedAgent = activeSummary?.assignedAgentName
    ? `${activeSummary.assignedAgentRole === 'owner' ? '👑' : '🛡️'} ${activeSummary.assignedAgentName} (${supportRoleLabel(activeSummary.assignedAgentRole)})`
    : null;
  const resolved = activeSummary ? activeSummary.status === 'resolved' || activeSummary.status === 'closed' : false;
  const showCsat = resolved && activeSummary;

  return (
    <div className="space-y-4 sm:space-y-5">
      <section className="relative isolate overflow-hidden rounded-[22px] border border-white/[0.07] bg-gradient-to-br from-mint-400/[0.08] via-[#0a0d17] to-plum-500/[0.06] px-4 py-5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] sm:px-6 sm:py-6">
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-mint-400/70 to-transparent" />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-mint-300/80">
              <LifeBuoy className="h-3.5 w-3.5" /> Help Center · {siteName}
            </p>
            <h1 className="h-display mt-1.5 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              Live support & help
            </h1>
            <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-slate-400 sm:text-[13px]">
              Search the answers below or open a live chat. Your recent payouts and offer submissions can be attached in
              one click so support sees the exact record.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
              <span
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-medium ${
                  staffOnline
                    ? 'border-mint-400/30 bg-mint-400/10 text-mint-200'
                    : 'border-amber-400/25 bg-amber-400/[0.07] text-amber-200'
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${staffOnline ? 'animate-pulse bg-mint-400' : 'bg-amber-400'}`} />
                {staffOnline ? 'Support team online' : 'Support team away · leave a message'}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-slate-400">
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
            className="btn-primary min-h-[44px] shrink-0 justify-center px-4 py-2.5 text-sm"
          >
            <MessageSquarePlus className="h-4 w-4" /> Start new live chat
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-6">
        <div className="min-w-0 space-y-4 lg:col-span-5">
          <section className="card p-4 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="label">My conversations</p>
              <span className="text-[10.5px] tabular-nums text-slate-500">{tickets.length} total</span>
            </div>
            <div className="mt-3 space-y-2">
              {tickets.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/10 p-5 text-center">
                  <p className="text-xs font-medium text-slate-300">No conversations yet</p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Start a live chat and support will reply right here.
                  </p>
                </div>
              ) : (
                tickets.map((ticket) => {
                  const active = selectedId === ticket.id && !creating;
                  const typingHere = presenceAll.some(
                    (p) => p.ticketId === ticket.id && p.isTyping && p.userRole !== 'user' && p.typingMode === 'reply',
                  );
                  return (
                    <button
                      key={ticket.id}
                      type="button"
                      onClick={() => selectTicket(ticket.id)}
                      className={`block w-full rounded-2xl border p-3 text-left transition ${
                        active
                          ? 'border-mint-400/30 bg-mint-400/[0.06]'
                          : 'border-white/[0.06] bg-[#0E1117] hover:border-white/[0.14]'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <p className="min-w-0 flex-1 truncate text-xs font-semibold text-white">{ticket.subject}</p>
                        {ticket.unreadByUser > 0 && (
                          <span className="grid h-4 min-w-4 place-items-center rounded-full bg-mint-400 px-1 text-[9.5px] font-bold text-[#04110d]">
                            {ticket.unreadByUser}
                          </span>
                        )}
                        <span className="num shrink-0 font-mono text-[10px] tabular-nums text-slate-500">
                          #{ticket.ticketNumber}
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <span className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${STATUS_TONE[ticket.status] ?? STATUS_TONE.open}`}>
                          {ticket.status === 'in_progress' && ticket.assignedAgentName ? 'Agent joined' : STATUS_LABEL[ticket.status] ?? ticket.status}
                        </span>
                        <span className={`rounded-md border px-1.5 py-0.5 text-[10px] ${CATEGORY_TONE[ticket.category] ?? CATEGORY_TONE.general}`}>
                          {categoryLabel(ticket.category)}
                        </span>
                        <span className="ml-auto text-[10px] tabular-nums text-slate-500">
                          {formatDateTime(ticket.lastMessageAt)}
                        </span>
                      </div>
                      <p className="mt-1.5 line-clamp-1 text-[11px] text-slate-400">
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

          <section className="card p-4 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] sm:p-5">
            <p className="label">Frequently asked</p>
            <div className="relative mt-3">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                className="input min-h-[44px] w-full py-2 pl-8 pr-3 text-xs"
                placeholder="Search payout, offers, fees…"
                value={faqQuery}
                onChange={(event) => setFaqQuery(event.target.value)}
                aria-label="Search frequently asked questions"
              />
            </div>
            <div className="mt-3 divide-y divide-white/[0.05]">
              {filteredFaqs.length === 0 && (
                <p className="py-3 text-[11px] text-slate-500">No answer matches that search. Start a chat below.</p>
              )}
              {filteredFaqs.map((item, index) => (
                <div key={item.q}>
                  <button
                    type="button"
                    onClick={() => setOpenFaq(openFaq === index ? null : index)}
                    className="flex min-h-[44px] w-full items-center gap-3 py-3 text-left"
                    aria-expanded={openFaq === index}
                  >
                    <span className="flex-1 text-xs font-medium text-slate-200">{item.q}</span>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-slate-500 transition ${openFaq === index ? 'rotate-180' : ''}`} />
                  </button>
                  {openFaq === index && (
                    <p className="pb-3 text-[11px] leading-relaxed text-slate-400">{item.a}</p>
                  )}
                </div>
              ))}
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
              className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-mint-300 hover:underline"
            >
              Still need help? Start a chat <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </section>
        </div>

        <div id="user-chat-panel" className="min-w-0 scroll-mt-24 lg:col-span-7">
          <section className="card flex min-h-[520px] flex-col overflow-hidden shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]">
            {creating || !activeSummary ? (
              creating ? (
                <form onSubmit={createTicket} className="flex flex-1 flex-col">
                  <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3.5 sm:px-5">
                    <div>
                      <p className="label">New live conversation</p>
                      <h2 className="h-display mt-0.5 text-base font-semibold text-white">How can we help?</h2>
                    </div>
                    {tickets.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setCreating(false)}
                        className="press grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-slate-400 hover:text-white"
                        aria-label="Close new chat form"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <div className="flex-1 space-y-4 p-4 sm:p-5">
                    <div>
                      <p className="label">Topic</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {CATEGORY_OPTIONS.map((option) => (
                          <button
                            key={option.id}
                            type="button"
                            onClick={() => setForm((prev) => ({ ...prev, category: option.id }))}
                            className={`press inline-flex min-h-[44px] items-center rounded-xl border px-3 text-xs font-medium transition ${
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
                          className="input mt-1.5 min-h-[44px] text-xs"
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
                          className="input mt-1.5 min-h-[44px] text-xs"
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

                    <div>
                      <label className="label" htmlFor="support-subject">Subject</label>
                      <input
                        id="support-subject"
                        className="input mt-1.5 min-h-[44px] text-xs"
                        placeholder="Payout stuck in processing"
                        value={form.subject}
                        onChange={(event) => setForm((prev) => ({ ...prev, subject: event.target.value }))}
                        minLength={4}
                        maxLength={160}
                        required
                      />
                    </div>
                    <div>
                      <label className="label" htmlFor="support-message">Message</label>
                      <textarea
                        id="support-message"
                        className="input mt-1.5 min-h-32 text-xs leading-relaxed"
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
                  <div className="border-t border-white/[0.06] p-4 sm:p-5">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="btn-primary min-h-[44px] w-full justify-center py-3 text-sm disabled:opacity-50"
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
                <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
                  <span className="grid h-14 w-14 place-items-center rounded-2xl border border-white/[0.08] bg-[#0E1117] text-mint-300">
                    <Headphones className="h-6 w-6" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-white">Start a live chat</p>
                    <p className="mx-auto mt-1 max-w-sm text-[11px] leading-relaxed text-slate-500">
                      Pick a topic, attach the exact payout or offer record, and support joins this thread.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCreating(true)}
                    className="btn-primary min-h-[44px] px-4 text-xs"
                  >
                    <MessageSquarePlus className="h-4 w-4" /> New conversation
                  </button>
                </div>
              )
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.07] px-4 py-3 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="min-w-0 truncate text-sm font-semibold text-white">{activeSummary.subject}</h2>
                      <span className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${STATUS_TONE[activeSummary.status] ?? STATUS_TONE.open}`}>
                        {STATUS_LABEL[activeSummary.status] ?? activeSummary.status}
                      </span>
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-400">
                      <span className="num font-mono text-[10.5px] text-slate-500">#{activeSummary.ticketNumber}</span>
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
                  <div className="border-t border-mint-400/20 bg-mint-400/[0.05] px-4 py-3.5 sm:px-5">
                    <p className="text-xs font-semibold text-white">How was your support experience?</p>
                    <div className="mt-2 flex items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((score) => (
                        <button
                          key={score}
                          type="button"
                          onClick={() => setCsatScore(score)}
                          aria-label={`Rate ${score} out of 5`}
                          aria-pressed={csatScore === score}
                          className={`press grid h-11 w-11 place-items-center rounded-xl border transition ${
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
                        className="input min-h-[44px] flex-1 text-xs"
                        placeholder="Add a comment (optional)"
                        value={csatComment}
                        onChange={(event) => setCsatComment(event.target.value)}
                        maxLength={500}
                      />
                      <button
                        type="button"
                        disabled={!csatScore || csatBusy}
                        onClick={() => void patchSelected({ action: 'csat', score: csatScore, comment: csatComment })}
                        className="btn-primary min-h-[44px] justify-center px-4 text-xs disabled:opacity-50"
                      >
                        {csatBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Submit rating'}
                      </button>
                    </div>
                  </div>
                ) : null}
                {showCsat && activeSummary?.csatScore ? (
                  <div className="border-t border-white/[0.06] px-4 py-2.5 text-center text-[11px] text-slate-400 sm:px-5">
                    Thanks for rating this conversation {activeSummary.csatScore} / 5.
                  </div>
                ) : null}

                {activeSummary && activeSummary.status !== 'closed' && (
                  <div className="border-t border-white/[0.07] bg-[#0B0D13] px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-2.5 sm:px-4">
                    {agentTyping.length > 0 && (
                      <p className="mb-1.5 animate-pulse text-[10.5px] text-mint-300">
                        {agentTyping[0].userName} is typing…
                      </p>
                    )}
                    <div className="flex items-end gap-2 rounded-2xl border border-white/[0.09] bg-[#141821] p-1.5">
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
                        className="btn-primary min-h-[44px] min-w-[44px] shrink-0 justify-center px-3 text-xs disabled:opacity-45"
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
      <p className="text-center text-[11px] leading-relaxed text-slate-500">
        {siteName} support · first cashout {formatCents(config.facts.firstCashoutCents)} · after that{' '}
        {config.facts.laterPercent}% of lifetime earnings ({formatCents(config.facts.laterFloorCents)} floor) ·{' '}
        {config.facts.currencies.length} networks
      </p>
    </div>
  );
}
