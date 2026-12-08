export type Tier = {
  level: number;
  title: string;
  xp: number;
  perk: string;
};

export const TIERS: Tier[] = [
  { level: 1, title: 'Rookie', xp: 0, perk: 'Standard offer wall' },
  { level: 2, title: 'Grinder', xp: 250, perk: '+1% weekly bonus multiplier' },
  { level: 3, title: 'Hustler', xp: 750, perk: 'Priority cashout queue' },
  { level: 4, title: 'Pro', xp: 1_800, perk: 'Early access to premium offers' },
  { level: 5, title: 'Elite', xp: 4_000, perk: 'Reduced cashout minimum' },
  { level: 6, title: 'Legend', xp: 9_000, perk: 'Dedicated payout support' },
  { level: 7, title: 'Whale', xp: 20_000, perk: 'Custom payout schedule' },
];

export function levelFromXp(xp: number) {
  let current = TIERS[0];
  let next: Tier | null = TIERS[1] ?? null;
  for (let i = 0; i < TIERS.length; i += 1) {
    if (xp >= TIERS[i].xp) {
      current = TIERS[i];
      next = TIERS[i + 1] ?? null;
    }
  }
  const span = next ? next.xp - current.xp : 0;
  const into = xp - current.xp;
  const progress = next ? Math.min(100, Math.round((into / span) * 100)) : 100;
  return {
    level: current.level,
    title: current.title,
    perk: current.perk,
    xp,
    nextXp: next?.xp ?? null,
    nextTitle: next?.title ?? null,
    progress,
    xpToNext: next ? Math.max(0, next.xp - xp) : 0,
  };
}

export const xpForCents = (cents: number) => Math.max(1, Math.round(cents / 10));
