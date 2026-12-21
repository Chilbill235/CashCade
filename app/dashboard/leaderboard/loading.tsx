import { DashboardPageSkeleton } from '@/components/skeletons';

export default function LeaderboardLoading() {
  return (
    <DashboardPageSkeleton tabs={2} cards={3} rows={8}>
      <div className="grid grid-cols-3 gap-2">
        {[0, 1, 2].map((index) => (
          <div key={index} className="skeleton-card p-3 text-center">
            <div className="skeleton mx-auto h-10 w-10 rounded-full" />
            <div className="skeleton mx-auto mt-2 h-3 w-16" />
            <div className="skeleton mx-auto mt-2 h-2.5 w-10" />
          </div>
        ))}
      </div>
    </DashboardPageSkeleton>
  );
}
