import Link from 'next/link';
import { ArrowLeft, XCircle } from '@/components/icons';
import { decodeReceipt, getPublicReceipt } from '@/lib/receipt';
import { ReceiptLive } from '@/components/receipt/receipt-live';
import { PublicReceiptNavbar } from '@/components/receipt/public-receipt-navbar';
import { ReceiptHeroCard } from '@/components/receipt/receipt-hero-card';
import { ReceiptOnChainStatusCard } from '@/components/receipt/receipt-on-chain-status-card';
import { ReceiptMetadataCard } from '@/components/receipt/receipt-metadata-card';
import { ReceiptShareCard } from '@/components/receipt/receipt-share-card';
import { ReceiptGrowthCard } from '@/components/receipt/receipt-growth-card';
import { MobileReceiptStickyBar } from '@/components/receipt/mobile-receipt-sticky-bar';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Payout receipt' };

function ReceiptBackdrop({ status }: { status?: string }) {
  const tone = status === 'failed'
    ? 'bg-rose-500/[0.12]'
    : status === 'cancelled'
      ? 'bg-amber-400/[0.10]'
      : status === 'completed'
        ? 'bg-mint-400/[0.12]'
        : 'bg-sky-400/[0.10]';
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <div className="absolute inset-x-0 top-0 h-[520px] grid-lines opacity-25" />
      <div className={`absolute left-1/2 top-0 h-80 w-80 -translate-x-1/2 -translate-y-1/3 rounded-full blur-3xl ${tone}`} />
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
      <div className="relative flex min-h-dvh flex-col bg-[#07080C]">
        <ReceiptBackdrop />
        <PublicReceiptNavbar />
        <main className="relative flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
          <div className="card animate-fade-up w-full max-w-sm rounded-2xl p-6 text-center sm:p-8">
            <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-rose-500/10 text-rose-300">
              <XCircle className="h-5 w-5" />
            </span>
            <p className="mt-3 text-sm font-semibold text-white">Receipt not found</p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              This link is invalid or has expired. Receipt links are signed and cannot be edited.
            </p>
            <Link href="/" className="btn-ghost btn-sm mt-4 h-11 min-h-[44px] w-full justify-center rounded-xl">
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Cashcade
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const completed = receipt.status === 'completed';

  return (
    <div className="relative flex min-h-dvh flex-col bg-[#07080C]">
      <ReceiptBackdrop status={receipt.status} />
      <PublicReceiptNavbar />

      <main className="relative flex-1">
        <div className="mx-auto w-full max-w-6xl animate-fade-up px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-5 sm:px-6 sm:pt-7 lg:px-8 lg:pb-12">
          <div className="grid grid-cols-1 items-start gap-4 sm:gap-5 lg:grid-cols-12">
            {/* Left column: hero receipt and on-chain proof. */}
            <div className="min-w-0 space-y-4 lg:col-span-7 lg:space-y-5">
              <ReceiptHeroCard
                shortId={receipt.shortId}
                amountCents={receipt.amountCents}
                feeCents={receipt.feeCents}
                currencyCode={receipt.currency}
                ticker={receipt.ticker}
                network={receipt.network}
                status={receipt.status}
                demo={receipt.demo}
                hasTxHash={Boolean(receipt.txHash)}
              />
              <ReceiptOnChainStatusCard
                status={receipt.status}
                amountCents={receipt.amountCents}
                network={receipt.network}
                txHash={receipt.txHash}
                explorerUrl={receipt.explorerUrl}
                createdAt={receipt.createdAt}
                completedAt={receipt.completedAt}
              />
            </div>

            {/* Right sticky rail: metadata, sharing and signup. */}
            <aside className="notification-scroll min-w-0 space-y-4 lg:sticky lg:top-20 lg:col-span-5 lg:h-fit lg:max-h-[calc(100dvh-6rem)] lg:space-y-5 lg:overflow-y-auto">
              <ReceiptMetadataCard
                shortId={receipt.shortId}
                status={receipt.status}
                cryptoAmount={receipt.cryptoAmount}
                ticker={receipt.ticker}
                address={receipt.address}
                createdAt={receipt.createdAt}
                updatedAt={receipt.updatedAt}
                completedAt={receipt.completedAt}
              />
              <ReceiptShareCard status={receipt.status} />
              <ReceiptGrowthCard />
            </aside>
          </div>

          <p className="mt-6 pb-2 text-center text-[11px] text-slate-400">
            Receipt <span className="num tabular-nums">#{receipt.shortId}</span> · signed link, safe to share
          </p>
        </div>
      </main>

      <MobileReceiptStickyBar explorerUrl={receipt.explorerUrl} confirmed={completed} />
      <ReceiptLive status={receipt.status} />
    </div>
  );
}
