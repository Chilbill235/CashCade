import { DashboardPageSkeleton } from '@/components/skeletons';

export default function SettingsLoading() {
  return (
    <DashboardPageSkeleton tabs={4} cards={0} rows={0}>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="skeleton-card p-5">
            <div className="flex items-center gap-3">
              <div className="skeleton h-10 w-10 rounded-xl" />
              <div className="flex-1 space-y-2">
                <div className="skeleton h-3.5 w-36" />
                <div className="skeleton h-2.5 w-48 max-w-full" />
              </div>
            </div>
            <div className="skeleton mt-4 h-10 w-full rounded-xl" />
          </div>
        ))}
      </div>
    </DashboardPageSkeleton>
  );
}
