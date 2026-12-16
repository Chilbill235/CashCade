import { CryptoTokenIcon } from '@/components/brand/CryptoTokenIcon';

/** Backwards-compatible wrapper around the new CryptoTokenIcon medallion. */
export function TokenBadge({
  symbol,
  accentHex,
  size = 22,
  className = '',
  glowing = false,
  network,
}: {
  symbol: string;
  accentHex?: string;
  size?: number;
  className?: string;
  glowing?: boolean;
  network?: string | null;
}) {
  return (
    <CryptoTokenIcon
      symbol={symbol}
      accentHex={accentHex}
      size={size}
      className={className}
      glowing={glowing}
      network={network}
    />
  );
}
