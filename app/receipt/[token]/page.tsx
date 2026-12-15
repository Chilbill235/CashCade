import Link from 'next/link';
import { ArrowLeft, Check, CheckCircle2, Clock4, ExternalLink, ShieldCheck, XCircle } from 'lucide-react';
import { decodeReceipt, getPublicReceipt } from '@/lib/receipt';
import { WITHDRAWAL_STEPS, statusMeta } from '@/lib/currencies';
import { formatCents, formatCryptoAmount, formatDateTime } from '@/lib/format';
import { CopyField } from '@/components/ui';
import { ReceiptActions, ReceiptLive } from '@/components/receipt/receipt-live';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Payout receipt' };

export default async function ReceiptPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const id = decodeReceipt(token);
  const receipt = id ? await getPublicReceipt(id).catch(() => null) : null;

  if (!receipt) {
    return (
      <div className="relative flex min-h-dvh items-center justify-center overflow-hidden px-5 py-10">
        <div className="pointer-events-none absolute inset-0 grid-lines opacity-20" aria-hidden="true" />
        <div className="card relative w-full max-w-sm p-7 text-center">
          <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-coral/10 text-coral">
            <XCircle className="h-5 w-5" />
          </span>
          <p className="mt-3 text-sm font-semibold text-white">Receipt not found</p>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
            This link is invalid or has expired. Receipt links are signed and cannot be edited.
          </p>
          <Link href="/" className="btn-ghost btn-sm mt-4 w-full justify-center">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Cashcade
          </Link>
        </div>
      </div>
    );
  }

  const meta = statusMeta(receipt.status);
  const failed = receipt.status === 'failed';
  const cancelled = receipt.status === 'cancelled';
  const completed = receipt.status === 'completed';
  const live = !completed && !failed && !cancelled;
  const feeCents = Math.max(0, receipt.feeCents);
  const netCents = Math.max(0, receipt.amountCents - feeCents);
  const stepIndex = meta.step;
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
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[480px] grid-lines opacity-25" aria-hidden="true" />
      <div className="pointer-events-none absolute left-1/2 top-0 h-72 w-72 -translate-x-1/2 -translate-y-1/3 rounded-full bg-mint-400/[0.10] blur-3xl" aria-hidden="true" />

      <div className="shell relative py-6 sm:py-10">
        <div className="flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-mint-400 font-display text-lg font-bold text-ink-950">
              C
            </span>
            <span className="h-display text-lg font-semibold">Cashcade</span>
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-[11px] text-slate-500 transition hover:text-slate-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to site
          </Link>
        </div>

        <div className="mx-auto mt-8 max-w-lg animate-fade-up sm:mt-12">
          <div className="card glow-ring relative overflow-hidden">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-8 top-0 z-10 h-px bg-gradient-to-r from-transparent via-mint-400/70 to-transparent"
            />
            <div className="border-b border-white/[0.06] bg-gradient-to-br from-mint-400/[0.05] via-transparent to-plum-500/[0.04] px-5 py-5 sm:px-6">
              <div className="flex items-center justify-between gap-2">
                <p className="label">Payout receipt</p>
                <span className={`pill ${toneClass}`}>
                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                  {meta.label}
                </span>
              </div>
              <p className="num mt-3 text-4xl font-semibold tracking-tight text-white">{formatCents(receipt.amountCents)}</p>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-400">
                <span>
                  {receipt.ticker} · {receipt.network}
                </span>
                {receipt.demo && <span className="pill border-gold/25 bg-gold/10 text-gold">demo payout</span>}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.025] px-2 py-1 text-[10px] text-slate-500">
                  <ShieldCheck className="h-3 w-3 text-mint-400/80" /> Signed, read-only link
                </span>
                {live && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/20 bg-sky-400/[0.07] px-2 py-1 text-[10px] font-medium text-sky-300">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-300" /> Live status
                  </span>
                )}
              </div>
            </div>

            <div className="border-b border-white/[0.06] px-5 py-4 sm:px-6">
              <div className="flex items-center">
                {WITHDRAWAL_STEPS.map((label, index) => {
                  const reached = stepIndex >= index;
                  return (
                    <div key={label} className="flex flex-1 flex-col items-center gap-1.5">
                      <div className="flex w-full items-center">
                        <div className={`h-px flex-1 ${index === 0 ? 'bg-transparent' : reached ? 'bg-mint-400/50' : 'bg-white/10'}`} />
                        <span
                          className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[10px] ${
                            reached
                              ? 'border-mint-400/50 bg-mint-400/15 text-mint-300'
                              : 'border-white/10 bg-ink-900 text-slate-600'
                          }`}
                        >
                          {reached ? <Check className="h-3 w-3" /> : index + 1}
                        </span>
                        <div
                          className={`h-px flex-1 ${
                            index === WITHDRAWAL_STEPS.length - 1
                              ? 'bg-transparent'
                              : stepIndex > index
                                ? 'bg-mint-400/50'
                                : 'bg-white/10'
                          }`}
                        />
                      </div>
                      <span className={`hidden text-[10px] sm:block ${reached ? 'text-slate-300' : 'text-slate-600'}`}>
                        {label}
                      </span>
                    </div>
                  );
                })}
              </div>
              <p className="mt-2 text-center text-[10px] leading-relaxed text-slate-500">
                <span className="sm:hidden">
                  Step {Math.min(stepIndex + 1, WITHDRAWAL_STEPS.length)} of {WITHDRAWAL_STEPS.length} ·{' '}
                  {WITHDRAWAL_STEPS[Math.min(stepIndex, WITHDRAWAL_STEPS.length - 1)]}
                </span>
                <span className="hidden sm:inline">{meta.note}</span>
              </p>
            </div>

            {(failed || cancelled) && (
              <div className={`border-b border-white/[0.06] px-5 py-4 sm:px-6 ${failed ? 'bg-coral/[0.06]' : 'bg-white/[0.02]'}`}>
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

            {completed && (
              <div className="border-b border-white/[0.06] bg-mint-400/[0.05] px-5 py-4 sm:px-6">
                <p className="flex items-center gap-2 text-sm font-semibold text-mint-300">
                  <CheckCircle2 className="h-4 w-4" /> Payout complete
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-mint-100/75">
                  {formatCents(receipt.amountCents)} reached the destination wallet
                  {receipt.completedAt ? ` on ${formatDateTime(receipt.completedAt)}` : ''}.
                </p>
              </div>
            )}

            {live && (
              <div className="flex items-center gap-2 border-b border-white/[0.06] bg-white/[0.015] px-5 py-2.5 text-[10px] text-slate-500 sm:px-6">
                <Clock4 className="h-3 w-3 shrink-0 text-sky-300" />
                This page refreshes itself while the payout is moving.
              </div>
            )}

            <div className="space-y-3 px-5 py-5 text-[11px] sm:px-6">
              {[
                ['Receipt', `#${receipt.shortId}`],
                ['Status', meta.label],
                ['Crypto amount', formatCryptoAmount(receipt.cryptoAmount, receipt.ticker)],
                ['Destination', receipt.address],
                ['Requested', formatDateTime(receipt.createdAt)],
                ['Updated', formatDateTime(receipt.updatedAt)],
                [
                  'Settled',
                  receipt.completedAt
                    ? formatDateTime(receipt.completedAt)
                    : failed || cancelled
                      ? 'Not settled'
                      : 'Pending',
                ],
              ].map(([label, value]) => (
                <div key={label} className="flex items-start justify-between gap-3">
                  <span className="shrink-0 text-slate-500">{label}</span>
                  <span className="break-all text-right font-medium text-slate-300">{value}</span>
                </div>
              ))}
            </div>

            <div className="mx-5 mb-5 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4 sm:mx-6">
              <div className="flex items-center justify-between gap-3 text-[11px]">
                <span className="text-slate-500">Requested amount</span>
                <span className="font-medium text-slate-200">{formatCents(receipt.amountCents)}</span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-3 text-[11px]">
                <span className="text-slate-500">Platform fee</span>
                <span className={feeCents > 0 ? 'font-medium text-slate-200' : 'text-mint-300'}>
                  {feeCents > 0 ? formatCents(feeCents) : 'No fee'}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-3 border-t border-white/[0.06] pt-2 text-[12px]">
                <span className="font-medium text-slate-300">{failed || cancelled ? 'Returned to balance' : 'Net payout'}</span>
                <span className="num font-semibold text-white">{formatCents(failed || cancelled ? receipt.amountCents : netCents)}</span>
              </div>
            </div>

            {receipt.txHash ? (
              <div className="border-t border-white/[0.06] px-5 py-5 sm:px-6">
                <p className="label">Blockchain transaction</p>
                <div className="mt-2">
                  <CopyField value={receipt.txHash} wrap />
                </div>
                {receipt.explorerUrl && (
                  <a
                    href={receipt.explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-mint-300 hover:underline"
                  >
                    Verify on {receipt.network} explorer
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            ) : (
              <div className="border-t border-white/[0.06] px-5 py-5 text-[11px] leading-relaxed text-slate-500 sm:px-6">
                A transaction hash appears here once the payout is broadcast. This receipt updates itself while the
                payout is live.
              </div>
            )}

            <div className="border-t border-white/[0.06] px-5 py-4 sm:px-6">
              <ReceiptActions status={receipt.status} />
            </div>

            <div className="border-t border-white/[0.06] px-5 py-4 sm:px-6">
              <Link href="/signup" className="btn-primary w-full justify-center py-2.5">
                Start earning on Cashcade
              </Link>
              <p className="mt-2 text-center text-[10px] text-slate-600">
                Crypto payouts via NOWPayments · first cashout from $10
              </p>
            </div>
          </div>

          <p className="mt-4 text-center text-[10px] text-slate-600">
            Receipt #{receipt.shortId} · signed link, safe to share
          </p>
        </div>
      </div>

      <ReceiptLive status={receipt.status} />
    </div>
  );
}
