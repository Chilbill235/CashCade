'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  Check,
  CheckCheck,
  Crown,
  ExternalLink,
  Info,
  Lock,
  Paperclip,
} from '@/components/icons';
import { CryptoIcon } from '@/components/crypto-icon';
import { currencyIconPath, statusMeta } from '@/lib/currencies';
import { formatCents, formatDateTime } from '@/lib/format';
import { supportRoleLabel } from '@/lib/support-format';
import type { SupportMessage, SupportPresence } from '@/lib/support-types';
import { Avatar } from './customer-context-panel';

export type ThreadTyping = { id?: string; name: string; role?: string; mode: 'reply' | 'internal_note' };

function roleBadgeClass(role: string): string {
  if (role === 'owner') return 'border-gold/30 bg-gold/10 text-gold';
  if (role === 'admin') return 'border-plum-500/30 bg-plum-500/10 text-plum-300';
  if (role === 'mod') return 'border-emerald-400/25 bg-emerald-500/10 text-emerald-300';
  return 'border-white/10 bg-white/[0.04] text-slate-400';
}

function RoleBadge({ role }: { role: string }) {
  if (role === 'user' || role === 'system') return null;
  return (
    <span className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[9.5px] font-semibold ${roleBadgeClass(role)}`}>
      {role === 'owner' ? '👑' : '🛡️'} {supportRoleLabel(role)}
    </span>
  );
}

function TypingDots({ tone = 'mint' }: { tone?: 'mint' | 'amber' }) {
  const color = tone === 'amber' ? 'bg-amber-300/80' : 'bg-mint-300/80';
  return (
    <span className="inline-flex items-center gap-1" aria-hidden="true">
      <span className={`h-1.5 w-1.5 animate-bounce rounded-full ${color}`} />
      <span className={`h-1.5 w-1.5 animate-bounce rounded-full [animation-delay:-0.15s] ${color}`} />
      <span className={`h-1.5 w-1.5 animate-bounce rounded-full [animation-delay:-0.3s] ${color}`} />
    </span>
  );
}

function ContextCard({ message, viewerRole }: { message: SupportMessage; viewerRole: 'staff' | 'user' }) {
  const attachment = message.attachments?.[0];
  if (!attachment) return null;
  const kind = attachment.kind === 'offer' ? 'offer' : 'withdrawal';
  const status = attachment.status ?? '';
  const meta = statusMeta(status);
  const tone =
    meta.tone === 'mint'
      ? 'border-mint-400/25 bg-mint-400/10 text-mint-300'
      : meta.tone === 'red'
        ? 'border-rose-400/30 bg-rose-500/10 text-rose-300'
        : meta.tone === 'amber'
          ? 'border-amber-400/25 bg-amber-400/10 text-amber-300'
          : 'border-sky-400/20 bg-sky-400/10 text-sky-300';
  const href =
    kind === 'withdrawal' && attachment.id
      ? `/dashboard/withdrawals/${attachment.id}`
      : viewerRole === 'staff'
        ? '/dashboard/admin'
        : '/dashboard/offers';
  const iconPath = kind === 'withdrawal' && attachment.ticker ? currencyIconPath(attachment.ticker) : null;
  return (
    <div className="mx-auto w-full max-w-md">
      <div className="rounded-2xl border border-white/[0.08] bg-[#141821] p-3">
        <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
          <Paperclip className="h-3 w-3" />
          {kind === 'withdrawal' ? 'Linked withdrawal' : 'Linked offer submission'}
        </p>
        <div className="mt-2 flex items-center gap-2.5">
          {kind === 'withdrawal' && iconPath && attachment.ticker ? (
            <CryptoIcon src={iconPath} ticker={attachment.ticker} network={attachment.network} alt={`${attachment.ticker} logo`} size={26} />
          ) : (
            <span className="grid h-7 w-7 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-slate-300">
              <Paperclip className="h-3.5 w-3.5" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="num truncate text-sm font-semibold tabular-nums text-white">
              {kind === 'withdrawal'
                ? `${formatCents(Number(attachment.amountCents ?? 0))} · ${attachment.ticker ?? ''}${attachment.network ? ` on ${attachment.network}` : ''}`
                : attachment.title ?? 'Offer submission'}
            </p>
            <p className="truncate text-[10.5px] text-slate-500">
              {kind === 'withdrawal' ? attachment.title ?? 'Withdrawal' : attachment.subtitle ?? 'Offer'}
              {attachment.id ? ` · ${String(attachment.id).slice(0, 8).toUpperCase()}` : ''}
            </p>
          </div>
          {status && (
            <span className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${tone}`}>
              {meta.label}
            </span>
          )}
        </div>
        {href && (
          <Link
            href={href}
            className="press mt-2.5 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 text-[11px] font-semibold text-mint-300 transition hover:border-mint-400/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
          >
            Open record <ExternalLink className="h-3 w-3" />
          </Link>
        )}
      </div>
    </div>
  );
}

function typingPrefix(person: ThreadTyping): string {
  if (person.mode === 'internal_note') return '';
  if (person.role === 'owner') return '👑 ';
  if (person.role && person.role !== 'user' && person.role !== 'system') return '🛡️ ';
  return '';
}

export function LiveChatThread({
  messages,
  viewerRole,
  currentUserId,
  presence,
  typing,
  className = '',
}: {
  messages: SupportMessage[];
  viewerRole: 'staff' | 'user';
  currentUserId: string | null;
  presence?: SupportPresence[];
  typing: ThreadTyping[];
  className?: string;
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [atBottom, setAtBottom] = useState(true);
  const [notesOnly, setNotesOnly] = useState(false);
  const internalCount = useMemo(
    () => messages.filter((message) => message.messageType === 'internal_note').length,
    [messages],
  );
  const visibleMessages = useMemo(() => {
    if (viewerRole !== 'staff') return messages;
    if (notesOnly) {
      return messages.filter(
        (message) => message.messageType === 'internal_note' || message.messageType === 'system_event',
      );
    }
    return messages;
  }, [messages, notesOnly, viewerRole]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !atBottom) return;
    const frame = window.requestAnimationFrame(() => {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [visibleMessages.length, typing.length, atBottom, notesOnly]);

  function onScroll() {
    const el = scrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    setAtBottom(distance < 90);
  }

  function scrollToBottom() {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    setAtBottom(true);
  }

  const onlineUserIds = new Set(presence?.filter((p) => p.typingMode !== 'internal_note').map((p) => p.userId) ?? []);

  return (
    <div className={`flex min-h-[220px] flex-1 flex-col sm:min-h-[260px] ${className}`}>
      {viewerRole === 'staff' && internalCount > 0 && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.06] bg-amber-500/[0.04] px-3 py-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-amber-200/90">
            <Lock className="h-3 w-3" /> {internalCount} internal {internalCount === 1 ? 'note' : 'notes'} on this ticket
          </span>
          <button
            type="button"
            onClick={() => setNotesOnly((value) => !value)}
            className={`press inline-flex min-h-[36px] items-center rounded-lg border px-2.5 text-[10.5px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b] ${
              notesOnly
                ? 'border-amber-400/35 bg-amber-400/15 text-amber-200'
                : 'border-white/10 bg-white/[0.03] text-slate-300 hover:text-white'
            }`}
            aria-pressed={notesOnly}
          >
            {notesOnly ? 'Show all messages' : `Notes Only (${internalCount})`}
          </button>
        </div>
      )}

      <div className="relative min-h-0 flex-1">
        <div
          ref={scrollRef}
          onScroll={onScroll}
          className="h-full min-h-0 overflow-y-auto overscroll-contain px-3 py-4 sm:px-4"
          role="log"
          aria-live="polite"
          aria-label="Conversation messages"
        >
          {visibleMessages.length === 0 && typing.length === 0 ? (
            <div className="flex min-h-full items-center justify-center">
              <div className="mx-auto max-w-sm rounded-2xl border border-dashed border-white/10 p-6 text-center">
                <p className="text-xs font-medium text-slate-300">No messages yet</p>
                <p className="mt-1 text-[11px] text-slate-500">
                  {viewerRole === 'staff' ? 'Send the first reply to take the chat.' : 'Write below and support will see it live.'}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex min-h-full flex-col">
              <div className="mt-auto flex flex-col gap-3">
                {visibleMessages.map((message) => {
                  if (message.messageType === 'system_event') {
                    const joined = /joined the chat|assigned|Status changed|Priority|reopened|unassigned/i.test(message.body);
                    const isJoin = /joined the chat/i.test(message.body);
                    return (
                      <div key={message.id} className="my-2 flex justify-center">
                        <span className="inline-flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.04] px-3 py-1 text-center text-xs leading-snug text-slate-300">
                          {isJoin ? (
                            <Crown className="h-3 w-3 shrink-0 text-gold" />
                          ) : joined ? (
                            <Info className="h-3 w-3 shrink-0 text-slate-400" />
                          ) : (
                            <Info className="h-3 w-3 shrink-0 text-slate-400" />
                          )}
                          <span className="break-words">{message.body}</span>
                          <span className="shrink-0 text-[10px] tabular-nums text-slate-500">{formatDateTime(message.createdAt)}</span>
                        </span>
                      </div>
                    );
                  }

                  if (message.messageType === 'context_card') {
                    return (
                      <div key={message.id} className="space-y-1">
                        <ContextCard message={message} viewerRole={viewerRole} />
                        <p className="text-center text-[10px] tabular-nums text-slate-400">{formatDateTime(message.createdAt)}</p>
                      </div>
                    );
                  }

                  if (message.messageType === 'internal_note') {
                    return (
                      <div key={message.id} className="mx-auto w-full max-w-2xl">
                        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.09] p-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.08em] text-amber-300">
                              <Lock className="h-2.5 w-2.5" /> Internal staff note · Hidden from user
                            </span>
                            <span className="text-[10px] tabular-nums text-amber-200/80">
                              {message.senderName} · {formatDateTime(message.createdAt)}
                            </span>
                          </div>
                          <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-amber-50/90">{message.body}</p>
                        </div>
                      </div>
                    );
                  }

                  const isStaffSender = message.senderRole !== 'user' && message.senderRole !== 'system';
                  const isOwn = Boolean(currentUserId && message.senderId === currentUserId);
                  const alignRight = viewerRole === 'staff' ? isStaffSender : isOwn || isStaffSender;
                  const bubbleTone = isStaffSender
                    ? 'border-emerald-500/25 bg-emerald-500/[0.12] text-slate-100'
                    : 'border-white/[0.07] bg-[#141821] text-slate-200';
                  const showReceipt =
                    message.messageType === 'text' &&
                    ((viewerRole === 'staff' && isStaffSender) || isOwn);
                  return (
                    <div key={message.id} className={`flex gap-2 ${alignRight ? 'flex-row-reverse' : 'flex-row'}`}>
                      <Avatar
                        name={message.senderName}
                        seed={isStaffSender ? (message.senderRole === 'owner' ? 'gold' : 'mint') : 'plum'}
                        size={28}
                      />
                      <div className={`min-w-0 max-w-[85%] sm:max-w-[76%] ${alignRight ? 'items-end text-right' : 'items-start'}`}>
                        <div className={`flex flex-wrap items-center gap-1.5 ${alignRight ? 'justify-end' : ''}`}>
                          <span className="text-[10.5px] font-semibold text-slate-300">
                            {message.senderName}
                            {isOwn ? ' (you)' : ''}
                          </span>
                          {viewerRole === 'staff' && !isStaffSender && onlineUserIds.has(message.senderId ?? '') && (
                            <span className="h-1.5 w-1.5 rounded-full bg-mint-400" title="Online" />
                          )}
                          <RoleBadge role={message.senderRole} />
                          <span className="text-[9.5px] tabular-nums text-slate-500">{formatDateTime(message.createdAt)}</span>
                        </div>
                        <div
                          className={`mt-1 inline-block rounded-2xl border px-3.5 py-2.5 text-left text-[13px] leading-relaxed shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] ${bubbleTone}`}
                        >
                          <p className="whitespace-pre-wrap break-words">{message.body}</p>
                        </div>
                        <div className={`mt-1 flex items-center gap-1 text-[9.5px] ${alignRight ? 'justify-end' : ''}`}>
                          {message.optimistic === 'sending' ? (
                            <span className="text-slate-500">Sending…</span>
                          ) : message.optimistic === 'failed' ? (
                            <span className="text-rose-300">Not sent</span>
                          ) : showReceipt ? (
                            message.readAt ? (
                              <span className="inline-flex items-center gap-0.5 text-mint-300/80">
                                <CheckCheck className="h-3 w-3" /> Seen
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-0.5 text-slate-500">
                                <Check className="h-3 w-3" /> Sent
                              </span>
                            )
                          ) : null}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {typing.length > 0 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-wrap items-center justify-center gap-2 bg-gradient-to-t from-[#07080C] via-[#07080C]/90 to-transparent px-3 pb-2 pt-8">
            {typing.map((person, index) => {
              const internal = person.mode === 'internal_note';
              return (
                <div
                  key={`${person.id ?? person.name}-${index}`}
                  className={`inline-flex max-w-full items-center gap-2 rounded-2xl border px-2.5 py-2 text-[11px] shadow-lg backdrop-blur ${
                    internal
                      ? 'border-amber-500/25 bg-[#14110c]/95 text-amber-200'
                      : 'border-white/[0.08] bg-[#0E1117]/95 text-slate-300'
                  }`}
                >
                  <Avatar name={person.name} seed={internal ? 'gold' : 'mint'} size={22} />
                  <TypingDots tone={internal ? 'amber' : 'mint'} />
                  <span className="truncate">
                    {typingPrefix(person)}
                    {person.name} is typing{internal ? ' an internal note' : ''}…
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {!atBottom && (
          <button
            type="button"
            onClick={scrollToBottom}
            className={`press absolute left-1/2 z-20 inline-flex min-h-9 -translate-x-1/2 items-center gap-1.5 rounded-full border border-mint-400/30 bg-[#0E1117] px-3 text-[11px] font-semibold text-mint-200 shadow-lg ${
              typing.length > 0 ? 'bottom-20' : 'bottom-3'
            }`}
          >
            <ArrowDown className="h-3.5 w-3.5" /> New messages
          </button>
        )}
      </div>
    </div>
  );
}
