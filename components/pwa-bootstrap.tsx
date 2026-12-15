'use client';

import { useEffect } from 'react';

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
};

declare global {
  interface Window {
    __cashcadeInstallPrompt?: InstallEvent | null;
  }
}

/**
 * App-wide PWA bootstrap:
 *  - registers the service worker on every page (not only after the user opens
 *    the push toggle), which is what makes the app installable and keeps the
 *    offline shell + closed-app push alive on a fresh device;
 *  - captures `beforeinstallprompt` once at document level so the event is not
 *    lost when the visitor lands on the marketing page and signs in later.
 */
export function PwaBootstrap() {
  useEffect(() => {
    let swTimer: number | null = null;
    function refreshWorker() {
      if (!('serviceWorker' in navigator)) return;
      // Always re-check /sw.js with the network so an old worker can never keep
      // serving notifications without the latest action buttons.
      navigator.serviceWorker
        .getRegistration('/')
        .then((registration) => registration?.update())
        .catch(() => undefined);
    }
    if ('serviceWorker' in navigator) {
      swTimer = window.setTimeout(() => {
        navigator.serviceWorker
          .register('/sw.js', { scope: '/', updateViaCache: 'none' })
          .then((registration) => registration.update().catch(() => undefined))
          .catch(() => undefined);
      }, 600);
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') refreshWorker();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', refreshWorker);

    function onBeforeInstall(event: Event) {
      // Chrome shows its own mini-infobar unless prevented; keep the event so
      // the dashboard's install card can call prompt() from a real tap.
      event.preventDefault();
      window.__cashcadeInstallPrompt = event as InstallEvent;
      window.dispatchEvent(new Event('cashcade:install-prompt'));
    }

    function onInstalled() {
      window.__cashcadeInstallPrompt = null;
    }

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);

    return () => {
      if (swTimer !== null) window.clearTimeout(swTimer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', refreshWorker);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  return null;
}
