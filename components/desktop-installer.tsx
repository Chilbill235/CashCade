'use client';

import { useState } from 'react';
import {
  ArrowRight,
  Check,
  Download,
  HardDrive,
  Monitor,
  ShieldCheck,
  Sparkles,
  type IconComponent,
} from '@/components/icons';
import {
  DESKTOP_APP_VERSION,
  DESKTOP_DOWNLOAD_URLS,
  DESKTOP_EDITIONS,
  type DesktopEditionId,
} from '@/lib/desktop-downloads';

const EDITION_FEATURES: Record<DesktopEditionId, string[]> = {
  installer: [
    'Start Menu shortcut',
    'Setup screen for shortcuts, startup, tray and alerts',
    'Uninstall entry in Windows Settings',
    'Recommended for most PCs',
  ],
  portable: [
    'One .exe file — no installation',
    'Runs from any folder or USB drive',
    'No shortcuts or uninstall entry',
    'Setup screen on first launch',
  ],
};

export function DesktopInstaller({ compact = false }: { compact?: boolean }) {
  const [edition, setEdition] = useState<DesktopEditionId>('installer');
  const [confirmed, setConfirmed] = useState(false);
  const selected = DESKTOP_EDITIONS[edition];

  return (
    <div
      className={`relative overflow-hidden rounded-3xl border border-mint-400/20 bg-gradient-to-br from-mint-400/[0.09] via-[#0b1118] to-plum-500/[0.08] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),0_26px_60px_-38px_rgba(78,242,192,0.65)] ${
        compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'
      }`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-mint-400/70 to-transparent"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-mint-400/[0.08] blur-3xl"
      />

      <div className="relative flex items-start gap-3.5">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-mint-400/30 bg-mint-400/15 text-mint-300 shadow-[0_14px_30px_-18px_rgba(78,242,192,0.9)]">
          <Monitor className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-base font-bold text-white">Cashcade for Windows</p>
            <span className="rounded-full border border-mint-400/25 bg-mint-400/10 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-mint-300">
              v{DESKTOP_APP_VERSION}
            </span>
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-slate-400">
              Windows 10 / 11 · 64-bit
            </span>
          </div>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-400">
            Native Windows toasts, tray alerts and a global quick-show shortcut. App setup choices — shortcuts,
            startup, tray and notifications — are all inside the Windows setup screen.
          </p>
        </div>
      </div>

      <div className="relative mt-4 grid gap-2.5 sm:grid-cols-2">
        {(Object.keys(DESKTOP_EDITIONS) as DesktopEditionId[]).map((id) => {
          const item = DESKTOP_EDITIONS[id];
          const Icon: IconComponent = id === 'portable' ? HardDrive : Monitor;
          const active = edition === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setEdition(id);
                setConfirmed(false);
              }}
              aria-pressed={active}
              className={`group relative overflow-hidden rounded-2xl border p-3.5 text-left transition-all ${
                active
                  ? 'border-mint-400/50 bg-mint-400/[0.10] shadow-[0_0_0_1px_rgba(78,242,192,0.25),0_16px_34px_-24px_rgba(78,242,192,0.85)]'
                  : 'border-white/[0.08] bg-[#0b0f16]/70 hover:border-white/[0.2] hover:bg-white/[0.04]'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <span
                  className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl border ${
                    active
                      ? 'border-mint-400/35 bg-mint-400/15 text-mint-300'
                      : 'border-white/[0.08] bg-white/[0.03] text-slate-300'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-[13px] font-bold text-white">
                    {item.label}
                    {active && <Check className="h-3.5 w-3.5 text-mint-300" />}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {item.sizeLabel} · {item.recommendation}
                  </p>
                </div>
                <span
                  className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border ${
                    active ? 'border-mint-400 bg-mint-400 text-[#04130D]' : 'border-white/20'
                  }`}
                >
                  {active && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                </span>
              </div>
              <ul className="mt-2.5 space-y-1">
                {EDITION_FEATURES[id].map((feature) => (
                  <li key={feature} className="flex items-start gap-1.5 text-[10.5px] leading-snug text-slate-400">
                    <Check className="mt-0.5 h-2.5 w-2.5 shrink-0 text-mint-300/80" />
                    {feature}
                  </li>
                ))}
              </ul>
            </button>
          );
        })}
      </div>

      <div className="relative mt-3 rounded-2xl border border-white/[0.07] bg-black/25 p-3">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-200">
          <Sparkles className="h-3.5 w-3.5 text-mint-300" /> Setup is inside the app
        </p>
        <p className="mt-1 text-[10.5px] leading-relaxed text-slate-500">
          On first launch the Cashcade setup screen asks how to set up shortcuts, Windows startup, tray behaviour,
          notifications, the quick-show shortcut and hardware acceleration. You can change everything later from the
          tray menu or Settings.
        </p>
      </div>

      <button
        type="button"
        role="checkbox"
        aria-checked={confirmed}
        onClick={() => setConfirmed((value) => !value)}
        className="relative mt-3 flex w-full items-start gap-2.5 rounded-2xl border border-amber-400/20 bg-amber-400/[0.05] px-3 py-2.5 text-left transition hover:bg-amber-400/[0.09]"
      >
        <span
          className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-md border transition ${
            confirmed ? 'border-amber-400 bg-amber-400 text-[#1A1203]' : 'border-amber-400/40 bg-transparent'
          }`}
        >
          {confirmed && <Check className="h-3 w-3 stroke-[3]" />}
        </span>
        <span className="text-[10.5px] leading-relaxed text-amber-100/85">
          I understand Windows SmartScreen may warn about this unsigned build. I will choose{' '}
          <span className="font-semibold">More info → Run anyway</span> if it does.
        </span>
      </button>

      {confirmed ? (
        <a
          href={DESKTOP_DOWNLOAD_URLS[edition]}
          download={selected.file}
          className="btn-primary relative mt-3 min-h-[52px] w-full justify-center rounded-2xl py-3.5 text-sm"
        >
          <Download className="h-4 w-4" />
          Download {selected.label} · {selected.sizeLabel}
          <ArrowRight className="h-4 w-4" />
        </a>
      ) : (
        <div className="relative mt-3 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-white/12 bg-white/[0.02] px-3 py-3 text-center text-[11px] text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-mint-300/70" />
          Tick the confirmation above to unlock the download.
        </div>
      )}

      <div className="relative mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[10px] leading-relaxed text-slate-500">
          Direct download from GitHub Releases. If your browser blocks the file, open the link in a new tab.
        </p>
        <a
          href={DESKTOP_DOWNLOAD_URLS[edition]}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[10.5px] font-semibold text-mint-300 hover:text-mint-200"
        >
          Open direct link ↗
        </a>
      </div>
    </div>
  );
}
