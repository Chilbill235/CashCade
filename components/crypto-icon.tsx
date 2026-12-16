import { CryptoTokenIcon } from '@/components/brand/CryptoTokenIcon';

function symbolFromPath(src: string): string {
  const file = src.split('/').pop() ?? '';
  return file.replace(/\.svg$/i, '').toUpperCase() || 'COIN';
}

/**
 * Backwards-compatible coin icon. Callers that already know the token or
 * network can pass `ticker` / `network` for the sharper medallion + badge.
 */
export function CryptoIcon({
  src,
  alt,
  size = 32,
  className = '',
  ticker,
  network,
}: {
  src: string;
  alt: string;
  size?: number;
  className?: string;
  ticker?: string;
  network?: string | null;
}) {
  return (
    <CryptoTokenIcon
      symbol={ticker ?? symbolFromPath(src)}
      network={network}
      size={size}
      className={className}
      title={alt || undefined}
    />
  );
}
