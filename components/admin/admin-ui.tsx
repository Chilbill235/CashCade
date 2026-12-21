'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Crown, Eye, EyeOff, ShieldCheck, ShieldHalf, User as UserIcon } from '@/components/icons';
import { formatDateTime, relativeTime } from '@/lib/format';

/** Masks the network part of an IP so screenshots and streams do not leak it. */
export function maskIp(ip: string): string {
  const value = (ip ?? '').trim();
  if (!value) return '—';
  const cidr = value.includes('/') ? value.slice(value.indexOf('/')) : '';
  const bare = cidr ? value.slice(0, value.indexOf('/')) : value;
  if (bare.includes('.')) {
    const parts = bare.split('.');
    if (parts.length === 4) return `•••.••.${parts[2]}.${parts[3]}${cidr}`;
  }
  if (bare.includes(':')) {
    const parts = bare.split(':').filter(Boolean);
    if (parts.length > 2) return `••••:••••:${parts.slice(-2).join(':')}${cidr}`;
  }
  return value.length > 4 ? `••••${value.slice(-4)}` : '••••';
}

export function RoleBadge({ role, compact = false }: { role: string | null | undefined; compact?: boolean }) {
  const value = (role ?? 'user').toLowerCase();
  if (value === 'owner') {
    return (
      <span className={`pill border-amber-500/30 bg-amber-500/10 text-amber-300 ${compact ? '!px-1.5 !py-0.5 !text-[9px]' : ''}`}>
        <Crown className="h-3 w-3" />
        {compact ? 'Owner' : 'Owner'}
      </span>
    );
  }
  if (value === 'admin') {
    return (
      <span className={`pill border-violet-400/30 bg-violet-400/10 text-violet-300 ${compact ? '!px-1.5 !py-0.5 !text-[9px]' : ''}`}>
        <ShieldHalf className="h-3 w-3" />
        Admin
      </span>
    );
  }
  if (value === 'mod') {
    return (
      <span className={`pill border-emerald-400/30 bg-emerald-400/10 text-emerald-300 ${compact ? '!px-1.5 !py-0.5 !text-[9px]' : ''}`}>
        <ShieldCheck className="h-3 w-3" />
        Mod
      </span>
    );
  }
  return (
    <span className={`pill border-white/10 bg-white/[0.04] text-slate-400 ${compact ? '!px-1.5 !py-0.5 !text-[9px]' : ''}`}>
      <UserIcon className="h-3 w-3" />
      User
    </span>
  );
}

export function StatusPill({ status }: { status: string }) {
  const value = status.toLowerCase();
  const tone =
    value === 'active' || value === 'completed' || value === 'paid' || value === 'resolved'
      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
      : value === 'frozen' || value === 'pending' || value === 'processing' || value === 'queued' || value === 'investigating' || value === 'in_progress' || value === 'timeout'
        ? 'border-sky-400/30 bg-sky-400/10 text-sky-300'
        : value === 'pending_review'
          ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
          : value === 'banned' || value === 'failed' || value === 'confirmed' || value === 'urgent' || value === 'suspended' || value === 'rejected'
            ? 'border-rose-500/30 bg-rose-500/10 text-rose-300'
            : 'border-white/10 bg-white/[0.04] text-slate-300';
  return (
    <span className={`pill ${tone}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {status.replace(/_/g, ' ')}
    </span>
  );
}

function CopyButton({
  value,
  className = '',
  label = 'Copy',
  onCopied,
}: {
  value: string;
  className?: string;
  label?: string;
  onCopied?: () => void;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        void navigator.clipboard?.writeText(value).then(
          () => {
            setCopied(true);
            onCopied?.();
            window.setTimeout(() => setCopied(false), 1400);
          },
          () => undefined,
        );
      }}
      className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-slate-500 transition hover:bg-white/[0.06] hover:text-white ${className}`}
      aria-label={`${label} ${value}`}
      title={copied ? 'Copied' : 'Copy'}
    >
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  );
}

/** Monospace IP chip that is masked by default with a 1-click reveal and copy. */
export function MaskedIp({
  ip,
  className = '',
  showCopy = true,
}: {
  ip: string | null | undefined;
  className?: string;
  showCopy?: boolean;
}) {
  const [revealed, setRevealed] = useState(false);
  if (!ip) return <span className="text-[11px] text-slate-600">—</span>;
  return (
    <span className={`inline-flex min-w-0 max-w-full items-center gap-1 rounded-lg border border-white/[0.07] bg-white/[0.025] px-2 py-1 font-mono text-[11px] tabular-nums text-slate-300 ${className}`}>
      <span className="min-w-0 truncate">{revealed ? ip : maskIp(ip)}</span>
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          setRevealed((value) => !value);
        }}
        className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-slate-500 transition hover:bg-white/[0.06] hover:text-white"
        aria-label={revealed ? 'Hide IP address' : 'Reveal IP address'}
        title={revealed ? 'Hide IP' : 'Reveal IP'}
      >
        {revealed ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
      </button>
      {showCopy && <CopyButton value={ip} className="!h-6 !w-6" label="Copy IP" />}
    </span>
  );
}

export function CopyValue({
  value,
  label,
  mono = true,
  onCopied,
}: {
  value: string;
  label?: string;
  mono?: boolean;
  onCopied?: () => void;
}) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1">
      <span className={`min-w-0 break-all ${mono ? 'font-mono text-[11px]' : 'text-[11px]'} text-slate-300`}>{value}</span>
      <CopyButton value={value} className="!h-6 !w-6" label={label ?? 'Copy'} onCopied={onCopied} />
    </span>
  );
}

export function RelativeTime({ iso, className = '' }: { iso: string | null | undefined; className?: string }) {
  if (!iso) return <span className={className}>—</span>;
  return (
    <span className={`tabular-nums ${className}`} title={formatDateTime(iso)} suppressHydrationWarning>
      {relativeTime(iso)}
    </span>
  );
}

export function useClickOutside<T extends HTMLElement>(open: boolean, onClose: () => void) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!open) return;
    function onDown(event: MouseEvent | TouchEvent) {
      const target = event.target as Node | null;
      if (ref.current && target && !ref.current.contains(target)) onClose();
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);
  return ref;
}

/** Remaining time label for temporary bans/restrictions. */
export function expiryLabel(iso: string | null | undefined, now: number): string {
  if (!iso) return 'Permanent';
  const diff = Date.parse(iso) - now;
  if (!Number.isFinite(diff) || diff <= 0) return 'Expired';
  const totalMinutes = Math.ceil(diff / 60_000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

export function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}

export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

export function AlertAccent({ severity }: { severity: string }) {
  const tone =
    severity === 'critical'
      ? 'bg-rose-500'
      : severity === 'warning'
        ? 'bg-amber-400'
        : severity === 'success'
          ? 'bg-emerald-400'
          : 'bg-sky-400';
  return <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-[3px] ${tone}`} />;
}

export const SEVERITY_LABEL: Record<string, string> = {
  critical: 'CRITICAL',
  warning: 'WARNING',
  info: 'INFO',
  success: 'OK',
};

export const SEVERITY_BADGE: Record<string, string> = {
  critical: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
  warning: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  info: 'border-sky-400/30 bg-sky-400/10 text-sky-300',
  success: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
};

export function actionLabel(action: string): string {
  return action.replace(/_/g, ' ');
}
