'use client';

import { useEffect, useState } from 'react';
import { Check, Sparkles } from '@/components/icons';

type Appearance = {
  reduceMotion: boolean;
  compact: boolean;
  dimGlow: boolean;
};

const STORAGE_KEY = 'cashcade:appearance';
const DEFAULTS: Appearance = { reduceMotion: false, compact: false, dimGlow: false };

function applyAppearance(value: Appearance) {
  const root = document.documentElement;
  if (value.reduceMotion) root.dataset.reduceMotion = 'true';
  else delete root.dataset.reduceMotion;
  if (value.compact) root.dataset.density = 'compact';
  else delete root.dataset.density;
  if (value.dimGlow) root.dataset.glow = 'off';
  else delete root.dataset.glow;
}

function Choice({
  label,
  description,
  options,
  value,
  onChange,
}: {
  label: string;
  description: string;
  options: Array<{ label: string; value: string }>;
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <div className="border-b border-white/[0.055] py-3 last:border-0">
      <p className="text-[12.5px] font-medium text-white">{label}</p>
      <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{description}</p>
      <div className="mt-2.5 flex gap-2">
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(option.value)}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                active
                  ? 'border-mint-400/45 bg-mint-400/[0.14] text-mint-200 shadow-[0_10px_24px_-18px_rgba(78,242,192,0.8)]'
                  : 'border-white/[0.09] bg-white/[0.03] text-slate-400 hover:border-white/20 hover:text-slate-200'
              }`}
            >
              {active && <Check className="h-3.5 w-3.5" />}
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Look and feel controls stored on this device. */
export function AppearanceSettings() {
  const [value, setValue] = useState<Appearance>(DEFAULTS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<Appearance>;
        const next: Appearance = {
          reduceMotion: Boolean(parsed.reduceMotion),
          compact: Boolean(parsed.compact),
          dimGlow: Boolean(parsed.dimGlow),
        };
        setValue(next);
        applyAppearance(next);
      }
    } catch {
      /* use defaults */
    }
    setLoaded(true);
  }, []);

  function update(patch: Partial<Appearance>) {
    setValue((prev) => {
      const next = { ...prev, ...patch };
      applyAppearance(next);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* private mode */
      }
      return next;
    });
  }

  return (
    <div className="card p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-plum-500/15 text-plum-300">
          <Sparkles className="h-5 w-5" />
        </span>
        <div>
          <p className="text-sm font-semibold text-white">Look and feel</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
            Saved on this device only. Works on phone and PC.
          </p>
        </div>
      </div>

      {loaded && (
        <div className="mt-3">
          <Choice
            label="Motion"
            description="Reduce animations if movement makes the page hard to read."
            value={value.reduceMotion ? 'less' : 'full'}
            onChange={(next) => update({ reduceMotion: next === 'less' })}
            options={[
              { label: 'Full motion', value: 'full' },
              { label: 'Reduce motion', value: 'less' },
            ]}
          />
          <Choice
            label="Card size"
            description="Comfortable gives more room. Compact fits more on one screen."
            value={value.compact ? 'compact' : 'comfortable'}
            onChange={(next) => update({ compact: next === 'compact' })}
            options={[
              { label: 'Comfortable', value: 'comfortable' },
              { label: 'Compact', value: 'compact' },
            ]}
          />
          <Choice
            label="Background glow"
            description="Bright colour glow behind cards. Turn it off for a plain dark look and faster paint."
            value={value.dimGlow ? 'off' : 'on'}
            onChange={(next) => update({ dimGlow: next === 'off' })}
            options={[
              { label: 'On', value: 'on' },
              { label: 'Off', value: 'off' },
            ]}
          />
        </div>
      )}
    </div>
  );
}
