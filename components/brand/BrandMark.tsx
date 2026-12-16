'use client';

import { useId, type CSSProperties } from 'react';

/**
 * The primary brand emblem: a dark obsidian-emerald squircle with a luminous
 * orbital "C" and a golden-emerald settlement node. Every gradient id is unique
 * per instance so multiple marks can render on the same page safely.
 */
export function BrandMark({
  className = 'h-9 w-9',
  animated = true,
  title,
  style,
}: {
  className?: string;
  animated?: boolean;
  title?: string;
  style?: CSSProperties;
}) {
  const raw = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const uid = `bm${raw}`;
  const bg = `${uid}bg`;
  const glow = `${uid}glow`;
  const mesh = `${uid}mesh`;
  const ring = `${uid}ring`;
  const bevel = `${uid}bevel`;
  const node = `${uid}node`;
  const orbit = `${uid}orbit`;

  return (
    <span
      className={`relative inline-grid shrink-0 place-items-center drop-shadow-[0_6px_18px_rgba(16,185,129,0.22)] ${className}`}
      style={style}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <svg viewBox="0 0 56 56" className="h-full w-full" focusable="false" aria-hidden="true">
        <defs>
          <linearGradient id={bg} x1="4" y1="3" x2="52" y2="53" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#061813" />
            <stop offset="52%" stopColor="#08131A" />
            <stop offset="100%" stopColor="#0B1219" />
          </linearGradient>
          <radialGradient id={glow} cx="26%" cy="14%" r="80%">
            <stop offset="0%" stopColor="#34D399" stopOpacity="0.42" />
            <stop offset="48%" stopColor="#10B981" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={mesh} cx="90%" cy="92%" r="62%">
            <stop offset="0%" stopColor="#06B6D4" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#06B6D4" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={ring} x1="12" y1="12" x2="45" y2="45" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#34D399" />
            <stop offset="50%" stopColor="#10B981" />
            <stop offset="100%" stopColor="#06B6D4" />
          </linearGradient>
          <linearGradient id={bevel} x1="6" y1="4" x2="50" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.38" />
            <stop offset="42%" stopColor="#FFFFFF" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.16" />
          </linearGradient>
          <linearGradient id={node} x1="36" y1="31" x2="45" y2="41" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="46%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#34D399" />
          </linearGradient>
          <linearGradient id={orbit} x1="10" y1="10" x2="46" y2="46" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#34D399" stopOpacity="0.75" />
            <stop offset="100%" stopColor="#06B6D4" stopOpacity="0.25" />
          </linearGradient>
        </defs>

        <rect x="2" y="2" width="52" height="52" rx="11" fill={`url(#${bg})`} />
        <rect x="2" y="2" width="52" height="52" rx="11" fill={`url(#${glow})`} />
        <rect x="2" y="2" width="52" height="52" rx="11" fill={`url(#${mesh})`} />
        <rect x="2.7" y="2.7" width="50.6" height="50.6" rx="10.4" fill="none" stroke={`url(#${bevel})`} strokeWidth="1.2" />
        <path d="M9 7.5C13 4.7 18 3.6 23 3.6" fill="none" stroke="#FFFFFF" strokeOpacity="0.24" strokeWidth="1.1" strokeLinecap="round" />

        <g className={animated ? 'cc-brand-ring' : undefined} style={{ transformOrigin: '28px 28px' }}>
          <circle cx="28" cy="28" r="20.6" fill="none" stroke={`url(#${orbit})`} strokeWidth="0.9" strokeDasharray="2.4 3.6" />
          <circle cx="28" cy="7.4" r="1.25" fill="#A7F3D0" />
        </g>

        <circle cx="28" cy="28" r="15.4" fill="#04120E" fillOpacity="0.45" />
        <path
          className={animated ? 'cc-brand-c' : undefined}
          d="M39.5 17.8A14.6 14.6 0 1 0 39.5 38.2"
          fill="none"
          stroke={`url(#${ring})`}
          strokeWidth="6.4"
          strokeLinecap="round"
        />
        <path
          d="M18.7 18.1C21 15.2 24.2 13.7 27.6 13.7"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.35"
          strokeWidth="1.5"
          strokeLinecap="round"
        />

        <circle cx="40.7" cy="36" r="7.4" fill="#FBBF24" fillOpacity="0.18" />
        <circle cx="40.7" cy="36" r="4.4" fill={`url(#${node})`} stroke="#FEF3C7" strokeOpacity="0.7" strokeWidth="0.8" />
        <circle cx="39.3" cy="34.5" r="1.25" fill="#FFFFFF" fillOpacity="0.55" />
        <path d="M38.9 36.1l1.2 1.2 2.3-2.4" fill="none" stroke="#052E1C" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" />

        <path d="M45.2 10.2l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2Z" fill="#A7F3D0" fillOpacity="0.85" />
        <circle cx="12.5" cy="41" r="1" fill="#FDE68A" fillOpacity="0.9" />
      </svg>
    </span>
  );
}
