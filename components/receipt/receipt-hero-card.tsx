import { ShieldCheck } from '@/components/icons';
import { CryptoIcon } from '@/components/crypto-icon';
import { SemanticStepTracker } from '@/components/withdrawals/semantic-step-tracker';
import { currencyIconPath, statusMeta } from '@/lib/currencies';
import { formatCents } from '@/lib/format';
import { ReceiptCopyButton } from './copy-button';

const TONE_PILL: Record<string, string> = {
  mint: 'border-mint-400/30 bg-mint-400/10 text-mint-300',
  blue: 'border-sky-400/25 bg-sky-400/10 text-sky-300',
  violet: 'border-violet-400/25 bg-violet-400/10 text-violet-300',
  amber: 'border-amber-400/25 bg-amber-400/10 text-amber-300',
  red: 'border-rose-400/30 bg-rose-500/10 text-rose-300',
  slate: 'border-white/10 bg-white/[0.04] text-slate-300',
};

export function ReceiptHeroCard({
  shortId,
  amountCents,
  feeCents,
  currencyCode,
  ticker,
  network,
  status,
  demo,
  hasTxHash,
}: {
  shortId: string;
  amountCents: number;
  feeCents: number;
  currencyCode: string;
  ticker: string;
  network: string;
  status: string;
  demo: boolean;
  hasTxHash: boolean;
}) {
  const meta = statusMeta(status);
  const failed = status === 'failed';
  const cancelled = status === 'cancelled';
  const completed = status === 'completed';
  const live = !completed && !failed && !cancelled;
  const payableFee = Math.max(0, feeCents);
  const netCents = Math.max(0, amountCents - payableFee);
  const iconPath = currencyIconPath(currencyCode);
  const statusLabel = failed ? 'Failed · Refunded' : cancelled ? 'Cancelled · Refunded' : meta.label;
  const tonePill = TONE_PILL[meta.tone] ?? TONE_PILL.slate;

  return (
    <section className="card relative overflow-hidden shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-8 top-0 z-10 h-px bg-gradient-to-r from-transparent via-mint-400/70 to-transparent"
      />

      <div className="border-b border-white/[0.06] bg-gradient-to-br from-mint-400/[0.06] via-transparent to-plum-500/[0.05] px-4 py-4 sm:px-6 sm:py-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="label">Payout receipt</p>
          <span className={`pill ${tonePill}`}>
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            {statusLabel}
          </span>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-mint-400/25 bg-mint-400/[0.08] px-2.5 text-[11px] font-semibold text-mint-200">
            <ShieldCheck className="h-3.5 w-3.5 text-mint-300" />
            Verified Signed Receipt
            <span className="num font-mono text-mint-300/80">#{shortId}</span>
          </span>
          <ReceiptCopyButton label="Copy proof link" copiedLabel="Proof link copied" variant="pill" />
          {live && (
            <span className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-sky-400/20 bg-sky-400/[0.07] px-2.5 text-[11px] font-medium text-sky-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-300" /> Live status
            </span>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="label">Amount</p>
            <p className="num mt-1 text-4xl font-bold tracking-tight tabular-nums text-white sm:text-5xl">
              {formatCents(amountCents)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex min-h-9 items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 text-xs font-semibold text-slate-200">
              {iconPath ? (
                <CryptoIcon src={iconPath} ticker={ticker} network={network} alt={`${ticker} logo`} size={20} />
              ) : (
                <span className="grid h-4 w-4 place-items-center text-[10px] text-slate-400">{ticker.slice(0, 1)}</span>
              )}
              <span className="num">
                {ticker} · {network}
              </span>
            </span>
            {demo && <span className="pill border-gold/25 bg-gold/10 text-gold">demo payout</span>}
          </div>
        </div>
      </div>

      <div className="border-b border-white/[0.06] px-4 py-4 sm:px-6">
        <SemanticStepTracker
          status={status}
          hasTxHash={hasTxHash}
          liveSuffix=" · refreshes automatically"
        />
      </div>

      {/* 2x2 on narrow phones so $ amounts never wrap; 3 cells from sm up. */}
      <div className="grid grid-cols-2 bg-[#0B0E15] sm:grid-cols-3">
        <div className="min-w-0 border-b border-white/[0.06] px-3 py-3 sm:border-b-0 sm:border-r sm:px-5">
          <p className="text-[10px] uppercase tracking-[0.12em] text-slate-500">Requested</p>
          <p className="num mt-1 whitespace-nowrap text-sm font-semibold tabular-nums text-white sm:text-base">
            {formatCents(amountCents)}
          </p>
        </div>
        <div className="min-w-0 border-b border-white/[0.06] px-3 py-3 sm:border-b-0 sm:border-r sm:px-5">
          <p className="text-[10px] uppercase tracking-[0.12em] text-slate-500">Platform fee</p>
          <p
            className={`num mt-1 whitespace-nowrap text-sm font-semibold tabular-nums sm:text-base ${
              payableFee > 0 ? 'text-white' : 'text-mint-300'
            }`}
          >
            {payableFee > 0 ? formatCents(payableFee) : 'No fee'}
          </p>
        </div>
        <div className="col-span-2 min-w-0 px-3 py-3 sm:col-span-1 sm:px-5">
          <p className="text-[10px] uppercase tracking-[0.12em] text-slate-500">
            {failed || cancelled ? 'Returned to balance' : 'Net sent'}
          </p>
          <p
            className={`num mt-1 whitespace-nowrap text-sm font-semibold tabular-nums sm:text-base ${
              failed || cancelled ? 'text-white' : 'text-mint-300'
            }`}
          >
            {formatCents(failed || cancelled ? amountCents : netCents)}
          </p>
        </div>
      </div>
    </section>
  );
}
