import Link from 'next/link';
import { ExternalLink, ShieldCheck } from 'lucide-react';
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
              <div className="flex items-center justify-between">
                <p className="label">Payout receipt</p>
                <span className="pill border-mint-400/25 bg-mint-400/10 text-mint-300">
                  <ShieldCheck className="h-3 w-3" />
                  verified link
                </span>
              </div>
              <p className="num mt-3 text-4xl font-semibold text-white">{formatCents(receipt.amountCents)}</p>
              <p className="mt-1 text-sm text-slate-400">
                {receipt.ticker} · {receipt.network}
                {receipt.demo ? ' · demo payout' : ''}
              </p>
            </div>

            <div className="space-y-3 px-6 py-5 text-[11px]">
              {[
                ['Receipt', `#${receipt.shortId}`],
                ['Status', meta.label],
                ['Crypto amount', receipt.cryptoAmount != null ? `${receipt.cryptoAmount} ${receipt.ticker}` : '—'],
                ['Destination', receipt.address],
                ['Requested', formatDateTime(receipt.createdAt)],
                ['Completed', receipt.completedAt ? formatDateTime(receipt.completedAt) : 'pending'],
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
