'use client';

import Link from 'next/link';
import { Check, ChevronRight, Eye, User as UserIcon, Wallet } from '@/components/icons';
import type { OwnerAlert } from '@/lib/alerts';
import { formatCents } from '@/lib/format';
import { MaskedIp, RelativeTime, SEVERITY_BADGE, SEVERITY_LABEL } from './admin-ui';

function cleanText(value: unknown): string {
  return typeof value === 'string' ? value.trim().replace(/[.\s]+$/, '').toLowerCase() : '';
}

export function AdminAlertCard({
  alert,
  compact = false,
  selectable = false,
  selected = false,
  onToggleSelect,
  onMarkRead,
  onOpenDetails,
  busy = false,
}: {
  alert: OwnerAlert;
  compact?: boolean;
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: () => void;
  onMarkRead?: () => void;
  onOpenDetails: () => void;
  busy?: boolean;
}) {
  const meta = alert.meta ?? {};
  const actor = typeof meta.actor === 'string' ? meta.actor : null;
  const target = typeof meta.target === 'string' ? meta.target : null;
  const userId =
    (typeof meta.actorId === 'string' && meta.actorId) ||
    (typeof meta.targetId === 'string' && meta.targetId) ||
    alert.accountId ||
    null;
  const withdrawalId = typeof meta.withdrawalId === 'string' ? meta.withdrawalId : null;
  const ip = typeof meta.ip === 'string' && meta.ip ? meta.ip : null;
  const amountCents = typeof meta.amountCents === 'number' ? meta.amountCents : null;
  const currency = typeof meta.currency === 'string' ? meta.currency : null;
  const network = typeof meta.network === 'string' ? meta.network : null;
  const reason = typeof meta.reason === 'string' ? meta.reason.trim() : '';

  // Never print the same sentence twice: the body is hidden when it repeats
  // the headline, and the "Why" callout only appears for distinct diagnostics.
  const titleKey = cleanText(alert.title);
  const bodyKey = cleanText(alert.body);
  const showBody = alert.body && bodyKey && bodyKey !== titleKey;
  const why = reason && cleanText(reason) !== titleKey && cleanText(reason) !== bodyKey ? reason : '';
  const unread = !alert.readAt;

  return (
    <article
      className={`relative flex gap-3 overflow-hidden rounded-xl border px-3.5 py-3 pl-4 transition ${
        selected ? 'border-emerald-500/35 bg-emerald-500/[0.04]' : 'border-white/[0.07] bg-[#0E1117] hover:bg-[#141821]'
      }`}
    >
      <span
        aria-hidden="true"
        className={`absolute inset-y-0 left-0 w-[3px] ${
          alert.severity === 'critical'
            ? 'bg-rose-500'
            : alert.severity === 'warning'
              ? 'bg-amber-400'
              : alert.severity === 'success'
                ? 'bg-emerald-400'
                : 'bg-sky-400'
        }`}
      />
      {selectable && (
        <label className="mt-0.5 flex min-h-[24px] shrink-0 items-center">
          <input
            type="checkbox"
            checked={selected}
            onChange={onToggleSelect}
            aria-label={`Select alert ${alert.title}`}
            className="h-4 w-4 accent-emerald-400"
          />
        </label>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={`pill !px-1.5 !py-0.5 !text-[9px] ${SEVERITY_BADGE[alert.severity] ?? SEVERITY_BADGE.info}`}>
            {SEVERITY_LABEL[alert.severity] ?? 'INFO'}
          </span>
          <span
            className={`rounded-md border px-1.5 py-0.5 text-[9px] font-semibold ${
              unread ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-white/[0.08] bg-white/[0.03] text-slate-500'
            }`}
          >
            {unread ? 'NEW' : 'READ'}
          </span>
          {alert.kind && (
            <span className="rounded-md border border-white/[0.07] bg-white/[0.025] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wide text-slate-500">
              {alert.kind.replace(/_/g, ' ')}
            </span>
          )}
          <RelativeTime iso={alert.createdAt} className="ml-auto text-[10px] text-slate-500" />
        </div>

        <p className="mt-1.5 break-words text-[13px] font-semibold leading-snug text-white">{alert.title}</p>
        {showBody && <p className="mt-1 break-words text-[11.5px] leading-relaxed text-slate-400">{alert.body}</p>}
        {why && (
          <p className="mt-1.5 break-words rounded-lg border border-amber-500/20 bg-amber-500/[0.06] px-2 py-1.5 text-[10.5px] leading-relaxed text-amber-200/90">
            <span className="font-semibold uppercase tracking-wide text-amber-300/80">Diagnostic · </span>
            {why}
          </p>
        )}

        {(actor || target || amountCents != null || currency || network || ip) && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {actor && (
              <span className="admin-chip !text-[10px] text-slate-300">
                <UserIcon className="h-3 w-3 text-slate-500" /> {actor}
              </span>
            )}
            {target && target !== actor && (
              <span className="admin-chip !text-[10px] text-slate-300">→ {target}</span>
            )}
            {amountCents != null && (
              <span className="admin-chip !text-[10px] tabular-nums text-emerald-300">
                <Wallet className="h-3 w-3" /> {formatCents(amountCents)}
              </span>
            )}
            {(currency || network) && (
              <span className="admin-chip !text-[10px] font-mono text-sky-300">
                {[currency, network].filter(Boolean).join(' · ')}
              </span>
            )}
            {ip && <MaskedIp ip={ip} />}
          </div>
        )}

        <div className={`mt-2.5 flex flex-wrap items-center gap-1.5 ${compact ? '' : 'sm:gap-2'}`}>
          {userId && (
            <button type="button" onClick={onOpenDetails} className="admin-action admin-action-mint min-h-[40px] sm:min-h-[32px]">
              <Eye className="h-3 w-3" /> Inspect user
            </button>
          )}
          {withdrawalId && (
            <Link
              href={`/dashboard/withdrawals/${withdrawalId}`}
              className="admin-action admin-action-sky min-h-[40px] sm:min-h-[32px]"
            >
              <Wallet className="h-3 w-3" /> View withdrawal
            </Link>
          )}
          {!withdrawalId && alert.url && alert.url.startsWith('/dashboard/withdrawals/') && (
            <Link href={alert.url} className="admin-action admin-action-sky min-h-[40px] sm:min-h-[32px]">
              <Wallet className="h-3 w-3" /> View payout
            </Link>
          )}
          {onMarkRead && unread && (
            <button
              type="button"
              onClick={onMarkRead}
              disabled={busy}
              className="admin-action min-h-[40px] sm:min-h-[32px]"
            >
              <Check className="h-3 w-3" /> Mark read
            </button>
          )}
          <button
            type="button"
            onClick={onOpenDetails}
            className="admin-action ml-auto min-h-[40px] sm:min-h-[32px]"
          >
            Details <ChevronRight className="h-3 w-3" />
          </button>
        </div>
      </div>
    </article>
  );
}
