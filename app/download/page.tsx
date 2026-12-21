import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { DownloadClient } from '@/components/download-client';
import { getSessionAccount } from '@/lib/auth';

export const metadata: Metadata = { title: 'Get the app' };
export const dynamic = 'force-dynamic';

export default async function DownloadPage({
  searchParams,
}: {
  searchParams: Promise<{ campaign?: string; platform?: string; click?: string }>;
}) {
  const params = await searchParams;
  const ua = (await headers()).get('user-agent') ?? '';
  const detected = /iphone|ipad|ipod/i.test(ua)
    ? 'ios'
    : /android/i.test(ua)
      ? 'android'
      : /windows|macintosh|linux|x11/i.test(ua)
        ? 'desktop'
        : 'android';
  const platform = params.platform ?? detected;
  const account = await getSessionAccount().catch(() => null);
  const signedIn = Boolean(account && account.status !== 'banned');
  return (
    <DownloadClient
      campaign={params.campaign ?? (platform === 'desktop' ? 'app-windows' : 'app-android')}
      platform={platform}
      clickId={params.click ?? null}
      signedIn={signedIn}
    />
  );
}
