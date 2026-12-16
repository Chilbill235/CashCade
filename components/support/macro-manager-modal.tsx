'use client';

import { useState } from 'react';
import { Loader2, Plus, Save, Trash2, X } from '@/components/icons';
import { STATUS_LABEL } from '@/lib/support-format';
import type { SupportMacro, TicketStatus } from '@/lib/support-types';

export function MacroManagerModal({
  macros,
  onClose,
  onSaved,
}: {
  macros: SupportMacro[];
  onClose: () => void;
  onSaved: (macros: SupportMacro[]) => void;
}) {
  const [items, setItems] = useState<SupportMacro[]>(macros);
  const [selectedId, setSelectedId] = useState<string | null>(macros[0]?.id ?? null);
  const selected = items.find((item) => item.id === selectedId) ?? null;
  const [creating, setCreating] = useState(items.length === 0);
  const [shortcut, setShortcut] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('General');
  const [bodyTemplate, setBodyTemplate] = useState('');
  const [setStatus, setSetStatus] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function edit(item: SupportMacro) {
    setSelectedId(item.id);
    setCreating(false);
    setShortcut(item.shortcut);
    setTitle(item.title);
    setCategory(item.category);
    setBodyTemplate(item.bodyTemplate);
    setSetStatus(item.setStatus ?? '');
    setError(null);
  }

  function startNew() {
    setSelectedId(null);
    setCreating(true);
    setShortcut('/');
    setTitle('');
    setCategory('General');
    setBodyTemplate('Hi {{user.name}}, ');
    setSetStatus('');
    setError(null);
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const payload = {
        shortcut,
        title,
        category,
        bodyTemplate,
        setStatus: (setStatus || null) as TicketStatus | null,
      };
      const response = await fetch(creating || !selectedId ? '/api/support/macros' : `/api/support/macros/${selectedId}`, {
        method: creating || !selectedId ? 'POST' : 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.error ?? 'Could not save macro.');
        return;
      }
      const macro = data.macro as SupportMacro;
      const next = creating || !selectedId
        ? [...items, macro].sort((a, b) => a.category.localeCompare(b.category) || a.shortcut.localeCompare(b.shortcut))
        : items.map((item) => (item.id === macro.id ? macro : item));
      setItems(next);
      onSaved(next);
      setCreating(false);
      setSelectedId(macro.id);
      setShortcut(macro.shortcut);
      setTitle(macro.title);
      setCategory(macro.category);
      setBodyTemplate(macro.bodyTemplate);
      setSetStatus(macro.setStatus ?? '');
    } catch {
      setError('Network error while saving.');
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/support/macros/${id}`, { method: 'DELETE' });
      if (!response.ok) {
        setError('Could not delete that macro.');
        return;
      }
      const next = items.filter((item) => item.id !== id);
      setItems(next);
      onSaved(next);
      if (next[0]) edit(next[0]);
      else startNew();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm" role="dialog" aria-modal="true">
      <div className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0E1117] shadow-2xl">
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] px-4 py-3">
          <div>
            <p className="label">Canned replies</p>
            <h2 className="h-display text-base font-semibold text-white">Macro Studio</h2>
          </div>
          <button type="button" onClick={onClose} className="press grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-slate-400 hover:text-white" aria-label="Close macros">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 sm:grid-cols-[220px_minmax(0,1fr)]">
          <div className="flex min-h-0 flex-col border-b border-white/[0.07] sm:border-b-0 sm:border-r">
            <div className="max-h-44 flex-1 space-y-1 overflow-y-auto p-2 sm:max-h-none">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => edit(item)}
                  className={`w-full rounded-xl border px-2.5 py-2 text-left transition ${
                    selectedId === item.id && !creating
                      ? 'border-mint-400/30 bg-mint-400/10'
                      : 'border-transparent hover:border-white/10 hover:bg-white/[0.03]'
                  }`}
                >
                  <p className="truncate text-xs font-semibold text-white">{item.title}</p>
                  <p className="truncate font-mono text-[10.5px] text-mint-300/80">{item.shortcut}</p>
                </button>
              ))}
            </div>
            <div className="border-t border-white/[0.07] p-2">
              <button type="button" onClick={startNew} className="btn-ghost min-h-[44px] w-full justify-center text-xs">
                <Plus className="h-3.5 w-3.5" /> New macro
              </button>
            </div>
          </div>

          <div className="min-h-0 space-y-3 overflow-y-auto p-4">
            {error && <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">{error}</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="macro-shortcut">Shortcut</label>
                <input id="macro-shortcut" className="input mt-1.5 font-mono text-xs" value={shortcut} onChange={(e) => setShortcut(e.target.value)} placeholder="/tx-check" />
              </div>
              <div>
                <label className="label" htmlFor="macro-title">Title</label>
                <input id="macro-title" className="input mt-1.5 text-xs" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Payout status check" />
              </div>
              <div>
                <label className="label" htmlFor="macro-category">Category</label>
                <input id="macro-category" className="input mt-1.5 text-xs" value={category} onChange={(e) => setCategory(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="macro-status">Auto status (optional)</label>
                <select id="macro-status" className="input mt-1.5 text-xs" value={setStatus} onChange={(e) => setSetStatus(e.target.value)}>
                  <option value="">Keep status</option>
                  {(Object.keys(STATUS_LABEL) as TicketStatus[]).map((status) => (
                    <option key={status} value={status}>{STATUS_LABEL[status]}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="label" htmlFor="macro-body">Message template</label>
              <textarea
                id="macro-body"
                className="input mt-1.5 min-h-36 text-xs leading-relaxed"
                value={bodyTemplate}
                onChange={(e) => setBodyTemplate(e.target.value)}
              />
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
                Variables: <code className="font-mono text-mint-300/80">{'{{user.name}}'}</code>,{' '}
                <code className="font-mono text-mint-300/80">{'{{user.balance}}'}</code>,{' '}
                <code className="font-mono text-mint-300/80">{'{{ticket.number}}'}</code>,{' '}
                <code className="font-mono text-mint-300/80">{'{{agent.name}}'}</code>,{' '}
                <code className="font-mono text-mint-300/80">{'{{agent.role}}'}</code>,{' '}
                <code className="font-mono text-mint-300/80">{'{{withdrawal.amount}}'}</code>,{' '}
                <code className="font-mono text-mint-300/80">{'{{withdrawal.network}}'}</code>,{' '}
                <code className="font-mono text-mint-300/80">{'{{withdrawal.status}}'}</code>,{' '}
                <code className="font-mono text-mint-300/80">{'{{site.name}}'}</code>
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {selectedId && !creating ? (
                <button type="button" onClick={() => void remove(selectedId)} disabled={busy} className="press inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 text-xs font-medium text-rose-300">
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              ) : <span />}
              <div className="flex gap-2">
                <button type="button" onClick={startNew} className="btn-ghost min-h-[44px] px-3 text-xs">Reset</button>
                <button type="button" onClick={() => void save()} disabled={busy} className="btn-primary min-h-[44px] px-4 text-xs">
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  {creating || !selectedId ? 'Create macro' : 'Save changes'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
