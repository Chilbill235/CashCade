import { ShieldCheck } from '@/components/icons';
import { ReceiptCopyButton } from './copy-button';
import { ReceiptRefreshButton } from './receipt-live';

export function ReceiptShareCard({ status }: { status: string }) {
  return (
    <section className="card p-4 sm:p-5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]">
      <p className="label">Share & verify</p>
      <div className="mt-3 space-y-2">
        <ReceiptCopyButton
          variant="button"
          label="Copy signed receipt link"
          copiedLabel="Copied to clipboard!"
        />
        <ReceiptRefreshButton status={status} />
      </div>
      <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint-400/70" />
        Exposes only amount, status, masked address and transaction hash. The link is signed and safe to share.
      </p>
    </section>
  );
}
