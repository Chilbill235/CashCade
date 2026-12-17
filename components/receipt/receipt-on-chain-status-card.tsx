import { CheckCircle2, ExternalLink, XCircle } from '@/components/icons';
import { CopyField } from '@/components/ui';
import { formatCents, formatDateTime } from '@/lib/format';

export function ReceiptOnChainStatusCard({
  status,
  amountCents,
  network,
  txHash,
  explorerUrl,
  createdAt,
  completedAt,
}: {
  status: string;
  amountCents: number;
  network: string;
  txHash: string | null;
  explorerUrl: string | null;
  createdAt: string;
  completedAt: string | null;
}) {
  const failed = status === 'failed';
  const cancelled = status === 'cancelled';
  const completed = status === 'completed';

  return (
    <section className="card overflow-hidden rounded-2xl">
      <div className="border-b border-white/[0.08] p-5 sm:p-6">
        {failed && (
          <div className="rounded-2xl border border-rose-400/25 bg-rose-500/[0.07] px-3.5 py-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-rose-300">
              <XCircle className="h-4 w-4 shrink-0" /> Payout failed — {formatCents(amountCents)} returned
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              The payment provider could not complete this transfer. The full {formatCents(amountCents)} was returned to
              the account balance — nothing left the wallet.
            </p>
            <p className="mt-2 text-[11px] text-slate-500">
              Requested {formatDateTime(createdAt)} · no blockchain transaction was created
            </p>
          </div>
        )}

        {cancelled && (
          <div className="rounded-2xl border border-white/10 bg-white/[0.025] px-3.5 py-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-slate-200">
              <XCircle className="h-4 w-4 shrink-0" /> Payout cancelled — {formatCents(amountCents)} returned
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              This payout was cancelled before any funds were sent. The balance was released back to the account.
            </p>
          </div>
        )}

        {completed && (
          <div className="rounded-2xl border border-mint-400/25 bg-mint-400/[0.06] px-3.5 py-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-mint-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" /> Payout complete
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-mint-100/80">
              {formatCents(amountCents)} reached the destination wallet
              {completedAt ? ` on ${formatDateTime(completedAt)}` : ''}.
            </p>
          </div>
        )}

        {!failed && !cancelled && !completed && (
          <div className="rounded-2xl border border-sky-400/20 bg-sky-400/[0.06] px-3.5 py-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-sky-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-300" /> Payout in progress
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              This page updates itself while the payout moves on-chain. The transaction hash appears as soon as it is
              broadcast.
            </p>
          </div>
        )}
      </div>

      <div className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="label text-slate-300">Blockchain transaction</h2>
          {txHash ? (
            <span className="pill border-mint-400/25 bg-mint-400/10 text-mint-300">broadcast</span>
          ) : (
            <span className="pill border-white/10 bg-white/[0.04] text-slate-400">not broadcast</span>
          )}
        </div>

        {txHash ? (
          <>
            <div className="mt-3">
              <CopyField value={txHash} wrap ariaLabel="Copy transaction hash" />
            </div>
            {explorerUrl && (
              <a
                href={explorerUrl}
                target="_blank"
                rel="noreferrer"
                className="press btn-primary mt-3 h-11 min-h-[44px] w-full justify-center rounded-xl py-2.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
              >
                View on {network} explorer <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </>
        ) : (
          <p className="mt-3 rounded-xl border border-dashed border-white/10 bg-[#0B0E15] px-3.5 py-3 text-[11px] leading-relaxed text-slate-400">
            {failed || cancelled
              ? 'Nothing was broadcast on-chain. The amount is back in the account balance.'
              : 'A transaction hash appears here once the payout is broadcast. This receipt updates itself while the payout is live.'}
          </p>
        )}
      </div>
    </section>
  );
}
