'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { statusMeta } from '@/lib/currencies';

export function Card({
  children,
  className = '',
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { children: React.ReactNode }) {
  return (
    <div className={`card ${className}`} {...props}>
      {children}
    </div>
  );
}

const TONES: Record<string, string> = {
  mint: 'border-mint-400/25 bg-mint-400/10 text-mint-300',
  plum: 'border-plum-500/30 bg-plum-500/10 text-plum-300',
  gold: 'border-gold/25 bg-gold/10 text-gold',
  coral: 'border-coral/30 bg-coral/10 text-coral',
  blue: 'border-sky-400/25 bg-sky-400/10 text-sky-300',
  violet: 'border-violet-400/25 bg-violet-400/10 text-violet-300',
  amber: 'border-amber-400/25 bg-amber-400/10 text-amber-300',
  red: 'border-red-400/30 bg-red-400/10 text-red-300',
  slate: 'border-white/10 bg-white/[0.04] text-slate-300',
};

export function Badge({
  children,
  tone = 'slate',
  className = '',
}: {
  children: React.ReactNode;
  tone?: keyof typeof TONES | string;
  className?: string;
}) {
  return <span className={`pill ${TONES[tone] ?? TONES.slate} ${className}`}>{children}</span>;
}

export function StatusPill({ status }: { status: string }) {
  const meta = statusMeta(status);
  const tone = meta.tone === 'mint' ? 'mint' : meta.tone;
  return (
    <Badge tone={tone}>
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          status === 'completed'
            ? 'bg-mint-400'
            : status === 'failed'
              ? 'bg-red-400'
              : 'animate-pulse bg-current'
        }`}
      />
      {meta.label}
    </Badge>
  );
}

export function Progress({
  value,
  tone = 'mint',
  className = '',
}: {
  value: number;
  tone?: 'mint' | 'plum' | 'gold';
  className?: string;
}) {
  const gradient =
    tone === 'plum'
      ? 'from-plum-500 to-plum-300'
      : tone === 'gold'
        ? 'from-gold to-amber-200'
        : 'from-mint-500 to-mint-300';
  return (
    <div className={`h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07] ${className}`}>
      <div
        className={`h-full rounded-full bg-gradient-to-r ${gradient} transition-all duration-500`}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  badge,
  actions,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          {eyebrow && <p className="label">{eyebrow}</p>}
          {badge}
        </div>
        <h1 className="h-display mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-500">{subtitle}</p>}
      </div>
      {/* Actions stretch across the phone width, then collapse to inline on
          larger screens so the primary action is never a tiny tap target. */}
      {actions && (
        <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:justify-end [&>*]:grow [&>*]:whitespace-nowrap sm:[&>*]:grow-0">
          {actions}
        </div>
      )}
    </header>
  );
}

export function SectionTitle({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="h-display text-lg font-semibold text-white">{title}</h2>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Empty({
  icon,
  title,
  body,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  body?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/10 px-5 py-10 text-center sm:py-12">
      {icon && (
        <div className="mb-3 grid h-11 w-11 place-items-center rounded-2xl bg-white/[0.04] text-slate-400">{icon}</div>
      )}
      <p className="text-sm font-medium text-white">{title}</p>
      {body && <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">{body}</p>}
      {action && <div className="mt-4 w-full [&>*]:w-full sm:w-auto sm:[&>*]:w-auto">{action}</div>}
    </div>
  );
}

export function CopyField({
  label,
  value,
  hint,
  wrap = false,
}: {
  label?: string;
  value: string;
  hint?: string;
  /** Show the whole value across lines instead of truncating it. */
  wrap?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      /* clipboard blocked */
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  return (
    <div>
      {label && <p className="label mb-1.5">{label}</p>}
      <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-ink-950/60 py-2 pl-3.5 pr-2">
        <code
          title={value}
          className={`min-w-0 flex-1 font-mono text-[11px] text-slate-300 ${
            wrap ? 'break-all whitespace-pre-wrap' : 'truncate'
          }`}
        >
          {value}
        </code>
        <button
          type="button"
          onClick={copy}
          className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-white/10 text-slate-400 transition hover:border-mint-400/40 hover:text-mint-300"
          aria-label={label ? `Copy ${label}` : 'Copy to clipboard'}
        >
          {copied ? <Check className="h-3.5 w-3.5 text-mint-300" /> : <Copy className="h-3.5 w-3.5" />}
        </button>
        <span role="status" className="sr-only">
          {copied ? 'Copied to clipboard' : ''}
        </span>
      </div>
      {hint && <p className="mt-1.5 text-[11px] text-slate-600">{hint}</p>}
    </div>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`shimmer rounded-xl bg-white/[0.04] ${className}`} />;
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'mint',
}: {
  label: string;
  value: string;
  hint?: string;
  icon?: React.ReactNode;
  tone?: 'mint' | 'plum' | 'gold';
}) {
  const accent = tone === 'plum' ? 'text-plum-300 bg-plum-500/10' : tone === 'gold' ? 'text-gold bg-gold/10' : 'text-mint-300 bg-mint-400/10';
  return (
    <div className="card p-3.5 sm:p-4">
      <div className="flex items-start justify-between gap-2">
        {/* Wraps instead of ellipsizing: two short words must stay readable in
            a half-width mobile card. */}
        <p className="label min-w-0 leading-tight">{label}</p>
        {icon && <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${accent}`}>{icon}</span>}
      </div>
      <p className="num mt-1.5 text-xl font-semibold leading-tight text-white sm:mt-2 sm:text-2xl">{value}</p>
      {hint && <p className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-slate-600 sm:text-[11px]">{hint}</p>}
    </div>
  );
}
