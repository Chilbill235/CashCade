'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const DISMISS_KEY = 'cashcade.install.dismissed';

export function InstallPrompt() {
  const [event, setEvent] = useState<InstallEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (localStorage.getItem(DISMISS_KEY) === '1') return;

    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    if (standalone) return;

    const isIos = /iphone|ipad|ipod/i.test(window.navigator.userAgent);
    setIos(isIos);

    // Delay both prompts so the first screenful is not covered by cards that
    // stack with the tour, the push prompt and sponsored break offers.
    let promptTimer: ReturnType<typeof setTimeout> | null = null;
    function onPrompt(e: Event) {
      e.preventDefault();
      setEvent(e as InstallEvent);
      promptTimer = setTimeout(() => setVisible(true), 15_000);
    }
    window.addEventListener('beforeinstallprompt', onPrompt);

    const timer = setTimeout(() => {
      if (isIos) setVisible(true);
    }, 20_000);

    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      clearTimeout(timer);
      if (promptTimer) clearTimeout(promptTimer);
    };
  }, []);

  function dismiss() {
    localStorage.setItem(DISMISS_KEY, '1');
    setVisible(false);
  }

  async function install() {
    if (!event) return;
    await event.prompt();
    const choice = await event.userChoice;
    if (choice.outcome === 'accepted') setVisible(false);
  }

  if (!visible) return null;

  return (
    <div className="card mb-4 flex items-start gap-3 border-mint-400/20 bg-gradient-to-r from-mint-400/[0.08] to-plum-500/[0.06] p-4">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-mint-400/15 text-mint-300">
        <Download className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-white">
          {ios ? 'Add Cashcade to your Home Screen' : 'Install the Cashcade app'}
        </p>
        <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
          {ios
            ? 'iOS only delivers web push to installed apps. Tap Share → Add to Home Screen, then enable notifications.'
            : 'Install for a full-screen dashboard, offline access and reliable closed-browser push.'}
        </p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {ios ? (
            <Link href="/install" className="btn-primary btn-sm">
              <Share className="h-3.5 w-3.5" />
              Show me how
            </Link>
          ) : (
            <button type="button" onClick={install} className="btn-primary btn-sm">
              <Download className="h-3.5 w-3.5" />
              Install
            </button>
          )}
          <Link href="/install" className="btn-ghost btn-sm">
            All platforms
          </Link>
        </div>
      </div>
      <button type="button" onClick={dismiss} aria-label="Dismiss install prompt" className="text-slate-600 transition hover:text-slate-300">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
