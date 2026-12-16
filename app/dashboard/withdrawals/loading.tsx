export default function WithdrawalsLoading() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="relative isolate overflow-hidden rounded-[22px] border border-white/[0.07] bg-[#0a0d17]/80 px-4 py-4 sm:px-5 sm:py-5">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 shrink-0 animate-pulse rounded-2xl bg-white/[0.05] sm:h-11 sm:w-11" />
          <div className="min-w-0 flex-1">
            <div className="h-3 w-16 animate-pulse rounded bg-white/[0.05]" />
            <div className="mt-2 h-7 w-44 animate-pulse rounded-lg bg-white/[0.07]" />
            <div className="mt-2.5 h-3.5 w-full max-w-sm animate-pulse rounded bg-white/[0.04]" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {[0, 1, 2, 3].map((key) => (
          <div
            key={key}
            className="h-[6.5rem] animate-pulse rounded-[20px] border border-white/[0.06] bg-white/[0.03]"
          />
        ))}
      </div>

      <div className="h-11 animate-pulse rounded-2xl bg-white/[0.03]" />

      <div className="card overflow-hidden">
        <div className="card-head">
          <div className="space-y-2">
            <div className="h-3.5 w-32 animate-pulse rounded bg-white/[0.06]" />
            <div className="h-2.5 w-44 animate-pulse rounded bg-white/[0.04]" />
          </div>
        </div>
        {[0, 1, 2, 3].map((key) => (
          <div key={key} className="flex items-center gap-3 border-b border-white/[0.05] px-4 py-3.5 last:border-0 sm:px-5 sm:py-4">
            <div className="h-9 w-9 shrink-0 animate-pulse rounded-xl bg-white/[0.05]" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="h-3.5 w-24 animate-pulse rounded bg-white/[0.06]" />
              <div className="h-2.5 w-40 max-w-full animate-pulse rounded bg-white/[0.04]" />
            </div>
            <div className="h-5 w-20 shrink-0 animate-pulse rounded-full bg-white/[0.05]" />
          </div>
        ))}
      </div>
      <span className="sr-only">Loading withdrawals…</span>
    </div>
  );
}
