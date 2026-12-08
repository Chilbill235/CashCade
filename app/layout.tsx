import type { Metadata, Viewport } from 'next';
import { Space_Grotesk } from 'next/font/google';
import './globals.css';

// Self-hosted at build time: no third-party CSS fetch, no extra preconnects,
// and the font swaps with a metric-matched fallback.
const displayFont = Space_Grotesk({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-display',
});

const siteUrl = process.env.APP_URL || 'http://localhost:3000';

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
  openGraph: {
    title: 'Cashcade — crypto payouts for real tasks',
    description: 'Surveys, app trials and micro-tasks that pay. Crypto cashouts with live on-chain tracking.',
    url: siteUrl,
    siteName: 'Cashcade',
    type: 'website',
  },
  icons: {
    icon: [{ url: '/icon.svg', type: 'image/svg+xml' }],
    apple: [{ url: '/icon.svg' }],
  },
  other: {
    'apple-mobile-web-app-capable': 'yes',
    'apple-mobile-web-app-status-bar-style': 'black-translucent',
  },
};

export const viewport: Viewport = {
  themeColor: '#05060a',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={displayFont.variable} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
