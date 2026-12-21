/** Seconds a person should spend on one survey/quiz question before continuing. */
export const QUESTION_SECONDS = 15;

export const CATEGORY_FILTERS = [
  { id: 'all', label: 'All offers' },
  { id: 'survey', label: 'Surveys' },
  { id: 'shopping', label: 'Shopping' },
  { id: 'gaming', label: 'Games' },
  { id: 'finance', label: 'Finance' },
  { id: 'apps', label: 'Apps' },
  { id: 'video', label: 'Videos' },
  { id: 'daily', label: 'Daily' },
] as const;

export const CATEGORY_LABEL: Record<string, string> = {
  survey: 'Survey',
  shopping: 'Shopping',
  gaming: 'Game',
  finance: 'Finance',
  apps: 'App',
  video: 'Video',
  daily: 'Daily',
};

export const DIFFICULTY_TONE: Record<string, string> = {
  Easy: 'mint',
  Medium: 'gold',
  Hard: 'plum',
};

export const OFFER_OPTIONS = [
  { slug: 'streaming-pulse', title: 'Streaming habits pulse' },
  { slug: 'cart-checkout', title: 'Retail checkout study' },
  { slug: 'brand-recall', title: 'Brand recall sprint' },
  { slug: 'galaxy-run', title: 'Galaxy Run — 10 levels' },
  { slug: 'pixel-dash', title: 'Pixel Dash — 10 levels' },
  { slug: 'neon-snake', title: 'Neon Snake — 12 levels' },
  { slug: 'memory-matrix', title: 'Memory Matrix — 10 levels' },
  { slug: 'cipher-breaker', title: 'Cipher Breaker — 10 levels' },
  { slug: 'word-forge', title: 'Word Forge — 10 levels' },
  { slug: 'finch-bank', title: 'Finch Bank account demo' },
  { slug: 'wallet-101', title: 'Self-custody wallet 101' },
  { slug: 'quickbite-trial', title: 'QuickBite trial order' },
  { slug: 'fitloop-challenge', title: 'FitLoop 7-day challenge' },
  { slug: 'sponsored-reel', title: 'Watch a sponsored reel' },
  { slug: 'daily-pulse', title: 'Daily pulse poll' },
  { slug: 'wander-travel', title: 'Wander travel survey' },
  { slug: 'vaultcard-prequal', title: 'VaultCard pre-qualification' },
  { slug: 'tinder-install', title: 'Tinder — install & open' },
  { slug: 'frenzy-install', title: 'Frenzy — friends only' },
  { slug: 'trump-accounts-install', title: 'Trump Accounts — official app' },
  { slug: 'claude-install', title: 'Claude by Anthropic' },
  { slug: 'watch-and-earn-video', title: 'Watch a video · 30 seconds' },
  { slug: 'video-quiz-bunny', title: 'Big Buck Bunny: watch & answer' },
  { slug: 'video-quiz-sintel', title: 'Sintel: watch & answer' },
  { slug: 'video-quiz-costa-rica', title: 'Costa Rica 4K: watch & answer' },
] as const;

export type OfferSummary = {
  slug: string;
  title: string;
  brand: string;
  glyph: string;
  accent: string;
  category: string;
  payoutCents: number;
  /** Present for variable-length video offers (3¢ per watched second). */
  minPayoutCents?: number;
  maxPayoutCents?: number;
  variablePayout?: boolean;
  watchLabel?: string;
  minutes: number;
  difficulty: string;
  tagline: string;
  platform: string;
  premium: boolean;
  hot: boolean;
  repeatable: string | null;
  status: string;
  completedAt: string | null;
  locked: boolean;
  completed: boolean;
  /** Completion is held until a mod/owner confirms it. */
  pendingReview?: boolean;
  saved: boolean;
  /** Offer has a pre-qualification screener before it can start. */
  requiresQualify?: boolean;
};

export type PublicStep =
  | { id: string; type: 'survey'; prompt: string; options: string[] }
  | { id: string; type: 'quiz'; prompt: string; options: string[] }
  | { id: string; type: 'wait'; prompt: string; seconds: number };

export type PublicOffer = {
  slug: string;
  title: string;
  brand: string;
  glyph: string;
  accent: string;
  category: string;
  payoutCents: number;
  minutes: number;
  difficulty: string;
  tagline: string;
  description: string;
  requirements: string[];
  platform: string;
  repeatable?: string;
  premium?: boolean;
  hot?: boolean;
  kind?: 'task' | 'app_store' | 'video' | 'game';
  storeUrl?: string;
  storeName?: string;
  verifySeconds?: number;
  videoSeconds?: number;
  videoQuiz?: Array<{ id: string; atSecond: number; prompt: string; options: string[] }>;
  game?: {
    levels: number;
    secondsPerLevel: number;
    instructions: string;
    engine?: 'lanes' | 'timing' | 'snake' | 'memory' | 'cipher' | 'word';
  };
  steps: PublicStep[];
  qualify?: Array<{ id: string; prompt: string; options: string[] }>;
};
