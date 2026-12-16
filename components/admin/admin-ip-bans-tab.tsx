'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Clock,
  Globe,
  Laptop,
  Loader2,
  Search,
  ShieldAlert,
  Unlock,
  X,
} from '@/components/icons';
import type { AdminSummary } from '@/lib/admin';
import { formatDateTime } from '@/lib/format';
import { MaskedIp, RelativeTime, RoleBadge, expiryLabel, useNow } from './admin-ui';

const DURATIONS = [
  { label: 'Permanent', hours: 0 },
  { label: '24 Hours', hours: 24 },
  { label: '7 Days', hours: 24 * 7 },
  { label: '30 Days', hours: 24 * 30 },
];

function isValidIp(value: string): boolean {
  const raw = value.trim();
  if (!raw) return false;
  if (raw.includes('.')) {
    const parts = raw.split('.');
    return parts.length === 4 && parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) >= 0 && Number(part) <= 255);
  }
  if (raw.includes(':')) return /^[0-9a-fA-F:]+$/.test(raw) && raw.length >= 3;
  return false;
}

export function AdminIpBansTab({
  data,
  busy,
  canManageRoles,
  initialIp,
  focusForm,
  onSearchUsersByIp,
  runAction,
}: {
  data: AdminSummary;
  busy: string | null;
  canManageRoles: boolean;
  initialIp?: string | null;
  focusForm?: boolean;
  onSearchUsersByIp: (ip: string) => void;
  runAction: (body: Record<string, unknown>, successText: string) => Promise<boolean>;
}) {
  const now = useNow(30_000);
  const [ip, setIp] = useState(initialIp ?? '');
  const [reason, setReason] = useState('');
  const [hours, setHours] = useState('0');
  const [search, setSearch] = useState(initialIp ?? '');
  const [error, setError] = useState<string | null>(null);
  const [deviceId, setDeviceId] = useState('');
  const [deviceReason, setDeviceReason] = useState('');
  const [deviceHours, setDeviceHours] = useState('0');
  const ipRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initialIp) {
      setIp(initialIp);
      setSearch(initialIp);
    }
  }, [initialIp]);

  useEffect(() => {
    if (focusForm) ipRef.current?.focus();
  }, [focusForm]);

  const visibleBans = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return data.ipBans;
    return data.ipBans.filter((ban) => ban.ip.toLowerCase().includes(needle) || ban.reason.toLowerCase().includes(needle));
  }, [data.ipBans, search]);

  async function submitBan(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const value = ip.trim();
    if (!isValidIp(value)) {
      setError('Enter a valid IPv4 or IPv6 address (for example 203.0.113.7).');
      return;
    }
    const duration = Number.parseInt(hours, 10) || 0;
    const ok = await runAction(
      { action: 'ban_ip', ip: value, reason: reason.trim() || undefined, hours: duration },
      `${value} blocked.`,
    );
    if (ok) {
      setIp('');
      setReason('');
      setHours('0');
    }
  }

  async function submitDeviceBan(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!deviceId.trim()) {
      setError('Enter a device id.');
      return;
    }
    const ok = await runAction(
      {
        action: 'ban_device',
        deviceId: deviceId.trim(),
        reason: deviceReason.trim() || undefined,
        hours: Number.parseInt(deviceHours, 10) || 0,
      },
      `Device ${deviceId.slice(0, 12)} blocked and signed out.`,
    );
    if (ok) {
      setDeviceId('');
      setDeviceReason('');
      setDeviceHours('0');
    }
  }

  return (
    <div className="space-y-3">
      <form onSubmit={submitBan} className="rounded-2xl border border-white/[0.07] bg-[#0E1117] p-3.5 sm:p-4">
        <div className="flex items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-rose-500/10 text-rose-300">
            <Globe className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white">Add IP ban</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
              Blocked addresses cannot sign in, sign up, start offers or cash out. Every live session on that IP is signed out immediately.
            </p>
          </div>
        </div>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block sm:col-span-2 lg:col-span-2">
            <span className="label mb-1.5 block">IPv4 / IPv6 address</span>
            <input
              ref={ipRef}
              value={ip}
              onChange={(event) => setIp(event.target.value)}
              className="input font-mono text-xs"
              placeholder="203.0.113.7 or 2001:db8::1"
              required
            />
          </label>
          <label className="block lg:col-span-1">
            <span className="label mb-1.5 block">Duration</span>
            <select value={hours} onChange={(event) => setHours(event.target.value)} className="input text-xs" aria-label="Ban duration">
              {DURATIONS.map((item) => (
                <option key={item.hours} value={item.hours}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block sm:col-span-2 lg:col-span-1">
            <span className="label mb-1.5 block">Ban reason</span>
            <input
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              className="input text-xs"
              placeholder="Shown in the mod log"
              maxLength={200}
            />
          </label>
        </div>
        {error && (
          <p role="alert" className="mt-2.5 flex items-start gap-1.5 rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-2 text-[11px] text-rose-300">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}
          </p>
        )}
        <button
          type="submit"
          disabled={Boolean(busy) || !ip.trim()}
          className="btn mt-3 min-h-[44px] w-full justify-center bg-rose-500 py-2.5 text-xs font-semibold text-white hover:bg-rose-400 sm:w-auto sm:px-5"
        >
          {busy?.startsWith('ban_ip') ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Ban className="h-3.5 w-3.5" />}
          Ban IP address
        </button>
      </form>

      <section className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0E1117]">
        <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.07] px-3.5 py-3">
          <p className="text-sm font-semibold text-white">Active IP bans</p>
          <span className="pill border-white/10 bg-white/[0.04] text-slate-300 tabular-nums">{data.ipBans.length}</span>
          <div className="relative ml-auto w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search IP or reason…"
              className="input !min-h-[40px] !pl-9 !py-2 text-xs"
              aria-label="Search IP bans"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-slate-500 hover:text-white"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {visibleBans.length === 0 ? (
          <p className="px-4 py-10 text-center text-xs text-slate-500">
            {data.ipBans.length === 0 ? 'No IP bans yet.' : 'No bans match this search.'}
          </p>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[720px] border-collapse text-left">
                <thead className="sticky top-0 bg-[#141821] text-[9.5px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Address</th>
                    <th className="px-3 py-2.5">Accounts seen</th>
                    <th className="px-3 py-2.5">Reason</th>
                    <th className="px-3 py-2.5">Banned by</th>
                    <th className="px-3 py-2.5">Expires</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleBans.map((ban) => (
                    <tr key={ban.ip} className="border-t border-white/[0.05] transition hover:bg-[#141821]">
                      <td className="px-4 py-3"><MaskedIp ip={ban.ip} /></td>
                      <td className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() => onSearchUsersByIp(ban.ip)}
                          className="text-[11px] font-semibold tabular-nums text-emerald-300 hover:underline"
                        >
                          {ban.accountsSeen} account{ban.accountsSeen === 1 ? '' : 's'}
                        </button>
                      </td>
                      <td className="max-w-[220px] px-3 py-3 text-[11px] text-slate-300">
                        <span className="line-clamp-2 break-words">{ban.reason}</span>
                      </td>
                      <td className="px-3 py-3">
                        <span className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-300">
                          <RoleBadge role={ban.createdByRole} compact />
                          {ban.createdBy ?? 'system'}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-[10.5px] tabular-nums text-slate-400" title={ban.expiresAt ? formatDateTime(ban.expiresAt) : 'Permanent'}>
                        {ban.expiresAt ? expiryLabel(ban.expiresAt, now) : 'Permanent'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={Boolean(busy)}
                          onClick={() => void runAction({ action: 'unban_ip', ip: ban.ip }, `${ban.ip} unblocked.`)}
                          className="admin-action admin-action-mint min-h-[36px]"
                        >
                          {busy === `unban_ip${ban.ip}` ? <Loader2 className="h-3 w-3 animate-spin" /> : <Unlock className="h-3 w-3" />}
                          Unban
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="space-y-2.5 p-2.5 md:hidden">
              {visibleBans.map((ban) => (
                <article key={ban.ip} className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <MaskedIp ip={ban.ip} />
                    <span className="ml-auto inline-flex items-center gap-1 text-[10px] tabular-nums text-slate-500">
                      <Clock className="h-3 w-3" /> {ban.expiresAt ? expiryLabel(ban.expiresAt, now) : 'Permanent'}
                    </span>
                  </div>
                  <p className="mt-2 break-words text-[11.5px] text-slate-300">{ban.reason}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                    <RoleBadge role={ban.createdByRole} compact />
                    <span>{ban.createdBy ?? 'system'}</span>
                    <span>·</span>
                    <button
                      type="button"
                      onClick={() => onSearchUsersByIp(ban.ip)}
                      className="font-semibold text-emerald-300 underline-offset-2 hover:underline"
                    >
                      {ban.accountsSeen} account{ban.accountsSeen === 1 ? '' : 's'} seen
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() => void runAction({ action: 'unban_ip', ip: ban.ip }, `${ban.ip} unblocked.`)}
                    className="btn-ghost mt-2.5 min-h-[44px] w-full justify-center text-xs text-emerald-300"
                  >
                    <Unlock className="h-3.5 w-3.5" /> Unban / Revoke
                  </button>
                </article>
              ))}
            </div>
          </>
        )}
      </section>

      {canManageRoles && (
        <details className="rounded-2xl border border-white/[0.07] bg-[#0E1117] p-3.5">
          <summary className="flex min-h-[36px] cursor-pointer items-center gap-2 text-sm font-semibold text-white">
            <Laptop className="h-4 w-4 text-slate-400" /> Blocked devices ({data.deviceBans.length})
            <span className="ml-auto text-[10px] font-normal text-slate-500">Owner-only · expand</span>
          </summary>
          <form onSubmit={submitDeviceBan} className="mt-3 grid gap-2.5 sm:grid-cols-3">
            <label className="block">
              <span className="label mb-1.5 block">Device id</span>
              <input
                value={deviceId}
                onChange={(event) => setDeviceId(event.target.value)}
                className="input font-mono text-xs"
                placeholder="Full id or first 8 characters"
                required
              />
            </label>
            <label className="block">
              <span className="label mb-1.5 block">Reason</span>
              <input
                value={deviceReason}
                onChange={(event) => setDeviceReason(event.target.value)}
                className="input text-xs"
                placeholder="Shown in the mod log"
                maxLength={200}
              />
            </label>
            <label className="block">
              <span className="label mb-1.5 block">Duration</span>
              <select value={deviceHours} onChange={(event) => setDeviceHours(event.target.value)} className="input text-xs" aria-label="Device ban duration">
                {DURATIONS.map((item) => (
                  <option key={item.hours} value={item.hours}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="submit"
              disabled={Boolean(busy)}
              className="btn min-h-[44px] justify-center bg-rose-500 py-2.5 text-xs font-semibold text-white hover:bg-rose-400 sm:col-span-3 sm:w-auto sm:px-5"
            >
              <Laptop className="h-3.5 w-3.5" /> Block device
            </button>
          </form>

          <div className="mt-3 divide-y divide-white/[0.05] rounded-xl border border-white/[0.06] bg-white/[0.015]">
            {data.deviceBans.length === 0 ? (
              <p className="px-3 py-4 text-center text-[11px] text-slate-500">No device bans.</p>
            ) : (
              data.deviceBans.map((ban) => (
                <div key={ban.deviceId} className="flex flex-wrap items-center gap-2 px-3 py-2.5 text-[11px]">
                  <code className="font-mono text-[10px] text-slate-300">{ban.deviceId.slice(0, 16)}</code>
                  <span className="min-w-0 flex-1 truncate text-slate-500">
                    {ban.account ? `${ban.account} · ` : ''}{ban.reason}
                  </span>
                  <RelativeTime iso={ban.createdAt} className="text-[10px] text-slate-600" />
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() => void runAction({ action: 'unban_device', deviceId: ban.deviceId }, 'Device unblocked.')}
                    className="admin-action admin-action-mint min-h-[36px]"
                  >
                    <Unlock className="h-3 w-3" /> Unblock
                  </button>
                </div>
              ))
            )}
          </div>
        </details>
      )}
    </div>
  );
}
