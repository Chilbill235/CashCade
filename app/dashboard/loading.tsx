export default function DashboardLoading() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="relative overflow-hidden rounded-[1.75rem] border border-white/[0.08] bg-gradient-to-br from-white/[0.065] via-white/[0.024] to-transparent px-4 py-5 shadow-[0_28px_80px_-52px_rgba(0,0,0,0.96)] sm:px-6 sm:py-6">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent"
        />
        <div className="h-3 w-24 animate-pulse rounded bg-white/[0.06]" />
        <div className="mt-3 h-8 w-64 max-w-full animate-pulse rounded-lg bg-white/[0.07]" />
        <div className="mt-2.5 h-4 w-80 max-w-full animate-pulse rounded bg-white/[0.04]" />
        <div className="hairline mt-4 opacity-50" />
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
