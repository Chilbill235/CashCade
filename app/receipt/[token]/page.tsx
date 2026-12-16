import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock4,
  ExternalLink,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { decodeReceipt, getPublicReceipt } from '@/lib/receipt';
import { WITHDRAWAL_STEPS, statusMeta } from '@/lib/currencies';
import { formatCents, formatCryptoAmount, formatDateTime } from '@/lib/format';
import { CopyField } from '@/components/ui';
import { ReceiptActions, ReceiptLive } from '@/components/receipt/receipt-live';
import { BrandMark } from '@/components/brand-mark';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Payout receipt' };

function ReceiptHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#05060b] pt-[env(safe-area-inset-top)] shadow-[inset_0_-1px_0_rgba(255,255,255,0.025),0_18px_50px_-42px_rgba(0,0,0,0.95)]">
      <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:h-16 sm:px-6 lg:px-8">
        <Link href="/" className="flex min-w-0 items-center gap-2.5">
          <BrandMark className="h-9 w-9 shrink-0" />
          <span className="h-display truncate text-lg font-semibold">Cashcade</span>
        </Link>
        <Link
          href="/"
          className="press inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 text-[11px] font-medium text-slate-400 transition hover:border-white/20 hover:text-white sm:text-xs"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to site
        </Link>
      </div>
    </header>
  );
}

function ReceiptBackdrop() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <div className="absolute inset-x-0 top-0 h-[520px] grid-lines opacity-25" />
      <div className="absolute left-1/2 top-0 h-72 w-72 -translate-x-1/2 -translate-y-1/3 rounded-full bg-mint-400/[0.10] blur-3xl" />
      <div className="absolute -right-24 top-1/3 h-72 w-72 rounded-full bg-plum-500/[0.08] blur-3xl" />
    </div>
  );
}

export default async function ReceiptPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const id = decodeReceipt(token);
  const receipt = id ? await getPublicReceipt(id).catch(() => null) : null;

  if (!receipt) {
    return (
      <div className="relative flex min-h-dvh flex-col">
        <ReceiptBackdrop />
        <ReceiptHeader />
        <main className="relative flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
          <div className="card animate-fade-up w-full max-w-sm p-7 text-center">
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
        </main>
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

  const detailRows: Array<[string, string]> = [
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
  ];

  return (
    <div className="relative flex min-h-dvh flex-col">
      <ReceiptBackdrop />
      <ReceiptHeader />

      <main className="relative flex-1">
        <div className="mx-auto w-full max-w-7xl animate-fade-up px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
          <div className="grid grid-cols-1 items-start gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
            {/* Left column: status, steps, money and the blockchain proof. */}
            <div className="min-w-0 space-y-4 sm:space-y-5">
              <section className="card glow-ring relative overflow-hidden">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-8 top-0 z-10 h-px bg-gradient-to-r from-transparent via-mint-400/70 to-transparent"
                />
                <div className="border-b border-white/[0.06] bg-gradient-to-br from-mint-400/[0.06] via-transparent to-plum-500/[0.05] px-4 py-5 sm:px-6 sm:py-6">
                  <div className="flex items-center justify-between gap-2">
                    <p className="label">Payout receipt</p>
                    <span className={`pill ${toneClass}`}>
                      <span className="h-1.5 w-1.5 rounded-full bg-current" />
                      {meta.label}
                    </span>
                  </div>
                  <p className="num mt-3 text-4xl font-semibold tracking-tight text-white sm:text-5xl">
                    {formatCents(receipt.amountCents)}
                  </p>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-400">
                    <span>
                      {receipt.ticker} · {receipt.network}
                    </span>
                    {receipt.demo && <span className="pill border-gold/25 bg-gold/10 text-gold">demo payout</span>}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.025] px-2 py-1 text-[11px] text-slate-400">
                      <ShieldCheck className="h-3 w-3 text-mint-400/80" /> Signed, read-only link
                    </span>
                    {live && (
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/20 bg-sky-400/[0.07] px-2 py-1 text-[11px] font-medium text-sky-300">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-300" /> Live status
                      </span>
                    )}
                    {completed && (
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-mint-400/20 bg-mint-400/[0.07] px-2 py-1 text-[11px] font-medium text-mint-300">
                        <CheckCircle2 className="h-3 w-3" /> Confirmed on-chain
                      </span>
                    )}
                  </div>
                </div>

                <div className="border-b border-white/[0.06] px-4 py-4 sm:px-6 sm:py-5">
                  <div className="flex items-center">
                    {WITHDRAWAL_STEPS.map((label, index) => {
                      const reached = stepIndex >= index;
                      return (
                        <div key={label} className="flex flex-1 flex-col items-center gap-1.5">
                          <div className="flex w-full items-center">
                            <div
                              className={`h-px flex-1 ${
                                index === 0 ? 'bg-transparent' : reached ? 'bg-mint-400/50' : 'bg-white/10'
                              }`}
                            />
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
                          <span
                            className={`text-center text-[10px] leading-tight ${
                              reached ? 'text-slate-300' : 'text-slate-500'
                            }`}
                          >
                            {label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <p className="mt-3 text-center text-[11px] leading-relaxed text-slate-400">
                    {meta.note}
                    {live ? ' · this page refreshes every few seconds' : ''}
                  </p>
                </div>

                {failed && (
                  <div className="border-b border-white/[0.06] bg-coral/[0.06] px-4 py-4 sm:px-6 sm:py-5">
                    <p className="flex items-center gap-2 text-sm font-semibold text-coral">
                      <XCircle className="h-4 w-4 shrink-0" /> Payout failed
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                      The payment provider could not complete this transfer. The full{' '}
                      {formatCents(receipt.amountCents)} was returned to the account balance — nothing left the wallet.
                    </p>
                    <p className="mt-2 text-[11px] text-slate-500">
                      Requested {formatDateTime(receipt.createdAt)} · no blockchain transaction was created
                    </p>
                  </div>
                )}

                {cancelled && (
                  <div className="border-b border-white/[0.06] bg-white/[0.02] px-4 py-4 sm:px-6 sm:py-5">
                    <p className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                      <XCircle className="h-4 w-4 shrink-0" /> Payout cancelled
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                      This payout was cancelled before any funds were sent. The balance was released back to the
                      account.
                    </p>
                  </div>
                )}

                {completed && (
                  <div className="border-b border-white/[0.06] bg-mint-400/[0.05] px-4 py-4 sm:px-6 sm:py-5">
                    <p className="flex items-center gap-2 text-sm font-semibold text-mint-300">
                      <CheckCircle2 className="h-4 w-4 shrink-0" /> Payout complete
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-mint-100/80">
                      {formatCents(receipt.amountCents)} reached the destination wallet
                      {receipt.completedAt ? ` on ${formatDateTime(receipt.completedAt)}` : ''}.
                    </p>
                  </div>
                )}

                {live && (
                  <div className="flex items-center gap-2 border-b border-white/[0.06] bg-white/[0.015] px-4 py-2.5 text-[11px] text-slate-400 sm:px-6">
                    <Clock4 className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                    This page refreshes itself while the payout is moving.
                  </div>
                )}
              </section>

              <section className="card p-4 sm:p-5">
                <p className="label">Money breakdown</p>
                <div className="mt-3 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-400">Requested amount</span>
                    <span className="num font-medium text-slate-200">{formatCents(receipt.amountCents)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-400">Platform fee</span>
                    <span className={feeCents > 0 ? 'num font-medium text-slate-200' : 'font-medium text-mint-300'}>
                      {feeCents > 0 ? formatCents(feeCents) : 'No fee'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3 border-t border-white/[0.07] pt-2.5">
                    <span className="text-sm font-medium text-slate-200">
                      {failed || cancelled ? 'Returned to balance' : 'Net payout'}
                    </span>
                    <span className="num text-lg font-semibold text-mint-300">
                      {formatCents(failed || cancelled ? receipt.amountCents : netCents)}
                    </span>
                  </div>
                </div>
              </section>

              <section className="card p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="label">Blockchain transaction</p>
                  {receipt.txHash ? (
                    <span className="pill border-mint-400/25 bg-mint-400/10 text-mint-300">broadcast</span>
                  ) : (
                    <span className="pill border-white/10 bg-white/[0.04] text-slate-400">not broadcast</span>
                  )}
                </div>
                {receipt.txHash ? (
                  <>
                    <div className="mt-3">
                      <CopyField value={receipt.txHash} wrap />
                    </div>
                    {receipt.explorerUrl && (
                      <a
                        href={receipt.explorerUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="press btn-primary mt-3 min-h-11 w-full justify-center py-2.5 text-xs"
                      >
                        View on {receipt.network} explorer <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </>
                ) : (
                  <p className="mt-3 rounded-xl border border-dashed border-white/10 bg-white/[0.015] px-3.5 py-3 text-[11px] leading-relaxed text-slate-400">
                    {failed || cancelled
                      ? 'Nothing was broadcast on-chain. The amount is back in the account balance.'
                      : 'A transaction hash appears here once the payout is broadcast. This receipt updates itself while the payout is live.'}
                  </p>
                )}
              </section>
            </div>

            {/* Right column: receipt fields, sharing and the signup action. */}
            <div className="min-w-0 space-y-4 sm:space-y-5">
              <section className="card p-4 sm:p-5">
                <p className="label">Receipt details</p>
                <dl className="mt-3 divide-y divide-white/[0.05] text-xs">
                  {detailRows.map(([label, value]) => (
                    <div key={label} className="flex items-start justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
                      <dt className="shrink-0 text-[11px] text-slate-500">{label}</dt>
                      <dd className="min-w-0 break-all text-right font-medium text-slate-200">{value}</dd>
                    </div>
                  ))}
                </dl>
              </section>

              <section className="card p-4 sm:p-5">
                <p className="label">Share & verify</p>
                <div className="mt-3">
                  <ReceiptActions status={receipt.status} />
                </div>
                <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                  This receipt exposes only the amount, status, masked address and transaction hash. The link is signed
                  and safe to share.
                </p>
              </section>

              <section className="card relative overflow-hidden p-4 sm:p-5">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full bg-mint-400/[0.10] blur-2xl"
                />
                <div className="relative">
                  <p className="h-display text-base font-semibold text-white">Start earning on Cashcade</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    Paid offers, surveys and app tasks with crypto payouts tracked on-chain.
                  </p>
                  <Link href="/signup" className="btn-primary mt-3 w-full justify-center py-2.5 text-xs">
                    Create an account <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <p className="mt-2 text-center text-[11px] text-slate-500">
                    Crypto payouts via NOWPayments · first cashout from $10
                  </p>
                </div>
              </section>
            </div>
          </div>

          <p className="mt-5 pb-2 text-center text-[11px] text-slate-500">
            Receipt #{receipt.shortId} · signed link, safe to share
          </p>
        </div>
      </main>

      <ReceiptLive status={receipt.status} />
    </div>
  );
}
