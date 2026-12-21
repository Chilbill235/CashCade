import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { ChunkRecovery } from '@/components/chunk-recovery';
import { PwaBootstrap } from '@/components/pwa-bootstrap';
import { NativePushBridge } from '@/components/native-push-bridge';
import { MaintenanceGate } from '@/components/maintenance-gate';
import { getLandingData } from '@/lib/landing';
import { publicSiteUrl } from '@/lib/site-url';
import { supportSiteName } from '@/lib/support';
import './globals.css';
import './maintenance-ui.css';

// Bundled locally so the build does not depend on fetching Google Fonts.
// The file is the latin subset of Space Grotesk (variable, 300-700).
const displayFont = localFont({
  src: './fonts/space-grotesk-latin.woff2',
  weight: '300 700',
  style: 'normal',
  display: 'swap',
  variable: '--font-display',
  fallback: ['system-ui', 'sans-serif'],
});

const siteUrl = publicSiteUrl();
const siteName = supportSiteName();
const landing = getLandingData(siteName);
const defaultDescription = `Complete surveys, app installs and micro-tasks, then cash out in crypto from ${landing.minCashoutLabel}. Live payout tracking, push notifications and on-chain confirmations.`;

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: `${siteName} — get paid for offers, surveys and app tasks`,
    template: `%s · ${siteName}`,
  },
  description: defaultDescription,
  applicationName: siteName,
  manifest: '/manifest.webmanifest',
  category: 'finance',
  keywords: [
    siteName.toLowerCase(),
    'paid surveys',
    'app trials',
    'micro tasks',
    'crypto payouts',
    'USDT payouts',
    'earn crypto',
  ],
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 },
  },
  openGraph: {
    title: `${siteName} — crypto payouts for real tasks`,
    description: defaultDescription,
    url: siteUrl,
    siteName,
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: `${siteName} — crypto payouts for real tasks`,
    description: defaultDescription,
  },
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    // iOS ignores SVG touch icons — Safari's "Add to Home Screen" needs a PNG.
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
    shortcut: ['/icons/icon-192.png'],
  },
  other: {
    'apple-mobile-web-app-capable': 'yes',
    'mobile-web-app-capable': 'yes',
    'apple-mobile-web-app-status-bar-style': 'black-translucent',
    'apple-mobile-web-app-title': siteName,
    'color-scheme': 'dark',
  },
};

export const viewport: Viewport = {
  themeColor: '#04060b',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={displayFont.variable} suppressHydrationWarning>
      <body>
        {/* Apply saved appearance before first paint so the page never flashes. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var a=JSON.parse(localStorage.getItem('cashcade:appearance')||'{}');var r=document.documentElement;if(a.reduceMotion)r.dataset.reduceMotion='true';if(a.compact)r.dataset.density='compact';if(a.dimGlow)r.dataset.glow='off';}catch(e){}",
          }}
        />
        <ChunkRecovery />
        <PwaBootstrap />
        <NativePushBridge />
        <MaintenanceGate>{children}</MaintenanceGate>
      </body>
    </html>
  );
}
