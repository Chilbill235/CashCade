import type { CSSProperties } from 'react';

/**
 * The shared Cashcade mark. It is an inline SVG so it stays crisp at every
 * size, inherits the page palette, and can animate its ring and coin without
 * shipping an animated image.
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
      className={`relative inline-grid shrink-0 place-items-center overflow-hidden rounded-[26%] shadow-[0_0_34px_-10px_rgba(78,242,192,0.65)] ${className}`}
      style={style}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <svg viewBox="0 0 1024 1024" className="h-full w-full" focusable="false" aria-hidden="true">
        <defs>
          <linearGradient id="cc-brand-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#0c1512" />
            <stop offset="58%" stopColor="#070a11" />
            <stop offset="100%" stopColor="#04050a" />
          </linearGradient>
          <radialGradient id="cc-brand-glow" cx="50%" cy="24%" r="64%">
            <stop offset="0%" stopColor="#22d3a0" stopOpacity="0.46" />
            <stop offset="55%" stopColor="#22d3a0" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#22d3a0" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="cc-brand-plum" cx="84%" cy="90%" r="58%">
            <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="cc-brand-mark" x1="0.12" y1="0.08" x2="0.9" y2="0.92">
            <stop offset="0%" stopColor="#d5fff2" />
            <stop offset="38%" stopColor="#4ef2c0" />
            <stop offset="100%" stopColor="#0ea97b" />
          </linearGradient>
          <linearGradient id="cc-brand-coin" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fff0b7" />
            <stop offset="100%" stopColor="#e9a114" />
          </linearGradient>
        </defs>

        <rect width="1024" height="1024" fill="url(#cc-brand-bg)" />
        <rect width="1024" height="1024" fill="url(#cc-brand-glow)" />
        <rect width="1024" height="1024" fill="url(#cc-brand-plum)" />

        <circle
          className={animated ? 'cc-brand-ring' : undefined}
          cx="512"
          cy="512"
          r="382"
          fill="none"
          stroke="#4ef2c0"
          strokeOpacity="0.20"
          strokeWidth="8"
          strokeDasharray="26 22"
        />
        <circle cx="512" cy="512" r="310" fill="#04120e" fillOpacity="0.52" />
        <circle cx="512" cy="512" r="310" fill="none" stroke="#4ef2c0" strokeOpacity="0.12" strokeWidth="6" />

        <path
          className={animated ? 'cc-brand-c' : undefined}
          d="M672 352c-44-48-104-72-172-72-124 0-220 88-220 232s96 232 220 232c68 0 128-24 172-72"
          fill="none"
          stroke="url(#cc-brand-mark)"
          strokeWidth="88"
          strokeLinecap="round"
        />

        <g className={animated ? 'cc-brand-coin' : undefined}>
          <circle cx="760" cy="712" r="62" fill="url(#cc-brand-coin)" />
          <circle cx="760" cy="712" r="62" fill="none" stroke="#fff" strokeOpacity="0.32" strokeWidth="5" />
          <circle cx="760" cy="712" r="34" fill="#fff" fillOpacity="0.32" />
          <text
            x="760"
            y="738"
            textAnchor="middle"
            fontFamily="Arial, Helvetica, sans-serif"
            fontSize="70"
            fontWeight="800"
            fill="#4d3000"
          >
            $
          </text>
        </g>
      </svg>
    </span>
  );
}
