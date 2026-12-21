'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, Check, Clock, Loader2, RefreshCw, ShieldHalf, Wrench } from '@/components/icons';
import { formatDateTime } from '@/lib/format';
import type { MaintenanceSettings } from '@/lib/maintenance';
import { BrandMark } from '@/components/brand-mark';

function toLocalInput(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function remainingLabel(endsAt: string, now: number): string {
  const total = Math.max(0, Math.ceil((Date.parse(endsAt) - now) / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (total === 0) return 'window ended';
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, '0')}m left`;
  if (minutes > 0) return `${minutes}m ${String(seconds).padStart(2, '0')}s left`;
  return `${seconds}s left`;
}

export function MaintenancePanel() {
  const [settings, setSettings] = useState<MaintenanceSettings | null>(null);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [allowStaff, setAllowStaff] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  // Starts at 0 so the first render never depends on the clock.
  const [now, setNow] = useState(0);

  useEffect(() => {
    setNow(Date.now());
    if (!settings?.endsAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [settings?.endsAt]);

  function setPreset(minutes: number) {
    const date = new Date(Date.now() + minutes * 60_000);
    const pad = (part: number) => String(part).padStart(2, '0');
    setEndsAt(
      `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`,
    );
  }

  function apply(next: MaintenanceSettings) {
    setSettings(next);
    setTitle(next.title);
    setMessage(next.message);
    setEndsAt(toLocalInput(next.endsAt));
    setAllowStaff(next.allowStaff);
  }

  useEffect(() => {
    let stopped = false;
    const load = async () => {
      try {
        const response = await fetch('/api/admin/maintenance', { cache: 'no-store' });
        const json = await response.json().catch(() => ({}));
        if (stopped) return;
        if (!response.ok) {
          setError(json?.error ?? 'Could not load maintenance settings.');
          return;
        }
        apply(json as MaintenanceSettings);
        setError(null);
      } catch {
        if (!stopped) setError('Network error while loading maintenance settings.');
      } finally {
        if (!stopped) setLoading(false);
      }
    };
    void load();
    const onChanged = () => void load();
    window.addEventListener('cashcade:maintenance-changed', onChanged);
    return () => {
      stopped = true;
      window.removeEventListener('cashcade:maintenance-changed', onChanged);
    };
  }, [reloadKey]);

  async function save(
    patch: Partial<Pick<MaintenanceSettings, 'enabled' | 'title' | 'message' | 'endsAt' | 'allowStaff'>>,
    successText: string,
  ) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch('/api/admin/maintenance', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(json?.error ?? 'Could not save maintenance settings.');
        return false;
      }
      apply(json as MaintenanceSettings);
      // Tell the root gate, the admin console and every other listener in this
      // tab immediately. Without this the toggle only showed on the next 15s
      // poll (and the gate kept blocking with the old value in the meantime).
      window.dispatchEvent(
        new CustomEvent('cashcade:maintenance-changed', { detail: json }),
      );
      setNotice(successText);
      return true;
    } catch {
      setError('Network error — maintenance settings were not saved.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function toggle() {
    if (!settings) return;
    const next = !settings.enabled;
    if (
      next &&
      !window.confirm('Turn on maintenance mode? Every regular user will see the maintenance page immediately.')
    ) {
      return;
    }
    await save(
      { enabled: next },
      next ? 'Maintenance mode is ON. Regular users now see the maintenance page.' : 'Maintenance mode is off. The site is live again.',
    );
  }

  async function saveDetails(event: React.FormEvent) {
    event.preventDefault();
    if (!title.trim() || !message.trim()) {
      setError('Add a title and a message for the maintenance page.');
      return;
    }
    const isoEnd = fromLocalInput(endsAt);
    if (isoEnd && Date.parse(isoEnd) <= Date.now()) {
      setError('The expected end time is already in the past. Pick a future time or clear the field.');
      return;
    }
    await save(
      {
        title: title.trim(),
        message: message.trim(),
        endsAt: isoEnd,
        allowStaff,
      },
      'Maintenance page details saved.',
    );
  }

  if (loading && !settings) {
    return (
      <div className="card flex items-center gap-3 p-5 text-xs text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin text-gold" /> Loading maintenance controls…
      </div>
    );
  }

  if (!settings) {
    return (
      <div className="card space-y-3 p-5">
        <p className="flex items-center gap-2 text-sm font-semibold text-coral">
          <AlertTriangle className="h-4 w-4" /> Maintenance controls unavailable
        </p>
        <p className="text-xs text-slate-400">{error || 'Could not load maintenance settings.'}</p>
        <button type="button" onClick={() => setReloadKey((value) => value + 1)} className="btn-ghost btn-sm">
          <RefreshCw className="h-3.5 w-3.5" /> Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.06] px-4 py-4 sm:px-5">
          <div className="flex min-w-0 items-start gap-3">
            <span
              className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl border ${
                settings.enabled
                  ? 'border-gold/30 bg-gold/10 text-gold'
                  : 'border-mint-400/25 bg-mint-400/10 text-mint-300'
              }`}
            >
              <Wrench className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white">Site maintenance mode</p>
              <p className="mt-0.5 max-w-xl text-[11px] leading-relaxed text-slate-500">
                Turn the whole site into a maintenance page. This blocks regular user API access and updates every open
                page live. Only owners and moderators with 5+ months of service can open this tab.
              </p>
            </div>
          </div>
          <span
            className={`pill shrink-0 ${
              settings.enabled
                ? 'border-gold/30 bg-gold/10 text-gold'
                : 'border-mint-400/25 bg-mint-400/10 text-mint-300'
            }`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            {settings.enabled ? 'Maintenance ON' : 'Site live'}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white">
              {settings.enabled ? 'The site is in maintenance mode' : 'Put the site in maintenance mode'}
            </p>
            <p className="mt-1 max-w-md text-[11px] leading-relaxed text-slate-500">
              {settings.enabled
                ? 'Regular users see the maintenance page. Owners and senior moderators can still use the dashboard.'
                : 'Use this during big updates, database work or an incident. You can turn it off at any time.'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.enabled}
            aria-label={settings.enabled ? 'Turn maintenance mode off' : 'Turn maintenance mode on'}
            onClick={() => void toggle()}
            disabled={busy}
            className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border transition disabled:opacity-50 ${
              settings.enabled
                ? 'border-gold/50 bg-gold/25 shadow-[0_0_24px_-10px_rgba(247,201,72,0.9)]'
                : 'border-white/10 bg-white/[0.06]'
            }`}
          >
            <span
              className={`h-5 w-5 rounded-full shadow-sm transition-transform duration-200 ${
                settings.enabled ? 'translate-x-7 bg-gold' : 'translate-x-1.5 bg-slate-400'
              }`}
            />
          </button>
        </div>

        {settings.enabled && (
          <div className="border-t border-gold/15 bg-gold/[0.05] px-4 py-2.5 text-[11px] leading-relaxed text-gold/90 sm:px-5">
            <p>
              Live now. Regular users see the maintenance page and regular API calls return 503 maintenance.
            </p>
            {settings.endsAt && (
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-gold">
                <Clock className="h-3 w-3 shrink-0" />
                Ends {formatDateTime(settings.endsAt)} · {remainingLabel(settings.endsAt, now)}. Turns off automatically
                when the timer reaches zero.
              </p>
            )}
          </div>
        )}
      </div>

      {error && (
        <div role="alert" className="flex items-center gap-2.5 rounded-2xl border border-coral/30 bg-coral/[0.08] px-3 py-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0 text-coral" />
          <p className="min-w-0 flex-1 break-words text-[12px] text-coral">{error}</p>
        </div>
      )}
      {notice && (
        <div role="status" className="flex items-center gap-2.5 rounded-2xl border border-mint-400/25 bg-mint-400/[0.08] px-3 py-2.5">
          <Check className="h-4 w-4 shrink-0 text-mint-300" />
          <p className="min-w-0 flex-1 break-words text-[12px] text-mint-100">{notice}</p>
        </div>
      )}

      <div className="grid gap-3 lg:grid-cols-[1.1fr_0.9fr]">
        <form onSubmit={saveDetails} className="card space-y-4 p-4 sm:p-5">
          <div>
            <p className="text-sm font-semibold text-white">Maintenance page details</p>
            <p className="mt-0.5 text-[11px] text-slate-500">These words show on the public maintenance page.</p>
          </div>

          <label className="block">
            <span className="label">Page title</span>
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={80}
              className="input mt-1.5 w-full"
              placeholder="Cashcade is under maintenance"
            />
            <span className="mt-1 block text-right text-[10px] text-slate-600">{title.length}/80</span>
          </label>

          <label className="block">
            <span className="label">Message</span>
            <textarea
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              maxLength={420}
              rows={3}
              className="input mt-1.5 w-full resize-y"
              placeholder="Tell users what is happening and when to check back."
            />
            <span className="mt-1 block text-right text-[10px] text-slate-600">{message.length}/420</span>
          </label>

          <label className="block">
            <span className="label flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-gold" /> Expected end time (optional)
            </span>
            <input
              type="datetime-local"
              value={endsAt}
              onChange={(event) => setEndsAt(event.target.value)}
              className="input mt-1.5 w-full"
            />
            <span className="mt-1 block text-[10px] leading-relaxed text-slate-600">
              Leave empty to show “no exact end time”. A set time shows a live countdown and turns maintenance off
              automatically at that moment.
            </span>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[
                { label: '15 min', minutes: 15 },
                { label: '30 min', minutes: 30 },
                { label: '1 hour', minutes: 60 },
                { label: '2 hours', minutes: 120 },
                { label: '4 hours', minutes: 240 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setPreset(preset.minutes)}
                  className="preset-chip"
                >
                  +{preset.label}
                </button>
              ))}
              {endsAt && (
                <button type="button" onClick={() => setEndsAt('')} className="preset-chip text-slate-500">
                  Clear end time
                </button>
              )}
            </div>
            {endsAt && fromLocalInput(endsAt) && (
              <span
                className={`mt-1.5 block text-[10px] ${
                  Date.parse(fromLocalInput(endsAt)!) <= Date.now() ? 'text-coral' : 'text-mint-300/80'
                }`}
              >
                {Date.parse(fromLocalInput(endsAt)!) <= Date.now()
                  ? 'That time has already passed — choose a future time before saving.'
                  : `Countdown preview: ${remainingLabel(fromLocalInput(endsAt)!, now)} · ends ${formatDateTime(fromLocalInput(endsAt)!)}`}
              </span>
            )}
          </label>

          <label className="flex items-start gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2.5">
            <input
              type="checkbox"
              checked={allowStaff}
              onChange={(event) => setAllowStaff(event.target.checked)}
              className="mt-0.5 h-4 w-4 accent-mint-400"
            />
            <span className="min-w-0">
              <span className="block text-[11px] font-semibold text-slate-200">Let senior moderators bypass maintenance</span>
              <span className="mt-0.5 block text-[10px] leading-relaxed text-slate-500">
                Owners always keep access. Moderators with 5+ months of service keep access only when this is checked.
              </span>
            </span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
            <p className="text-[10px] text-slate-600">
              {settings.updatedBy
                ? `Last changed by ${settings.updatedBy}${settings.updatedAt ? ` · ${formatDateTime(settings.updatedAt)}` : ''}`
                : 'Not changed yet.'}
            </p>
            <button type="submit" disabled={busy} className="btn-primary btn-sm">
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
              Save details
            </button>
          </div>
        </form>

        <div className="card overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
            <p className="text-sm font-semibold text-white">Public preview</p>
            <span className="pill border-white/10 bg-white/[0.04] text-slate-500">Live page</span>
          </div>
          <div className="relative overflow-hidden p-4 sm:p-5">
            <span aria-hidden="true" className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-plum-500/15 blur-3xl" />
            <span aria-hidden="true" className="pointer-events-none absolute -bottom-16 -left-12 h-40 w-40 rounded-full bg-mint-400/10 blur-3xl" />
            <div className="relative rounded-2xl border border-white/[0.08] bg-ink-950/60 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/25 bg-gold/10 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-gold">
                  <span className="h-1.5 w-1.5 rounded-full bg-gold" /> Maintenance in progress
                </span>
                <BrandMark className="h-6 w-6" />
              </div>
              <span className="mt-4 grid h-10 w-10 place-items-center rounded-xl border border-mint-400/25 bg-mint-400/10 text-mint-300">
                <Wrench className="h-5 w-5" />
              </span>
              <p className="h-display mt-3 break-words text-lg font-semibold leading-tight text-white">
                {title.trim() || 'Cashcade is under maintenance'}
              </p>
              <p className="mt-1.5 break-words text-[11px] leading-relaxed text-slate-400">
                {message.trim() || 'We are upgrading Cashcade. Please come back soon.'}
              </p>
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[10px] text-slate-500">
                <Clock className="h-3.5 w-3.5 shrink-0 text-gold" />
                <span className="min-w-0 truncate">
                  {endsAt ? `Countdown to ${formatDateTime(fromLocalInput(endsAt) ?? new Date().toISOString())}` : 'No exact end time set'}
                </span>
                {endsAt && fromLocalInput(endsAt) && Date.parse(fromLocalInput(endsAt)!) > now && (
                  <span className="ml-auto shrink-0 font-semibold text-gold">
                    {remainingLabel(fromLocalInput(endsAt)!, now)}
                  </span>
                )}
              </div>
            </div>
            <div className="relative mt-3 flex items-start gap-2 text-[10px] leading-relaxed text-slate-500">
              <ShieldHalf className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint-300" />
              {allowStaff
                ? 'Owners and senior moderators can sign in. Everyone else sees this page.'
                : 'Only the owner can sign in. Every other account sees this page.'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
