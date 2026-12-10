export default function DashboardLoading() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="space-y-2">
        <div className="h-3 w-24 animate-pulse rounded bg-white/[0.05]" />
        <div className="h-8 w-56 animate-pulse rounded-lg bg-white/[0.06]" />
        <div className="h-4 w-72 max-w-full animate-pulse rounded bg-white/[0.04]" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="h-64 animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.03]" />
        <div className="h-64 animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.03]" />
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {[0, 1, 2, 3].map((key) => (
          <div key={key} className="h-[4.75rem] animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.03]" />
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[0, 1, 2, 3].map((key) => (
          <div key={key} className="h-24 animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.03]" />
        ))}
      </div>

      <span className="sr-only">Loading dashboard…</span>
    </div>
  );
}
