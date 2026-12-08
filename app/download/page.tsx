import type { Metadata } from 'next';
import { DownloadClient } from '@/components/download-client';

export const metadata: Metadata = { title: 'Get the app' };
export const dynamic = 'force-dynamic';

export default async function DownloadPage({
  searchParams,
}: {
  searchParams: Promise<{ campaign?: string; platform?: string; click?: string }>;
}) {
  const params = await searchParams;
  return (
    <DownloadClient
      campaign={params.campaign ?? 'app-android'}
      platform={params.platform ?? 'android'}
      clickId={params.click ?? null}
    />
  );
}
