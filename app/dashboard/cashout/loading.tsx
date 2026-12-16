export default function CashoutLoading() {
  return (
    <div className="space-y-5" aria-busy="true">
      <div className="relative isolate overflow-hidden rounded-[22px] border border-white/[0.07] bg-[#0a0d17]/80 px-4 py-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_22px_60px_-46px_rgba(0,0,0,0.95)] sm:px-5 sm:py-5">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 shrink-0 animate-pulse rounded-2xl bg-white/[0.05] sm:h-11 sm:w-11" />
          <div className="min-w-0 flex-1">
            <div className="h-3 w-20 animate-pulse rounded bg-white/[0.05]" />
            <div className="mt-2 h-7 w-40 animate-pulse rounded-lg bg-white/[0.07]" />
            <div className="mt-2.5 h-3.5 w-full max-w-md animate-pulse rounded bg-white/[0.04]" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="card min-w-0 overflow-hidden">
          <div className="flex items-center gap-3 border-b border-white/[0.06] px-4 py-3.5 sm:px-5 sm:py-4">
            <div className="h-9 w-9 animate-pulse rounded-xl bg-white/[0.05]" />
            <div className="flex-1 space-y-1.5">
              <div className="h-3.5 w-28 animate-pulse rounded bg-white/[0.06]" />
              <div className="h-2.5 w-40 max-w-full animate-pulse rounded bg-white/[0.04]" />
            </div>
            <div className="h-5 w-14 animate-pulse rounded-full bg-white/[0.05]" />
          </div>
          <div className="space-y-4 p-4 sm:space-y-5 sm:p-5">
            <div className="h-24 animate-pulse rounded-2xl bg-white/[0.03]" />
            <div className="h-32 animate-pulse rounded-2xl bg-white/[0.03]" />
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {[0, 1, 2, 3, 4, 5].map((key) => (
                <div key={key} className="h-[4.5rem] animate-pulse rounded-2xl bg-white/[0.03]" />
              ))}
            </div>
            <div className="h-12 animate-pulse rounded-xl bg-white/[0.03]" />
            <div className="h-28 animate-pulse rounded-2xl bg-white/[0.03]" />
          </div>
        </div>

        <div className="space-y-4">
          <div className="hidden h-56 animate-pulse rounded-[20px] border border-white/[0.06] bg-white/[0.03] lg:block" />
          <div className="h-40 animate-pulse rounded-[20px] border border-white/[0.06] bg-white/[0.03]" />
          <div className="h-36 animate-pulse rounded-[20px] border border-white/[0.06] bg-white/[0.03]" />
          <div className="h-28 animate-pulse rounded-[20px] border border-white/[0.06] bg-white/[0.03]" />
        </div>
      </div>
      <span className="sr-only">Loading cashout page…</span>
    </div>
  );
}
