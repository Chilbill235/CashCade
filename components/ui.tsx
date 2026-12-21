'use client';

import { useState } from 'react';
import { Check, Copy } from '@/components/icons';
import { DomainIllustration, type DomainIllustrationKind } from '@/components/brand/DomainIllustrations';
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
  return (
    <span
      className={`pill shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)] backdrop-blur-sm ${TONES[tone] ?? TONES.slate} ${className}`}
    >
      {children}
    </span>
  );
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
  ariaLabel,
}: {
  value: number;
  tone?: 'mint' | 'plum' | 'gold';
  className?: string;
  ariaLabel?: string;
}) {
  const gradient =
    tone === 'plum'
      ? 'from-plum-500 to-plum-300'
      : tone === 'gold'
        ? 'from-gold to-amber-200'
        : 'from-mint-500 to-mint-300';
  return (
    <div
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuenow={Math.max(0, Math.min(100, Math.round(value)))}
      aria-valuemin={0}
      aria-valuemax={100}
      className={`h-2 w-full overflow-hidden rounded-full bg-white/[0.08] shadow-[inset_0_1px_2px_rgba(0,0,0,0.35)] ${className}`}
    >
      <div
        className={`progress-shine h-full rounded-full bg-gradient-to-r ${gradient} shadow-[0_0_12px_-2px_currentColor] transition-all duration-500`}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  titleNode,
  subtitle,
  badge,
  actions,
  icon,
}: {
  eyebrow?: string;
  title: string;
  /** Optional rich title (for example a gradient username). */
  titleNode?: React.ReactNode;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <header className="relative isolate animate-fade-up overflow-hidden rounded-[22px] border border-white/[0.085] bg-gradient-to-b from-[#0c101b]/90 to-[#090c15]/85 px-4 py-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.07),0_26px_70px_-46px_rgba(0,0,0,0.98)] backdrop-blur-xl sm:px-5 sm:py-5">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-mint-400/45 to-transparent"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-28 h-56 w-56 rounded-full bg-mint-400/[0.09] blur-3xl"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 left-1/4 h-48 w-48 rounded-full bg-plum-500/[0.09] blur-3xl"
      />

      <div className="relative flex flex-col gap-3.5 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          {icon && (
            <span className="icon-tile relative mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-mint-400/25 bg-gradient-to-br from-mint-400/20 via-mint-400/[0.08] to-transparent text-mint-300 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12),0_12px_30px_-18px_rgba(78,242,192,0.75)] sm:h-11 sm:w-11">
              <span className="relative z-10">{icon}</span>
            </span>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {eyebrow && (
                <span className="flex items-center gap-1.5">
                  <span className="h-1 w-1 rounded-full bg-mint-400" aria-hidden="true" />
                  <p className="label text-slate-400">{eyebrow}</p>
                </span>
              )}
              {badge}
            </div>
            <h1 className="h-display mt-1 text-[1.6rem] font-semibold leading-[1.12] tracking-[-0.03em] sm:text-[1.85rem]">
              {titleNode ?? title}
            </h1>
            {subtitle && (
              <p className="mt-1.5 max-w-2xl text-[12.5px] leading-relaxed text-slate-400 sm:text-[13px]">{subtitle}</p>
            )}
          </div>
        </div>
        {actions && (
          <div className="relative flex w-full flex-wrap gap-2 sm:w-auto sm:justify-end [&>*]:grow [&>*]:whitespace-nowrap sm:[&>*]:grow-0">
            {actions}
          </div>
        )}
      </div>
    </header>
  );
}

/**
 * Segmented control for page tabs. Renders the same markup everywhere so the
 * active pill, hover and phone height are identical on the offer wall, inbox,
 * settings and owner console.
 */
export function Segmented<T extends string>({
  items,
  value,
  onChange,
  className = '',
  ariaLabel,
}: {
  items: Array<{ id: T; label: string; icon?: React.ReactNode; count?: number }>;
  value: T;
  onChange: (id: T) => void;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`segmented shadow-[inset_0_1px_0_0_rgba(255,255,255,0.035)] ${className}`}
    >
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className="segmented-item"
          >
            {item.icon}
            {item.label}
            {item.count != null && item.count > 0 && (
              <span
                className={`grid h-4 min-w-4 place-items-center rounded-full px-1 text-[9px] font-bold ${
                  active ? 'bg-mint-400/20 text-mint-100' : 'bg-white/[0.07] text-slate-300'
                }`}
              >
                {item.count > 99 ? '99+' : item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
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
  illustration,
  title,
  body,
  action,
}: {
  icon?: React.ReactNode;
  illustration?: DomainIllustrationKind;
  title: string;
  body?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed border-white/[0.14] bg-gradient-to-b from-white/[0.045] via-white/[0.015] to-transparent px-5 py-10 text-center shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] sm:py-12">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-0 h-28 w-28 -translate-x-1/2 -translate-y-1/2 rounded-full bg-mint-400/[0.08] blur-2xl"
      />
      {illustration ? (
        <DomainIllustration
          kind={illustration}
          className="relative mb-3 h-16 w-16 drop-shadow-[0_12px_26px_rgba(0,0,0,0.5)]"
        />
      ) : icon ? (
        <div className="icon-tile relative mb-3 grid h-12 w-12 place-items-center rounded-2xl border border-white/[0.1] bg-gradient-to-br from-white/[0.1] to-white/[0.02] text-slate-300 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.1)]">
          <span className="relative z-10">{icon}</span>
        </div>
      ) : null}
      <p className="relative text-sm font-semibold text-white">{title}</p>
      {body && <p className="relative mt-1.5 max-w-sm text-xs leading-relaxed text-slate-500">{body}</p>}
      {action && <div className="relative mt-4 w-full [&>*]:w-full sm:w-auto sm:[&>*]:w-auto">{action}</div>}
    </div>
  );
}

export function CopyField({
  label,
  value,
  hint,
  wrap = false,
  ariaLabel,
}: {
  label?: string;
  value: string;
  hint?: string;
  /** Show the whole value across lines instead of truncating it. */
  wrap?: boolean;
  /** Explicit accessible name for the copy button. */
  ariaLabel?: string;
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
      <div className="flex min-h-[2.7rem] items-center gap-2 rounded-xl border border-white/[0.08] bg-[#080b13] py-2 pl-3.5 pr-2">
        <code
          title={value}
          className={`min-w-0 flex-1 font-mono text-xs text-slate-300 ${
            wrap ? 'break-all whitespace-pre-wrap' : 'truncate'
          }`}
        >
          {value}
        </code>
        <button
          type="button"
          onClick={copy}
          className="press grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/[0.08] text-slate-400 transition hover:border-mint-400/40 hover:text-mint-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#080b13]"
          aria-label={ariaLabel ?? (label ? `Copy ${label}` : 'Copy to clipboard')}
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
  const accent =
    tone === 'plum'
      ? 'border-plum-500/25 bg-plum-500/15 text-plum-300'
      : tone === 'gold'
        ? 'border-gold/25 bg-gold/15 text-gold'
        : 'border-mint-400/25 bg-mint-400/15 text-mint-300';
  const glow =
    tone === 'plum' ? 'bg-plum-500/15' : tone === 'gold' ? 'bg-gold/15' : 'bg-mint-400/15';
  const line =
    tone === 'plum' ? 'via-plum-400/70' : tone === 'gold' ? 'via-gold/70' : 'via-mint-400/70';
  return (
    <div className="card card-hover group relative flex h-full flex-col overflow-hidden rounded-2xl p-4 sm:p-5">
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent ${line} to-transparent`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute -bottom-10 -left-8 h-24 w-24 rounded-full opacity-50 blur-2xl transition duration-300 group-hover:opacity-100 ${glow}`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute -right-8 -top-10 h-20 w-20 rounded-full opacity-0 blur-2xl transition duration-300 group-hover:opacity-100 ${glow}`}
      />
      <div className="relative flex items-start justify-between gap-2">
        {/* Wraps instead of ellipsizing: two short words must stay readable in
            a half-width mobile card. */}
        <p className="label min-w-0 leading-tight">{label}</p>
        {icon && (
          <span className={`icon-tile relative grid h-8 w-8 shrink-0 place-items-center rounded-xl border shadow-[inset_0_1px_0_0_rgba(255,255,255,0.1)] ${accent}`}>
            <span className="relative z-10">{icon}</span>
          </span>
        )}
      </div>
      <p className="num relative mt-2 text-[1.5rem] font-semibold leading-none tracking-[-0.03em] tabular-nums text-white sm:text-[1.75rem]">
        {value}
      </p>
      {hint && (
        <p className="relative mt-1.5 line-clamp-2 text-[10px] leading-snug text-slate-500 sm:text-[11px]">{hint}</p>
      )}
    </div>
  );
}
