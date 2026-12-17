'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CornerDownLeft, Loader2, Lock, MessageSquare, Send, Terminal } from '@/components/icons';
import { resolveMacro, supportRoleLabel, type MacroVars } from '@/lib/support-format';
import type { SupportMacro, TicketStatus, TypingMode } from '@/lib/support-types';
import { useTypingHeartbeat } from './use-live-support';

export type ComposerMode = 'reply' | 'internal_note';

export function AgentComposerDock({
  ticketId,
  macros,
  mode,
  onModeChange,
  vars,
  collision,
  otherTyping,
  onSend,
  focusSignal,
}: {
  ticketId: string;
  macros: SupportMacro[];
  mode: ComposerMode;
  onModeChange: (mode: ComposerMode) => void;
  vars: MacroVars;
  /** Another staff member currently typing a public reply. */
  collision: Array<{ name: string; role: string }>;
  /** Other staff typing internal notes (quiet banner). */
  otherTyping: Array<{ name: string; role: string; mode: TypingMode }>;
  onSend: (body: string, messageType: 'text' | 'internal_note', setStatus?: TicketStatus | null) => Promise<boolean>;
  focusSignal?: { mode: ComposerMode; seq: number } | null;
}) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [macroStatus, setMacroStatus] = useState<TicketStatus | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [dismissedSlash, setDismissedSlash] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const heartbeatMode: TypingMode = mode === 'internal_note' ? 'internal_note' : 'reply';
  const { notifyTyping, stopTyping } = useTypingHeartbeat({ ticketId, mode: heartbeatMode });

  useEffect(() => {
    if (!focusSignal) return;
    onModeChange(focusSignal.mode);
    requestAnimationFrame(() => textareaRef.current?.focus());
  }, [focusSignal, onModeChange]);

  // Auto-grow between one line and 120px so the dock stays compact.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(120, Math.max(44, el.scrollHeight))}px`;
  }, [text]);

  const firstToken = text.trimStart().split(/\s/)[0] ?? '';
  const slashActive = firstToken.startsWith('/') && !dismissedSlash && !text.includes('\n');
  const filteredMacros = useMemo(() => {
    if (!slashActive) return [] as SupportMacro[];
    const query = firstToken.toLowerCase();
    return macros.filter(
      (macro) => macro.shortcut.toLowerCase().startsWith(query) || macro.title.toLowerCase().includes(query.slice(1)),
    );
  }, [macros, slashActive, firstToken]);
  const popoverOpen = slashActive && filteredMacros.length > 0;
  const quickChips = macros.slice(0, 4);

  useEffect(() => {
    setActiveIndex(0);
  }, [firstToken]);

  function applyMacro(macro: SupportMacro) {
    setText(resolveMacro(macro.bodyTemplate, vars));
    setMacroStatus(macro.setStatus ?? null);
    setDismissedSlash(true);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });
  }

  function handleChange(value: string) {
    setText(value);
    if (!value.startsWith('/') || value.length <= 1) setDismissedSlash(false);
    if (value.trim().length > 0) notifyTyping();
    else stopTyping();
  }

  function openMacroList() {
    setDismissedSlash(false);
    setText((current) => (current.startsWith('/') ? current : `/${current}`));
    requestAnimationFrame(() => textareaRef.current?.focus());
  }

  async function submit() {
    const body = text.trim();
    if (!body || sending) return;
    if (popoverOpen) {
      applyMacro(filteredMacros[Math.min(activeIndex, filteredMacros.length - 1)]);
      return;
    }
    setSending(true);
    stopTyping();
    try {
      const ok = await onSend(body, mode === 'internal_note' ? 'internal_note' : 'text', macroStatus);
      if (ok) {
        setText('');
        setMacroStatus(null);
        setDismissedSlash(false);
      }
    } finally {
      setSending(false);
      requestAnimationFrame(() => textareaRef.current?.focus());
    }
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (popoverOpen) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex((index) => (index + 1) % filteredMacros.length);
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex((index) => (index - 1 + filteredMacros.length) % filteredMacros.length);
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();
        applyMacro(filteredMacros[Math.min(activeIndex, filteredMacros.length - 1)]);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        setDismissedSlash(true);
        return;
      }
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void submit();
    }
  }

  const internal = mode === 'internal_note';

  return (
    <div
      className={`relative shrink-0 border-t px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2 sm:px-4 ${
        internal ? 'border-amber-500/25 bg-[#14110c]' : 'border-white/[0.07] bg-[#0B0D13]'
      }`}
    >
      {collision.length > 0 && (
        <div className="mb-2 flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-400/[0.08] px-3 py-2 text-[11px] leading-snug text-amber-200">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            {collision.map((person) => `${person.name} (${supportRoleLabel(person.role)})`).join(', ')} is currently
            typing a reply to this user
          </span>
        </div>
      )}
      {otherTyping.length > 0 && collision.length === 0 && (
        <p className="mb-2 text-[10.5px] text-amber-300/80">
          {otherTyping.map((person) => `${person.name} (${supportRoleLabel(person.role)})`).join(', ')} writing an
          internal note…
        </p>
      )}

      {popoverOpen && (
        <div
          className="absolute bottom-full left-3 right-3 z-30 mb-1 max-h-64 overflow-y-auto rounded-2xl border border-white/10 bg-[#0E1117] p-1.5 shadow-2xl sm:left-4 sm:right-4"
          role="listbox"
          aria-label="Macros"
        >
          {filteredMacros.map((macro, index) => (
            <button
              key={macro.id}
              type="button"
              role="option"
              aria-selected={index === activeIndex}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => applyMacro(macro)}
              className={`block w-full rounded-xl px-2.5 py-2 text-left transition ${
                index === activeIndex ? 'bg-mint-400/10' : 'hover:bg-white/[0.04]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white">{macro.title}</span>
                <span className="font-mono text-[10.5px] text-mint-300">{macro.shortcut}</span>
              </div>
              <p className="mt-1 line-clamp-2 text-[10.5px] leading-relaxed text-slate-400">
                {resolveMacro(macro.bodyTemplate, vars)}
              </p>
            </button>
          ))}
        </div>
      )}

      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex shrink-0 items-center rounded-xl border border-white/[0.08] bg-[#0E1117] p-0.5">
          <button
            type="button"
            onClick={() => onModeChange('reply')}
            aria-pressed={!internal}
            className={`press inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b] ${
              !internal ? 'bg-mint-500/[0.14] text-mint-200' : 'text-slate-400 hover:text-white'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Public Reply</span>
            <span className="sm:hidden">Reply</span>
          </button>
          <button
            type="button"
            onClick={() => onModeChange('internal_note')}
            aria-pressed={internal}
            className={`press inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b] ${
              internal ? 'bg-amber-500/15 text-amber-200' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Lock className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Internal Note</span>
            <span className="sm:hidden">Note</span>
          </button>
        </div>

        {quickChips.length > 0 && (
          <div className="no-scrollbar hidden min-w-0 flex-1 items-center justify-end gap-1 overflow-x-auto sm:flex">
            {quickChips.map((macro) => (
              <button
                key={macro.id}
                type="button"
                onClick={() => applyMacro(macro)}
                className="press inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 text-[10px] text-slate-300 transition hover:border-mint-400/30 hover:text-mint-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
                title={macro.title}
              >
                <Terminal className="h-3 w-3" /> {macro.shortcut}
              </button>
            ))}
          </div>
        )}
        {macroStatus && (
          <span className="hidden shrink-0 rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] text-slate-400 lg:inline">
            sets status: {macroStatus.replace('_', ' ')}
          </span>
        )}
      </div>

      <div
        className={`flex items-end gap-1.5 rounded-2xl border p-1.5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] transition focus-within:ring-2 focus-within:ring-mint-400/15 ${
          internal ? 'border-amber-500/30 bg-[#1A1610] focus-within:border-amber-400/60' : 'border-white/[0.08] bg-[#141821] focus-within:border-mint-400/50'
        }`}
      >
        <button
          type="button"
          onClick={openMacroList}
          className="press grid min-h-[44px] min-w-[44px] shrink-0 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-slate-400 transition hover:border-mint-400/30 hover:text-mint-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b] sm:hidden"
          aria-label="Insert macro"
          title="Macros"
        >
          <Terminal className="h-4 w-4" />
        </button>
        <textarea
          ref={textareaRef}
          value={text}
          onChange={(event) => handleChange(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={
            internal
              ? 'Write a private note for the staff team only… (type / for macros)'
              : 'Write a reply to the user… (type / for macros)'
          }
          aria-label={internal ? 'Internal note' : 'Public reply'}
          rows={2}
          className={`block max-h-[120px] min-h-[44px] flex-1 resize-none bg-transparent px-2 py-2 text-xs leading-relaxed outline-none placeholder:text-slate-500 ${
            internal ? 'text-amber-50' : 'text-slate-100'
          }`}
        />
        <button
          type="button"
          onClick={() => void submit()}
          disabled={sending || !text.trim()}
          className={`press inline-flex h-11 min-h-[44px] shrink-0 items-center justify-center gap-1.5 self-end rounded-xl px-3 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b] disabled:cursor-not-allowed disabled:opacity-45 ${
            internal
              ? 'border border-amber-400/35 bg-amber-400/15 text-amber-100 hover:bg-amber-400/20'
              : 'btn-primary'
          }`}
          aria-label={internal ? 'Add internal note' : 'Send reply'}
        >
          {sending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : internal ? (
            <Lock className="h-3.5 w-3.5" />
          ) : (
            <Send className="h-3.5 w-3.5" />
          )}
          <span className="hidden sm:inline">{internal ? 'Add Internal Note' : 'Send Reply'}</span>
          <CornerDownLeft className="hidden h-3 w-3 opacity-70 sm:inline" />
        </button>
      </div>
    </div>
  );
}
