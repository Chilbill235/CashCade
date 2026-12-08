export function LoadingScreen({
  label = 'Loading Cashcade',
  detail = 'Warming up your dashboard',
}: {
  label?: string;
  detail?: string;
}) {
  return (
    <div
      className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-ink-950 px-6"
      role="status"
      aria-live="polite"
    >
      <div className="pointer-events-none absolute inset-0 grid-lines opacity-25" />
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[28rem] w-[28rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-mint-400/[0.09] blur-3xl" />
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-56 w-56 -translate-x-1/2 -translate-y-1/2 rounded-full bg-plum-500/[0.12] blur-3xl" />

      <div className="relative flex flex-col items-center text-center">
        <div className="relative h-28 w-28">
          <span className="absolute inset-0 animate-spin rounded-full border border-mint-400/15 border-t-mint-400 [animation-duration:1.5s]" />
          <span className="absolute inset-2 animate-[spin_2.1s_linear_infinite_reverse] rounded-full border border-plum-400/15 border-b-plum-400" />
          <span className="absolute inset-4 animate-[ping_2.6s_ease-out_infinite] rounded-full border border-mint-400/20" />
          <span className="absolute inset-0 grid place-items-center">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-mint-400 font-display text-xl font-bold text-ink-950 shadow-[0_0_50px_-10px_rgba(78,242,192,0.8)]">
              C
            </span>
          </span>
        </div>

        <p className="mt-7 h-display text-lg font-semibold tracking-tight text-white">{label}</p>
        <p className="mt-1 text-[11px] text-slate-500">{detail}</p>

        <div className="mt-5 flex items-center gap-1.5" aria-hidden="true">
          {[0, 1, 2].map((index) => (
            <span
              key={index}
              className="h-1.5 w-1.5 animate-bounce rounded-full bg-mint-400/80"
              style={{ animationDelay: `${index * 140}ms`, animationDuration: '900ms' }}
            />
          ))}
        </div>

        <div className="mt-6 h-px w-40 overflow-hidden rounded-full bg-white/[0.06]">
          <span className="block h-full w-1/2 animate-[shimmer_1.7s_ease-in-out_infinite] rounded-full bg-gradient-to-r from-transparent via-mint-400 to-transparent" />
        </div>
      </div>
    </div>
  );
}
