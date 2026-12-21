'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Apple, Check, Download, Monitor, Share, Smartphone, type IconComponent } from '@/components/icons';
import { Segmented } from '@/components/ui';
import { DESKTOP_DOWNLOAD_URLS } from '@/lib/desktop-downloads';

type Platform = 'ios' | 'android' | 'desktop';

const TABS: Array<{ id: Platform; label: string; icon: IconComponent }> = [
  { id: 'ios', label: 'iPhone / iPad', icon: Apple },
  { id: 'android', label: 'Android', icon: Smartphone },
  { id: 'desktop', label: 'Desktop', icon: Monitor },
];

const STEPS: Record<Platform, string[]> = {
  ios: [
    'Open this page in Safari (not Chrome or an in-app browser).',
    'Tap the Share button in the toolbar.',
    'Choose “Add to Home Screen”, then tap Add.',
    'Open Cashcade from the Home Screen and enable notifications inside Settings → Notifications.',
  ],
  android: [
    'Open this page in Chrome.',
    'Tap the three-dot menu and choose “Install app” (or the install banner).',
    'Confirm the install and open Cashcade from your app drawer.',
    'Enable notifications when prompted — push is delivered by Chrome even when the app is closed.',
  ],
  desktop: [
    'Open this page in Chrome, Edge or Brave.',
    'Click the install icon in the address bar (or menu → Install Cashcade).',
    'Launch the installed app from your dock or start menu.',
    'Allow notifications so payouts and login alerts arrive while the app is closed.',
  ],
};

export function InstallGuide() {
  const [platform, setPlatform] = useState<Platform>('android');
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const ua = window.navigator.userAgent;
    if (/iphone|ipad|ipod/i.test(ua)) setPlatform('ios');
    else if (/android/i.test(ua)) setPlatform('android');
    else setPlatform('desktop');
    setInstalled(
      window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true,
    );
  }, []);

  return (
    <div className="space-y-5">
      <div className="card relative overflow-hidden p-5 sm:p-6">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-mint-400/50 to-transparent"
        />
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-xl border border-mint-400/20 bg-mint-400/10 text-mint-300">
            <Download className="h-4 w-4" />
          </span>
          <p className="text-sm font-semibold text-white">Install on your device</p>
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
          Installing gives you a full-screen app, offline access and — critically on iOS — the ability to receive push
          notifications while the app is closed.
        </p>

        <Segmented
          ariaLabel="Install platform"
          value={platform}
          onChange={setPlatform}
          items={TABS.map((tab) => ({
            id: tab.id,
            label: tab.label,
            icon: <tab.icon className="h-3.5 w-3.5" />,
          }))}
          className="mt-4"
        />

        {platform === 'desktop' && (
          <div className="mt-4 overflow-hidden rounded-2xl border border-mint-400/25 bg-gradient-to-br from-mint-400/[0.12] via-[#0b1118] to-plum-500/[0.08] p-4 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),0_18px_40px_-30px_rgba(78,242,192,0.7)]">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-mint-400/25 bg-mint-400/15 text-mint-300">
                <Monitor className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white">Cashcade for Windows</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
                  Real desktop app with its own window, taskbar icon and push notifications. Version 1.0.0, 64-bit Windows 10 or 11.
                </p>
              </div>
            </div>
            <a
              href={DESKTOP_DOWNLOAD_URLS.installer}
              className="btn-primary mt-3.5 w-full py-3"
            >
              <Download className="h-4 w-4" />
              Download installer (.exe) · 184 MB
            </a>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <a
                href={DESKTOP_DOWNLOAD_URLS.portable}
                className="btn-ghost btn-sm"
              >
                <Download className="h-3.5 w-3.5" />
                Portable .exe · 156 MB
              </a>
              <span className="text-[10px] text-slate-500">No install needed for portable</span>
            </div>
            <p className="mt-3 text-[10px] leading-relaxed text-slate-500">
              The installer adds Start Menu and desktop shortcuts. The app loads the live Cashcade site, so updates arrive at
              once without reinstalling. Windows may show a SmartScreen warning because the build is not code-signed: choose
              More info → Run anyway.
            </p>
          </div>
        )}

        <p className="mt-5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
          {platform === 'desktop' ? 'Or install as a browser app (PWA)' : 'Steps'}
        </p>
        <ol className="mt-2 space-y-2">
          {STEPS[platform].map((step, index) => (
            <li
              key={step}
              className="flex gap-3 rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2.5 transition hover:border-white/[0.12] hover:bg-white/[0.04]"
            >
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg border border-mint-400/20 bg-gradient-to-br from-mint-400/25 to-plum-500/15 text-[10px] font-semibold text-mint-300">
                {index + 1}
              </span>
              <p className="text-xs leading-relaxed text-slate-300">{step}</p>
            </li>
          ))}
        </ol>

        {platform === 'ios' && (
          <div className="mt-4 rounded-xl border border-gold/25 bg-gold/[0.07] p-3">
            <p className="text-[11px] font-semibold text-gold">Safari push rules for iOS</p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              Apple only allows web push in Safari 16.4+ and only for apps added to the Home Screen. Once installed, iOS
              delivers notifications through APNs even if the app is fully closed — no open tab required.
            </p>
          </div>
        )}

        {platform === 'desktop' && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
            <Monitor className="mt-0.5 h-4 w-4 shrink-0 text-mint-300" />
            <p className="text-[10px] leading-relaxed text-slate-500">
              Using the .exe? Open Settings → Notifications inside the app and turn on push. The app window then shows
              payouts, offer credits and sign-in alerts, even when it is in the background.
            </p>
          </div>
        )}

        <div className="mt-4 flex items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
          <Share className="h-4 w-4 text-plum-300" />
          <p className="text-[10px] leading-relaxed text-slate-500">
            Tip: the install prompt also appears inside the dashboard once your browser supports it.
          </p>
        </div>
      </div>

      <div className="card relative overflow-hidden p-5 sm:p-6">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-plum-400/50 to-transparent"
        />
        <p className="text-sm font-semibold text-white">Is this device installed?</p>
        <div className="mt-3 flex items-center gap-2">
          <span className={`grid h-6 w-6 place-items-center rounded-full ${installed ? 'bg-mint-400/15 text-mint-300' : 'bg-white/[0.05] text-slate-500'}`}>
            {installed ? <Check className="h-3.5 w-3.5" /> : <Monitor className="h-3.5 w-3.5" />}
          </span>
          <p className="text-xs text-slate-400">
            {installed ? 'Running as an installed app — push can arrive while closed.' : 'Running in a browser tab.'}
          </p>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/dashboard/settings?tab=notifications" className="btn-primary btn-sm">
            Open notification settings
          </Link>
          <Link href="/dashboard" className="btn-ghost btn-sm">
            Back to dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
