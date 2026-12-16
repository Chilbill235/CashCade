import type { CSSProperties } from 'react';

/**
 * Self-contained vector coin mark. Layered gradients, an inner rim and a
 * specular highlight give each token a dimensional coin look without external
 * images, broken URLs or layout shift.
 */
export function TokenBadge({
  symbol,
  accentHex,
  size = 22,
  className = '',
  glowing = false,
}: {
  symbol: string;
  accentHex: string;
  size?: number;
  className?: string;
  glowing?: boolean;
}) {
  const ticker = symbol.toUpperCase();
  const style: CSSProperties = {
    width: size,
    height: size,
    background: `radial-gradient(circle at 32% 22%, rgba(255,255,255,0.55) 0%, rgba(255,255,255,0.14) 28%, transparent 48%), linear-gradient(145deg, ${accentHex} 0%, ${accentHex}d9 54%, ${accentHex}99 100%)`,
    boxShadow: glowing
      ? `0 0 0 1px rgba(255,255,255,0.24) inset, 0 1px 2px rgba(0,0,0,0.35), 0 0 16px -2px ${accentHex}cc`
      : `0 0 0 1px rgba(255,255,255,0.2) inset, 0 1px 2px rgba(0,0,0,0.3)`,
  };

  return (
    <span
      className={`relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full ${className}`}
      style={style}
      aria-hidden="true"
    >
      <span
        className="pointer-events-none absolute inset-[7%] rounded-full border border-white/25"
        style={{ boxShadow: 'inset 0 -2px 4px rgba(0,0,0,0.22)' }}
      />
      <span
        className="pointer-events-none absolute inset-x-[18%] top-[8%] h-[22%] rounded-full bg-white/35 blur-[0.5px]"
      />
      <svg viewBox="0 0 24 24" className="relative h-[64%] w-[64%] drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]" focusable="false" aria-hidden="true">
        {ticker === 'BTC' ? (
          <g fill="#fff">
            <path d="M9.9 5.4h2.2v1.5h1.2V5.4h2v1.7c2.6.5 4.1 2 4.1 4.4 0 1.7-.8 3-2.2 3.6 1.8.7 2.7 2.1 2.7 4.1 0 3-2.1 4.8-5.4 5.1V21h-2v-1.8h-1.2V21h-2.3v-2.7H7.2v-2h1.6V8.2H7.1V6.3h2.8V5.4zm3.4 3.4v4.1h1.4c1.5 0 2.4-.7 2.4-2.1 0-1.4-.9-2-2.4-2h-1.4zm0 6.1v4.5h1.8c1.6 0 2.6-.8 2.6-2.3 0-1.5-1-2.2-2.6-2.2h-1.8z" />
          </g>
        ) : ticker === 'ETH' ? (
          <g fill="#fff">
            <path d="M12 3.2 6.2 12 12 15.4 17.8 12 12 3.2Zm0 13.7-5.8-3.4L12 20.8l5.8-7.3-5.8 3.4Z" />
            <path d="M12 4.6 7.8 11.8 12 14.3V4.6Z" fillOpacity=".55" />
          </g>
        ) : ticker === 'SOL' ? (
          <g fill="#fff">
            <path d="M7.7 5.8h9.9c.5 0 .7.5.4.8l-1.5 1.6c-.3.3-.6.4-1 .4H5.6c-.5 0-.7-.5-.4-.8l1.5-1.6c.3-.3.6-.4 1-.4Z" />
            <path d="M5.6 10.7h9.9c.5 0 .7.5.4.8l-1.5 1.5c-.3.3-.6.4-1 .4H5.6c-.5 0-.7-.5-.4-.8l1.5-1.5c.3-.3.6-.4 1-.4Z" transform="translate(1.2)" />
            <path d="M5.6 15.5h9.9c.5 0 .7.5.4.8l-1.5 1.6c-.3.3-.6.4-1 .4H5.6c-.5 0-.7-.5-.4-.8l1.5-1.6c.3-.3.6-.4 1-.4Z" />
          </g>
        ) : ticker === 'TRX' ? (
          <g fill="#fff">
            <path d="M5.2 5.6 19 8.1 12.6 19 5.2 5.6Zm2.9 2.7 3.4 7.6 3.7-6.9-7.1-1.7Zm7.7-.4-3.2 5.9 4.5-5.1-1.3-.8Z" />
          </g>
        ) : ticker === 'BNB' ? (
          <g fill="#fff">
            <path d="m12 4.4 2.4 2.4L12 9.2 9.6 6.8 12 4.4Zm-4.9 4.7 2 2-2 2-2-2 2-2Zm9.8 0 2 2-2 2-2-2 2-2ZM12 11.6l2.5 2.5L12 16.6 9.5 14.1 12 11.6Zm0 5.2 2.4 2.4L12 21.6l-2.4-2.4L12 16.8Z" />
          </g>
        ) : ticker === 'USDT' ? (
          <g fill="#fff">
            <path d="M6.3 5.8h11.4v2.7h-4.2v1.2c2.8.2 4.7.9 4.7 1.8 0 .9-1.9 1.6-4.7 1.8v4.9h-2.9v-4.9c-2.8-.2-4.7-.9-4.7-1.8 0-.9 1.9-1.6 4.7-1.8V8.5H6.3V5.8Zm5.7 4.8c-2.2 0-3.7.4-3.7.8s1.5.8 3.7.8 3.7-.4 3.7-.8-1.5-.8-3.7-.8Z" />
          </g>
        ) : ticker === 'USDC' ? (
          <g fill="#fff">
            <path d="M12 4.4a7.6 7.6 0 1 0 0 15.2 7.6 7.6 0 0 0 0-15.2Zm0 1.8a5.8 5.8 0 1 1 0 11.6 5.8 5.8 0 0 1 0-11.6Zm-.9 2v1c-1.2.2-2 .9-2 1.9 0 1.2 1 1.7 2.5 2 .9.2 1.2.4 1.2.7 0 .4-.4.6-1 .6-.8 0-1.3-.3-1.4-.9H9c.1 1.1.9 1.8 2.1 2v1h1.8v-1c1.3-.2 2.1-.9 2.1-2 0-1.2-1-1.7-2.5-2-.9-.2-1.2-.4-1.2-.7 0-.3.3-.5.9-.5.7 0 1 .3 1.1.8h1.5c-.1-1-.8-1.6-1.9-1.8v-1.1h-1.8Z" />
          </g>
        ) : ticker === 'LTC' ? (
          <g fill="#fff">
            <path d="M13.2 5.7h2.9l-1.3 5.3 1.3-.5-.6 2.4-1.4.6-.7 2.9h5.2l-.6 2.5H7l.7-2.9 2.3-.9L12.1 7.4h1.1Z" />
          </g>
        ) : (
          <g fill="#fff">
            <path d="M6.2 7.4h5.9c3.4 0 5.6 1.8 5.6 4.9s-2.2 5.1-5.6 5.1H6.2V7.4Zm3 2.2v5.6h2.6c1.8 0 2.9-1 2.9-2.8 0-1.8-1.1-2.8-2.9-2.8H9.2Zm3.9 4.9h1.4v2.1h-1.4v-2.1Zm-4.7 4.7h2.1v1.9H8.4v-1.9Zm5.6 0h2.1v1.9H14v-1.9Zm-2.8 0h2.1v1.9h-2.1v-1.9Z" />
          </g>
        )}
      </svg>
    </span>
  );
}
