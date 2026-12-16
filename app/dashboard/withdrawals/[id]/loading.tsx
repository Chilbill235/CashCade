export default function WithdrawalTrackerLoading() {
  return (
    <div className="mx-auto max-w-6xl space-y-3" aria-busy="true">
      <div className="flex items-center gap-2">
        <div className="h-8 w-28 animate-pulse rounded-lg bg-white/[0.04]" />
        <div className="ml-auto h-9 w-28 animate-pulse rounded-xl bg-white/[0.04]" />
      </div>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="space-y-3">
          <div className="card h-64 animate-pulse" />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="card h-48 animate-pulse" />
            <div className="card h-48 animate-pulse" />
          </div>
        </div>
        <div className="space-y-3">
          <div className="card h-64 animate-pulse" />
          <div className="card h-36 animate-pulse" />
        </div>
      </div>
      <span className="sr-only">Loading payout tracker…</span>
    </div>
  );
}
