'use client';

import { useEffect, useRef } from 'react';
import { useLive } from '@/components/live-provider';

const INSTALL_ID_KEY = 'cashcade.pwa.installId';
const SESSION_OPEN_KEY = 'cashcade.pwa.openReported';

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    nav.standalone === true
  );
}

function newInstallId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch {
    /* insecure context */
  }
  return `pwa-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function platformOf(ua: string): 'ios' | 'android' | 'desktop' | 'web' {
  if (/iphone|ipad|ipod/i.test(ua)) return 'ios';
  if (/android/i.test(ua)) return 'android';
  if (/windows|macintosh|linux|cros/i.test(ua)) return 'desktop';
  return 'web';
}

/**
 * Reports installed-PWA installs and opens. Mounted inside the authenticated
 * dashboard, so a user who installs first and signs in later still gets their
 * install credited on the first standalone launch.
 */
export function PwaTracker() {
  const { toast, refresh } = useLive();
  const reported = useRef(false);

  useEffect(() => {
    if (reported.current) return;
    reported.current = true;

    let installId: string | null = null;
    try {
      installId = localStorage.getItem(INSTALL_ID_KEY);
    } catch {
      /* private mode / storage blocked */
    }
    if (!installId) {
      installId = newInstallId();
      try {
        localStorage.setItem(INSTALL_ID_KEY, installId);
      } catch {
        /* private mode: still track this session */
      }
    }

    const standalone = isStandalone();
    const platform = platformOf(window.navigator.userAgent);

    async function report(event: 'install' | 'open', installedEvent = false) {
      try {
        const response = await fetch('/api/apps/pwa', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          // standalone covers launches from the Home Screen; installedEvent is
          // the browser's real `appinstalled` signal from an install button.
          body: JSON.stringify({ event, installId, platform, standalone, installed: installedEvent }),
        });
        if (!response.ok) return;
        const data = await response.json().catch(() => ({}));
        if (data?.awardedCents > 0) {
          toast(
            `+$${(Number(data.awardedCents) / 100).toFixed(2)} install bonus credited`,
            'success',
            'App install tracked',
            undefined,
            'pwa-install-bonus',
          );
          await refresh();
        }
      } catch {
        /* tracking is best-effort; never block the dashboard */
      }
    }

    function onInstalled() {
      void report('install', true);
    }
    window.addEventListener('appinstalled', onInstalled);

    if (standalone) {
      void report('install');
      let openReported = false;
      try {
        openReported = sessionStorage.getItem(SESSION_OPEN_KEY) === '1';
      } catch {
        /* storage blocked */
      }
      if (!openReported) {
        try {
          sessionStorage.setItem(SESSION_OPEN_KEY, '1');
        } catch {
          /* storage blocked */
        }
        void report('open');
      }
    }

    return () => window.removeEventListener('appinstalled', onInstalled);
  }, [toast, refresh]);

  return null;
}
