import { Check, Clock4, X } from '@/components/icons';
import { WITHDRAWAL_STEPS, statusMeta } from '@/lib/currencies';

type StepState = 'done' | 'active' | 'failed' | 'todo';

/**
 * Shared 4-step payout tracker for the public receipt and the account tracker.
 * Done steps are solid emerald with a check, the live step pulses, and a
 * failed/cancelled payout stops at the exact stage it stopped.
 */
export function SemanticStepTracker({
  status,
  hasTxHash = false,
  liveSuffix,
}: {
  status: string;
  hasTxHash?: boolean;
  /** Extra note text appended while the payout is still moving (for example " · refreshes every 5s"). */
  liveSuffix?: string;
}) {
  const meta = statusMeta(status);
  const failed = status === 'failed';
  const cancelled = status === 'cancelled';
  const completed = status === 'completed';
  const live = !completed && !failed && !cancelled;

  // Before broadcast if there is no tx hash; on the broadcast step if one exists.
  const failIndex = failed ? (hasTxHash ? 2 : 1) : 0;
  const stepStates: StepState[] = WITHDRAWAL_STEPS.map((_, index) => {
    if (failed) return index < failIndex ? 'done' : index === failIndex ? 'failed' : 'todo';
    if (cancelled) return index === 0 ? 'failed' : 'todo';
    if (completed) return 'done';
    if (index < meta.step) return 'done';
    if (index === meta.step) return 'active';
    return 'todo';
  });

  function lineColor(from: StepState, to: StepState): string {
    if (to === 'failed') return 'bg-rose-400/60';
    if (from === 'done' && (to === 'done' || to === 'active')) return 'bg-mint-500/60';
    return 'bg-white/10';
  }

  const note = failed
    ? 'Payout failed and funds returned'
    : cancelled
      ? 'Cancelled before payout'
      : completed
        ? 'Confirmed on-chain'
        : `${meta.note}${liveSuffix ?? ''}`;

  return (
    <div>
      <div className="flex items-center">
        {WITHDRAWAL_STEPS.map((label, index) => {
          const state = stepStates[index];
          return (
            <div key={label} className="flex flex-1 flex-col items-center gap-1.5">
              <div className="flex w-full items-center">
                <div
                  className={`h-px flex-1 ${
                    index === 0 ? 'bg-transparent' : lineColor(stepStates[index - 1], state)
                  }`}
                />
                <span
                  className={`relative grid h-8 w-8 shrink-0 place-items-center rounded-full border text-[11px] font-semibold tabular-nums sm:h-9 sm:w-9 ${
                    state === 'done'
                      ? 'border-mint-400/60 bg-mint-500 text-white shadow-[0_0_16px_-4px_rgba(78,242,192,0.6)]'
                      : state === 'active'
                        ? 'animate-pulse border-mint-400/60 bg-mint-400/15 text-mint-300 ring-2 ring-mint-400/30'
                        : state === 'failed'
                          ? 'border-rose-400/60 bg-rose-500/20 text-rose-300'
                          : 'border-white/10 bg-[#0E1117] text-slate-500'
                  }`}
                >
                  {state === 'done' ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : state === 'failed' ? (
                    <X className="h-3.5 w-3.5" />
                  ) : (
                    index + 1
                  )}
                </span>
                <div
                  className={`h-px flex-1 ${
                    index === WITHDRAWAL_STEPS.length - 1 ? 'bg-transparent' : lineColor(state, stepStates[index + 1])
                  }`}
                />
              </div>
              <span
                className={`text-center text-[10.5px] leading-tight sm:text-[11px] ${
                  state === 'failed'
                    ? 'text-rose-300'
                    : state === 'active'
                      ? 'text-mint-300'
                      : state === 'done'
                        ? 'text-slate-200'
                        : 'text-slate-500'
                }`}
              >
                {label}
              </span>
            </div>
          );
        })}
      </div>
      <p
        className={`mt-3 flex items-center justify-center gap-1.5 text-center text-[11px] leading-relaxed ${
          failed ? 'text-rose-300' : 'text-slate-400'
        }`}
      >
        {live && <Clock4 className="h-3 w-3 shrink-0 text-sky-300" />}
        {note}
      </p>
    </div>
  );
}
