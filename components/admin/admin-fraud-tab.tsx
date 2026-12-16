'use client';

import { useMemo, useState } from 'react';
import {
  Ban,
  Eye,
  Flag,
  Globe,
  Loader2,
  ShieldAlert,
  Snowflake,
  XCircle,
} from '@/components/icons';
import type { AdminSummary, FraudGroup, FraudReportStatus } from '@/lib/admin';
import { MaskedIp, RelativeTime, RoleBadge, StatusPill } from './admin-ui';
import type { DrawerTarget } from './user-inspector-drawer';

const STATUS_ORDER: FraudReportStatus[] = ['open', 'investigating', 'confirmed', 'dismissed'];
const STATUS_LABEL: Record<FraudReportStatus, string> = {
  open: 'Open reports',
  investigating: 'Investigating',
  confirmed: 'Confirmed fraud',
  dismissed: 'Dismissed',
};

export function AdminFraudTab({
  data,
  busy,
  onOpenUser,
  runAction,
}: {
  data: AdminSummary;
  busy: string | null;
  onOpenUser: (target: DrawerTarget) => void;
  runAction: (body: Record<string, unknown>, successText: string) => Promise<boolean>;
}) {
  const [status, setStatus] = useState<FraudReportStatus>('open');

  const counts = useMemo(() => {
    const out: Record<FraudReportStatus, number> = { open: 0, investigating: 0, confirmed: 0, dismissed: 0 };
    for (const report of data.reports) out[report.status] += 1;
    return out;
  }, [data.reports]);

  const visible = data.reports.filter((report) => report.status === status);

  async function banUserAndIp(report: FraudGroup, accountId: string, username: string) {
    if (!window.confirm(`Ban ${username} and block ${report.ip}? Every live session on that IP is signed out.`)) return;
    const banned = await runAction(
      { action: 'ban', accountId, reason: `Multi-account fraud on shared IP ${report.ip}` },
      `${username} banned.`,
    );
    if (banned) {
      await runAction({ action: 'ban_ip', ip: report.ip, reason: `Multi-account fraud · ${username}` }, `${report.ip} blocked.`);
    }
  }

  async function freeze(report: FraudGroup, accountId: string, username: string) {
    if (!window.confirm(`Freeze payouts for ${username} while reviewing ${report.ip}?`)) return;
    await runAction(
      { action: 'freeze', accountId, reason: `Shared-network review (${report.ip})` },
      `${username} frozen for review.`,
    );
  }

  return (
    <div className="space-y-3">
      <section className="rounded-2xl border border-white/[0.07] bg-[#0E1117] p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-rose-500/10 text-rose-300">
            <Flag className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white">Fraud risk queue</p>
            <p className="text-[10px] text-slate-500">
              Shared IP clusters across accounts from the last 30 days. Review before banning.
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {STATUS_ORDER.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatus(key)}
              aria-pressed={status === key}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-2.5 text-[10.5px] font-semibold transition ${
                status === key
                  ? 'border-rose-500/35 bg-rose-500/12 text-rose-300'
                  : 'border-white/[0.07] bg-white/[0.02] text-slate-400 hover:border-white/20 hover:text-white'
              }`}
            >
              {STATUS_LABEL[key]}
              <span className="rounded-full bg-white/[0.06] px-1.5 py-px text-[9px] tabular-nums">{counts[key]}</span>
            </button>
          ))}
        </div>
      </section>

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.07] bg-[#0E1117] px-4 py-12 text-center">
          <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl border border-dashed border-white/15 bg-white/[0.02] text-slate-500">
            <ShieldAlert className="h-5 w-5" />
          </span>
          <p className="mt-3 text-sm font-medium text-white">No {STATUS_LABEL[status].toLowerCase()}</p>
          <p className="mt-1 text-xs text-slate-500">
            {status === 'open'
              ? 'No shared-network offer activity needs review right now.'
              : 'Try another status filter to see resolved reports.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((report) => (
            <section key={report.ip} className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0E1117]">
              <div className="flex flex-wrap items-start gap-2 border-b border-white/[0.07] px-3.5 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-rose-500/10 text-rose-300">
                      <Globe className="h-4 w-4" />
                    </span>
                    <MaskedIp ip={report.ip} />
                    <span className={`pill ${report.status === 'confirmed' ? 'border-rose-500/30 bg-rose-500/10 text-rose-300' : report.status === 'dismissed' ? 'border-white/10 bg-white/[0.04] text-slate-400' : report.status === 'investigating' ? 'border-sky-400/30 bg-sky-400/10 text-sky-300' : 'border-amber-500/30 bg-amber-500/10 text-amber-300'}`}>
                      {report.status === 'investigating' ? 'INVESTIGATING' : report.status === 'confirmed' ? 'CONFIRMED' : report.status === 'dismissed' ? 'DISMISSED' : 'OPEN'}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px]">
                    <span className="admin-chip !text-[10px] text-rose-300">{report.accounts} accounts</span>
                    <span className="admin-chip !text-[10px] tabular-nums text-slate-400">{report.events} events</span>
                    <span className="admin-chip !text-[10px] tabular-nums text-slate-400">
                      Last seen <RelativeTime iso={report.lastSeen} />
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {report.status !== 'dismissed' && (
                    <>
                      {report.status !== 'confirmed' && (
                        <button
                          type="button"
                          disabled={busy != null}
                          onClick={() => {
                            if (!window.confirm(`Dismiss this report for ${report.ip}?`)) return;
                            void runAction({ action: 'dismiss_report', ip: report.ip, reason: 'Reviewed and dismissed' }, `Report for ${report.ip} dismissed.`);
                          }}
                          className="admin-action min-h-[40px] sm:min-h-[32px]"
                        >
                          {busy === 'dismiss_report' + report.ip ? <Loader2 className="h-3 w-3 animate-spin" /> : <XCircle className="h-3 w-3" />}
                          Dismiss report
                        </button>
                      )}
                      {report.status !== 'confirmed' && (
                        <button
                          type="button"
                          disabled={busy != null}
                          onClick={() => {
                            if (!window.confirm(`Block ${report.ip}? Live sessions on it are signed out.`)) return;
                            void runAction({ action: 'ban_ip', ip: report.ip, reason: 'Shared-network fraud report' }, `${report.ip} blocked.`);
                          }}
                          className="admin-action admin-action-danger min-h-[40px] sm:min-h-[32px]"
                        >
                          <Ban className="h-3 w-3" /> Ban shared IP
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>

              <div className="p-3">
                <p className="label mb-2">Linked accounts</p>
                <div className="space-y-2">
                  {report.accountsDetail.map((account) => (
                    <div
                      key={account.id}
                      className="flex flex-wrap items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-2.5 py-2.5"
                    >
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/[0.04] font-display text-xs font-semibold text-slate-200">
                        {account.username.slice(0, 1).toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-white">{account.username}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          <RoleBadge role={account.role} compact />
                          <StatusPill status={account.status} />
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenUser({ userId: account.id })}
                          className="admin-action admin-action-mint min-h-[40px] sm:min-h-[32px]"
                        >
                          <Eye className="h-3 w-3" /> Inspect
                        </button>
                        {account.role !== 'owner' && account.status !== 'banned' && (
                          <button
                            type="button"
                            disabled={busy != null}
                            onClick={() => void banUserAndIp(report, account.id, account.username)}
                            className="admin-action admin-action-danger min-h-[40px] sm:min-h-[32px]"
                          >
                            <Ban className="h-3 w-3" /> Ban user &amp; IP
                          </button>
                        )}
                        {account.role !== 'owner' && account.status === 'active' && (
                          <button
                            type="button"
                            disabled={busy != null}
                            onClick={() => void freeze(report, account.id, account.username)}
                            className="admin-action admin-action-gold min-h-[40px] sm:min-h-[32px]"
                          >
                            <Snowflake className="h-3 w-3" /> Freeze payouts
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                {report.offers.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span className="label">Flagged offers</span>
                    {report.offers.slice(0, 8).map((offer) => (
                      <span key={offer} className="rounded-md border border-white/[0.07] bg-white/[0.02] px-1.5 py-0.5 font-mono text-[9.5px] text-slate-400">
                        {offer}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
