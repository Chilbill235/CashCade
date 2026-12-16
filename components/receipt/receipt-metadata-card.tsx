import { statusMeta } from '@/lib/currencies';
import { formatCryptoAmount, formatDateTime } from '@/lib/format';
import { MaskedAddressPill } from '@/components/withdrawals/masked-address-pill';
import { ReceiptCopyButton } from './copy-button';

export function ReceiptMetadataCard({
  shortId,
  status,
  cryptoAmount,
  ticker,
  address,
  createdAt,
  updatedAt,
  completedAt,
}: {
  shortId: string;
  status: string;
  cryptoAmount: number | null;
  ticker: string;
  address: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}) {
  const meta = statusMeta(status);
  const failed = status === 'failed';
  const cancelled = status === 'cancelled';
  const settled = completedAt
    ? formatDateTime(completedAt)
    : failed || cancelled
      ? 'Not settled'
      : 'Pending';

  const rows: Array<{ label: string; value: React.ReactNode }> = [
    {
      label: 'Receipt ID',
      value: (
        <span className="inline-flex items-center gap-1.5">
          <span className="num font-mono text-slate-200">#{shortId}</span>
          <ReceiptCopyButton
            value={`#${shortId}`}
            label="Copy receipt ID"
            copiedLabel="Receipt ID copied"
            variant="icon-sm"
            ariaLabel="Copy receipt ID"
          />
        </span>
      ),
    },
    { label: 'Status', value: meta.label },
    { label: 'Crypto amount', value: formatCryptoAmount(cryptoAmount, ticker) },
    {
      label: 'Masked destination',
      value: <MaskedAddressPill address={address} className="ml-auto w-full max-w-[220px]" />,
    },
    { label: 'Requested', value: <span className="num tabular-nums">{formatDateTime(createdAt)}</span> },
    { label: 'Last updated', value: <span className="num tabular-nums">{formatDateTime(updatedAt)}</span> },
    {
      label: 'Settlement',
      value:
        completedAt ? (
          <span className="num tabular-nums">{settled}</span>
        ) : (
          <span className={failed ? 'text-rose-300' : 'text-slate-300'}>{settled}</span>
        ),
    },
  ];

  return (
    <section className="card p-4 sm:p-5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]">
      <p className="label">Receipt details</p>
      <dl className="mt-3 divide-y divide-white/[0.05] text-xs">
        {rows.map((row) => (
          <div key={row.label} className="flex items-start justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
            <dt className="shrink-0 text-[11px] text-slate-500">{row.label}</dt>
            <dd className="min-w-0 break-all text-right font-medium text-slate-200">{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
