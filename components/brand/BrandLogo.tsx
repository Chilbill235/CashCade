import { BrandMark } from './BrandMark';

/**
 * Brand mark + dynamic site-name wordmark. Callers wrap this in a Link when
 * the lockup should navigate, which keeps this component server-safe.
 */
export function BrandLogo({
  siteName,
  className = '',
  markClassName = 'h-8 w-8',
  nameClassName = 'font-display text-[15px] font-semibold tracking-[-0.035em] text-white sm:text-base',
  animated = true,
}: {
  siteName: string;
  className?: string;
  markClassName?: string;
  nameClassName?: string;
  animated?: boolean;
}) {
  return (
    <span className={`inline-flex min-w-0 items-center gap-2.5 ${className}`}>
      <BrandMark className={markClassName} animated={animated} />
      <span className={`truncate ${nameClassName}`}>{siteName}</span>
    </span>
  );
}
