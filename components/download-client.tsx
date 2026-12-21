'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  Apple,
  ArrowRight,
  BellRing,
  Check,
  Download,
  Loader2,
  Monitor,
  Radio,
  Rocket,
  ShieldCheck,
  Smartphone,
  Sparkles,
  WifiOff,
  type IconComponent,
} from '@/components/icons';
import { Badge } from '@/components/ui';
import { BrandMark } from '@/components/brand-mark';
import { DESKTOP_APP_VERSION } from '@/lib/desktop-downloads';
import { DesktopInstaller } from '@/components/desktop-installer';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

type DownloadPlatform = 'ios' | 'android' | 'windows' | 'pwa';

const PLATFORM_TABS: Array<{ id: DownloadPlatform; label: string; short: string; icon: IconComponent }> = [
  { id: 'android', label: 'Android app', short: 'Android', icon: Smartphone },
  { id: 'ios', label: 'iPhone & iPad', short: 'iOS', icon: Apple },
  { id: 'windows', label: 'Windows app', short: 'Windows', icon: Monitor },
  { id: 'pwa', label: 'Browser app (PWA)', short: 'Browser', icon: Sparkles },
];

const FEATURES: Array<{ icon: IconComponent; title: string; body: string }> = [
  {
    icon: BellRing,
    title: 'Push even when closed',
    body: 'Payout updates, offer credits and login alerts arrive on your lock screen or desktop.',
  },
  {
    icon: WifiOff,
    title: 'Home screen access',
    body: 'Launch Cashcade full-screen from your home screen, Start menu or dock without a browser tab.',
  },
  {
    icon: ShieldCheck,
    title: 'Same secure session',
    body: 'The app opens the same Cashcade account with the same sign-in, 2FA and device approvals.',
  },
  {
    icon: Rocket,
    title: '$0.50 install bonus',
    body: 'The first verified launch from the installed app credits a one-time $0.50 bonus.',
  },
];

function platformCopy(active: DownloadPlatform): { title: string; lead: string; steps: string[]; bonus: string } {
  switch (active) {
    case 'ios':
      return {
        title: 'Cashcade for iOS',
        lead: 'Add Cashcade to your Home Screen from Safari. Push works while the app is fully closed on iOS 16.4 and later.',
        steps: [
          'Open this page in Safari (not Chrome or an in-app browser).',
          'Tap the Share button in the toolbar.',
          'Choose “Add to Home Screen”, then tap Add.',
          'Open Cashcade from the Home Screen. The first launch records the install and pays the bonus.',
        ],
        bonus: 'Install bonus is paid on the first verified launch from the Home Screen app.',
      };
    case 'android':
      return {
        title: 'Cashcade for Android',
        lead: 'Install the app from Chrome and get a full-screen dashboard, offline shell and background push.',
        steps: [
          'Open this page in Chrome.',
          'Tap “Install Cashcade” below, or use the three-dot menu → “Install app”.',
          'Confirm the install and open Cashcade from your app drawer.',
          'Allow notifications when asked so payout alerts arrive while the app is closed.',
        ],
        bonus: 'Install bonus is paid on the first verified launch from the installed app.',
      };
    case 'windows':
      return {
        title: 'Cashcade for Windows',
        lead: 'Download the Windows app for native toasts, tray alerts and a quick-show shortcut. Choose Installer or Portable below — all setup choices are inside the Windows setup screen.',
        steps: [
          'Choose Installer or Portable and download the .exe.',
          'Run the .exe. SmartScreen may ask for “More info → Run anyway”.',
          'Pick shortcuts, startup, tray and notification options in the Cashcade setup screen.',
          'Sign in. Closing the app signs you out, so every launch asks you to verify.',
        ],
        bonus: 'The Windows app uses the same Cashcade account and offers as the website.',
      };
    default:
      return {
        title: 'Cashcade browser app',
        lead: 'Install Cashcade as a progressive web app from Chrome, Edge or Brave. It opens in its own window like a desktop app.',
        steps: [
          'Open this page in Chrome, Edge or Brave.',
          'Click “Install Cashcade” below, or the install icon in the address bar.',
          'Launch the installed app from your dock, taskbar or Start menu.',
          'Allow notifications so payouts and login alerts arrive while it is closed.',
        ],
        bonus: 'Install bonus is paid on the first verified launch from the installed window.',
      };
  }
}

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
  const [active, setActive] = useState<DownloadPlatform>(() => {
    if (platform === 'ios') return 'ios';
    if (platform === 'android') return 'android';
    if (platform === 'desktop') return 'windows';
    return 'android';
  });
  const [detected, setDetected] = useState(false);

  useEffect(() => {
    const ua = navigator.userAgent;
    if (/iphone|ipad|ipod/i.test(ua)) {
      setActive((prev) => (prev === 'android' ? 'ios' : prev));
      setDetected(true);
    } else if (/windows/i.test(ua) && platform !== 'desktop') {
      // Keep the server-provided platform; only auto-select when the visitor
      // came from a neutral link.
      setDetected(true);
    }
  }, [platform]);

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

  const copy = platformCopy(active);

  function selectPlatform(next: DownloadPlatform) {
    setActive(next);
    setMessage(null);
    setState('idle');
  }

  async function install() {
    setMessage(null);
    if (!promptEvent) {
      const ua = navigator.userAgent;
      setMessage(
        /iphone|ipad|ipod/i.test(ua)
          ? 'Tap Share, then "Add to Home Screen". Open Cashcade from the home screen — the install is reported from the installed app, not from this page.'
          : 'Open your browser menu and choose "Install app" (or the install icon in the address bar). Then launch Cashcade from the installed window so the install can be verified.',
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

  const isWindows = active === 'windows';
  const isMobile = active === 'ios' || active === 'android';
  const activeTab = PLATFORM_TABS.find((tab) => tab.id === active) ?? PLATFORM_TABS[0];

  return (
    <div className="relative min-h-dvh overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[620px] grid-lines opacity-30" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[-8rem] h-96 w-96 -translate-x-1/2 rounded-full bg-mint-400/[0.14] blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 top-1/3 h-80 w-80 rounded-full bg-plum-500/[0.12] blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 bottom-10 h-72 w-72 rounded-full bg-gold/[0.08] blur-3xl"
      />

      <div className="shell relative py-6 sm:py-10">
        <header className="flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark className="h-9 w-9" />
            <span className="h-display text-lg font-semibold">Cashcade</span>
          </Link>
          <nav className="flex items-center gap-1.5 sm:gap-2.5">
            <Link href="/install" className="hidden text-xs font-medium text-slate-400 transition hover:text-white sm:inline">
              Install guide
            </Link>
            <Link href="/dashboard/apps" className="hidden text-xs font-medium text-slate-400 transition hover:text-white md:inline">
              Tracking console
            </Link>
            <Link href={signedIn ? '/dashboard' : '/login'} className="btn-primary btn-sm">
              {signedIn ? 'Dashboard' : 'Sign in'}
            </Link>
          </nav>
        </header>

        <div className="mx-auto mt-8 max-w-5xl animate-fade-up sm:mt-12">
          {/* Hero */}
          <div className="card glow-ring relative overflow-hidden p-6 sm:p-8">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-mint-400/70 to-transparent"
            />
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-center">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="pill border-mint-400/25 bg-mint-400/10 text-mint-300">
                    <Sparkles className="h-3 w-3" /> Get the app
                  </span>
                  <Badge tone="mint">
                    <Radio className="h-3 w-3" /> {campaign}
                  </Badge>
                  {clickId && <Badge tone="plum">click #{clickId}</Badge>}
                  <Badge tone="slate">v{DESKTOP_APP_VERSION}</Badge>
                </div>
                <h1 className="h-display mt-3 text-3xl font-semibold leading-tight sm:text-[2.5rem]">
                  {active === 'ios' ? 'Cashcade for ' : isWindows ? '' : 'Cashcade for '}
                  <span className="text-gradient">
                    {active === 'ios' ? 'iOS' : active === 'android' ? 'Android' : isWindows ? 'Windows' : 'your browser'}
                  </span>
                </h1>
                <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-slate-400">{copy.lead}</p>

                <div className="mt-5 grid gap-2 sm:flex sm:flex-wrap sm:items-center">
                  {!isWindows ? (
                    <button
                      type="button"
                      onClick={install}
                      disabled={state === 'installing'}
                      className="btn-primary min-h-[48px] w-full justify-center px-5 py-3 sm:w-auto"
                    >
                      {state === 'installing' ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : state === 'installed' ? (
                        <Check className="h-4 w-4" />
                      ) : (
                        <Download className="h-4 w-4" />
                      )}
                      {state === 'installing'
                        ? 'Waiting for your browser…'
                        : state === 'installed'
                          ? 'Installed'
                          : 'Install Cashcade'}
                    </button>
                  ) : (
                    <a href="#windows-download" className="btn-primary min-h-[48px] w-full justify-center px-5 py-3 sm:w-auto">
                      <Monitor className="h-4 w-4" /> Choose Windows edition
                    </a>
                  )}
                  {!signedIn && (
                    <Link href="/signup" className="btn-ghost min-h-[48px] w-full justify-center px-4 py-3 sm:w-auto">
                      Create an account <ArrowRight className="h-4 w-4" />
                    </Link>
                  )}
                  <Link href="/install" className="btn-ghost min-h-[48px] w-full justify-center px-4 py-3 sm:w-auto">
                    Full install guide
                  </Link>
                </div>

                {message && (
                  <p className="mt-3 rounded-xl border border-mint-400/25 bg-mint-400/[0.07] px-3.5 py-2.5 text-[11.5px] leading-relaxed text-mint-300">
                    {message}
                  </p>
                )}
                <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint-300/80" />
                  {copy.bonus}
                </p>
              </div>

              <div className="relative">
                <div className="rounded-2xl border border-white/[0.08] bg-gradient-to-br from-mint-400/[0.10] via-[#0b1118] to-plum-500/[0.10] p-4">
                  <div className="flex items-center gap-2.5">
                    <span className="grid h-10 w-10 place-items-center rounded-xl border border-mint-400/25 bg-mint-400/10 text-mint-300">
                      <activeTab.icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white">{activeTab.label}</p>
                      <p className="text-[10px] text-slate-500">
                        {detected ? 'Matched to this device' : 'Choose a platform below'}
                      </p>
                    </div>
                    <span className="pill ml-auto border-mint-400/25 bg-mint-400/10 !text-[9px] text-mint-300">
                      Free
                    </span>
                  </div>
                  <div className="mt-3 space-y-1.5">
                    {copy.steps.slice(0, 3).map((step, index) => (
                      <div
                        key={step}
                        className="flex items-start gap-2 rounded-xl border border-white/[0.06] bg-white/[0.025] px-2.5 py-2"
                      >
                        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-md border border-mint-400/20 bg-mint-400/15 text-[10px] font-semibold text-mint-300">
                          {index + 1}
                        </span>
                        <p className="text-[10.5px] leading-snug text-slate-400">{step}</p>
                      </div>
                    ))}
                  </div>
                  {!isWindows && (
                    <div className="mt-3 rounded-xl border border-white/[0.06] bg-black/20 px-3 py-2">
                      <p className="text-[10px] text-slate-500">
                        {promptEvent
                          ? 'Your browser supports one-tap install.'
                          : isMobile
                            ? 'Use the browser menu or Share sheet if no prompt appears.'
                            : 'Use the browser menu or address-bar install icon if no prompt appears.'}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Platform tabs */}
          <div className="mt-5">
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">Choose your platform</p>
            <div
              role="tablist"
              aria-label="Download platforms"
              className="grid grid-cols-2 gap-1.5 rounded-2xl border border-white/[0.07] bg-[#0E1117] p-1.5 sm:flex"
            >
              {PLATFORM_TABS.map((tab) => {
                const selected = active === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => selectPlatform(tab.id)}
                    className={`flex min-h-[46px] min-w-0 items-center justify-center gap-2 rounded-xl px-3 text-xs font-semibold transition sm:flex-1 ${
                      selected
                        ? 'bg-gradient-to-b from-emerald-500/[0.22] to-emerald-500/[0.08] text-emerald-200 shadow-[inset_0_0_0_1px_rgba(16,185,129,0.28)]'
                        : 'text-slate-400 hover:bg-white/[0.045] hover:text-white'
                    }`}
                  >
                    <tab.icon className="h-4 w-4" />
                    <span className="hidden sm:inline">{tab.label}</span>
                    <span className="sm:hidden">{tab.short}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Content for the selected platform */}
          <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
            <div className="card p-5 sm:p-6">
              {isWindows ? (
                <div id="windows-download">
                  <div className="mb-4 flex items-center gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-mint-400/25 bg-mint-400/10 text-mint-300">
                      <Monitor className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-white">Windows download &amp; setup</p>
                      <p className="text-[11px] text-slate-500">Installer or portable · setup choices inside the app · v{DESKTOP_APP_VERSION} · 64-bit Windows 10/11</p>
                    </div>
                  </div>
                  <DesktopInstaller compact />
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-mint-400/25 bg-mint-400/10 text-mint-300">
                      <activeTab.icon className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-white">Install steps</p>
                      <p className="text-[11px] text-slate-500">{activeTab.label}</p>
                    </div>
                  </div>
                  <ol className="mt-4 space-y-2">
                    {copy.steps.map((step, index) => (
                      <li
                        key={step}
                        className="flex items-start gap-3 rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2.5 transition hover:border-white/[0.12] hover:bg-white/[0.04]"
                      >
                        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg border border-mint-400/20 bg-gradient-to-br from-mint-400/25 to-plum-500/15 text-[10px] font-semibold text-mint-300">
                          {index + 1}
                        </span>
                        <p className="text-xs leading-relaxed text-slate-300">{step}</p>
                      </li>
                    ))}
                  </ol>

                  {active === 'ios' && (
                    <div className="mt-4 rounded-xl border border-gold/25 bg-gold/[0.07] p-3.5">
                      <p className="text-[11px] font-semibold text-gold">Safari push rules for iOS</p>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                        Apple only allows web push in Safari 16.4+ and only for apps added to the Home Screen. Once installed, iOS
                        delivers notifications through APNs even if the app is fully closed — no open tab required.
                      </p>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={install}
                    disabled={state === 'installing'}
                    className="btn-primary mt-4 min-h-[48px] w-full justify-center py-3"
                  >
                    {state === 'installing' ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : state === 'installed' ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <Download className="h-4 w-4" />
                    )}
                    {state === 'installing'
                      ? 'Waiting for your browser…'
                      : state === 'installed'
                        ? 'Installed — open from your home screen'
                        : `Install on ${active === 'ios' ? 'iPhone / iPad' : active === 'android' ? 'Android' : 'this browser'}`}
                  </button>
                  {message && (
                    <p className="mt-3 rounded-xl border border-mint-400/25 bg-mint-400/[0.07] px-3 py-2.5 text-[11px] leading-relaxed text-mint-300">
                      {message}
                    </p>
                  )}
                </>
              )}
            </div>

            <div className="space-y-4">
              <div className="card p-5">
                <p className="text-sm font-semibold text-white">Why install the app?</p>
                <div className="mt-3 space-y-2">
                  {FEATURES.map((feature) => (
                    <div key={feature.title} className="flex items-start gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-emerald-500/20 bg-emerald-500/10 text-emerald-300">
                        <feature.icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[11.5px] font-semibold text-slate-100">{feature.title}</p>
                        <p className="mt-0.5 text-[10.5px] leading-relaxed text-slate-500">{feature.body}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="card p-5">
                <p className="text-sm font-semibold text-white">Good to know</p>
                <ul className="mt-2.5 space-y-2 text-[11px] leading-relaxed text-slate-400">
                  <li className="flex gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint-300" />
                    Installing never changes your balance or offer progress.
                  </li>
                  <li className="flex gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint-300" />
                    Only the first verified launch from the installed app pays the install bonus.
                  </li>
                  <li className="flex gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint-300" />
                    A normal browser tab does not count as an install.
                  </li>
                </ul>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link href="/dashboard/apps" className="btn-ghost btn-sm">
                    <Rocket className="h-3.5 w-3.5" /> Tracking console
                  </Link>
                  <Link href="/install" className="btn-ghost btn-sm">
                    Install guide
                  </Link>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-5 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-mint-300/70" /> Cashcade apps use the same secure account and payouts.
            </span>
            {!signedIn && (
              <Link href="/signup" className="inline-flex items-center gap-1 font-semibold text-mint-300 hover:underline">
                Create an account <ArrowRight className="h-3 w-3" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
