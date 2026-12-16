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
      className={`relative border-t px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-2.5 sm:px-4 ${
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

      {quickChips.length > 0 && (
        <div className="mb-2 flex gap-1.5 overflow-x-auto pb-0.5">
          {quickChips.map((macro) => (
            <button
              key={macro.id}
              type="button"
              onClick={() => applyMacro(macro)}
              className="press inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2 text-[10.5px] text-slate-300 transition hover:border-mint-400/30 hover:text-mint-200"
              title={macro.title}
            >
              <Terminal className="h-3 w-3" /> {macro.shortcut}
            </button>
          ))}
        </div>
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

      <div className="mb-2 flex items-center gap-1.5">
        <div className="flex rounded-xl border border-white/[0.08] bg-[#0E1117] p-0.5">
          <button
            type="button"
            onClick={() => onModeChange('reply')}
            className={`press inline-flex min-h-[44px] items-center gap-1.5 rounded-[10px] px-3 text-[11px] font-semibold transition ${
              !internal ? 'bg-mint-500/[0.14] text-mint-200' : 'text-slate-400 hover:text-white'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" /> Public Reply
          </button>
          <button
            type="button"
            onClick={() => onModeChange('internal_note')}
            className={`press inline-flex min-h-[44px] items-center gap-1.5 rounded-[10px] px-3 text-[11px] font-semibold transition ${
              internal ? 'bg-amber-500/15 text-amber-200' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Lock className="h-3.5 w-3.5" /> Internal Note
          </button>
        </div>
        <span className="ml-auto hidden text-[10px] text-slate-600 sm:inline">
          Enter sends · Shift+Enter newline · / macros
        </span>
      </div>

      <div
        className={`overflow-hidden rounded-2xl border shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] ${
          internal ? 'border-amber-500/30 bg-[#1A1610]' : 'border-white/[0.09] bg-[#141821]'
        }`}
      >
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
          className={`block max-h-40 min-h-[56px] w-full resize-y bg-transparent px-3.5 py-3 text-xs leading-relaxed outline-none placeholder:text-slate-500 ${
            internal ? 'text-amber-50' : 'text-slate-100'
          }`}
        />
        <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] px-2.5 py-2">
          <div className="flex min-w-0 items-center gap-1.5 text-[10px] text-slate-500">
            {internal ? (
              <span className="inline-flex items-center gap-1 text-amber-300/90">
                <Lock className="h-3 w-3" /> Only staff can see this note
              </span>
            ) : (
              <span className="inline-flex items-center gap-1">
                <MessageSquare className="h-3 w-3" /> Visible to the user
              </span>
            )}
            {macroStatus && (
              <span className="rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-slate-400">
                sets status: {macroStatus.replace('_', ' ')}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => void submit()}
            disabled={sending || !text.trim()}
            className={`press inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
              internal
                ? 'border border-amber-400/35 bg-amber-400/15 text-amber-100 hover:bg-amber-400/20'
                : 'btn-primary'
            }`}
          >
            {sending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : internal ? (
              <Lock className="h-3.5 w-3.5" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            {internal ? 'Add Internal Note' : 'Send Reply'}
            <CornerDownLeft className="hidden h-3 w-3 opacity-70 sm:inline" />
          </button>
        </div>
      </div>
    </div>
  );
}
