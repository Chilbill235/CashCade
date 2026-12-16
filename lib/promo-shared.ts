export type PromoRewardType = 'credit' | 'offer_boost' | 'loyalty' | 'comeback';

/** What the amount input means for each reward type. */
export type PromoRewardInput = 'money' | 'xp' | 'none';

export type PromoRewardMeta = {
  value: PromoRewardType;
  label: string;
  hint: string;
  input: PromoRewardInput;
  amountLabel: string;
  placeholder?: string;
  min: number;
  max: number;
};

/**
 * Each promo reward does something different:
 * - credit: cash added to the balance right away.
 * - offer_boost: extra cash paid on top of the next approved offer.
 * - loyalty: bonus XP added instantly to level up.
 * - comeback: waives the cashout minimum for 7 days.
 */
export const PROMO_REWARD_TYPES: PromoRewardMeta[] = [
  {
    value: 'credit',
    label: 'Bonus credit',
    hint: 'Cash added to the balance right when they claim.',
    input: 'money',
    amountLabel: 'Credit amount',
    placeholder: '5.00',
    min: 100,
    max: 1_000_000,
  },
  {
    value: 'offer_boost',
    label: 'Offer boost',
    hint: 'Extra cash paid on top of their next approved offer. Expires 14 days after they claim.',
    input: 'money',
    amountLabel: 'Boost amount',
    placeholder: '5.00',
    min: 100,
    max: 1_000_000,
  },
  {
    value: 'loyalty',
    label: 'Loyalty bonus',
    hint: 'Bonus XP added the moment they claim. No cash is added — it helps them reach the next level.',
    input: 'xp',
    amountLabel: 'Bonus XP',
    placeholder: '500',
    min: 100,
    max: 500_000,
  },
  {
    value: 'comeback',
    label: 'Comeback bonus',
    hint: 'Waives the cashout minimum for 7 days so they can withdraw any balance right away.',
    input: 'none',
    amountLabel: '',
    min: 0,
    max: 0,
  },
];

export function promoRewardMeta(type: PromoRewardType): PromoRewardMeta {
  return PROMO_REWARD_TYPES.find((item) => item.value === type) ?? PROMO_REWARD_TYPES[0];
}

export function promoRewardLabel(type: PromoRewardType): string {
  return promoRewardMeta(type).label;
}

export function promoRewardAmount(cents: number): string {
  return `$${(Math.max(0, Math.round(cents)) / 100).toFixed(2)}`;
}

/** Human-readable value for the reward card, email and claim page. */
export function promoRewardDisplay(type: PromoRewardType, amount: number): string {
  if (type === 'loyalty') return `${Math.max(0, Math.round(amount)).toLocaleString('en-US')} XP`;
  if (type === 'comeback') return 'No minimum';
  return promoRewardAmount(amount);
}

/** Button text shown in the email and preview. */
export function promoRewardCta(type: PromoRewardType, amount: number): string {
  if (type === 'loyalty') return `Claim ${promoRewardDisplay(type, amount)}`;
  if (type === 'comeback') return 'Activate cashout pass';
  return `Claim ${promoRewardAmount(amount)}`;
}

/** Short explanation shown under the reward. */
export function promoRewardDetail(type: PromoRewardType): string {
  switch (type) {
    case 'offer_boost':
      return 'Added on top of your next approved offer. Expires 14 days after claiming.';
    case 'loyalty':
      return 'XP lands in your account the moment you claim and counts toward your next level.';
    case 'comeback':
      return 'The cashout minimum is waived for 7 days, so any available balance can be withdrawn.';
    default:
      return 'One claim per account. The credit lands in your balance immediately.';
  }
}

export function promoEmailSubject(input: {
  type: PromoRewardType;
  amountCents?: number;
  fallback?: string;
}): string {
  const amount = input.amountCents && input.amountCents > 0 ? input.amountCents : null;
  if (input.type === 'comeback') return 'Your no-minimum cashout pass is ready';
  if (amount) {
    switch (input.type) {
      case 'offer_boost':
        return `Your ${promoRewardAmount(amount)} offer boost is ready`;
      case 'loyalty':
        return `Your ${Math.round(amount).toLocaleString('en-US')} XP loyalty bonus is waiting`;
      default:
        return `Your ${promoRewardAmount(amount)} bonus credit is ready`;
    }
  }
  const line = input.fallback
    ?.split(/\r?\n/)
    .map((part) => part.trim())
    .find(Boolean);
  if (line) return `Cashcade: ${line}`.slice(0, 100);
  return 'A fresh Cashcade update for you';
}
