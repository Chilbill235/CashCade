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
    { label: 'Status', value: <span className="tabular-nums">{meta.label}</span> },
    { label: 'Crypto amount', value: <span className="num tabular-nums">{formatCryptoAmount(cryptoAmount, ticker)}</span> },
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
    <section className="card rounded-2xl p-5 sm:p-6">
      <h2 className="label text-slate-300">Receipt details</h2>
      <dl className="mt-3.5 divide-y divide-white/[0.06] text-xs">
        {rows.map((row) => (
          <div key={row.label} className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
            <dt className="shrink-0 text-[11px] text-slate-400">{row.label}</dt>
            <dd className="min-w-0 break-all text-right font-medium text-slate-200">{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
