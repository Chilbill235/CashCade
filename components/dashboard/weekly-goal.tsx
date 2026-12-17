'use client';

import { useState } from 'react';
import { Check, Loader2, Pencil, Target, X } from '@/components/icons';
import { useLive } from '@/components/live-provider';
import { Progress } from '@/components/ui';
import { formatCents, parseUsdToCents } from '@/lib/format';

const PRESETS = [500, 1_000, 2_500, 5_000];

export function WeeklyGoal() {
  const { snapshot, refresh, toast } = useLive();
  const goal = snapshot.weeklyGoalCents;
  const week = snapshot.stats.weekCents;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(goal ? String(Math.round(goal / 100)) : '10');
  const [saving, setSaving] = useState(false);

  const percent = goal > 0 ? Math.min(100, Math.round((week / goal) * 100)) : 0;
  const remaining = Math.max(0, goal - week);

  async function save(cents: number) {
    setSaving(true);
    try {
      const response = await fetch('/api/prefs', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ weeklyGoalCents: cents }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(data?.error ?? 'Could not save your goal.', 'error');
        return;
      }
      await refresh();
      setEditing(false);
      toast(cents > 0 ? `7-day goal set to ${formatCents(cents)}.` : '7-day goal cleared.', 'success', 'Earnings goal');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-label="Weekly earnings goal" className="card p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gold/10 text-gold">
          <Target className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="label">7-day goal</p>
          <p className="num mt-0.5 text-sm font-semibold tabular-nums text-white">
            {goal > 0 ? (
              <>
                {formatCents(week)} <span className="font-normal text-slate-500">of {formatCents(goal)}</span>
              </>
            ) : (
              'No goal set yet'
            )}
          </p>
        </div>

        {goal > 0 && (
          <span
            className={`pill ${
              percent >= 100
                ? 'border-mint-400/30 bg-mint-400/10 text-mint-300'
                : 'border-white/10 bg-white/[0.04] text-slate-400'
            }`}
          >
            {percent >= 100 ? (
              <>
                <Check className="h-3 w-3" /> reached
              </>
            ) : (
              `${formatCents(remaining)} to go`
            )}
          </span>
        )}

        <button
          type="button"
          onClick={() => setEditing((value) => !value)}
          className="btn-ghost btn-sm ml-auto h-10 min-h-10 rounded-xl"
          aria-expanded={editing}
        >
          {editing ? <X className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
          {editing ? 'Cancel' : goal > 0 ? 'Edit goal' : 'Set goal'}
        </button>
      </div>

      {goal > 0 && (
        <div className="mt-3">
          <Progress value={percent} tone="gold" ariaLabel="Weekly earning goal progress" />
          <p className="mt-2 text-[10px] tabular-nums text-slate-400">
            {percent}% of target · rolling 7-day earnings · saved to your account
          </p>
        </div>
      )}

      {editing && (
        <div className="mt-4 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
          <p className="text-[11px] text-slate-400">Pick a target or enter your own. It syncs across every device.</p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {PRESETS.map((cents) => (
              <button
                key={cents}
                type="button"
                onClick={() => void save(cents)}
                disabled={saving}
                className={`rounded-full border px-3 py-1.5 text-[11px] font-medium transition disabled:opacity-50 ${
                  goal === cents
                    ? 'border-gold/50 bg-gold/10 text-gold'
                    : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-gold/40 hover:text-gold'
                }`}
              >
                {formatCents(cents)}
              </button>
            ))}
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const cents = parseUsdToCents(draft);
              if (cents <= 0) {
                toast('Enter an amount above $0.', 'error');
                return;
              }
              void save(cents);
            }}
            className="mt-2.5 flex items-center gap-2"
          >
            <div className="relative flex-1">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-500">
                $
              </span>
              <input
                value={draft}
                onChange={(event) => setDraft(event.target.value.replace(/[^0-9.]/g, ''))}
                inputMode="decimal"
                aria-label="Custom goal in dollars"
                className="input py-1.5 pl-7 text-xs"
                placeholder="25"
              />
            </div>
            <button type="submit" disabled={saving} className="btn-primary btn-sm">
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
              Save
            </button>
            {goal > 0 && (
              <button
                type="button"
                onClick={() => void save(0)}
                disabled={saving}
                className="btn-ghost btn-sm text-slate-400"
              >
                Clear
              </button>
            )}
          </form>
        </div>
      )}
    </section>
  );
}
