import { WatchRoute } from '@/components/watch/watch-page';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Tracked video watch', robots: { index: false, follow: false } };

export default async function WatchVideoPage({ params }: { params: Promise<{ path?: string[] }> }) {
  const { path } = await params;
  return <WatchRoute kind="video" path={path} />;
}
