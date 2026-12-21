'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Check,
  Download,
  FolderOpen,
  HardDrive,
  Loader2,
  Minimize2,
  Monitor,
  Power,
  RefreshCw,
  Rocket,
  ShieldCheck,
  type IconComponent,
} from '@/components/icons';
import {
  DESKTOP_APP_VERSION,
  DESKTOP_DOWNLOAD_URLS,
  DESKTOP_EDITIONS,
  type DesktopEditionId,
} from '@/lib/desktop-downloads';

type DownloadState = 'idle' | 'downloading' | 'done' | 'error';

type InstallOption = {
  key: 'desktopShortcut' | 'startWithWindows' | 'minimizeToTray' | 'notifications';
  label: string;
  description: string;
  icon: IconComponent;
  installerOnly?: boolean;
};

const OPTIONS: InstallOption[] = [
  {
    key: 'desktopShortcut',
    label: 'Desktop shortcut',
    description: 'Put a Cashcade shortcut on the Windows desktop.',
    icon: Rocket,
  },
  {
    key: 'startWithWindows',
    label: 'Start with Windows',
    description: 'Open Cashcade at sign-in and stay ready in the tray.',
    icon: Power,
  },
  {
    key: 'minimizeToTray',
    label: 'Keep running in the tray',
    description: 'Closing the window hides it to the system tray so alerts still arrive.',
    icon: Minimize2,
  },
  {
    key: 'notifications',
    label: 'Windows notifications',
    description: 'Native Windows toasts for payouts, offers, login alerts and owner alerts.',
    icon: BellRing,
  },
];

export function DesktopInstaller({ compact = false }: { compact?: boolean }) {
  const [edition, setEdition] = useState<DesktopEditionId | null>(null);
  const [options, setOptions] = useState<Record<InstallOption['key'], boolean>>({
    desktopShortcut: true,
    startWithWindows: false,
    minimizeToTray: true,
    notifications: true,
  });
  const [confirmed, setConfirmed] = useState(false);
  const [state, setState] = useState<DownloadState>('idle');
  const [progress, setProgress] = useState(0);
  const [downloadedMb, setDownloadedMb] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const selected = edition ? DESKTOP_EDITIONS[edition] : null;
  const canDownload = Boolean(edition && confirmed && state !== 'downloading');

  function toggleOption(key: InstallOption['key']) {
    if (edition === 'portable' && key !== 'notifications') return;
    setOptions((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  async function startDownload() {
    if (!edition || !selected) return;
    setState('downloading');
    setProgress(0);
    setDownloadedMb(0);
    setError(null);
    const url = DESKTOP_DOWNLOAD_URLS[edition];
    try {
      const response = await fetch(url, { redirect: 'follow' });
      if (!response.ok || !response.body) throw new Error(`Download server returned ${response.status}.`);
      const total = Number(response.headers.get('content-length')) || selected.approximateBytes;
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          received += value.length;
          setDownloadedMb(received / (1024 * 1024));
          setProgress(Math.min(99, Math.round((received / total) * 100)));
        }
      }
      const blob = new Blob(chunks as BlobPart[], { type: 'application/vnd.microsoft.portable-executable' });
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = selected.file;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
      setProgress(100);
      setDownloadedMb(received / (1024 * 1024));
      setState('done');
    } catch (cause) {
      setState('error');
      setError(
        cause instanceof Error
          ? cause.message
          : 'The browser could not stream the file. Use the direct download link below.',
      );
    }
  }

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-mint-400/25 bg-gradient-to-br from-mint-400/[0.10] via-[#0b1118] to-plum-500/[0.08] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),0_22px_50px_-34px_rgba(78,242,192,0.7)] ${
        compact ? 'p-4' : 'p-4 sm:p-5'
      }`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-mint-400/70 to-transparent"
      />

      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-mint-400/30 bg-mint-400/15 text-mint-300">
          <Monitor className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-bold text-white">Cashcade for Windows</p>
            <span className="rounded-full border border-mint-400/25 bg-mint-400/10 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-mint-300">
              v{DESKTOP_APP_VERSION}
            </span>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
            Pick an edition and setup options first. The Windows app adds native toasts, system tray alerts, a global
            quick-show shortcut and taskbar badges that the website cannot do.
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em]">
        {['1 · Edition', '2 · Options', '3 · Download'].map((label, index) => {
          const active = index === 0 || (index === 1 && edition) || (index === 2 && state !== 'idle');
          return (
            <span
              key={label}
              className={`whitespace-nowrap rounded-full border px-2 py-1 ${
                active
                  ? 'border-mint-400/35 bg-mint-400/10 text-mint-200'
                  : 'border-white/[0.07] bg-white/[0.02] text-slate-500'
              }`}
            >
              {label}
            </span>
          );
        })}
      </div>

      <div className="mt-4">
        <p className="text-[11px] font-semibold text-white">Choose your edition</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {(Object.keys(DESKTOP_EDITIONS) as DesktopEditionId[]).map((id) => {
            const item = DESKTOP_EDITIONS[id];
            const Icon = id === 'portable' ? HardDrive : Monitor;
            const selectedEdition = edition === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setEdition(id);
                  setState('idle');
                  setError(null);
                }}
                aria-pressed={selectedEdition}
                className={`group relative rounded-xl border p-3 text-left transition-all ${
                  selectedEdition
                    ? 'border-mint-400/50 bg-mint-400/[0.10] shadow-[0_0_0_1px_rgba(78,242,192,0.25),0_12px_30px_-22px_rgba(78,242,192,0.8)]'
                    : 'border-white/[0.08] bg-[#0b0f16]/70 hover:border-white/[0.18] hover:bg-white/[0.04]'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg border ${
                      selectedEdition
                        ? 'border-mint-400/35 bg-mint-400/15 text-mint-300'
                        : 'border-white/[0.08] bg-white/[0.03] text-slate-300'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-white">
                      {item.label}
                      {selectedEdition && <Check className="h-3.5 w-3.5 text-mint-300" />}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      {item.sizeLabel} · {item.recommendation}
                    </p>
                  </div>
                </div>
                <p className="mt-2 text-[10.5px] leading-relaxed text-slate-400">{item.description}</p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <p className="text-[11px] font-semibold text-white">Setup options</p>
          {edition === 'portable' && (
            <span className="text-[10px] text-slate-500">Portable keeps only notification choice</span>
          )}
        </div>
        <div className="mt-2 space-y-1.5">
          {OPTIONS.map((option) => {
            const disabled = !edition || (edition === 'portable' && option.key !== 'notifications');
            const checked = options[option.key];
            const Icon = option.icon;
            return (
              <button
                key={option.key}
                type="button"
                role="checkbox"
                aria-checked={checked}
                aria-disabled={disabled}
                onClick={() => toggleOption(option.key)}
                className={`flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition ${
                  disabled
                    ? 'cursor-not-allowed border-white/[0.04] bg-white/[0.01] opacity-45'
                    : checked
                      ? 'border-mint-400/30 bg-mint-400/[0.07] hover:bg-mint-400/[0.11]'
                      : 'border-white/[0.07] bg-[#0b0f16]/60 hover:border-white/[0.15] hover:bg-white/[0.035]'
                }`}
              >
                <span
                  className={`grid h-4 w-4 shrink-0 place-items-center rounded-md border transition ${
                    checked && !disabled
                      ? 'border-mint-400 bg-mint-400 text-[#04130D]'
                      : 'border-white/20 bg-transparent text-transparent'
                  }`}
                >
                  <Check className="h-3 w-3 stroke-[3]" />
                </span>
                <Icon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[11px] font-semibold text-slate-100">{option.label}</span>
                  <span className="block text-[10px] leading-relaxed text-slate-500">{option.description}</span>
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
          The installer shows these same choices before it copies files. You can change them later in Settings or from
          the tray menu.
        </p>
      </div>

      {edition && (
        <button
          type="button"
          role="checkbox"
          aria-checked={confirmed}
          onClick={() => setConfirmed((value) => !value)}
          className="mt-3 flex w-full items-start gap-2.5 rounded-xl border border-amber-400/20 bg-amber-400/[0.05] px-3 py-2.5 text-left transition hover:bg-amber-400/[0.09]"
        >
          <span
            className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-md border transition ${
              confirmed ? 'border-amber-400 bg-amber-400 text-[#1A1203]' : 'border-amber-400/40 bg-transparent text-transparent'
            }`}
          >
            <Check className="h-3 w-3 stroke-[3]" />
          </span>
          <span className="text-[10.5px] leading-relaxed text-amber-100/85">
            I understand Windows SmartScreen may warn about this unsigned build. I will choose{' '}
            <span className="font-semibold">More info → Run anyway</span> if it does.
          </span>
        </button>
      )}

      {selected && (
        <div className="mt-3">
          {state === 'downloading' ? (
            <div className="rounded-xl border border-mint-400/25 bg-[#07110e] p-3">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-mint-200">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Downloading {selected.file}
                </span>
                <span className="tabular-nums text-slate-400">
                  {progress}% · {downloadedMb.toFixed(1)} MB
                </span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/[0.07]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-300 transition-[width] duration-200"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <p className="mt-2 text-[10px] text-slate-500">
                Keep this tab open. Windows will save the file to your Downloads folder when it finishes.
              </p>
            </div>
          ) : state === 'done' ? (
            <div className="rounded-xl border border-mint-400/30 bg-mint-400/[0.08] p-3">
              <p className="flex items-center gap-1.5 text-xs font-bold text-mint-200">
                <Check className="h-4 w-4" /> Download complete
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                Open <span className="font-mono text-mint-200">{selected.file}</span> from your Downloads folder.
                {edition === 'installer'
                  ? ' Follow the setup choices you selected above.'
                  : ' Run it directly — no installation is needed.'}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button type="button" onClick={() => void startDownload()} className="btn-ghost btn-sm">
                  <RefreshCw className="h-3.5 w-3.5" /> Download again
                </button>
                <a href={DESKTOP_DOWNLOAD_URLS[selected.id]} className="btn-ghost btn-sm" download={selected.file}>
                  <Download className="h-3.5 w-3.5" /> Direct link
                </a>
              </div>
            </div>
          ) : state === 'error' ? (
            <div className="rounded-xl border border-rose-400/25 bg-rose-500/[0.07] p-3">
              <p className="flex items-center gap-1.5 text-xs font-bold text-rose-200">
                <AlertTriangle className="h-4 w-4" /> Download stream stopped
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-rose-100/80">
                {error ?? 'The browser could not stream the file. Use the direct download link below.'}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <a href={DESKTOP_DOWNLOAD_URLS[selected.id]} className="btn-primary btn-sm" download={selected.file}>
                  <Download className="h-3.5 w-3.5" /> Download {selected.sizeLabel}
                </a>
                <button type="button" onClick={() => void startDownload()} className="btn-ghost btn-sm">
                  <RefreshCw className="h-3.5 w-3.5" /> Retry
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={!canDownload}
              onClick={() => void startDownload()}
              className="btn-primary w-full py-3 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Download className="h-4 w-4" />
              {edition === 'installer'
                ? `Download installer · ${selected.sizeLabel}`
                : `Download portable · ${selected.sizeLabel}`}
            </button>
          )}
          {!confirmed && state === 'idle' && (
            <p className="mt-2 text-center text-[10px] text-slate-500">
              Pick an edition and tick the confirmation above to unlock the download.
            </p>
          )}
        </div>
      )}

      <div className="mt-4 grid gap-1.5 sm:grid-cols-2">
        {([
          { icon: BellRing, label: 'Native Windows toasts with the app icon' },
          { icon: Minimize2, label: 'Tray alerts while the window is closed' },
          { icon: Power, label: 'Optional start with Windows' },
          { icon: FolderOpen, label: 'Open Downloads folder from the tray' },
        ] as Array<{ icon: IconComponent; label: string }>).map((feature) => {
          const ItemIcon = feature.icon;
          return (
            <div key={feature.label} className="flex items-center gap-2 rounded-lg border border-white/[0.05] bg-white/[0.02] px-2.5 py-2">
              <ItemIcon className="h-3.5 w-3.5 shrink-0 text-mint-300" />
              <span className="text-[10px] leading-snug text-slate-400">{feature.label}</span>
            </div>
          );
        })}
      </div>

      <p className="mt-3 flex items-start gap-1.5 text-[10px] leading-relaxed text-slate-500">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint-300/80" />
        Windows 10 or 11, 64-bit. The app loads the live Cashcade site, so site updates arrive without reinstalling. Your
        session stays inside the app window.
      </p>
    </div>
  );
}
