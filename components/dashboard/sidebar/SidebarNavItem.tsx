'use client';

import Link from 'next/link';
import { SIDEBAR_TONES, type SidebarNavItem as SidebarNavItemConfig } from './nav-config';

function badgeClasses(item: SidebarNavItemConfig) {
  if (item.badge === 'owner-alerts') {
    return 'bg-amber-400 text-[#1A1203] shadow-[0_0_12px_rgba(251,191,36,0.45)]';
  }
  if (item.badge === 'daily') {
    return 'bg-amber-300/90 text-[#1A1203]';
  }
  return 'bg-emerald-400 text-[#04130D] shadow-[0_0_12px_rgba(52,211,153,0.4)]';
}

function badgeLabel(item: SidebarNavItemConfig, badge: string | null) {
  if (!badge) return null;
  if (item.badge === 'owner-alerts') return `${badge} unread owner alert${badge === '1' ? '' : 's'}`;
  if (item.badge === 'unread') return `${badge} unread notification${badge === '1' ? '' : 's'}`;
  if (item.badge === 'support') return `${badge} support repl${badge === '1' ? 'y' : 'ies'}`;
  if (item.badge === 'pending') return 'Pending withdrawal';
  if (item.badge === 'offers') return 'Live offers available';
  if (item.badge === 'daily') return 'Daily quest ready';
  return badge;
}

function IconWell({
  item,
  active,
  badge,
}: {
  item: SidebarNavItemConfig;
  active: boolean;
  badge: string | null;
}) {
  const tone = SIDEBAR_TONES[item.tone];
  const ownerAlert = item.badge === 'owner-alerts' && badge != null;
  return (
    <span
      className={`relative grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-xl border transition-colors duration-200 ${
        active
          ? 'border-emerald-400/45 bg-gradient-to-br from-emerald-400/30 via-emerald-500/12 to-teal-500/[0.04] shadow-[0_0_18px_-5px_rgba(52,211,153,0.55),inset_0_1px_0_0_rgba(255,255,255,0.18)]'
          : `border-white/[0.07] group-hover:border-white/[0.16] ${tone.well}`
      } ${ownerAlert ? 'ring-1 ring-amber-400/50' : ''}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-1 top-0 h-1/2 rounded-t-[9px] bg-gradient-to-b from-white/[0.13] to-transparent"
      />
      {ownerAlert && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 animate-pulse rounded-xl bg-amber-400/[0.12]"
        />
      )}
      <item.icon
        strokeWidth={1.85}
        className={`relative h-5 w-5 shrink-0 transition-colors duration-150 ${
          active
            ? 'text-emerald-200 drop-shadow-[0_0_6px_rgba(52,211,153,0.55)]'
            : tone.icon
        }`}
      />
      {item.onlineDot && (
        <span
          aria-hidden="true"
          className="absolute bottom-0.5 right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#090B10] bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]"
        />
      )}
    </span>
  );
}

export function SidebarNavItem({
  item,
  active,
  collapsed,
  badge,
  mobile = false,
  onNavigate,
}: {
  item: SidebarNavItemConfig;
  active: boolean;
  collapsed: boolean;
  badge: string | null;
  mobile?: boolean;
  onNavigate?: () => void;
}) {
  const badgeText = badgeLabel(item, badge);
  const accessibleLabel = `${item.label} — ${item.description}${badgeText ? ` (${badgeText})` : ''}`;

  if (collapsed) {
    return (
      <Link
        href={item.href}
        onClick={onNavigate}
        title={item.label}
        aria-current={active ? 'page' : undefined}
        aria-label={accessibleLabel}
        className={`group relative mx-auto flex min-h-[60px] w-full flex-col items-center justify-center gap-1.5 overflow-hidden rounded-2xl border px-0.5 py-2 text-center transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#090B10] ${
          active
            ? 'border-emerald-400/35 bg-gradient-to-b from-emerald-500/[0.18] to-emerald-500/[0.06] shadow-[0_0_20px_rgba(16,185,129,0.15),inset_0_1px_0_0_rgba(255,255,255,0.12)]'
            : 'border-transparent hover:border-white/[0.08] hover:bg-white/[0.05]'
        }`}
      >
        {active && (
          <span
            aria-hidden="true"
            className="absolute bottom-0 left-1/2 h-[3px] w-5 -translate-x-1/2 rounded-full bg-emerald-400 shadow-[0_0_10px_#10B981]"
          />
        )}
        <IconWell item={item} active={active} badge={badge} />
        <span
          className={`max-w-full truncate px-0.5 text-[10px] font-semibold leading-tight tracking-tight ${
            active ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'
          }`}
        >
          {item.shortLabel}
        </span>
        {badge != null &&
          (badge === '•' ? (
            <span
              aria-hidden="true"
              className={`absolute right-1.5 top-1 h-2 w-2 rounded-full ${
                item.badge === 'owner-alerts' ? 'bg-amber-400' : 'bg-emerald-400'
              } shadow-[0_0_8px_currentColor]`}
            />
          ) : (
            <span
              aria-hidden="true"
              className={`absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[8.5px] font-bold leading-none tabular-nums ${badgeClasses(item)}`}
            >
              {badge}
            </span>
          ))}
      </Link>
    );
  }

  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      aria-label={accessibleLabel}
      className={`group relative flex min-h-[44px] items-center gap-3 rounded-xl border px-3 py-2.5 text-[13px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#090B10] ${
        mobile ? 'min-h-[46px]' : ''
      } ${
        active
          ? 'border-emerald-500/30 bg-gradient-to-r from-emerald-500/[0.16] via-emerald-500/[0.08] to-transparent text-white shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)]'
          : 'border-transparent text-slate-400 hover:border-white/[0.06] hover:bg-white/[0.04] hover:text-slate-100'
      }`}
    >
      {active && (
        <span
          aria-hidden="true"
          className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-full bg-emerald-400 shadow-[0_0_12px_#10B981]"
        />
      )}
      <IconWell item={item} active={active} badge={badge} />
      <span className="min-w-0 flex-1 truncate text-sm font-medium leading-snug">{item.label}</span>
      {item.badge === 'offers' && badge != null && (
        <span
          aria-hidden="true"
          className="h-2 w-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(78,242,192,0.8)]"
        />
      )}
      {badge != null &&
        item.badge !== 'offers' &&
        (badge === '•' ? (
          <span className="grid h-4 w-4 shrink-0 place-items-center" aria-hidden="true">
            <span
              className={`h-2 w-2 rounded-full ${
                item.badge === 'owner-alerts' ? 'bg-amber-400' : 'bg-emerald-400'
              } shadow-[0_0_10px_rgba(78,242,192,0.7)]`}
            />
          </span>
        ) : (
          <span
            aria-hidden="true"
            className={`grid h-[18px] min-w-[18px] shrink-0 place-items-center rounded-full px-1 text-[10px] font-bold leading-none tabular-nums ${badgeClasses(item)}`}
          >
            {badge}
          </span>
        ))}
    </Link>
  );
}
