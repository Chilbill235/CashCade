import { DashboardPageSkeleton } from '@/components/skeletons';

export default function OffersLoading() {
  return (
    <DashboardPageSkeleton tabs={5} cards={0} rows={0}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="skeleton-card p-4">
            <div className="flex items-center gap-3">
              <div className="skeleton h-11 w-11 shrink-0 rounded-2xl" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="skeleton h-3.5 w-32 max-w-full" />
                <div className="skeleton h-2.5 w-24" />
              </div>
              <div className="skeleton h-6 w-14 shrink-0 rounded-lg" />
            </div>
            <div className="skeleton mt-4 h-3 w-full" />
            <div className="skeleton mt-2 h-3 w-3/4" />
            <div className="mt-4 flex gap-2">
              <div className="skeleton h-5 w-16 rounded-full" />
              <div className="skeleton h-5 w-20 rounded-full" />
            </div>
            <div className="skeleton mt-4 h-10 w-full rounded-xl" />
          </div>
        ))}
      </div>
      <span className="sr-only">Loading offers…</span>
    </DashboardPageSkeleton>
  );
}
