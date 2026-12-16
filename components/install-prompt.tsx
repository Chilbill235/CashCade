'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Download, Share, X } from '@/components/icons';

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
type RelatedApp = { platform: string; id?: string; url?: string };

const DISMISS_KEY = 'cashcade.install.dismissed';
/** Set once this browser has ever run the app standalone (or the OS says so). */
const INSTALLED_KEY = 'cashcade.install.installed';

/**
 * Installed detection has to cover four different signals, because none of them
 * is available everywhere:
 *   display-mode    — Chrome/Edge/Android/desktop, the most reliable one
 *   navigator.standalone — iOS Safari home-screen apps
 *   getInstalledRelatedApps — Chrome on Android, even when opened in a tab
 *   the persisted flag — Safari gives no API at all, so once the app has been
 *                        launched standalone in this profile it stays installed
 */
function isStandaloneNow(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia('(display-mode: standalone)').matches) return true;
  if (window.matchMedia('(display-mode: window-controls-overlay)').matches) return true;
  return (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function knownInstalled(): boolean {
  if (isStandaloneNow()) return true;
  try {
    return localStorage.getItem(INSTALLED_KEY) === '1';
  } catch {
    return false;
  }
}

export function InstallPrompt({ siteName }: { siteName: string }) {
  const [event, setEvent] = useState<InstallEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      dismissed = false;
    }
    // Already installed: nothing to install, so never render the card. The old
    // check only ran the display-mode test, which is false in a normal browser
    // tab on a device that installed the app — that is why it kept appearing.
    // Running standalone also persists the flag, which is the only signal Safari
    // gives us later, when the installed app is opened beside a browser tab.
    if (isStandaloneNow()) {
      try {
        localStorage.setItem(INSTALLED_KEY, '1');
      } catch {
        /* private mode */
      }
      setVisible(false);
      return;
    }
    if (dismissed || knownInstalled()) {
      if (knownInstalled()) setVisible(false);
      return;
    }

    function markInstalled() {
      try {
        localStorage.setItem(INSTALLED_KEY, '1');
      } catch {
        /* private mode: the in-memory hide below still runs */
      }
      setVisible(false);
    }

    const isIos = /iphone|ipad|ipod/i.test(window.navigator.userAgent);
    setIos(isIos);

    // Install finished in another tab or from the browser's own menu.
    window.addEventListener('appinstalled', markInstalled);

    // Chrome Android can report an installed web app even when this page is a
    // browser tab, where beforeinstallprompt never fires and display-mode is
    // still "browser".
    const nav = window.navigator as Navigator & { getInstalledRelatedApps?: () => Promise<RelatedApp[]> };
    nav
      .getInstalledRelatedApps?.()
      .then((apps) => {
        if (apps && apps.length > 0) markInstalled();
      })
      .catch(() => undefined);

    // Launching the installed app later (or moving between windows) flips this.
    const standaloneQuery = window.matchMedia('(display-mode: standalone)');
    const onDisplayChange = (query: MediaQueryListEvent) => {
      if (query.matches) markInstalled();
    };
    standaloneQuery.addEventListener?.('change', onDisplayChange);

    let promptTimer: ReturnType<typeof setTimeout> | null = null;
    function arm(e: Event) {
      e.preventDefault();
      if (knownInstalled()) return;
      setEvent(e as InstallEvent);
      if (promptTimer) clearTimeout(promptTimer);
      // Delay so the first screenful is not covered by cards that stack with the
      // tour, the push prompt and sponsored break offers.
      promptTimer = setTimeout(() => {
        if (!knownInstalled()) setVisible(true);
      }, 12_000);
    }
    function onPrompt(e: Event) {
      arm(e);
    }
    function onStoredPrompt() {
      const stored = window.__cashcadeInstallPrompt;
      if (stored) arm(stored);
    }
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('cashcade:install-prompt', onStoredPrompt);
    // The event may have fired on the landing page before this card mounted.
    onStoredPrompt();

    const timer = setTimeout(() => {
      if (isIos && !knownInstalled()) setVisible(true);
      // Any browser that exposes the stored prompt also gets the card after
      // the delay even if the event arrived before mount.
      if (!isIos && !knownInstalled() && window.__cashcadeInstallPrompt) setVisible(true);
    }, 18_000);

    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('cashcade:install-prompt', onStoredPrompt);
      window.removeEventListener('appinstalled', markInstalled);
      standaloneQuery.removeEventListener?.('change', onDisplayChange);
      clearTimeout(timer);
      if (promptTimer) clearTimeout(promptTimer);
    };
  }, []);

  function dismiss() {
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      /* private mode */
    }
    setVisible(false);
  }

  async function install() {
    if (!event) return;
    // Consume the captured event: it can only be prompted once.
    window.__cashcadeInstallPrompt = null;
    await event.prompt();
    const choice = await event.userChoice;
    if (choice.outcome === 'accepted') {
      try {
        localStorage.setItem(INSTALLED_KEY, '1');
      } catch {
        /* private mode */
      }
      setVisible(false);
    }
  }

  if (!visible) return null;

  return (
    <div className="relative flex flex-col gap-3 overflow-hidden rounded-2xl border border-emerald-500/20 bg-gradient-to-r from-[#0B1714] via-[#0E121A] to-[#0B0E14] px-4 py-3.5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] sm:flex-row sm:items-center">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -left-10 -top-12 h-28 w-28 rounded-full bg-emerald-500/10 blur-2xl"
      />
      <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-emerald-500/25 bg-emerald-500/12 text-emerald-300">
        <Download className="h-4 w-4" />
      </span>
      <div className="relative min-w-0 flex-1">
        <p className="text-sm font-semibold text-white">
          {ios ? `Add ${siteName} to your Home Screen` : `Install the ${siteName} app`}
        </p>
        <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
          {ios
            ? 'iOS only delivers web push to installed apps. Tap Share → Add to Home Screen, then enable notifications.'
            : 'Full-screen dashboard, offline access, and reliable closed-browser push.'}
        </p>
      </div>
      <div className="relative flex shrink-0 flex-wrap items-center gap-2 sm:ml-auto">
        {ios ? (
          <Link
            href="/install"
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-400/90 px-3.5 text-xs font-bold text-emerald-950 shadow-[0_0_24px_-8px_rgba(16,185,129,0.8)] transition hover:bg-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300/70"
          >
            <Share className="h-3.5 w-3.5" />
            Show me how
          </Link>
        ) : (
          <button
            type="button"
            onClick={install}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-400/90 px-3.5 text-xs font-bold text-emerald-950 shadow-[0_0_24px_-8px_rgba(16,185,129,0.8)] transition hover:bg-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300/70"
          >
            <Download className="h-3.5 w-3.5" />
            Install
          </button>
        )}
        <Link
          href="/install"
          className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 text-xs font-semibold text-slate-300 transition hover:border-emerald-500/35 hover:text-emerald-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
        >
          All platforms
        </Link>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss install prompt"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-500 transition hover:bg-white/[0.06] hover:text-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
