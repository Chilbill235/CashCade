import { ShieldCheck } from '@/components/icons';
import { ReceiptCopyButton } from './copy-button';
import { ReceiptRefreshButton } from './receipt-live';

export function ReceiptShareCard({ status }: { status: string }) {
  return (
    <section className="card rounded-2xl p-5 sm:p-6">
      <h2 className="label text-slate-300">Share &amp; verify</h2>
      <div className="mt-3 space-y-2">
        <ReceiptCopyButton
          variant="button"
          label="Copy signed receipt link"
          copiedLabel="Copied to clipboard!"
        />
        <ReceiptRefreshButton status={status} />
      </div>
      <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-400">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint-400/70" />
        Exposes only amount, status, masked address and transaction hash. The link is signed and safe to share.
      </p>
    </section>
  );
}
