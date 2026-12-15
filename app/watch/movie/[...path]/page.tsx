import { WatchRoute } from '@/components/watch/watch-page';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Tracked movie quiz', robots: { index: false, follow: false } };

export default async function WatchMoviePage({ params }: { params: Promise<{ path?: string[] }> }) {
  const { path } = await params;
  return <WatchRoute kind="movie" path={path} />;
}
