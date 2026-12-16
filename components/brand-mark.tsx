import type { CSSProperties } from 'react';

/**
 * The shared brand mark. A faceted obsidian tile with an orbital ring, a bold
 * emerald "C" and a rising gold payout coin. Inline SVG keeps it crisp at
 * every size and lets the ring/coin animate with pure CSS.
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
  return (
    <span
      className={`relative inline-grid shrink-0 place-items-center overflow-hidden rounded-[28%] shadow-[0_0_34px_-10px_rgba(78,242,192,0.75),0_1px_0_0_rgba(255,255,255,0.12)_inset] ${className}`}
      style={style}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <svg viewBox="0 0 1024 1024" className="h-full w-full" focusable="false" aria-hidden="true">
        <defs>
          <linearGradient id="cc-brand-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#0b1a15" />
            <stop offset="48%" stopColor="#070b12" />
            <stop offset="100%" stopColor="#04050a" />
          </linearGradient>
          <radialGradient id="cc-brand-glow" cx="50%" cy="18%" r="72%">
            <stop offset="0%" stopColor="#34f5c0" stopOpacity="0.5" />
            <stop offset="52%" stopColor="#22d3a0" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#22d3a0" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="cc-brand-plum" cx="88%" cy="94%" r="62%">
            <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="cc-brand-mark" x1="0.08" y1="0.1" x2="0.92" y2="0.9">
            <stop offset="0%" stopColor="#f0fff9" />
            <stop offset="34%" stopColor="#6ff9cd" />
            <stop offset="100%" stopColor="#0ea97b" />
          </linearGradient>
          <linearGradient id="cc-brand-frame" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#7cfbd5" stopOpacity="0.58" />
            <stop offset="50%" stopColor="#2dd4bf" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0.35" />
          </linearGradient>
          <linearGradient id="cc-brand-coin" x1="0.1" y1="0" x2="0.9" y2="1">
            <stop offset="0%" stopColor="#fff4c7" />
            <stop offset="45%" stopColor="#ffd166" />
            <stop offset="100%" stopColor="#d98b0b" />
          </linearGradient>
        </defs>

        <rect width="1024" height="1024" fill="url(#cc-brand-bg)" />
        <rect width="1024" height="1024" fill="url(#cc-brand-glow)" />
        <rect width="1024" height="1024" fill="url(#cc-brand-plum)" />
        <rect x="18" y="18" width="988" height="988" rx="250" fill="none" stroke="url(#cc-brand-frame)" strokeWidth="8" />

        <g className={animated ? 'cc-brand-ring' : undefined}>
          <circle cx="512" cy="512" r="386" fill="none" stroke="#4ef2c0" strokeOpacity="0.22" strokeWidth="8" strokeDasharray="30 26" />
          <circle cx="512" cy="126" r="17" fill="#7cfbd5" />
        </g>

        <path d="M512 162 824 342v340L512 862 200 682V342L512 162Z" fill="#04120e" fillOpacity="0.54" />
        <path d="M512 162 824 342v340L512 862 200 682V342L512 162Z" fill="none" stroke="#4ef2c0" strokeOpacity="0.17" strokeWidth="8" />

        <path
          className={animated ? 'cc-brand-c' : undefined}
          d="M688 370c-46-52-110-80-184-80-140 0-252 96-252 234s112 234 252 234c74 0 138-28 184-80"
          fill="none"
          stroke="url(#cc-brand-mark)"
          strokeWidth="92"
          strokeLinecap="round"
        />
        <path
          d="M640 420c-30-32-70-50-116-50"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.42"
          strokeWidth="18"
          strokeLinecap="round"
        />

        <g className={animated ? 'cc-brand-coin' : undefined}>
          <circle cx="768" cy="720" r="102" fill="url(#cc-brand-coin)" />
          <circle cx="768" cy="720" r="102" fill="none" stroke="#fff8dd" strokeOpacity="0.5" strokeWidth="7" />
          <circle cx="768" cy="720" r="78" fill="none" stroke="#7a4a00" strokeOpacity="0.22" strokeWidth="7" />
          <path d="M768 772v-108M730 704l38-40 38 40" fill="none" stroke="#472b00" strokeWidth="26" strokeLinecap="round" strokeLinejoin="round" />
        </g>

        <path d="M792 292l15 38 38 15-38 15-15 38-15-38-38-15 38-15 15-38Z" fill="#b9fff0" fillOpacity="0.9" />
        <circle cx="274" cy="286" r="14" fill="#ffd166" fillOpacity="0.9" />
        <circle cx="266" cy="748" r="9" fill="#4ef2c0" fillOpacity="0.8" />
      </svg>
    </span>
  );
}
