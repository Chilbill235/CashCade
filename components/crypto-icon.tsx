import Image from 'next/image';

/**
 * Renders an official coin mark from /public/crypto. `unoptimized` keeps the
 * SVG served as-is (the Next image optimizer does not process SVG), so the
 * marks stay crisp at every density without a raster source.
 */
export function CryptoIcon({
  src,
  alt,
  size = 32,
  className = '',
}: {
  src: string;
  alt: string;
  size?: number;
  className?: string;
}) {
  return (
    <Image
      src={src}
      alt={alt}
      width={size}
      height={size}
      unoptimized
      className={`shrink-0 rounded-full drop-shadow-[0_2px_5px_rgba(0,0,0,0.45)] ${className}`}
    />
  );
}
