'use client';

import { useId } from 'react';

type TokenStyle = {
  from: string;
  to: string;
  edge: string;
  glow: string;
};

const TOKEN_STYLES: Record<string, TokenStyle> = {
  USDT: { from: '#3FD6A7', to: '#0F7A5A', edge: '#A7F3D0', glow: '#26A17B' },
  USDC: { from: '#5B9DF0', to: '#1748A8', edge: '#BFDBFE', glow: '#2775CA' },
  BTC: { from: '#FBBF24', to: '#B45309', edge: '#FDE68A', glow: '#F7931A' },
  ETH: { from: '#8FA8FF', to: '#3B4FB8', edge: '#C7D2FE', glow: '#627EEA' },
  LTC: { from: '#7CA7DF', to: '#274A82', edge: '#BFDBFE', glow: '#345D9D' },
  SOL: { from: '#B778FF', to: '#0FA98C', edge: '#DDD6FE', glow: '#9945FF' },
  DOGE: { from: '#F1D36A', to: '#8A6D0F', edge: '#FEF3C7', glow: '#C2A633' },
  TRX: { from: '#FF5A6E', to: '#A8001D', edge: '#FECDD3', glow: '#EB0029' },
  BNB: { from: '#FFD75E', to: '#B47A05', edge: '#FEF08A', glow: '#F3BA2F' },
};

const GLYPHS: Record<string, React.ReactNode> = {
  BTC: (
    <path d="M9.9 5.4h2.2v1.5h1.2V5.4h2v1.7c2.6.5 4.1 2 4.1 4.4 0 1.7-.8 3-2.2 3.6 1.8.7 2.7 2.1 2.7 4.1 0 3-2.1 4.8-5.4 5.1V21h-2v-1.8h-1.2V21h-2.3v-2.7H7.2v-2h1.6V8.2H7.1V6.3h2.8V5.4zm3.4 3.4v4.1h1.4c1.5 0 2.4-.7 2.4-2.1 0-1.4-.9-2-2.4-2h-1.4zm0 6.1v4.5h1.8c1.6 0 2.6-.8 2.6-2.3 0-1.5-1-2.2-2.6-2.2h-1.8z" />
  ),
  ETH: (
    <>
      <path d="M12 3.2 6.2 12 12 15.4 17.8 12 12 3.2Zm0 13.7-5.8-3.4L12 20.8l5.8-7.3-5.8 3.4Z" />
      <path d="M12 4.6 7.8 11.8 12 14.3V4.6Z" fillOpacity=".5" />
    </>
  ),
  SOL: (
    <>
      <path d="M7.7 5.8h9.9c.5 0 .7.5.4.8l-1.5 1.6c-.3.3-.6.4-1 .4H5.6c-.5 0-.7-.5-.4-.8l1.5-1.6c.3-.3.6-.4 1-.4Z" />
      <path d="M5.6 10.7h9.9c.5 0 .7.5.4.8l-1.5 1.5c-.3.3-.6.4-1 .4H5.6c-.5 0-.7-.5-.4-.8l1.5-1.5c.3-.3.6-.4 1-.4Z" transform="translate(1.2)" />
      <path d="M5.6 15.5h9.9c.5 0 .7.5.4.8l-1.5 1.6c-.3.3-.6.4-1 .4H5.6c-.5 0-.7-.5-.4-.8l1.5-1.6c.3-.3.6-.4 1-.4Z" />
    </>
  ),
  TRX: <path d="M5.2 5.6 19 8.1 12.6 19 5.2 5.6Zm2.9 2.7 3.4 7.6 3.7-6.9-7.1-1.7Zm7.7-.4-3.2 5.9 4.5-5.1-1.3-.8Z" />,
  BNB: <path d="m12 4.4 2.4 2.4L12 9.2 9.6 6.8 12 4.4Zm-4.9 4.7 2 2-2 2-2-2 2-2Zm9.8 0 2 2-2 2-2-2 2-2ZM12 11.6l2.5 2.5L12 16.6 9.5 14.1 12 11.6Zm0 5.2 2.4 2.4L12 21.6l-2.4-2.4L12 16.8Z" />,
  USDT: <path d="M6.3 5.8h11.4v2.7h-4.2v1.2c2.8.2 4.7.9 4.7 1.8 0 .9-1.9 1.6-4.7 1.8v4.9h-2.9v-4.9c-2.8-.2-4.7-.9-4.7-1.8 0-.9 1.9-1.6 4.7-1.8V8.5H6.3V5.8Zm5.7 4.8c-2.2 0-3.7.4-3.7.8s1.5.8 3.7.8 3.7-.4 3.7-.8-1.5-.8-3.7-.8Z" />,
  USDC: <path d="M12 4.4a7.6 7.6 0 1 0 0 15.2 7.6 7.6 0 0 0 0-15.2Zm0 1.8a5.8 5.8 0 1 1 0 11.6 5.8 5.8 0 0 1 0-11.6Zm-.9 2v1c-1.2.2-2 .9-2 1.9 0 1.2 1 1.7 2.5 2 .9.2 1.2.4 1.2.7 0 .4-.4.6-1 .6-.8 0-1.3-.3-1.4-.9H9c.1 1.1.9 1.8 2.1 2v1h1.8v-1c1.3-.2 2.1-.9 2.1-2 0-1.2-1-1.7-2.5-2-.9-.2-1.2-.4-1.2-.7 0-.3.3-.5.9-.5.7 0 1 .3 1.1.8h1.5c-.1-1-.8-1.6-1.9-1.8v-1.1h-1.8Z" />,
  LTC: <path d="M13.2 5.7h2.9l-1.3 5.3 1.3-.5-.6 2.4-1.4.6-.7 2.9h5.2l-.6 2.5H7l.7-2.9 2.3-.9L12.1 7.4h1.1Z" />,
  DOGE: <path d="M6.2 7.4h5.9c3.4 0 5.6 1.8 5.6 4.9s-2.2 5.1-5.6 5.1H6.2V7.4Zm3 2.2v5.6h2.6c1.8 0 2.9-1 2.9-2.8 0-1.8-1.1-2.8-2.9-2.8H9.2Zm3.9 4.9h1.4v2.1h-1.4v-2.1Zm-4.7 4.7h2.1v1.9H8.4v-1.9Zm5.6 0h2.1v1.9H14v-1.9Zm-2.8 0h2.1v1.9h-2.1v-1.9Z" />,
};

export function networkBadgeLabel(network?: string | null): string | null {
  if (!network) return null;
  const value = network.trim().toUpperCase();
  if (value.startsWith('TRC')) return 'TRC';
  if (value.startsWith('ERC')) return 'ERC';
  if (value.includes('SOL')) return 'SOL';
  if (value.includes('BSC')) return 'BSC';
  if (value.startsWith('BTC') || value.includes('BITCOIN')) return 'BTC';
  if (value.startsWith('ETH')) return 'ETH';
  if (value.startsWith('LTC') || value.includes('LITECOIN')) return 'LTC';
  if (value.startsWith('DOGE')) return 'DOGE';
  if (value.startsWith('TRX') || value.includes('TRON')) return 'TRX';
  return value.slice(0, 4);
}

/**
 * Multi-layer vector coin medallion with official token colours, a metallic
 * outer rim, ambient chain glow and an optional network sub-badge so
 * USDT·TRC20 and USDT·ERC20 never look alike.
 */
export function CryptoTokenIcon({
  symbol,
  accentHex,
  network,
  size = 28,
  className = '',
  glowing = false,
  badge,
  title,
}: {
  symbol: string;
  accentHex?: string;
  network?: string | null;
  size?: number;
  className?: string;
  glowing?: boolean;
  badge?: boolean;
  title?: string;
}) {
  const raw = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const uid = `ct${raw}`;
  const ticker = symbol.trim().toUpperCase();
  const base = TOKEN_STYLES[ticker] ?? { from: '#6EE7B7', to: '#0F766E', edge: '#D1FAE5', glow: accentHex ?? '#10B981' };
  const from = base.from;
  const to = base.to;
  const glowColor = accentHex ?? base.glow;
  const badgeLabel = networkBadgeLabel(network);
  const showBadge = Boolean(
    badge !== false &&
      badgeLabel &&
      size >= 16 &&
      (ticker === 'USDT' || ticker === 'USDC' || badge === true),
  );
  const badgeFont = Math.max(6, Math.round(size * 0.27));

  return (
    <span
      className={`relative inline-grid shrink-0 place-items-center align-middle ${className}`}
      style={{ width: size, height: size }}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {glowing && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full blur-[5px]"
          style={{ background: `radial-gradient(circle, ${glowColor}88 0%, transparent 70%)` }}
        />
      )}
      <svg viewBox="0 0 40 40" className="relative h-full w-full" focusable="false" aria-hidden="true">
        <defs>
          <radialGradient id={`${uid}rim`} cx="34%" cy="24%" r="80%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.55" />
            <stop offset="32%" stopColor={base.edge} stopOpacity="0.65" />
            <stop offset="100%" stopColor="#06101A" />
          </radialGradient>
          <linearGradient id={`${uid}face`} x1="8" y1="5" x2="33" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={from} />
            <stop offset="54%" stopColor={glowColor} />
            <stop offset="100%" stopColor={to} />
          </linearGradient>
          <radialGradient id={`${uid}shine`} cx="30%" cy="20%" r="62%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.55" />
            <stop offset="42%" stopColor="#FFFFFF" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${uid}bevel`} x1="8" y1="6" x2="32" y2="35" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.35" />
          </linearGradient>
        </defs>

        <circle cx="20" cy="20.8" r="19" fill="#02060B" fillOpacity="0.55" />
        <circle cx="20" cy="20" r="18.6" fill={`url(#${uid}rim)`} />
        <circle cx="20" cy="20" r="16.6" fill={`url(#${uid}face)`} />
        <circle cx="20" cy="20" r="16.6" fill={`url(#${uid}shine)`} />
        <circle cx="20" cy="20" r="16.6" fill="none" stroke={`url(#${uid}bevel)`} strokeWidth="1" />
        <circle cx="20" cy="20" r="14.6" fill="none" stroke="#FFFFFF" strokeOpacity="0.26" strokeWidth="0.7" strokeDasharray="1.2 2.2" />
        <path d="M7.4 13.4C10.2 8.7 15 6.4 20 6.4" fill="none" stroke="#FFFFFF" strokeOpacity="0.5" strokeWidth="1.2" strokeLinecap="round" />

        <g transform="translate(10.2 10.2) scale(0.82)" fill="#FFFFFF" aria-hidden="true">
          {GLYPHS[ticker] ?? <circle cx="12" cy="12" r="6.2" fill="none" stroke="#FFFFFF" strokeWidth="2.2" />}
        </g>
      </svg>
      {showBadge && badgeLabel && (
        <span
          className="absolute -bottom-1 -right-1 rounded-[4px] border border-white/25 bg-[#070B11] px-[3px] font-bold uppercase tracking-wide text-emerald-200 shadow-[0_2px_6px_rgba(0,0,0,0.6)]"
          style={{ fontSize: badgeFont, lineHeight: 1.25, paddingTop: 1, paddingBottom: 1 }}
          aria-hidden="true"
        >
          {badgeLabel}
        </span>
      )}
    </span>
  );
}
