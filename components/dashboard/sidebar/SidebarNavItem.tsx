'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CornerDownLeft } from '@/components/icons';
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
  dense = false,
}: {
  item: SidebarNavItemConfig;
  active: boolean;
  badge: string | null;
  dense?: boolean;
}) {
  const tone = SIDEBAR_TONES[item.tone];
  const ownerAlert = item.badge === 'owner-alerts' && badge != null;
  return (
    <span
      className={`relative grid shrink-0 place-items-center overflow-hidden rounded-[11px] border transition-all duration-200 ${
        dense ? 'h-[34px] w-[34px]' : 'h-9 w-9'
      } ${
        active
          ? 'scale-105 border-emerald-400/45 bg-gradient-to-br from-emerald-400/30 via-emerald-500/12 to-teal-500/[0.04] shadow-[0_0_20px_-4px_rgba(52,211,153,0.6),inset_0_1px_0_0_rgba(255,255,255,0.18)]'
          : `border-white/[0.07] group-hover:-translate-y-0.5 group-hover:border-white/[0.16] group-hover:shadow-[0_8px_20px_-12px_rgba(0,0,0,0.9)] ${tone.well}`
      } ${ownerAlert ? 'ring-1 ring-amber-400/50' : ''}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-1 top-0 h-1/2 rounded-t-[9px] bg-gradient-to-b from-white/[0.13] to-transparent"
      />
      {ownerAlert && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 animate-pulse rounded-[11px] bg-amber-400/[0.12]"
        />
      )}
      <item.icon
        className={`relative h-[18px] w-[18px] transition-all duration-150 ${
          active
            ? 'text-emerald-200 drop-shadow-[0_0_7px_rgba(52,211,153,0.65)]'
            : `${tone.icon} group-hover:-translate-y-0.5 group-hover:scale-105 group-hover:drop-shadow-[0_0_6px_currentColor]`
        }`}
      />
      {item.onlineDot && (
        <span
          aria-hidden="true"
          className="absolute bottom-0.5 right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#090B10] bg-emerald-400 shadow-[0_0_9px_rgba(52,211,153,0.9)]"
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
  const tone = SIDEBAR_TONES[item.tone];
  const linkRef = useRef<HTMLAnchorElement>(null);
  const [tip, setTip] = useState<{ top: number; left: number } | null>(null);

  useEffect(() => {
    if (!tip) return;
    const hide = () => setTip(null);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => {
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, [tip]);

  function showTip() {
    const rect = linkRef.current?.getBoundingClientRect();
    if (!rect) return;
    const top = Math.min(window.innerHeight - 96, Math.max(96, rect.top + rect.height / 2));
    setTip({ top, left: rect.right + 12 });
  }

  if (collapsed) {
    const badgeText = badgeLabel(item, badge);
    return (
      <>
        <Link
          ref={linkRef}
          href={item.href}
          onClick={onNavigate}
          onMouseEnter={showTip}
          onMouseLeave={() => setTip(null)}
          onFocus={showTip}
          onBlur={() => setTip(null)}
          aria-current={active ? 'page' : undefined}
          aria-label={`${item.label} — ${item.description}`}
          className={`group relative mx-auto flex w-[62px] flex-col items-center justify-center gap-1 rounded-2xl border px-1 py-2 text-center transition-all duration-200 ${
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
            className={`w-full truncate text-[10px] font-semibold leading-none tracking-tight ${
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
                className={`absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[8.5px] font-bold leading-none tabular-nums ${badgeClasses(item)}`}
              >
                {badge}
              </span>
            ))}
        </Link>
        {tip &&
          typeof document !== 'undefined' &&
          createPortal(
            <span
              role="tooltip"
              style={{ top: tip.top, left: tip.left, transform: 'translateY(-50%)' }}
              className="animate-pop-in pointer-events-none fixed z-[90] w-64 rounded-2xl border border-white/10 bg-[#0B0E14]/95 p-3 text-left shadow-[0_22px_60px_-18px_rgba(0,0,0,0.95)] backdrop-blur-xl"
            >
              <span className="flex items-start gap-2.5">
                <span className={`icon-tile grid h-9 w-9 shrink-0 place-items-center rounded-xl ${tone.well}`}>
                  <item.icon className={`relative z-10 h-[18px] w-[18px] ${tone.icon}`} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[12px] font-semibold text-white">{item.label}</span>
                  <span className="mt-0.5 block text-[10.5px] leading-relaxed text-slate-400">{item.description}</span>
                </span>
              </span>
              {(badgeText || item.onlineDot) && (
                <span className="mt-2 flex flex-wrap items-center gap-1.5">
                  {item.onlineDot && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[9.5px] font-semibold text-emerald-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      Online support
                    </span>
                  )}
                  {badgeText && (
                    <span className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[9.5px] font-medium tabular-nums text-slate-300">
                      {badgeText}
                    </span>
                  )}
                </span>
              )}
              <span className="mt-2 flex items-center justify-between border-t border-white/[0.07] pt-2 text-[9.5px] text-slate-500">
                Open page
                <span className="inline-flex items-center gap-1 font-mono text-[9px] text-slate-400">
                  <CornerDownLeft className="h-3 w-3" /> Enter
                </span>
              </span>
            </span>,
            document.body,
          )}
      </>
    );
  }

  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      className={`group relative flex items-center gap-3 rounded-xl border px-3 py-2.5 text-[13px] font-medium transition-all duration-150 ${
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
      <IconWell item={item} active={active} badge={badge} dense />
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {item.badge === 'offers' && badge != null && (
        <span
          aria-label="Offers live"
          className="h-2 w-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(78,242,192,0.8)]"
        />
      )}
      {badge != null &&
        item.badge !== 'offers' &&
        (badge === '•' ? (
          <span className="grid h-4 w-4 shrink-0 place-items-center" aria-label="New">
            <span
              className={`h-2 w-2 rounded-full ${
                item.badge === 'owner-alerts' ? 'bg-amber-400' : 'bg-emerald-400'
              } shadow-[0_0_10px_rgba(78,242,192,0.7)]`}
            />
          </span>
        ) : (
          <span
            className={`grid h-[18px] min-w-[18px] shrink-0 place-items-center rounded-full px-1 text-[10px] font-bold leading-none tabular-nums ${badgeClasses(item)}`}
          >
            {badge}
          </span>
        ))}
    </Link>
  );
}
