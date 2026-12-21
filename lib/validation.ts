import { z } from 'zod';
import { CURRENCIES } from './currencies';

export const clientDeviceSchema = z
  .object({
    id: z.string().min(8).max(80),
    fingerprint: z.string().max(500).optional(),
    platform: z.string().max(80).optional(),
    timezone: z.string().max(80).optional(),
    language: z.string().max(40).optional(),
    screen: z.string().max(40).optional(),
    touch: z.boolean().optional(),
    memory: z.number().optional(),
  })
  .optional();

export const signupSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(200),
  username: z
    .string()
    .trim()
    .min(3, 'Use at least 3 characters.')
    .max(24, 'Keep it under 24 characters.')
    .regex(/^[a-zA-Z0-9_]+$/, 'Letters, numbers and underscores only.'),
  password: z.string().min(8, 'Use at least 8 characters.').max(200),
  country: z.string().trim().max(60).optional().or(z.literal('')),
  referral: z.string().trim().max(24).optional().or(z.literal('')),
  device: clientDeviceSchema,
});

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.').max(200),
  // Also carries a backup code or the account password when used as a 2FA fallback.
  totp: z.string().trim().max(200).optional(),
  device: clientDeviceSchema,
});

export const passwordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  nextPassword: z.string().min(8, 'Use at least 8 characters.').max(200),
});

export const cashoutSchema = z.object({
  amountCents: z.number().int().positive('Enter an amount.').max(50_000_000),
  currency: z.enum(CURRENCIES.map((currency) => currency.code) as [string, ...string[]]),
  address: z.string().trim().min(10, 'Enter your wallet address.').max(200),
  idempotencyKey: z.string().uuid().optional(),
  saveAddress: z.boolean().optional(),
  addressLabel: z.string().trim().max(40).optional(),
});

export const prefsSchema = z
  .object({
    loginAlerts: z.boolean().optional(),
    cashoutUpdates: z.boolean().optional(),
    offerUpdates: z.boolean().optional(),
    bonusAlerts: z.boolean().optional(),
    marketing: z.boolean().optional(),
    promoEmails: z.boolean().optional(),
    pushEnabled: z.boolean().optional(),
    loginApprovalEnabled: z.boolean().optional(),
    sponsoredAds: z.boolean().optional(),
    quietHoursEnabled: z.boolean().optional(),
    quietHoursStart: z.number().int().min(0).max(23).optional(),
    quietHoursEnd: z.number().int().min(0).max(23).optional(),
    timezone: z.string().min(1).max(64).optional(),
    weeklyGoalCents: z.number().int().min(0).max(100_000_000).optional(),
  })
  .strict();

export const profileSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3)
    .max(24)
    .regex(/^[a-zA-Z0-9_]+$/, 'Letters, numbers and underscores only.')
    .optional(),
  country: z.string().trim().max(60).optional(),
  avatarSeed: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]{2,24}$/, 'Pick one of the profile colours.')
    .optional(),
});

export const deviceSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({ p256dh: z.string().min(1), auth: z.string().min(1) }),
  /** Browser identity from the client, so pushes can target one device. */
  deviceId: z.string().trim().max(80).optional(),
  deviceLabel: z.string().trim().max(60).optional(),
  platform: z.string().trim().max(40).optional(),
  /** Silent re-sync after login: save the device without a welcome push. */
  silent: z.boolean().optional(),
});

export const appEventSchema = z.object({
  // Optional when a signed `token` carries the campaign in its payload.
  campaign: z.string().trim().min(2).max(60).optional(),
  event: z.enum(['install', 'open', 'level_complete', 'uninstall', 'purchase']),
  level: z.number().int().min(0).max(999).optional(),
  version: z.string().max(40).optional(),
  trackingId: z.string().max(80).optional(),
  token: z.string().max(400).optional(),
});

export const completeOfferSchema = z.object({
  answers: z.record(z.string(), z.number().int().min(0).max(20)).default({}),
  elapsedMs: z.number().int().min(0).max(86_400_000),
});
