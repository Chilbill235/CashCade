import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { ChunkRecovery } from '@/components/chunk-recovery';
import { PwaBootstrap } from '@/components/pwa-bootstrap';
import { MaintenanceGate } from '@/components/maintenance-gate';
import { publicSiteUrl } from '@/lib/site-url';
import './globals.css';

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

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'Cashcade — get paid for offers, surveys and app tasks',
    template: '%s · Cashcade',
  },
  description:
    'Complete surveys, app installs and micro-tasks, then cash out in crypto from $10. Live payout tracking, push notifications and on-chain confirmations.',
  applicationName: 'Cashcade',
  manifest: '/manifest.webmanifest',
  category: 'finance',
  keywords: [
    'cashcade',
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
    title: 'Cashcade — crypto payouts for real tasks',
    description: 'Surveys, app trials and micro-tasks that pay. Crypto cashouts with live on-chain tracking.',
    url: siteUrl,
    siteName: 'Cashcade',
    type: 'website',
    images: [
      {
        url: '/og.png',
        width: 1200,
        height: 630,
        alt: 'Cashcade — small tasks, real crypto payouts',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Cashcade — crypto payouts for real tasks',
    description: 'Surveys, app trials and micro-tasks that pay. Crypto cashouts with live on-chain tracking.',
    images: ['/og.png'],
  },
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    // iOS ignores SVG touch icons — Safari's "Add to Home Screen" needs a PNG.
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
    shortcut: ['/icons/icon-192.png'],
  },
  other: {
    'apple-mobile-web-app-capable': 'yes',
    'apple-mobile-web-app-status-bar-style': 'black-translucent',
    'apple-mobile-web-app-title': 'Cashcade',
  },
};

export const viewport: Viewport = {
  themeColor: '#04050a',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={displayFont.variable} suppressHydrationWarning>
      <body>
        <ChunkRecovery />
        <PwaBootstrap />
        <MaintenanceGate>{children}</MaintenanceGate>
      </body>
    </html>
  );
}
