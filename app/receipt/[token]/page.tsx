import Link from 'next/link';
import { ExternalLink, ShieldCheck, XCircle } from 'lucide-react';
import { decodeReceipt, getPublicReceipt } from '@/lib/receipt';
import { statusMeta } from '@/lib/currencies';
import { formatCents, formatDateTime } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Payout receipt' };

export default async function ReceiptPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const id = decodeReceipt(token);
  const receipt = id ? await getPublicReceipt(id).catch(() => null) : null;

  if (!receipt) {
    return (
      <div className="flex min-h-dvh items-center justify-center px-6">
        <div className="card max-w-sm p-8 text-center">
          <p className="text-sm font-medium text-white">Receipt not found</p>
          <p className="mt-2 text-xs leading-relaxed text-slate-500">
            This link is invalid or has expired. Receipt links are signed and cannot be edited.
          </p>
          <Link href="/" className="btn-ghost btn-sm mt-4">
            Back to Cashcade
          </Link>
        </div>
      </div>
    );
  }

  const meta = statusMeta(receipt.status);
  const failed = receipt.status === 'failed';
  const cancelled = receipt.status === 'cancelled';
  const toneClass =
    {
      mint: 'border-mint-400/30 bg-mint-400/10 text-mint-300',
      blue: 'border-sky-400/25 bg-sky-400/10 text-sky-300',
      violet: 'border-violet-400/25 bg-violet-400/10 text-violet-300',
      amber: 'border-amber-400/25 bg-amber-400/10 text-amber-300',
      red: 'border-coral/30 bg-coral/10 text-coral',
      slate: 'border-white/10 bg-white/[0.04] text-slate-300',
    }[meta.tone] ?? 'border-white/10 bg-white/[0.04] text-slate-300';

  return (
    <div className="relative min-h-dvh overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[480px] grid-lines opacity-25" />
      <div className="shell relative py-10">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-mint-400 font-display text-lg font-bold text-ink-950">
            C
          </span>
          <span className="h-display text-lg font-semibold">Cashcade</span>
        </Link>

        <div className="mx-auto mt-12 max-w-md animate-fade-up">
          <div className="card glow-ring overflow-hidden">
            <div className="border-b border-white/[0.06] px-6 py-4">
              <div className="flex items-center justify-between gap-2">
                <p className="label">Payout receipt</p>
                <span className={`pill ${toneClass}`}>
                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                  {meta.label}
                </span>
              </div>
              <p className="num mt-3 text-4xl font-semibold text-white">{formatCents(receipt.amountCents)}</p>
              <p className="mt-1 text-sm text-slate-400">
                {receipt.ticker} · {receipt.network}
                {receipt.demo ? ' · demo payout' : ''}
              </p>
              <p className="mt-2 flex items-center gap-1.5 text-[10px] text-slate-600">
                <ShieldCheck className="h-3 w-3" /> Signed, read-only link — this receipt cannot be edited
              </p>
            </div>

            {(failed || cancelled) && (
              <div className={`border-b border-white/[0.06] px-6 py-4 ${failed ? 'bg-coral/[0.06]' : 'bg-white/[0.02]'}`}>
                <p className={`flex items-center gap-2 text-sm font-semibold ${failed ? 'text-coral' : 'text-slate-200'}`}>
                  <XCircle className="h-4 w-4" />
                  {failed ? 'Payout failed' : 'Payout cancelled'}
                </p>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                  {failed
                    ? `The payment provider could not complete this transfer. The full ${formatCents(receipt.amountCents)} was returned to the account balance — nothing left the wallet.`
                    : 'This payout was cancelled before any funds were sent. The balance was released back to the account.'}
                </p>
                <p className="mt-1 text-[10px] text-slate-600">
                  Requested {formatDateTime(receipt.createdAt)} · no blockchain transaction was created
                </p>
              </div>
            )}

            <div className="space-y-3 px-6 py-5 text-[11px]">
              {[
                ['Receipt', `#${receipt.shortId}`],
                ['Status', meta.label],
                ['Crypto amount', receipt.cryptoAmount != null ? `${receipt.cryptoAmount} ${receipt.ticker}` : '—'],
                ['Destination', receipt.address],
                ['Requested', formatDateTime(receipt.createdAt)],
                [
                  failed || cancelled ? 'Settled' : 'Completed',
                  receipt.completedAt
                    ? formatDateTime(receipt.completedAt)
                    : failed || cancelled
                      ? 'Not completed'
                      : 'Pending',
                ],
              ].map(([label, value]) => (
                <div key={label} className="flex items-start justify-between gap-3">
                  <span className="shrink-0 text-slate-500">{label}</span>
                  <span className="break-all text-right font-medium text-slate-300">{value}</span>
                </div>
              ))}

              {receipt.txHash && (
                <div className="rounded-xl border border-white/[0.07] bg-ink-950/60 p-3">
                  <p className="text-[10px] uppercase tracking-[0.12em] text-slate-600">Transaction</p>
                  <p className="mt-1 break-all font-mono text-[10px] text-slate-400">{receipt.txHash}</p>
                  {receipt.explorerUrl && (
                    <a
                      href={receipt.explorerUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 inline-flex items-center gap-1 text-[11px] text-mint-300 hover:underline"
                    >
                      Verify on {receipt.network} explorer
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              )}
            </div>

            <div className="border-t border-white/[0.06] px-6 py-4">
              <Link href="/signup" className="btn-primary w-full py-2.5">
                Start earning on Cashcade
              </Link>
              <p className="mt-2 text-center text-[10px] text-slate-600">
                Crypto payouts via NOWPayments · first cashout from $10
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
