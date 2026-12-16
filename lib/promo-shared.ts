export type PromoRewardType = 'credit' | 'offer_boost' | 'loyalty' | 'comeback';

export const PROMO_REWARD_TYPES: Array<{ value: PromoRewardType; label: string; hint: string }> = [
  { value: 'credit', label: 'Bonus credit', hint: 'A simple cash bonus added to the balance.' },
  { value: 'offer_boost', label: 'Offer boost', hint: 'A bonus credit framed as an offer boost.' },
  { value: 'loyalty', label: 'Loyalty bonus', hint: 'A thank-you credit for returning members.' },
  { value: 'comeback', label: 'Comeback bonus', hint: 'A welcome-back credit for quiet accounts.' },
];

export function promoRewardLabel(type: PromoRewardType): string {
  return PROMO_REWARD_TYPES.find((item) => item.value === type)?.label ?? 'Bonus credit';
}

export function promoRewardAmount(cents: number): string {
  return `$${(Math.max(0, Math.round(cents)) / 100).toFixed(2)}`;
}

export function promoEmailSubject(input: {
  type: PromoRewardType;
  amountCents?: number;
  fallback?: string;
}): string {
  const amount = input.amountCents && input.amountCents > 0 ? promoRewardAmount(input.amountCents) : null;
  if (amount) {
    switch (input.type) {
      case 'offer_boost':
        return `Your ${amount} offer boost is ready`;
      case 'loyalty':
        return `A ${amount} loyalty bonus is waiting`;
      case 'comeback':
        return `We saved a ${amount} bonus for you`;
      default:
        return `Your ${amount} bonus credit is ready`;
    }
  }
  return input.fallback?.trim() || 'A fresh Cashcade update for you';
}
