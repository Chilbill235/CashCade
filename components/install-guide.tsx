'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import {
  Apple,
  ArrowRight,
  BellRing,
  Check,
  Download,
  Loader2,
  Monitor,
  Rocket,
  Share,
  ShieldCheck,
  Smartphone,
  Sparkles,
  WifiOff,
  type IconComponent,
} from '@/components/icons';
import { BrandMark } from '@/components/brand-mark';
import { DesktopInstaller } from '@/components/desktop-installer';
import { DESKTOP_APP_VERSION } from '@/lib/desktop-downloads';

type Platform = 'ios' | 'android' | 'windows' | 'browser';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

const TABS: Array<{ id: Platform; label: string; short: string; icon: IconComponent }> = [
  { id: 'ios', label: 'iPhone & iPad', short: 'iOS', icon: Apple },
  { id: 'android', label: 'Android', short: 'Android', icon: Smartphone },
  { id: 'windows', label: 'Windows app', short: 'Windows', icon: Monitor },
  { id: 'browser', label: 'Browser app', short: 'Browser', icon: Sparkles },
];

const STEPS: Record<Exclude<Platform, 'windows'>, string[]> = {
  ios: [
    'Open this page in Safari on your iPhone or iPad.',
    'Tap the Share button in the toolbar.',
    'Choose “Add to Home Screen”, then tap Add.',
    'Open Cashcade from the Home Screen and allow notifications when asked.',
  ],
  android: [
    'Open this page in Chrome on your Android phone or tablet.',
    'Tap “Install Cashcade” below, or open the menu and choose “Install app”.',
    'Confirm the install and open Cashcade from your app drawer.',
    'Allow notifications when asked so payout alerts arrive while the app is closed.',
  ],
  browser: [
    'Open this page in Chrome, Edge or Brave on your computer.',
    'Click “Install Cashcade” below, or use the install icon in the address bar.',
    'Launch Cashcade from your taskbar, dock or Start menu.',
    'Allow notifications so payouts and login alerts arrive while it is closed.',
  ],
};

const PANEL_COPY: Record<Platform, { title: string; lead: string[] }> = {
  ios: {
    title: 'Cashcade for iPhone & iPad',
    lead: [
      'Add Cashcade to your Home Screen from Safari.',
      'Push works while the app is fully closed on iOS 16.4 and later.',
    ],
  },
  android: {
    title: 'Cashcade for Android',
    lead: [
      'Install from Chrome for a full-screen dashboard, offline shell',
      'and background payout alerts.',
    ],
  },
  windows: {
    title: 'Cashcade for Windows',
    lead: [
      'Download the desktop app for native toasts, tray alerts and a quick-show shortcut.',
      'All setup choices are in the app setup screen.',
    ],
  },
  browser: {
    title: 'Cashcade browser app',
    lead: [
      'Install Cashcade as a progressive web app from Chrome, Edge or Brave.',
      'It opens in its own window like a desktop app.',
    ],
  },
};

const PLATFORM_HIGHLIGHTS: Record<Platform, Array<{ icon: IconComponent; title: string; body: string }>> = {
  ios: [
    { icon: BellRing, title: 'Closed-app push', body: 'Alerts arrive through Apple push on iOS 16.4 and later.' },
    { icon: WifiOff, title: 'Home Screen app', body: 'Full-screen launch with no Safari bars.' },
    { icon: ShieldCheck, title: 'Same secure login', body: 'Protected by 2FA and device approvals.' },
  ],
  android: [
    { icon: BellRing, title: 'Background alerts', body: 'Chrome delivers payout and security alerts while closed.' },
    { icon: WifiOff, title: 'Offline shell', body: 'Opens fast even on a weak connection.' },
    { icon: Rocket, title: '$0.50 launch bonus', body: 'Paid on the first verified launch from the app.' },
  ],
  windows: [
    { icon: BellRing, title: 'Native Windows toasts', body: 'Payout, offer, login and staff alerts on your desktop.' },
    { icon: ShieldCheck, title: 'Signs out on close', body: 'Closing Cashcade ends the session for security.' },
    { icon: Sparkles, title: 'Quick verify on return', body: 'Your saved account opens ready for password or 2FA.' },
  ],
  browser: [
    { icon: BellRing, title: 'Push while closed', body: 'Alerts appear even when no tab is open.' },
    { icon: WifiOff, title: 'Own window', body: 'Runs like a desktop app without browser tabs.' },
    { icon: ShieldCheck, title: 'Same account', body: 'Shares your Cashcade balance and offers.' },
  ],
};

const FAQS = [
  {
    q: 'Does installing change my balance or offers?',
    a: 'No. Your account, balance, offers and payout history stay exactly the same. Only the way you open Cashcade changes.',
  },
  {
    q: 'How does the Windows app handle my sign-in?',
    a: 'Closing the Windows app always signs you out and deletes the local session. When you open it again, your account is shown ready — just verify with your password and 2FA if enabled.',
  },
  {
    q: 'What happens to the setup options?',
    a: 'All setup choices — shortcuts, startup, tray behaviour, notifications, quick-show shortcut and hardware acceleration — live in the Windows setup screen inside the app, not on this page.',
  },
  {
    q: 'Why does Windows SmartScreen warn me?',
    a: 'The build is not code-signed yet. Choose More info → Run anyway. The file comes straight from the official Cashcade GitHub Releases page.',
  },
];

function detectInstallState(): boolean {
  if (typeof window === 'undefined') return false;
  const standalone = window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone = (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  return standalone || iosStandalone;
}

function Lines({
  lines,
  className,
  delay = 0,
  step = 70,
}: {
  lines: ReactNode[];
  className?: string;
  delay?: number;
  step?: number;
}) {
  return (
    <span className={className}>
      {lines.map((line, index) => (
        <span
          key={index}
          className="reveal-line block"
          style={{ animationDelay: `${delay + index * step}ms` }}
        >
          {line}
        </span>
      ))}
    </span>
  );
}

export function InstallGuide({ signedIn = false }: { signedIn?: boolean }) {
  const [platform, setPlatform] = useState<Platform>('android');
  const [installed, setInstalled] = useState(false);
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [state, setState] = useState<'idle' | 'installing' | 'installed'>('idle');
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const ua = window.navigator.userAgent;
    if (/iphone|ipad|ipod/i.test(ua)) setPlatform('ios');
    else if (/android/i.test(ua)) setPlatform('android');
    else if (/windows|macintosh|linux|x11/i.test(ua)) setPlatform('windows');
    else setPlatform('android');
    const alreadyInstalled = detectInstallState();
    setInstalled(alreadyInstalled);
    if (alreadyInstalled) setState('installed');

    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setState('installed');
      setMessage(
        'Installed. Open Cashcade from your home screen, Start menu or dock — the first verified launch records the install and pays the bonus.',
      );
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  function selectPlatform(next: Platform) {
    if (next === platform) return;
    setPlatform(next);
    setMessage(null);
    setState(installed ? 'installed' : 'idle');
  }

  async function install() {
    setMessage(null);
    if (platform === 'ios') {
      const ua = window.navigator.userAgent;
      const isSafari = /safari/i.test(ua) && !/crios|fxios|chrome|android/i.test(ua);
      setState(installed ? 'installed' : 'idle');
      setMessage(
        isSafari
          ? 'Tap the Share button in Safari, choose “Add to Home Screen”, then tap Add. Open Cashcade from the Home Screen to finish.'
          : 'Open this page in Safari on your iPhone or iPad, then tap Share → “Add to Home Screen” → Add.',
      );
      return;
    }
    if (platform === 'windows') return;
    if (!promptEvent) {
      const device = platform === 'android' ? 'Android Chrome' : 'Chrome, Edge or Brave';
      setMessage(
        `Open the browser menu in ${device} and choose “Install app” (or click the install icon in the address bar). Then launch Cashcade from the installed app.`,
      );
      return;
    }
    setState('installing');
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice?.catch(() => null);
      setPromptEvent(null);
      if (choice?.outcome === 'accepted') {
        setState('installed');
        setMessage(
          'Install accepted. Open Cashcade from your home screen or Start menu to finish — the app reports the install itself.',
        );
        return;
      }
      setState(installed ? 'installed' : 'idle');
      setMessage('Install dismissed, so nothing was recorded. You can install any time from the browser menu.');
    } catch {
      setState(installed ? 'installed' : 'idle');
      setMessage('The browser did not open the install prompt. Use the browser menu and choose “Install app”.');
    }
  }

  const tab = TABS.find((item) => item.id === platform) ?? TABS[1];
  const highlights = PLATFORM_HIGHLIGHTS[platform];
  const copy = PANEL_COPY[platform];
  const isWindows = platform === 'windows';

  return (
    <div id="install-guide" className="scroll-mt-24 space-y-4 sm:space-y-6">
      {/* Platform switcher */}
      <div
        role="tablist"
        aria-label="Choose your platform"
        className="grid grid-cols-4 gap-1.5 rounded-2xl border border-white/[0.07] bg-[#0E1117]/90 p-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] sm:gap-2"
      >
        {TABS.map((item) => {
          const active = platform === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls="install-platform-panel"
              onClick={() => selectPlatform(item.id)}
              className={`install-tab-button flex min-h-[50px] min-w-0 items-center justify-center gap-1.5 rounded-xl px-1.5 text-center text-[10.5px] font-semibold sm:min-h-[54px] sm:gap-2 sm:px-3 sm:text-xs ${
                active
                  ? 'bg-gradient-to-b from-mint-400/[0.24] to-mint-400/[0.07] text-mint-100 shadow-[inset_0_0_0_1px_rgba(78,242,192,0.34),0_14px_28px_-22px_rgba(78,242,192,0.85)] -translate-y-0.5'
                  : 'text-slate-400 hover:-translate-y-0.5 hover:bg-white/[0.045] hover:text-white'
              }`}
            >
              <item.icon className={`h-4 w-4 shrink-0 ${active ? 'text-mint-300' : ''}`} />
              <span className="truncate sm:hidden">{item.short}</span>
              <span className="hidden sm:inline">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main install panel */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.06fr)_minmax(0,0.94fr)] lg:items-stretch">
        <section
          id="install-platform-panel"
          role="tabpanel"
          aria-label={copy.title}
          className="relative flex h-full min-w-0 flex-col overflow-hidden rounded-3xl border border-white/[0.07] bg-[#0B0F16] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_24px_60px_-46px_rgba(0,0,0,0.9)] sm:p-6"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-mint-400/60 to-transparent"
          />

          <div key={platform} className="animate-tab-panel flex min-w-0 flex-1 flex-col">
            <div className="flex items-start gap-3.5">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-mint-400/25 bg-gradient-to-br from-mint-400/20 to-plum-500/10 text-mint-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]">
                <tab.icon className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="pill border-mint-400/20 bg-mint-400/[0.08] text-[9px] text-mint-300">
                    <Sparkles className="h-2.5 w-2.5" /> {isWindows ? `Windows v${DESKTOP_APP_VERSION}` : 'Free install'}
                  </span>
                  {isWindows && (
                    <span className="pill border-white/10 bg-white/[0.04] text-[9px] text-slate-400">
                      Windows 10 / 11 · 64-bit
                    </span>
                  )}
                  {installed && (
                    <span className="pill border-emerald-500/25 bg-emerald-500/10 text-[9px] text-emerald-300">
                      <Check className="h-2.5 w-2.5" /> Installed on this device
                    </span>
                  )}
                </div>
                <h2 className="h-display mt-2 text-xl font-semibold leading-tight text-white sm:text-2xl">
                  <span className="reveal-line block" style={{ animationDelay: '70ms' }}>
                    {copy.title}
                  </span>
                </h2>
              </div>
            </div>

            <p className="mt-2.5 text-[12px] leading-relaxed text-slate-400">
              <Lines lines={copy.lead} delay={120} step={70} />
            </p>

            {isWindows ? (
              <div className="mt-4">
                <DesktopInstaller compact />
              </div>
            ) : (
              <>
                <ol className="mt-4 space-y-2">
                  {STEPS[platform].map((step, index) => (
                    <li
                      key={step}
                      className="stagger-item flex items-start gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.025] px-3.5 py-3 transition hover:border-mint-400/20 hover:bg-white/[0.04]"
                      style={{ animationDelay: `${160 + index * 70}ms` }}
                    >
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-xl border border-mint-400/20 bg-gradient-to-br from-mint-400/25 to-plum-500/15 text-[11px] font-bold text-mint-300">
                        {index + 1}
                      </span>
                      <p className="min-w-0 flex-1 text-[12px] leading-relaxed text-slate-300">{step}</p>
                    </li>
                  ))}
                </ol>

                {platform === 'ios' && (
                  <div className="stagger-item mt-3 flex items-start gap-2.5 rounded-2xl border border-gold/25 bg-gold/[0.06] p-3.5" style={{ animationDelay: '460ms' }}>
                    <BellRing className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
                    <p className="min-w-0 flex-1 text-[11px] leading-relaxed text-slate-400">
                      <span className="font-semibold text-gold">Safari push rules:</span> Apple only allows web push in
                      Safari 16.4+ for apps added to the Home Screen. Once installed, alerts arrive through APNs even when
                      the app is closed.
                    </p>
                  </div>
                )}

                <div className="stagger-item mt-4" style={{ animationDelay: '500ms' }}>
                  <button
                    type="button"
                    onClick={() => void install()}
                    disabled={state === 'installing'}
                    className="btn-primary min-h-[52px] w-full justify-center gap-2 rounded-2xl px-5 py-3 text-[13px]"
                  >
                    {state === 'installing' ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : state === 'installed' ? (
                      <Check className="h-4 w-4" />
                    ) : platform === 'ios' ? (
                      <Share className="h-4 w-4" />
                    ) : (
                      <Download className="h-4 w-4" />
                    )}
                    {state === 'installing'
                      ? 'Waiting for your browser…'
                      : state === 'installed'
                        ? 'Installed — open from your home screen'
                        : platform === 'ios'
                          ? 'Show me how to install'
                          : promptEvent
                            ? 'Install Cashcade'
                            : platform === 'android'
                              ? 'Install on Android'
                              : 'Install browser app'}
                  </button>
                  <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-[10.5px] text-slate-500">
                    <ShieldCheck className="h-3 w-3 shrink-0 text-mint-300/70" />
                    {promptEvent
                      ? 'Your browser supports one-tap install.'
                      : platform === 'ios'
                        ? 'Safari Share menu → Add to Home Screen.'
                        : 'Use the browser menu → Install app if no prompt appears.'}
                  </p>
                  {message && (
                    <div
                      role="status"
                      className="mt-3 flex items-start gap-2.5 rounded-2xl border border-mint-400/25 bg-mint-400/[0.07] px-3.5 py-3 text-[11.5px] leading-relaxed text-mint-200"
                    >
                      <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint-300" />
                      <span className="min-w-0 flex-1">{message}</span>
                    </div>
                  )}
                </div>
              </>
            )}

            <div className="mt-4 grid gap-2 sm:grid-cols-3">
              {highlights.map((item, index) => (
                <div
                  key={item.title}
                  className="stagger-item rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3 transition hover:border-emerald-400/20 hover:bg-white/[0.035]"
                  style={{ animationDelay: `${isWindows ? 180 + index * 70 : 220 + index * 70}ms` }}
                >
                  <span className="grid h-8 w-8 place-items-center rounded-xl border border-emerald-500/20 bg-emerald-500/10 text-emerald-300">
                    <item.icon className="h-4 w-4" />
                  </span>
                  <p className="mt-2 text-[11px] font-semibold leading-snug text-slate-100">{item.title}</p>
                  <p className="mt-0.5 text-[10px] leading-relaxed text-slate-500">{item.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Side column */}
        <div className="flex min-w-0 flex-col gap-4">
          <section className="relative min-w-0 overflow-hidden rounded-3xl border border-white/[0.07] bg-[#0B0F16] p-5 sm:p-6">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-plum-400/60 to-transparent"
            />
            <div className="flex items-center gap-2.5">
              <BrandMark className="h-8 w-8 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">Why install Cashcade?</p>
                <p className="mt-0.5 text-[10px] text-slate-500">Everything works with your existing account</p>
              </div>
            </div>
            <div className="mt-4 space-y-2">
              {[
                { icon: BellRing, title: 'Alerts that reach you', body: 'Payout updates, offer credits and login alerts arrive even when the app is closed.' },
                { icon: WifiOff, title: 'Fast, full-screen access', body: 'Open Cashcade from your home screen, Start menu, taskbar or dock with no browser tabs.' },
                { icon: ShieldCheck, title: 'Secure by design', body: 'Same sign-in, 2FA and device approvals. The Windows app signs out every time you close it.' },
                { icon: Rocket, title: 'Install bonus', body: 'First verified launch from the installed app can earn a one-time $0.50 bonus.' },
              ].map((item, index) => (
                <div
                  key={item.title}
                  className="stagger-item flex items-start gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-3"
                  style={{ animationDelay: `${120 + index * 65}ms` }}
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-emerald-500/20 bg-emerald-500/10 text-emerald-300">
                    <item.icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11.5px] font-semibold leading-snug text-slate-100">{item.title}</p>
                    <p className="mt-0.5 text-[10.5px] leading-relaxed text-slate-500">{item.body}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              {signedIn ? (
                <Link
                  href="/dashboard"
                  className="btn-ghost min-h-[44px] flex-1 justify-center px-4 sm:flex-none"
                >
                  Open dashboard <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              ) : (
                <>
                  <Link href="/signup" className="btn-primary min-h-[44px] flex-1 justify-center px-4 sm:flex-none">
                    Create free account
                  </Link>
                  <Link href="/login" className="btn-ghost min-h-[44px] flex-1 justify-center px-4 sm:flex-none">
                    Sign in
                  </Link>
                </>
              )}
            </div>
          </section>

          <section className="min-w-0 rounded-3xl border border-white/[0.07] bg-[#0B0F16] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">This device</p>
                <p className="mt-0.5 text-[10px] text-slate-500">Install status for the current browser</p>
              </div>
              <span
                className={`pill text-[9px] ${
                  installed
                    ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                    : 'border-white/10 bg-white/[0.04] text-slate-400'
                }`}
              >
                {installed ? 'Installed app' : 'Browser tab'}
              </span>
            </div>
            <div className="mt-3 flex items-start gap-2.5 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-3">
              <span
                className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${
                  installed ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/[0.05] text-slate-400'
                }`}
              >
                {installed ? <Check className="h-3.5 w-3.5" /> : <Monitor className="h-3.5 w-3.5" />}
              </span>
              <p className="min-w-0 flex-1 text-[11px] leading-relaxed text-slate-400">
                {installed
                  ? 'Cashcade is running as an installed app. Push alerts can arrive while it is closed.'
                  : 'You are in a browser tab. Pick your platform above to install the app.'}
              </p>
            </div>
            <div className="mt-3 flex items-center gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-3">
              <Share className="h-4 w-4 shrink-0 text-plum-300" />
              <p className="min-w-0 flex-1 text-[10.5px] leading-relaxed text-slate-500">
                Tip: the install prompt can also appear inside the dashboard once your browser supports it.
              </p>
            </div>
          </section>
        </div>
      </div>

      {/* FAQ */}
      <section className="min-w-0 rounded-3xl border border-white/[0.07] bg-[#0B0F16] p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-mint-400/20 bg-mint-400/10 text-mint-300">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white">Common questions</p>
            <p className="mt-0.5 text-[10px] text-slate-500">Install, setup and security</p>
          </div>
        </div>
        <div className="mt-4 grid items-start gap-2.5 sm:grid-cols-2">
          {FAQS.map((item, index) => (
            <details
              key={item.q}
              className="stagger-item group min-w-0 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-3 transition open:border-mint-400/20 open:bg-mint-400/[0.04]"
              style={{ animationDelay: `${160 + index * 60}ms` }}
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-left text-[11.5px] font-semibold leading-snug text-slate-200 marker:hidden">
                <span className="min-w-0 flex-1">{item.q}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-500 transition group-open:rotate-90 group-open:text-mint-300" />
              </summary>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-400">{item.a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
