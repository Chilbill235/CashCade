import type { MetadataRoute } from 'next';
import { getLandingData } from '@/lib/landing';
import { supportSiteName } from '@/lib/support';

export default function manifest(): MetadataRoute.Manifest {
  const siteName = supportSiteName();
  const data = getLandingData(siteName);
  return {
    id: '/dashboard',
    name: `${siteName} — paid offers & crypto cashouts`,
    short_name: siteName,
    description: `Complete surveys, app trials and micro-tasks, then cash out in crypto from ${data.minCashoutLabel} with live payout tracking.`,
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    display_override: ['standalone', 'minimal-ui'],
    orientation: 'any',
    background_color: '#04060b',
    theme_color: '#04060b',
    categories: ['finance', 'productivity', 'lifestyle'],
    launch_handler: { client_mode: ['navigate-existing', 'auto'] },
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-384.png', sizes: '384x384', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-1024.png', sizes: '1024x1024', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    ],
    shortcuts: [
      {
        name: 'Offer wall',
        short_name: 'Offers',
        url: '/dashboard/offers',
        description: 'Browse paid offers',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
      {
        name: 'Cash out',
        short_name: 'Cashout',
        url: '/dashboard/cashout',
        description: 'Withdraw in crypto',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
      {
        name: 'Daily quests',
        short_name: 'Quests',
        url: '/dashboard/quests',
        description: 'Check in and claim bonuses',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
    ],
  };
}
