'use client';

import { useId } from 'react';

export type DomainIllustrationKind =
  | 'survey'
  | 'apps'
  | 'gaming'
  | 'video'
  | 'shopping'
  | 'finance'
  | 'daily'
  | 'vault'
  | 'shield'
  | 'alerts'
  | 'tickets'
  | 'rewards'
  | 'empty'
  | 'payout';

const PALETTES: Record<string, { accent: string; second: string }> = {
  survey: { accent: '#34D399', second: '#06B6D4' },
  apps: { accent: '#22D3EE', second: '#818CF8' },
  gaming: { accent: '#A78BFA', second: '#22D3EE' },
  video: { accent: '#F472B6', second: '#FBBF24' },
  shopping: { accent: '#F59E0B', second: '#34D399' },
  finance: { accent: '#FBBF24', second: '#34D399' },
  daily: { accent: '#F97316', second: '#FBBF24' },
  vault: { accent: '#34D399', second: '#FBBF24' },
  payout: { accent: '#34D399', second: '#FBBF24' },
  shield: { accent: '#10B981', second: '#38BDF8' },
  alerts: { accent: '#F59E0B', second: '#A78BFA' },
  tickets: { accent: '#38BDF8', second: '#A78BFA' },
  rewards: { accent: '#FBBF24', second: '#A78BFA' },
  empty: { accent: '#34D399', second: '#818CF8' },
};

function Art({
  kind,
  accent,
  second,
}: {
  kind: string;
  accent: string;
  second: string;
}) {
  switch (kind) {
    case 'survey':
      return (
        <>
          <rect x="11" y="9" width="26" height="30" rx="6" fill="#0E1722" stroke={accent} strokeOpacity="0.55" />
          <rect x="18" y="6.5" width="12" height="5" rx="2.5" fill={accent} fillOpacity="0.85" />
          {[0, 1, 2].map((row) => (
            <g key={row} transform={`translate(0 ${15 + row * 7})`}>
              <circle cx="17" cy="4" r="2.6" fill={row === 0 ? accent : second} fillOpacity={row === 0 ? 0.95 : 0.45} />
              {row === 0 && <path d="M15.7 4l.9.9 1.7-1.8" fill="none" stroke="#04130D" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" />}
              <rect x="22" y="2.8" width={row === 2 ? 8 : 11} height="2.4" rx="1.2" fill="#FFFFFF" fillOpacity={row === 0 ? 0.72 : 0.32} />
            </g>
          ))}
          <circle cx="35" cy="34" r="5" fill={second} fillOpacity="0.22" />
          <path d="M33 36.8l4.5-4.8" stroke={second} strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="37" cy="12" r="1.4" fill={second} />
        </>
      );
    case 'apps':
      return (
        <>
          <rect x="15" y="7" width="18" height="34" rx="6" fill="#0B1521" stroke={accent} strokeOpacity="0.55" />
          <rect x="20" y="9.5" width="8" height="2" rx="1" fill="#FFFFFF" fillOpacity="0.28" />
          {[0, 1, 2, 3].map((i) => (
            <rect
              key={i}
              x={19 + (i % 2) * 5.4}
              y={15 + Math.floor(i / 2) * 5.4}
              width="4"
              height="4"
              rx="1.3"
              fill={i === 0 ? accent : second}
              fillOpacity={i === 0 ? 0.95 : 0.55}
            />
          ))}
          <rect x="19" y="28" width="10" height="2.2" rx="1.1" fill="#FFFFFF" fillOpacity="0.35" />
          <rect x="19" y="32" width="6.5" height="2.2" rx="1.1" fill="#FFFFFF" fillOpacity="0.2" />
          <circle cx="36" cy="34.5" r="5.6" fill="#07110E" stroke={second} strokeWidth="1.2" />
          <path d="M36 31.8v5.2m-2-2l2 2.2 2-2.2" fill="none" stroke={second} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="10" cy="15" r="1.5" fill={accent} fillOpacity="0.8" />
        </>
      );
    case 'gaming':
      return (
        <>
          <path d="M13 20.5c1.8-3.4 5-4.8 11-4.8s9.2 1.4 11 4.8l2.6 8.1c1 3.2-1 5.7-3.8 4.7l-5.2-2H19.4l-5.2 2c-2.8 1-4.8-1.5-3.8-4.7l2.6-8.1Z" fill="#12132A" stroke={accent} strokeOpacity="0.65" />
          <path d="M16.5 22.5h5M19 20v5" stroke={accent} strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="29" cy="21" r="1.8" fill={second} />
          <circle cx="32" cy="24.8" r="1.8" fill={accent} />
          <circle cx="26.2" cy="24.8" r="1.8" fill="#FFFFFF" fillOpacity="0.35" />
          <circle cx="24" cy="11" r="2.2" fill={second} fillOpacity="0.8" />
          <path d="M32 9.5l2.2 2.2m0-2.2L32 11.7" stroke={accent} strokeWidth="1.3" strokeLinecap="round" />
          <path d="M10 30l2.4 2.4L10 34.8l-2.4-2.4L10 30Z" fill={second} fillOpacity="0.75" />
        </>
      );
    case 'video':
      return (
        <>
          <rect x="7" y="12" width="34" height="23" rx="6" fill="#141526" stroke={accent} strokeOpacity="0.55" />
          <circle cx="24" cy="23.5" r="7" fill={accent} fillOpacity="0.16" stroke={accent} strokeOpacity="0.7" />
          <path d="M22.2 19.8l6 3.7-6 3.7v-7.4Z" fill="#FFFFFF" fillOpacity="0.92" />
          <rect x="11" y="38" width="26" height="2.4" rx="1.2" fill="#FFFFFF" fillOpacity="0.16" />
          <rect x="11" y="38" width="14" height="2.4" rx="1.2" fill={accent} />
          <circle cx="36.5" cy="29.8" r="2" fill={second} />
          <circle cx="10" cy="18.5" r="1.3" fill={second} fillOpacity="0.8" />
        </>
      );
    case 'shopping':
      return (
        <>
          <path d="M17.5 18v-2.8a6.5 6.5 0 0 1 13 0V18" fill="none" stroke={accent} strokeWidth="2" strokeLinecap="round" />
          <rect x="12" y="17" width="24" height="22" rx="6" fill="#171B1A" stroke={accent} strokeOpacity="0.6" />
          <path d="M12 26c7 3 17 3 24 0" fill="none" stroke={second} strokeOpacity="0.55" strokeWidth="1.2" />
          <circle cx="24" cy="29" r="4.2" fill={second} fillOpacity="0.22" />
          <path d="M22.3 29l1.2 1.2 2.5-2.6" fill="none" stroke={second} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M36 12l1 2.6 2.6 1-2.6 1L36 19.2l-1-2.6-2.6-1 2.6-1 1-2.6Z" fill={second} fillOpacity="0.85" />
        </>
      );
    case 'finance':
      return (
        <>
          <rect x="7.5" y="14" width="33" height="21" rx="5.5" fill="#111B1C" stroke={accent} strokeOpacity="0.6" />
          <rect x="11.5" y="18" width="7" height="5.2" rx="1.6" fill={second} fillOpacity="0.7" />
          <path d="M12.8 20.6h4.4m-2.2-2v5" stroke="#07110E" strokeWidth="0.9" strokeLinecap="round" />
          <path d="M23 19.5c2.4 1 2.4 4 0 5M26.2 18.5c3.6 2 3.6 5.6 0 7.6" fill="none" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1.2" strokeLinecap="round" />
          <path d="M12 31l6.5-5.5 4.5 3.2 5-4 6 3.8" fill="none" stroke={accent} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="34" cy="28.5" r="2" fill={accent} />
          <path d="M34.5 9l.9 2.4 2.4.9-2.4.9-.9 2.4-.9-2.4-2.4-.9 2.4-.9.9-2.4Z" fill={second} fillOpacity="0.8" />
        </>
      );
    case 'daily':
      return (
        <>
          <rect x="11" y="11" width="26" height="28" rx="6" fill="#1A1612" stroke={accent} strokeOpacity="0.6" />
          <path d="M17 8.5v5M31 8.5v5" stroke={accent} strokeWidth="2" strokeLinecap="round" />
          <path d="M12 18h24" stroke="#FFFFFF" strokeOpacity="0.12" strokeWidth="1" />
          <path d="M24 21c-4 2.8-5.2 6-3.8 8.9 1 2.1 2.8 3.2 5 3.2 3 0 5.2-2.1 5.2-5 0-2.5-1.5-4-2.8-5.1.2 1.8-.5 2.8-1.4 3.2.5-2.4-.2-4.2-2.2-5.2Z" fill={accent} fillOpacity="0.85" />
          <path d="M24 29.2c-1.2.9-1.6 2-1.1 3 .4.9 1.2 1.3 2.1 1.3 1.3 0 2.2-.9 2.2-2.1 0-1.2-.9-2-1.6-2.4.1.7-.2 1-.6 1.2.2-.9 0-1.5-1-2Z" fill="#FFF7D6" fillOpacity="0.8" />
          <circle cx="35" cy="12" r="4.2" fill={second} fillOpacity="0.2" />
          <path d="M33.2 12.2l1.3 1.3 2.5-2.6" fill="none" stroke={second} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
    case 'vault':
    case 'payout':
      return (
        <>
          <circle cx="24" cy="24" r="16" fill="#0D1917" stroke={accent} strokeOpacity="0.55" strokeWidth="1.2" />
          <circle cx="24" cy="24" r="12" fill="none" stroke={`${accent}80`} strokeWidth="2" strokeDasharray="2.5 3.5" />
          <circle cx="24" cy="24" r="7.5" fill="#11221E" stroke={second} strokeOpacity="0.8" />
          <circle cx="24" cy="24" r="3" fill={second} />
          <path d="M24 13v4M24 31v4M13 24h4M31 24h4M16.2 16.2l2.8 2.8M29 29l2.8 2.8M31.8 16.2L29 19M19 29l-2.8 2.8" stroke={accent} strokeOpacity="0.65" strokeWidth="1.3" strokeLinecap="round" />
          <circle cx="35.5" cy="35.5" r="4.6" fill={second} stroke="#07110E" strokeWidth="1.2" />
          <path d="M33.8 35.6l1.2 1.2 2.2-2.4" fill="none" stroke="#07110E" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
    case 'shield':
      return (
        <>
          <path d="M24 7.5l13 4.8v8.8c0 7.2-4.3 12.5-13 16.4-8.7-3.9-13-9.2-13-16.4v-8.8l13-4.8Z" fill="#0D1B1B" stroke={accent} strokeOpacity="0.65" strokeWidth="1.2" />
          <path d="M24 11.5l9 3.4v6.2c0 5-2.9 8.9-9 12-6.1-3.1-9-7-9-12v-6.2l9-3.4Z" fill={accent} fillOpacity="0.1" />
          <circle cx="24" cy="22.5" r="6.2" fill={accent} fillOpacity="0.18" />
          <path d="M20.8 22.6l2.2 2.2 4.2-4.5" fill="none" stroke={accent} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="38" cy="11" r="1.4" fill={second} fillOpacity="0.85" />
          <circle cx="10" cy="35" r="1.2" fill={second} fillOpacity="0.65" />
        </>
      );
    case 'alerts':
      return (
        <>
          <circle cx="24" cy="24" r="15.5" fill="none" stroke={accent} strokeOpacity="0.25" strokeDasharray="2 4" />
          <path d="M15.5 31h17c-2.4-2.1-3.2-5-3.2-8.2 0-4.1-1.9-6.8-5.3-6.8s-5.3 2.7-5.3 6.8c0 3.2-.8 6.1-3.2 8.2Z" fill="#1B1810" stroke={accent} strokeOpacity="0.75" strokeWidth="1.2" />
          <path d="M21.5 33.5a2.7 2.7 0 0 0 5 0" fill="none" stroke={accent} strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="24" cy="12.5" r="2" fill={second} />
          <circle cx="35" cy="17" r="3.4" fill={second} fillOpacity="0.25" />
          <circle cx="35" cy="17" r="1.3" fill={second} />
        </>
      );
    case 'tickets':
      return (
        <>
          <path d="M9 14a5 5 0 0 1 5-5h15a5 5 0 0 1 5 5v9a5 5 0 0 1-5 5H19l-6 4v-4.5A5 5 0 0 1 9 22.5V14Z" fill="#0E1A24" stroke={accent} strokeOpacity="0.6" />
          <rect x="14" y="15" width="14" height="2.2" rx="1.1" fill="#FFFFFF" fillOpacity="0.5" />
          <rect x="14" y="19.5" width="9" height="2.2" rx="1.1" fill="#FFFFFF" fillOpacity="0.25" />
          <path d="M25 23.5h10a4.5 4.5 0 0 1 4.5 4.5v4a4.5 4.5 0 0 1-4.1 4.5L34 39v-3h-9a4.5 4.5 0 0 1-4.5-4.5V28a4.5 4.5 0 0 1 4.5-4.5Z" fill="#151426" stroke={second} strokeOpacity="0.65" />
          <circle cx="27" cy="30.5" r="1.2" fill={second} />
          <circle cx="31.5" cy="30.5" r="1.2" fill={second} fillOpacity="0.7" />
          <circle cx="36" cy="30.5" r="1.2" fill={second} fillOpacity="0.4" />
        </>
      );
    case 'rewards':
      return (
        <>
          <circle cx="24" cy="24" r="14" fill="#1B1710" stroke={accent} strokeOpacity="0.65" strokeWidth="1.2" />
          <circle cx="24" cy="24" r="10.2" fill="none" stroke={second} strokeOpacity="0.5" strokeWidth="1.5" strokeDasharray="2 2.6" />
          <path d="M24 15.5l2.5 5.2 5.8.8-4.2 4 1 5.8-5.1-2.8-5.1 2.8 1-5.8-4.2-4 5.8-.8 2.5-5.2Z" fill={accent} fillOpacity="0.85" />
          <circle cx="37" cy="11" r="1.4" fill={accent} />
          <circle cx="11" cy="35" r="1.2" fill={second} />
        </>
      );
    default:
      return (
        <>
          <circle cx="24" cy="24" r="14.5" fill="none" stroke={accent} strokeOpacity="0.3" strokeWidth="1.3" strokeDasharray="2.5 4" />
          <path d="M24 11.5l11 6.3v12.4l-11 6.3-11-6.3V17.8l11-6.3Z" fill="#0E1A1F" stroke={accent} strokeOpacity="0.65" />
          <path d="M24 11.5v12.4l11-6.1M24 23.9l-11-6.1M24 23.9v12.6" fill="none" stroke={second} strokeOpacity="0.65" strokeWidth="1.1" />
          <circle cx="24" cy="23.9" r="2.6" fill={accent} />
          <circle cx="36" cy="12" r="1.5" fill={second} fillOpacity="0.8" />
          <circle cx="10.5" cy="36" r="1.1" fill={accent} fillOpacity="0.75" />
        </>
      );
  }
}

/**
 * Layered dark-glass vector illustrations for offer categories, preview rows
 * and empty states. No rasters, no external URLs.
 */
export function DomainIllustration({
  kind,
  accent,
  className = 'h-11 w-11',
  title,
}: {
  kind: string;
  accent?: string;
  className?: string;
  title?: string;
}) {
  const pal = PALETTES[kind] ?? PALETTES.empty;
  const primary = accent ?? pal.accent;
  const second = pal.second;
  const raw = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const uid = `di${raw}`;
  const bg = `${uid}bg`;
  const glow = `${uid}glow`;
  const frame = `${uid}frame`;

  return (
    <svg
      viewBox="0 0 48 48"
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <defs>
        <linearGradient id={bg} x1="4" y1="3" x2="44" y2="45" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#131B24" />
          <stop offset="55%" stopColor="#0B1119" />
          <stop offset="100%" stopColor="#080C12" />
        </linearGradient>
        <radialGradient id={glow} cx="24%" cy="12%" r="82%">
          <stop offset="0%" stopColor={primary} stopOpacity="0.34" />
          <stop offset="60%" stopColor={primary} stopOpacity="0.06" />
          <stop offset="100%" stopColor={primary} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={frame} x1="5" y1="4" x2="43" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.32" />
          <stop offset="45%" stopColor={primary} stopOpacity="0.28" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.06" />
        </linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="45" height="45" rx="13" fill={`url(#${bg})`} />
      <rect x="1.5" y="1.5" width="45" height="45" rx="13" fill={`url(#${glow})`} />
      <rect x="1.5" y="1.5" width="45" height="45" rx="13" fill="none" stroke={`url(#${frame})`} strokeWidth="1" />
      <path d="M9 5.5c3-2 7-2.8 11-2.8" fill="none" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="0.9" strokeLinecap="round" />
      <Art kind={kind} accent={primary} second={second} />
    </svg>
  );
}
