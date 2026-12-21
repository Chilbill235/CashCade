'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeft, Check, Download, Loader2, Radio, Rocket, Smartphone } from '@/components/icons';
import { Badge } from '@/components/ui';
import { BrandMark } from '@/components/brand-mark';
import { DESKTOP_DOWNLOAD_URLS } from '@/lib/desktop-downloads';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

/**
 * The download page installs the real PWA. It never records an install itself:
 * the browser can only prove an install from the installed app window, which
 * `PwaTracker` reports on the first standalone launch. That is what pays the
 * bonus, so this page cannot be farmed by clicking a button.
 */
export function DownloadClient({
  campaign,
  platform,
  clickId,
  signedIn = false,
}: {
  campaign: string;
  platform: string;
  clickId: string | null;
  signedIn?: boolean;
}) {
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [state, setState] = useState<'idle' | 'installing' | 'installed'>('idle');
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setState('installed');
      setMessage(
        'Installed. Open Cashcade from your home screen — the first launch from the installed app records the install and pays the bonus.',
      );
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const isDesktop = platform === 'desktop';

  async function install() {
    setMessage(null);
    if (!promptEvent) {
      setMessage(
        /iphone|ipad|ipod/i.test(navigator.userAgent)
          ? 'Tap Share, then "Add to Home Screen". Open Cashcade from the home screen — the install is reported from the installed app, not from this page.'
          : 'Open your browser menu and choose "Install app". Then launch Cashcade from the installed window so the install can be verified.',
      );
      return;
    }
    setState('installing');
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice?.catch(() => null);
    setPromptEvent(null);
    if (choice?.outcome === 'accepted') {
      setMessage('Install accepted. Launch Cashcade from your home screen to finish — the app reports the install itself.');
      return;
    }
    setState('idle');
    setMessage('Install dismissed, so nothing was recorded. You can install any time from the browser menu.');
  }

  return (
    <div className="relative min-h-dvh overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[560px] grid-lines opacity-30" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[-6rem] h-80 w-80 -translate-x-1/2 rounded-full bg-mint-400/[0.12] blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 top-1/2 h-64 w-64 rounded-full bg-plum-500/[0.10] blur-3xl"
      />
      <div className="shell relative py-8 sm:py-10">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark className="h-9 w-9" />
            <span className="h-display text-lg font-semibold">Cashcade</span>
          </Link>
          <Link href={signedIn ? '/dashboard' : '/login'} className="btn-ghost btn-sm">
            {signedIn ? 'Dashboard' : 'Sign in'}
          </Link>
        </div>

        <div className="mx-auto mt-14 max-w-md animate-fade-up">
          <div className="card glow-ring relative overflow-hidden p-6 text-center sm:p-7">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-mint-400/60 to-transparent"
            />
            <span
              className="mx-auto grid h-16 w-16 place-items-center rounded-2xl border border-mint-400/25 bg-gradient-to-br from-mint-400/[0.25] via-mint-400/[0.1] to-plum-500/[0.2] text-mint-300 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.15),0_22px_48px_-26px_rgba(78,242,192,0.85)]"
            >
              <Smartphone className="h-7 w-7" />
            </span>
            <h1 className="h-display mt-4 text-2xl font-semibold leading-tight sm:text-[1.75rem]">
              Cashcade for{' '}
              <span className="text-gradient">
                {platform === 'ios' ? 'iOS' : platform === 'desktop' ? 'desktop' : 'Android'}
              </span>
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              {isDesktop
                ? 'Download the Windows app. It opens in its own window, signs in to your account and keeps push notifications on while it runs in the background.'
                : 'Install the app, then open it from your home screen. The install, every open and your offer progress are reported from the installed app back to your dashboard.'}
            </p>

            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Badge tone="mint">
                <Radio className="h-3 w-3" />
                {campaign}
              </Badge>
              {clickId && <Badge tone="plum">click #{clickId}</Badge>}
              <Badge tone="slate">v1.4.2</Badge>
            </div>

            {isDesktop ? (
              <>
                <a
                  href={DESKTOP_DOWNLOAD_URLS.installer}
                  className="btn-primary mt-6 w-full py-3"
                >
                  <Download className="h-4 w-4" />
                  Download installer (.exe) · 184 MB
                </a>
                <a
                  href={DESKTOP_DOWNLOAD_URLS.portable}
                  className="btn-ghost mt-2 w-full py-2.5"
                >
                  <Download className="h-4 w-4" />
                  Download portable .exe · 156 MB
                </a>
                <p className="mt-3 text-[10px] leading-relaxed text-slate-500">
                  Windows 10 or 11, 64-bit. SmartScreen may warn because the build is unsigned — choose More info → Run
                  anyway. The app loads the live site, so it always shows the newest version.
                </p>
              </>
            ) : (
              <button type="button" onClick={install} disabled={state === 'installing'} className="btn-primary mt-6 w-full py-3">
                {state === 'installing' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : state === 'installed' ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                {state === 'installing' ? 'Waiting for your browser…' : state === 'installed' ? 'Installed' : 'Install Cashcade'}
              </button>
            )}

            {message && (
              <p className="mt-3 rounded-xl border border-mint-400/25 bg-mint-400/[0.07] px-3 py-2.5 text-[11px] leading-relaxed text-mint-300">
                {message}
              </p>
            )}

            <div className="mt-6 space-y-2 text-left">
              {(isDesktop
                ? [
                    ['1', 'Run the installer and open Cashcade from the Start Menu or desktop'],
                    ['2', 'Sign in once — the app remembers your session'],
                    ['3', 'Open Settings → Notifications and turn on push for payout and offer alerts'],
                  ]
                : [
                    ['1', 'Install from the browser prompt (or Share → Add to Home Screen on iOS)'],
                    ['2', 'Launch Cashcade from the home screen — a normal browser tab is not an install'],
                    ['3', 'The app posts install and open events; the $0.50 bonus lands on the first verified launch'],
                  ]
              ).map(([step, body]) => (
                <div key={step} className="flex items-start gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2.5 transition hover:border-white/[0.12] hover:bg-white/[0.04]">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-md border border-mint-400/20 bg-mint-400/15 text-[10px] font-semibold text-mint-300">
                    {step}
                  </span>
                  <p className="text-[11px] text-slate-500">{body}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between text-[11px] text-slate-600">
            <Link href="/dashboard/apps" className="inline-flex items-center gap-1 hover:text-slate-300">
              <Rocket className="h-3 w-3" /> Tracking console
            </Link>
            <Link href="/signup" className="inline-flex items-center gap-1 text-mint-300 hover:underline">
              Create an account <ArrowLeft className="h-3 w-3 rotate-180" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
