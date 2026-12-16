import { BadgeCheck, Flame, Gamepad2, Gift, Play, Smartphone, TrendingUp } from '@/components/icons';

const ICONS = {
  survey: BadgeCheck,
  apps: Smartphone,
  gaming: Gamepad2,
  video: Play,
  shopping: Gift,
  finance: TrendingUp,
  daily: Flame,
} as const;

/** Crisp two-tone vector mark for each offer category, tinted by the offer accent. */
export function OfferIcon({
  category,
  accent,
  size = 'md',
  className = '',
}: {
  category: string;
  accent: string;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const Block = ICONS[category as keyof typeof ICONS] ?? BadgeCheck;
  const box = size === 'sm' ? 'h-10 w-10 rounded-xl' : 'h-11 w-11 rounded-xl';
  const glyph = size === 'sm' ? 'h-[19px] w-[19px]' : 'h-5 w-5';
  return (
    <span
      className={`icon-tile relative grid shrink-0 place-items-center overflow-hidden border ${box} ${className}`}
      style={{
        color: accent,
        backgroundColor: `${accent}14`,
        borderColor: `${accent}38`,
        boxShadow: `inset 0 1px 0 0 rgba(255,255,255,0.10), 0 10px 24px -14px ${accent}90`,
      }}
      aria-hidden="true"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: `radial-gradient(120% 90% at 25% 0%, ${accent}55, transparent 62%)` }}
      />
      <Block className={`relative z-10 ${glyph}`} />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-1.5 top-0 h-px rounded-full bg-white/30"
      />
    </span>
  );
}
