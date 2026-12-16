export type PasswordStrengthLabel = 'Too short' | 'Weak' | 'Fair' | 'Good' | 'Strong';

export type PasswordStrength = {
  /** 0 = empty, 1 = weak, 2 = fair, 3 = good, 4 = strong */
  score: 0 | 1 | 2 | 3 | 4;
  label: PasswordStrengthLabel;
  percent: number;
  checks: {
    length: boolean;
    long: boolean;
    mixedCase: boolean;
    number: boolean;
    symbol: boolean;
  };
};

/**
 * Lightweight password meter that mirrors the server rule (8+ characters) and
 * nudges users toward stronger passwords without blocking a valid one.
 */
export function scorePassword(value: string): PasswordStrength {
  const length = value.length;
  const checks = {
    length: length >= 8,
    long: length >= 12,
    mixedCase: /[a-z]/.test(value) && /[A-Z]/.test(value),
    number: /\d/.test(value),
    symbol: /[^A-Za-z0-9]/.test(value),
  };

  if (length === 0) {
    return { score: 0, label: 'Too short', percent: 0, checks };
  }
  if (!checks.length) {
    return { score: 0, label: 'Too short', percent: Math.min(20, Math.round((length / 8) * 20)), checks };
  }

  let points = 1;
  if (checks.long) points += 1;
  if (checks.mixedCase) points += 1;
  if (checks.number) points += 1;
  if (checks.symbol) points += 1;

  const score = Math.max(1, Math.min(4, points)) as 1 | 2 | 3 | 4;
  const label: PasswordStrengthLabel =
    score === 1 ? 'Weak' : score === 2 ? 'Fair' : score === 3 ? 'Good' : 'Strong';
  const percent = score === 1 ? 30 : score === 2 ? 55 : score === 3 ? 80 : 100;
  return { score, label, percent, checks };
}
