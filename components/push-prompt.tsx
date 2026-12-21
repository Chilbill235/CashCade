'use client';

import { useEffect, useState } from 'react';
import { BellRing, X } from '@/components/icons';
import { useLive } from '@/components/live-provider';
import { enablePush, pushSupported } from '@/lib/push-client';
import { desktopBridge } from '@/lib/desktop-client';

const SNOOZE_KEY = 'cashcade:push-prompt-snooze';
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Ask for push where it is useful instead of only inside Settings. Browsers
 * require a user gesture for the permission dialog, so this is a card with a
 * real button — never an automatic prompt on load, which is both ignored and
 * penalised by Chrome.
 *
 * Dismissing snoozes it for a week; enabling it hides it for good because the
 * permission is no longer "default". On iOS the prompt is skipped unless the
 * app is installed to the Home Screen, where web push actually works.
 */
export function PushPrompt({ configured }: { configured: boolean }) {
  const { toast, refresh } = useLive();
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // The Windows app uses native Electron notifications and already has its
    // own setup switch. Never show a browser push prompt inside the desktop app.
    if (desktopBridge()) return;
    if (!configured || !pushSupported()) return;
    if (Notification.permission !== 'default') return;
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (isIos && !standalone) return;
    try {
      const snoozed = Number(window.localStorage.getItem(SNOOZE_KEY) || 0);
      if (snoozed && Date.now() - snoozed < SNOOZE_MS) return;
    } catch {
      /* storage unavailable */
    }
    // Late enough that it does not stack on top of the tour, install card or
    // an ad break right after the page settles.
    const timer = window.setTimeout(() => setVisible(true), 12_000);
    return () => window.clearTimeout(timer);
  }, [configured]);

  function snooze() {
    setVisible(false);
    try {
      window.localStorage.setItem(SNOOZE_KEY, String(Date.now()));
    } catch {
      /* storage unavailable */
    }
  }

  async function turnOn() {
    setBusy(true);
    try {
      const result = await enablePush();
      toast(result.message, result.ok ? 'success' : 'error');
      if (result.ok) {
        setVisible(false);
        await refresh();
      }
    } catch (error) {
      // A rejected permission prompt or a service-worker install failure must
      // produce a message, not an unhandled rejection and a silent no-op.
      toast(error instanceof Error ? error.message : 'Could not enable push on this device.', 'error');
    } finally {
      setBusy(false);
    }
  }

  if (!visible) return null;

  return (
    <div className="relative flex flex-col gap-3 overflow-hidden rounded-2xl border border-mint-400/25 bg-gradient-to-r from-mint-400/[0.10] via-ink-900/40 to-plum-500/[0.08] px-4 py-3.5 sm:flex-row sm:items-center">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -left-10 -top-12 h-28 w-28 rounded-full bg-mint-400/10 blur-2xl"
      />
      <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-mint-400/25 bg-mint-400/15 text-mint-300">
        <BellRing className="h-4 w-4" />
      </span>
      <div className="relative min-w-0 flex-1">
        <p className="text-sm font-semibold text-mint-200">Get paid the second it happens</p>
        <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
          Payout stages, offer credits and new-device alerts arrive instantly — even with the site closed.
        </p>
        <p className="mt-1 text-[10px] text-slate-500">One tap to turn on · Change anytime in Settings</p>
      </div>
      <div className="flex shrink-0 items-center gap-2 sm:ml-auto">
        <button type="button" onClick={() => void turnOn()} disabled={busy} className="btn-primary btn-sm justify-center">
          <BellRing className="h-3.5 w-3.5" />
          {busy ? 'Enabling…' : 'Enable alerts'}
        </button>
        <button type="button" onClick={snooze} className="btn-ghost btn-sm justify-center text-slate-400">
          Not now
        </button>
        <button
          type="button"
          onClick={snooze}
          aria-label="Dismiss"
          className="grid h-7 w-7 place-items-center rounded-lg text-slate-500 transition hover:bg-white/[0.06] hover:text-slate-300"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
