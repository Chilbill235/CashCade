import { DomainIllustration } from '@/components/brand/DomainIllustrations';

/** Layered vector illustration for each offer category, tinted by the offer accent. */
export function OfferIcon({
  category,
  accent,
  size = 'md',
  className = '',
}: {
  category: string;
  accent?: string;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const box = size === 'sm' ? 'h-10 w-10' : 'h-11 w-11';
  return (
    <span className={`inline-grid shrink-0 place-items-center ${box} ${className}`} aria-hidden="true">
      <DomainIllustration
        kind={category}
        accent={accent}
        className="h-full w-full drop-shadow-[0_8px_18px_rgba(0,0,0,0.45)]"
      />
    </span>
  );
}
