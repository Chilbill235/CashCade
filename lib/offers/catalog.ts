import { QUESTION_SECONDS } from '../offer-ui';

export type OfferCategory = 'survey' | 'shopping' | 'gaming' | 'finance' | 'apps' | 'video' | 'daily';

export type SurveyStep = { id: string; type: 'survey'; prompt: string; options: string[] };
export type QuizStep = { id: string; type: 'quiz'; prompt: string; options: string[]; answer: number };
export type WaitStep = { id: string; type: 'wait'; prompt: string; seconds: number };
export type TaskStep = SurveyStep | QuizStep | WaitStep;

export type OfferKind = 'task' | 'app_store' | 'video' | 'game';

export type GameEngine = 'lanes' | 'timing' | 'snake' | 'memory' | 'cipher' | 'word';

/** A mid-video question. Answers stay on the server; the browser only gets the prompt and options. */
export type VideoQuiz = {
  id: string;
  atSecond: number;
  prompt: string;
  options: string[];
  answer: number;
};
export type PublicVideoQuiz = Omit<VideoQuiz, 'answer'>;

/**
 * Pre-qualification screener question, like real survey providers use. The
 * answer key (`allow`) stays on the server; only qualified profiles start.
 */
export type QualifyQuestion = {
  id: string;
  prompt: string;
  options: string[];
  /** Option indexes that qualify. Never sent to the browser. */
  allow: number[];
};
export type PublicQualifyQuestion = Omit<QualifyQuestion, 'allow'>;

export type Offer = {
  slug: string;
  title: string;
  brand: string;
  glyph: string;
  accent: string;
  category: OfferCategory;
  payoutCents: number;
  minutes: number;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  tagline: string;
  description: string;
  requirements: string[];
  platform: 'Web' | 'iOS' | 'Android' | 'Any';
  repeatable?: 'daily';
  premium?: boolean;
  hot?: boolean;
  steps: TaskStep[];
  /** app_store and video offers use a dedicated tracked flow instead of steps. */
  kind?: OfferKind;
  /** Real App Store listing opened through /go/app/<token>. */
  storeUrl?: string;
  storeName?: string;
  /** Minimum seconds after the tracked store click before verification can pass. */
  verifySeconds?: number;
  /** In-app events the brand or its attribution partner must report before payout. */
  requiredEvents?: string[];
  /** Required watched seconds for video offers. */
  videoSeconds?: number;
  /** Pin a specific embeddable clip (used by quiz videos whose questions match the film). */
  videoId?: string;
  /** Mid-video questions; reward scales with how many are answered correctly. */
  videoQuiz?: VideoQuiz[];
  /** Built-in Cashcade game tracking config (no external store or SDK needed). */
  game?: { levels: number; secondsPerLevel: number; instructions: string; engine?: GameEngine };
  /** Screening questions answered before the offer can start. */
  qualify?: QualifyQuestion[];
};

export const CATEGORIES: Array<{ id: OfferCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All offers' },
  { id: 'survey', label: 'Surveys' },
  { id: 'shopping', label: 'Shopping' },
  { id: 'gaming', label: 'Games' },
  { id: 'finance', label: 'Finance' },
  { id: 'apps', label: 'Apps' },
  { id: 'video', label: 'Videos' },
  { id: 'daily', label: 'Daily' },
];

export const OFFERS: Offer[] = [
  {
    slug: 'streaming-pulse',
    title: 'Streaming habits pulse',
    brand: 'PulsePanel',
    glyph: '▶',
    accent: '#22d3a0',
    category: 'survey',
    payoutCents: 125,
    minutes: 2,
    difficulty: 'Easy',
    tagline: 'Five quick questions about what you stream.',
    description:
      'Panel researchers want a snapshot of how people discover and pay for streaming services. Answers are aggregated, never sold individually.',
    requirements: ['Answer all 5 questions', 'No VPN or ad-blockers during the study', 'One submission per account'],
    platform: 'Web',
    qualify: [
      { id: 'sq1', prompt: 'Do you currently pay for at least one streaming service?', options: ['Yes', 'No'], allow: [0] },
      { id: 'sq2', prompt: 'Are you 18 years or older?', options: ['Yes', 'No'], allow: [0] },
    ],
    steps: [
      { id: 'q1', type: 'survey', prompt: 'How many streaming services do you pay for?', options: ['None', '1', '2–3', '4+'] },
      { id: 'q2', type: 'survey', prompt: 'How do you usually find something new to watch?', options: ['Home page feed', 'Friends & family', 'Social clips', 'Search'] },
      { id: 'q3', type: 'quiz', prompt: 'Which of these is a real streaming metric?', options: ['Watch time', 'Scroll depth', 'Bounce rate'], answer: 0 },
      { id: 'q4', type: 'survey', prompt: 'What do you usually watch first in the evening?', options: ['Series', 'Live sport', 'Films', 'Documentaries'] },
      { id: 'q5', type: 'survey', prompt: 'Would you cancel a service after a price rise?', options: ['Yes, straight away', 'I might downgrade', 'No, I would keep it'] },
      { id: 'submit', type: 'wait', prompt: 'PulsePanel is saving your answers…', seconds: 30 },
    ],
  },
  {
    slug: 'cart-checkout',
    title: 'Retail checkout study',
    brand: 'CartLab',
    glyph: '◆',
    accent: '#a78bfa',
    category: 'shopping',
    payoutCents: 210,
    minutes: 2,
    difficulty: 'Easy',
    tagline: 'Share how you shop online and get paid instantly.',
    description:
      'CartLab is rebuilding their checkout flow. Your answers decide which payment methods and delivery options ship next quarter.',
    requirements: ['Complete all 4 questions', 'Real shopping preferences only', 'Finish in one sitting'],
    platform: 'Any',
    qualify: [
      { id: 'cq1', prompt: 'Have you bought a physical product online in the last 30 days?', options: ['Yes', 'No'], allow: [0] },
      { id: 'cq2', prompt: 'Are you 18 years or older?', options: ['Yes', 'No'], allow: [0] },
    ],
    steps: [
      { id: 'q1', type: 'survey', prompt: 'How often do you buy physical goods online?', options: ['Weekly', 'Monthly', 'A few times a year', 'Rarely'] },
      { id: 'q2', type: 'survey', prompt: 'What makes you abandon a checkout?', options: ['Surprise fees', 'Forced account', 'Slow delivery', 'Too many steps'] },
      { id: 'q3', type: 'survey', prompt: 'Which checkout extra wins you over?', options: ['Free returns', 'Express delivery', 'Buy now, pay later', 'Loyalty points'] },
      { id: 'q4', type: 'survey', prompt: 'Do you want a follow-up study invite?', options: ['Yes, invite me', 'No, just this one'] },
      { id: 'verify', type: 'wait', prompt: 'CartLab is saving your responses…', seconds: 25 },
    ],
  },
  {
    slug: 'brand-recall',
    title: 'Brand recall sprint',
    brand: 'RecallIQ',
    glyph: '◎',
    accent: '#4ef2c0',
    category: 'survey',
    payoutCents: 85,
    minutes: 1,
    difficulty: 'Easy',
    tagline: 'A 60-second memory test with a real payout.',
    description:
      'Advertising researchers test how well short campaigns stick. This is a low-effort warm-up offer that pays every single time.',
    requirements: ['Answer 3 quiz questions', 'Finish in one sitting'],
    platform: 'Web',
    steps: [
      { id: 'q1', type: 'quiz', prompt: 'A "CTA" in marketing stands for…', options: ['Call to action', 'Click through average', 'Cost to acquire'], answer: 0 },
      { id: 'q2', type: 'quiz', prompt: 'Which colour is most associated with urgency in retail?', options: ['Blue', 'Red', 'Green'], answer: 1 },
      { id: 'q3', type: 'quiz', prompt: 'What does A/B testing compare?', options: ['Two ad budgets', 'Two versions of a creative', 'Two audiences'], answer: 1 },
    ],
  },
  {
    slug: 'galaxy-run',
    title: 'Galaxy Run — 10 levels',
    brand: 'Cashcade Arcade',
    glyph: '🚀',
    accent: '#8b5cf6',
    category: 'gaming',
    payoutCents: 400,
    minutes: 10,
    difficulty: 'Medium',
    tagline: 'Dodge meteors across 10 tracked levels. Takes about 10 minutes.',
    description:
      'Galaxy Run is a lane-dodging arcade game that runs right here in Cashcade. Each level gives you 60 seconds to dodge the meteor target. Starting logs your install and open on our server; every cleared level is verified with real elapsed play time, and the payout lands after level 10.',
    requirements: ['Start the game to log install + open', 'Clear levels 1 to 10 in order (60s each)', 'Real play time is checked by the server'],
    platform: 'Any',
    hot: true,
    kind: 'game',
    requiredEvents: ['install', 'open', 'level_complete'],
    qualify: [
      { id: 'grq1', prompt: 'Do you enjoy arcade games on your phone?', options: ['Yes', 'No'], allow: [0] },
      { id: 'grq2', prompt: 'Can you play for about 10 minutes now?', options: ['Yes', 'No'], allow: [0] },
    ],
    game: {
      levels: 10,
      secondsPerLevel: 60,
      engine: 'lanes',
      instructions: 'Move your ship between the 4 lanes (tap, ⬅️➡️ or keys 1–4) and step out of the lane before the meteor lands.',
    },
    steps: [],
  },
  {
    slug: 'pixel-dash',
    title: 'Pixel Dash — 10 levels',
    brand: 'Cashcade Arcade',
    glyph: '🎮',
    accent: '#4ef2c0',
    category: 'gaming',
    payoutCents: 350,
    minutes: 10,
    difficulty: 'Easy',
    tagline: 'Time your taps inside the glowing zone across 10 levels.',
    description:
      'Pixel Dash is a timing game with tracked install, open and level events. A marker sweeps the track and you tap or press Space while it is inside the target zone. Each level lasts 60 seconds and needs a set number of clean hits before it is logged.',
    requirements: ['Start the game to log install + open', 'Clear levels 1 to 10 in order (60s each)', 'Real play time is checked by the server'],
    platform: 'Any',
    kind: 'game',
    requiredEvents: ['install', 'open', 'level_complete'],
    qualify: [
      { id: 'pdq1', prompt: 'Do you enjoy arcade games on your phone?', options: ['Yes', 'No'], allow: [0] },
      { id: 'pdq2', prompt: 'Can you play for about 10 minutes now?', options: ['Yes', 'No'], allow: [0] },
    ],
    game: {
      levels: 10,
      secondsPerLevel: 60,
      engine: 'timing',
      instructions: 'Tap the big button or press Space exactly when the moving marker crosses the glowing zone.',
    },
    steps: [],
  },
  {
    slug: 'neon-snake',
    title: 'Neon Snake — 12 levels',
    brand: 'Cashcade Arcade',
    glyph: '🐍',
    accent: '#22d3a0',
    category: 'gaming',
    payoutCents: 500,
    minutes: 12,
    difficulty: 'Medium',
    tagline: 'Steer the neon snake and collect food across 12 levels.',
    description:
      'Neon Snake is a full grid arcade game with tracked install, open and every level. Steer with the arrow keys, WASD or the on-screen pad. Each 60-second level asks you to collect a target number of energy cells; hitting a wall only moves you back to the start, so keep going until the timer ends.',
    requirements: ['Start the game to log install + open', 'Clear levels 1 to 12 in order (60s each)', 'Real play time is checked by the server'],
    platform: 'Any',
    kind: 'game',
    requiredEvents: ['install', 'open', 'level_complete'],
    qualify: [
      { id: 'nsq1', prompt: 'Do you enjoy arcade games on your phone?', options: ['Yes', 'No'], allow: [0] },
      { id: 'nsq2', prompt: 'Can you play for about 12 minutes now?', options: ['Yes', 'No'], allow: [0] },
    ],
    game: {
      levels: 12,
      secondsPerLevel: 60,
      engine: 'snake',
      instructions: 'Use the arrow keys, WASD or the on-screen pad. Collect the glowing cells before the level timer ends.',
    },
    steps: [],
  },
  {
    slug: 'memory-matrix',
    title: 'Memory Matrix — 10 levels',
    brand: 'Cashcade Arcade',
    glyph: '🧠',
    accent: '#a78bfa',
    category: 'gaming',
    payoutCents: 550,
    minutes: 15,
    difficulty: 'Hard',
    tagline: 'Repeat the glowing tile pattern across 10 levels.',
    description:
      'Memory Matrix watches how well you hold a pattern. Tiles flash in order and you tap them back. Every correct sequence grows longer. Each level lasts 90 seconds and needs a set number of cleared patterns before it is verified on the server.',
    requirements: ['Start the game to log install + open', 'Clear levels 1 to 10 in order (90s each)', 'Real play time is checked by the server'],
    platform: 'Any',
    kind: 'game',
    requiredEvents: ['install', 'open', 'level_complete'],
    game: {
      levels: 10,
      secondsPerLevel: 90,
      engine: 'memory',
      instructions: 'Watch the tiles flash, then tap them in the same order. One wrong tap replays the same pattern.',
    },
    steps: [],
  },
  {
    slug: 'cipher-breaker',
    title: 'Cipher Breaker — 10 levels',
    brand: 'Cashcade Arcade',
    glyph: '🔐',
    accent: '#f7c948',
    category: 'gaming',
    payoutCents: 600,
    minutes: 13,
    difficulty: 'Hard',
    tagline: 'Crack the 3-digit vault code with higher/lower hints.',
    description:
      'Cipher Breaker is a logic puzzle game. Guess the 3-digit vault code; each digit tells you if it is correct, too low or too high. Each level lasts 75 seconds and needs a target number of vaults cracked. Install, open and every level are tracked by our server.',
    requirements: ['Start the game to log install + open', 'Clear levels 1 to 10 in order (75s each)', 'Real play time is checked by the server'],
    platform: 'Any',
    kind: 'game',
    requiredEvents: ['install', 'open', 'level_complete'],
    game: {
      levels: 10,
      secondsPerLevel: 75,
      engine: 'cipher',
      instructions: 'Type a 3-digit guess. Green means correct, ↑ means the real digit is higher, ↓ means lower.',
    },
    steps: [],
  },
  {
    slug: 'word-forge',
    title: 'Word Forge — 10 levels',
    brand: 'Cashcade Arcade',
    glyph: '🔤',
    accent: '#4ef2c0',
    category: 'gaming',
    payoutCents: 500,
    minutes: 15,
    difficulty: 'Medium',
    tagline: 'Unscramble words across 10 tracked levels.',
    description:
      'Word Forge mixes the letters of a word and you tap them back into order. Each level lasts 90 seconds and needs a set number of solved words before the server verifies it. Install, open and every level are tracked automatically.',
    requirements: ['Start the game to log install + open', 'Clear levels 1 to 10 in order (90s each)', 'Real play time is checked by the server'],
    platform: 'Any',
    kind: 'game',
    requiredEvents: ['install', 'open', 'level_complete'],
    game: {
      levels: 10,
      secondsPerLevel: 90,
      engine: 'word',
      instructions: 'Tap the shuffled letter tiles (or type on your keyboard) to spell the word, then fix mistakes with erase.',
    },
    steps: [],
  },
  {
    slug: 'finch-bank',
    title: 'Finch Bank account demo',
    brand: 'Finch',
    glyph: '⌁',
    accent: '#4ef2c0',
    category: 'finance',
    payoutCents: 475,
    minutes: 2,
    difficulty: 'Medium',
    tagline: 'Try the demo banking flow, answer 3 questions.',
    description:
      'Finch pays for completed onboarding walkthroughs. This demo version walks the identical funnel without touching your real credit file.',
    requirements: ['Complete the 3-step walkthrough', 'Answer all 3 questions', 'US/EU residents only in live mode'],
    platform: 'Any',
    qualify: [
      { id: 'fq1', prompt: 'Are you 18 years or older?', options: ['Yes', 'No'], allow: [0] },
      { id: 'fq2', prompt: 'Do you currently use a bank or savings app?', options: ['Yes', 'No'], allow: [0] },
    ],
    steps: [
      { id: 'q1', type: 'survey', prompt: 'What matters most in a bank app?', options: ['No fees', 'Instant transfers', 'Cashback', 'Savings tools'] },
      { id: 'wait', type: 'wait', prompt: 'Finch is verifying the demo profile…', seconds: 30 },
      { id: 'q2', type: 'quiz', prompt: 'Which is an APY, not an APR?', options: ['Interest you earn on savings', 'Interest you pay on a loan', 'A monthly fee'], answer: 0 },
      { id: 'q3', type: 'survey', prompt: 'Would you switch banks for a better savings rate?', options: ['Yes', 'Maybe', 'No'] },
    ],
  },
  {
    slug: 'wallet-101',
    title: 'Self-custody wallet 101',
    brand: 'Cashcade Academy',
    glyph: '⛁',
    accent: '#f7c948',
    category: 'finance',
    payoutCents: 160,
    minutes: 2,
    difficulty: 'Easy',
    tagline: 'Prove you know your keys from your seeds.',
    description:
      'Crypto safety basics matter before you cash out. Pass this quiz and we credit your balance immediately — it also unlocks a higher cashout trust tier.',
    requirements: ['Score 4/4 on the safety quiz', 'One submission per account'],
    platform: 'Web',
    steps: [
      { id: 'q1', type: 'quiz', prompt: 'Who can recover your funds if you lose a seed phrase?', options: ['The exchange', 'Nobody', 'Cashcade support'], answer: 1 },
      { id: 'q2', type: 'quiz', prompt: 'A legitimate support agent will NEVER ask for…', options: ['Your seed phrase', 'Your public address', 'Your ticket number'], answer: 0 },
      { id: 'q3', type: 'quiz', prompt: 'The safest place for a seed phrase is…', options: ['A screenshot', 'Cloud notes', 'Offline paper or steel'], answer: 2 },
      { id: 'q4', type: 'quiz', prompt: 'What should you do before sending crypto to a new address?', options: ['Send a small test amount first', 'Share your seed to verify', 'Use a public Wi-Fi connection'], answer: 0 },
    ],
  },
  {
    slug: 'quickbite-trial',
    title: 'QuickBite trial order',
    brand: 'QuickBite',
    glyph: '🍜',
    accent: '#ff6b6b',
    category: 'shopping',
    payoutCents: 520,
    minutes: 2,
    difficulty: 'Medium',
    tagline: 'Complete a first order and get a $5.20 reward.',
    description:
      'Food delivery platforms pay well for first orders. This demo simulates the funnel so you can see the postback and credit in real time.',
    requirements: ['First order over $12', 'New QuickBite customers only', 'Delivery address in a supported city'],
    platform: 'iOS',
    hot: true,
    qualify: [
      { id: 'qq1', prompt: 'Are you a new QuickBite customer?', options: ['Yes', 'No'], allow: [0] },
      { id: 'qq2', prompt: 'Do you live in a city with food delivery?', options: ['Yes', 'No'], allow: [0] },
    ],
    steps: [
      { id: 'q1', type: 'survey', prompt: 'Pick a cuisine for your demo order.', options: ['Ramen', 'Tacos', 'Pizza', 'Sushi'] },
      { id: 'wait', type: 'wait', prompt: 'QuickBite is confirming the order postback…', seconds: 40 },
      { id: 'q2', type: 'quiz', prompt: 'When does the reward land?', options: ['After the order is delivered', 'At checkout', 'After 30 days'], answer: 0 },
      { id: 'q3', type: 'survey', prompt: 'How often do you order delivery?', options: ['A few times a week', 'Weekly', 'Monthly', 'Rarely'] },
    ],
  },
  {
    slug: 'fitloop-challenge',
    title: 'FitLoop 7-day challenge',
    brand: 'FitLoop',
    glyph: '◍',
    accent: '#22d3a0',
    category: 'apps',
    payoutCents: 650,
    minutes: 3,
    difficulty: 'Hard',
    tagline: 'The highest-paying app offer on the wall.',
    description:
      'FitLoop rewards users who finish their 7-day onboarding challenge. Premium members get this offer a day early and a priority review.',
    requirements: ['Install from the tracked link', 'Log 3 workouts', 'Finish day 7 of onboarding'],
    platform: 'iOS',
    premium: true,
    steps: [
      { id: 'install', type: 'wait', prompt: 'FitLoop is installing and syncing your demo profile…', seconds: 60 },
      { id: 'q1', type: 'survey', prompt: 'How many days a week do you train?', options: ['0–1', '2–3', '4–5', '6+'] },
      { id: 'q2', type: 'quiz', prompt: 'A 7-day streak requires…', options: ['One daily check-in per day', 'Seven check-ins on day 7', 'Any 7 workouts ever'], answer: 0 },
      { id: 'q3', type: 'survey', prompt: 'What is your main fitness goal?', options: ['Build strength', 'Lose weight', 'Stay consistent', 'Improve endurance'] },
      { id: 'q4', type: 'survey', prompt: 'Which reminder time suits you best?', options: ['Morning', 'Lunchtime', 'Evening'] },
    ],
  },
  {
    slug: 'sponsored-reel',
    title: 'Watch a sponsored reel',
    brand: 'ReelAds',
    glyph: '▶',
    accent: '#a78bfa',
    category: 'daily',
    payoutCents: 35,
    minutes: 1,
    difficulty: 'Easy',
    tagline: '30 seconds of video, credited instantly.',
    description:
      'A daily micro-offer that resets every 24 hours. Perfect for keeping a streak alive and stacking small balances.',
    requirements: ['Watch the full reel', 'Answer one quick question'],
    platform: 'Any',
    repeatable: 'daily',
    steps: [
      { id: 'watch', type: 'wait', prompt: 'Watching the sponsored reel…', seconds: 25 },
      { id: 'q1', type: 'survey', prompt: 'Did the reel load with sound?', options: ['Yes', 'No'] },
    ],
  },
  {
    slug: 'daily-pulse',
    title: 'Daily pulse poll',
    brand: 'PulsePanel',
    glyph: '✓',
    accent: '#4ef2c0',
    category: 'daily',
    payoutCents: 20,
    minutes: 1,
    difficulty: 'Easy',
    tagline: 'One question a day, every day.',
    description:
      'A single-question poll that pays $0.20 and resets daily. Streaks compound: hit 3, 7, 14 and 30 days for bonus credits.',
    requirements: ['Answer today’s question'],
    platform: 'Any',
    repeatable: 'daily',
    steps: [{ id: 'q1', type: 'survey', prompt: 'How is your day going?', options: ['Great', 'Good', 'Okay', 'Rough'] }],
  },
  {
    slug: 'wander-travel',
    title: 'Wander travel survey',
    brand: 'Wanderly',
    glyph: '✈',
    accent: '#4ef2c0',
    category: 'survey',
    payoutCents: 275,
    minutes: 2,
    difficulty: 'Medium',
    tagline: 'Plan a dream trip, get $2.75.',
    description:
      'Travel brands use this panel to price packages. Longer surveys pay more, and every answer is verified for quality.',
    requirements: ['Complete all 5 questions thoughtfully', 'One submission per account'],
    platform: 'Any',
    qualify: [
      { id: 'wq1', prompt: 'Have you travelled for leisure in the last 12 months?', options: ['Yes', 'No'], allow: [0] },
      { id: 'wq2', prompt: 'Are you 18 years or older?', options: ['Yes', 'No'], allow: [0] },
    ],
    steps: [
      { id: 'q1', type: 'survey', prompt: 'Pick your next trip style.', options: ['City break', 'Beach', 'Mountains', 'Road trip'] },
      { id: 'q2', type: 'survey', prompt: 'What is your nightly budget?', options: ['Under $80', '$80–150', '$150–300', '$300+'] },
      { id: 'q3', type: 'quiz', prompt: 'Which month is typically peak season in Europe?', options: ['January', 'April', 'August'], answer: 2 },
      { id: 'q4', type: 'survey', prompt: 'What matters most when booking?', options: ['Price', 'Flexible cancellation', 'Reviews', 'Location'] },
      { id: 'q5', type: 'survey', prompt: 'How far ahead do you book trips?', options: ['Same week', '1–2 months', '3–6 months', '6+ months'] },
      { id: 'verify', type: 'wait', prompt: 'Wanderly is saving your travel profile…', seconds: 25 },
    ],
  },
  {
    slug: 'vaultcard-prequal',
    title: 'VaultCard pre-qualification',
    brand: 'VaultCard',
    glyph: '▣',
    accent: '#f7c948',
    category: 'finance',
    payoutCents: 800,
    minutes: 3,
    difficulty: 'Hard',
    tagline: 'Biggest payout on the wall: $8.00.',
    description:
      'A soft-pull pre-qualification flow. Live mode checks eligibility without affecting your score; this demo runs the same funnel with sample data.',
    requirements: ['Complete the 5-question demo funnel', '18+ only', 'One payout per household'],
    platform: 'Web',
    premium: true,
    hot: true,
    qualify: [
      { id: 'vq1', prompt: 'Are you 18 years or older?', options: ['Yes', 'No'], allow: [0] },
      { id: 'vq2', prompt: 'Do you live in the US or EU?', options: ['Yes', 'No'], allow: [0] },
    ],
    steps: [
      { id: 'q1', type: 'survey', prompt: 'What do you want most from a card?', options: ['0% intro APR', 'Cashback', 'Travel points', 'No annual fee'] },
      { id: 'q2', type: 'survey', prompt: 'Do you pay your balance in full each month?', options: ['Always', 'Usually', 'Sometimes', 'Rarely'] },
      { id: 'wait', type: 'wait', prompt: 'Running a soft pre-qualification check…', seconds: 45 },
      { id: 'q3', type: 'quiz', prompt: 'A soft credit pull…', options: ['Lowers your score', 'Does not affect your score', 'Requires a hard inquiry'], answer: 1 },
      { id: 'q4', type: 'survey', prompt: 'Which perk would you use most?', options: ['Cashback', 'Travel points', '0% intro APR', 'Purchase protection'] },
      { id: 'q5', type: 'quiz', prompt: 'Which yearly card cost should you compare first?', options: ['Annual fee', 'ATM fee', 'Foreign transaction fee'], answer: 0 },
      { id: 'final', type: 'wait', prompt: 'VaultCard is finalizing your pre-qualification…', seconds: 25 },
    ],
  },
  {
    slug: 'tinder-install',
    title: 'Tinder — install & open',
    brand: 'Tinder',
    glyph: '🔥',
    accent: '#FE3C72',
    category: 'apps',
    payoutCents: 400,
    minutes: 3,
    difficulty: 'Easy',
    tagline: 'Install Tinder from the App Store and open it once.',
    description:
      'Cashcade sends you to the official Tinder listing through a tracked redirect, then verifies your return automatically. Install the app, open it, and come back to this tab.',
    requirements: ['Open the tracked App Store link', 'Install and open Tinder once', 'The app reports install + first open automatically'],
    platform: 'iOS',
    hot: true,
    kind: 'app_store',
    qualify: [
      { id: 'tq1', prompt: 'Are you 18 years or older?', options: ['Yes', 'No'], allow: [0] },
      { id: 'tq2', prompt: 'Do you have an iPhone with the App Store?', options: ['Yes', 'No'], allow: [0] },
    ],
    storeUrl: 'https://apps.apple.com/us/app/tinder-dating-app-date-chat/id547702041',
    storeName: 'App Store',
    verifySeconds: 30,
    requiredEvents: ['install', 'open'],
    steps: [],
  },
  {
    slug: 'frenzy-install',
    title: 'Frenzy — friends only',
    brand: 'Frenzy',
    glyph: '⚡',
    accent: '#7C3AED',
    category: 'apps',
    payoutCents: 300,
    minutes: 2,
    difficulty: 'Easy',
    tagline: 'Try Frenzy, the friends-only social app.',
    description:
      'Open Frenzy through the tracked App Store link, install it, and return to Cashcade to verify. The tracked click, return time and account are recorded.',
    requirements: ['Open the tracked App Store link', 'Install and open Frenzy once', 'The app reports install + first open automatically'],
    platform: 'iOS',
    kind: 'app_store',
    qualify: [
      { id: 'fq1', prompt: 'Are you 18 years or older?', options: ['Yes', 'No'], allow: [0] },
      { id: 'fq2', prompt: 'Do you have an iPhone with the App Store?', options: ['Yes', 'No'], allow: [0] },
    ],
    storeUrl: 'https://apps.apple.com/us/app/frenzy-friends-only/id6753807741',
    storeName: 'App Store',
    verifySeconds: 30,
    requiredEvents: ['install', 'open'],
    steps: [],
  },
  {
    slug: 'trump-accounts-install',
    title: 'Trump Accounts — official app',
    brand: 'Trump Accounts',
    glyph: '★',
    accent: '#1F6FEB',
    category: 'apps',
    payoutCents: 450,
    minutes: 3,
    difficulty: 'Easy',
    tagline: 'Install the official Trump Accounts app.',
    description:
      'A tracked App Store install for the official Trump Accounts app. The redirect records your start; verification happens when you return.',
    requirements: ['Open the tracked App Store link', 'Install and open the app once', 'The app reports install + first open automatically'],
    platform: 'iOS',
    hot: true,
    kind: 'app_store',
    qualify: [
      { id: 'taq1', prompt: 'Are you 18 years or older?', options: ['Yes', 'No'], allow: [0] },
      { id: 'taq2', prompt: 'Do you have an iPhone with the App Store?', options: ['Yes', 'No'], allow: [0] },
    ],
    storeUrl: 'https://apps.apple.com/us/app/trump-accounts-official-app/id6767364919',
    storeName: 'App Store',
    verifySeconds: 30,
    requiredEvents: ['install', 'open'],
    steps: [],
  },
  {
    slug: 'claude-install',
    title: 'Claude by Anthropic',
    brand: 'Anthropic',
    glyph: '✳',
    accent: '#D97757',
    category: 'apps',
    payoutCents: 250,
    minutes: 2,
    difficulty: 'Easy',
    tagline: 'Install Claude and start a first conversation.',
    description:
      'Install Anthropic’s Claude from the App Store through a tracked Cashcade redirect, then return to verify your install.',
    requirements: ['Open the tracked App Store link', 'Install and open Claude once', 'The app reports install + first open automatically'],
    platform: 'iOS',
    kind: 'app_store',
    qualify: [
      { id: 'clq1', prompt: 'Are you 18 years or older?', options: ['Yes', 'No'], allow: [0] },
      { id: 'clq2', prompt: 'Do you have an iPhone with the App Store?', options: ['Yes', 'No'], allow: [0] },
    ],
    storeUrl: 'https://apps.apple.com/us/app/claude-by-anthropic/id6473753684',
    storeName: 'App Store',
    verifySeconds: 30,
    requiredEvents: ['install', 'open'],
    steps: [],
  },
  {
    slug: 'watch-and-earn-video',
    title: 'Watch a video',
    brand: 'Cashcade Video',
    glyph: '▶',
    accent: '#FF0033',
    category: 'video',
    // A representative payout; the actual credit scales with the assigned clip
    // length (90s → $2.70, 180s → $5.40).
    payoutCents: 360,
    minutes: 4,
    difficulty: 'Easy',
    tagline: 'A random clip, 90–180 seconds watched — longer clips pay more.',
    description:
      'Cashcade picks a random video and opens its own tracked watch page. The watch requirement is randomly 90, 120, 150 or 180 seconds, and the credit scales with it (3¢ per second, $2.70 to $5.40). Playback is measured by the YouTube player and verified server-side with live heartbeats; pausing, hiding the tab or seeking stops the clock.',
    requirements: [
      'Watch the assigned clip for its full required time',
      'Keep the tab visible while it plays',
      'No seeking — the timer restarts from zero',
    ],
    platform: 'Any',
    repeatable: 'daily',
    kind: 'video',
    qualify: [
      { id: 'wvq1', prompt: 'Can you watch a video for 2 to 3 minutes without leaving this tab?', options: ['Yes', 'No'], allow: [0] },
      { id: 'wvq2', prompt: 'Are you 18 years or older?', options: ['Yes', 'No'], allow: [0] },
    ],
    // Floor only: each session is randomly assigned 90–180 seconds and pays 3¢
    // per second, so `payoutCents` above is a representative amount.
    videoSeconds: 90,
    steps: [],
  },
  {
    slug: 'video-quiz-bunny',
    title: 'Big Buck Bunny: watch & answer',
    brand: 'Cashcade Studio',
    glyph: '🐰',
    accent: '#4ef2c0',
    category: 'video',
    payoutCents: 540,
    minutes: 5,
    difficulty: 'Medium',
    tagline: '2-minute animated film with 5 mid-roll questions — up to $5.40.',
    description:
      'Watch the opening two minutes of Big Buck Bunny on Cashcade’s tracked player. Five questions appear during the film and pause playback until you answer. The base watch reward is $3.60 and correct answers add up to a 50% bonus.',
    requirements: [
      'Watch the full 120 seconds without seeking',
      'Answer 5 questions that appear during the video',
      'Keep this tab visible while it plays',
    ],
    platform: 'Any',
    kind: 'video',
    videoSeconds: 120,
    qualify: [
      { id: 'bbq1', prompt: 'Can you watch a 2-minute video without leaving this tab?', options: ['Yes', 'No'], allow: [0] },
      { id: 'bbq2', prompt: 'Are you 18 years or older?', options: ['Yes', 'No'], allow: [0] },
    ],
    videoId: 'aqz-KE-bpKQ',
    videoQuiz: [
      {
        id: 'bunny-1',
        atSecond: 18,
        prompt: 'What kind of animal is Big Buck Bunny?',
        options: ['A rabbit', 'A fox', 'A bear', 'A squirrel'],
        answer: 0,
      },
      {
        id: 'bunny-2',
        atSecond: 40,
        prompt: 'What colour is Big Buck Bunny’s fur?',
        options: ['White', 'Black', 'Brown', 'Orange'],
        answer: 0,
      },
      {
        id: 'bunny-3',
        atSecond: 61,
        prompt: 'What do the small animals do to Big Buck Bunny at the start?',
        options: ['They tease and bully him', 'They help him build a home', 'They teach him to fly', 'They give him carrots'],
        answer: 0,
      },
      {
        id: 'bunny-4',
        atSecond: 82,
        prompt: 'How does Big Buck Bunny deal with the bullies?',
        options: ['He sets clever traps', 'He calls for help', 'He moves away', 'He ignores them forever'],
        answer: 0,
      },
      {
        id: 'bunny-5',
        atSecond: 104,
        prompt: 'What type of film is Big Buck Bunny?',
        options: ['Animated short film', 'Live-action documentary', 'Sports broadcast', 'Music video'],
        answer: 0,
      },
    ],
    steps: [],
  },
  {
    slug: 'video-quiz-sintel',
    title: 'Sintel: watch & answer',
    brand: 'Cashcade Studio',
    glyph: '🐉',
    accent: '#a78bfa',
    category: 'video',
    payoutCents: 675,
    minutes: 5,
    difficulty: 'Medium',
    tagline: '2.5-minute fantasy short with 5 mid-roll questions — up to $6.75.',
    description:
      'Watch the first 150 seconds of Sintel and answer five questions while the film pauses for you. Every correct answer boosts the reward; a perfect run pays 50% more than the $4.50 base watch credit.',
    requirements: [
      'Watch the full 150 seconds without seeking',
      'Answer all 5 questions correctly to reach the maximum bonus',
      'Keep this tab visible while it plays',
    ],
    platform: 'Any',
    kind: 'video',
    videoSeconds: 150,
    qualify: [
      { id: 'siq1', prompt: 'Can you watch a 2.5-minute video without leaving this tab?', options: ['Yes', 'No'], allow: [0] },
      { id: 'siq2', prompt: 'Are you 18 years or older?', options: ['Yes', 'No'], allow: [0] },
    ],
    videoId: 'eRsGyueVLvQ',
    videoQuiz: [
      {
        id: 'sintel-1',
        atSecond: 24,
        prompt: 'What is the young dragon’s name in Sintel?',
        options: ['Flint', 'Scales', 'Ember', 'Ash'],
        answer: 1,
      },
      {
        id: 'sintel-2',
        atSecond: 56,
        prompt: 'What is Sintel searching for?',
        options: ['Her dragon companion', 'A treasure chest', 'Her lost sister', 'A magic sword'],
        answer: 0,
      },
      {
        id: 'sintel-3',
        atSecond: 88,
        prompt: 'What kind of creature is Scales?',
        options: ['A wolf', 'A phoenix', 'A dragon', 'A cat'],
        answer: 2,
      },
      {
        id: 'sintel-4',
        atSecond: 116,
        prompt: 'Who created the animated short Sintel?',
        options: ['Blender Foundation', 'Pixar', 'Walt Disney Animation', 'DreamWorks'],
        answer: 0,
      },
      {
        id: 'sintel-5',
        atSecond: 138,
        prompt: 'What genre is Sintel?',
        options: ['Animated fantasy', 'Live-action crime', 'Historical documentary', 'Cooking show'],
        answer: 0,
      },
    ],
    steps: [],
  },
  {
    slug: 'video-quiz-costa-rica',
    title: 'Costa Rica 4K: watch & answer',
    brand: 'Cashcade Studio',
    glyph: '🌿',
    accent: '#f7c948',
    category: 'video',
    payoutCents: 540,
    minutes: 4,
    difficulty: 'Easy',
    tagline: '2-minute 4K nature reel with 4 mid-roll questions — up to $5.40.',
    description:
      'Watch two minutes of a 4K nature reel of Costa Rica and answer four questions during playback. Questions appear automatically, pause the film, and grade on the server before the $3.60 base credit plus bonus.',
    requirements: [
      'Watch the full 120 seconds without seeking',
      'Answer 4 questions during the reel',
      'Keep this tab visible while it plays',
    ],
    platform: 'Any',
    kind: 'video',
    videoSeconds: 120,
    qualify: [
      { id: 'crq1', prompt: 'Can you watch a 2-minute video without leaving this tab?', options: ['Yes', 'No'], allow: [0] },
      { id: 'crq2', prompt: 'Are you 18 years or older?', options: ['Yes', 'No'], allow: [0] },
    ],
    videoId: 'LXb3EKWsInQ',
    videoQuiz: [
      {
        id: 'cr-1',
        atSecond: 20,
        prompt: 'Which country is this 4K nature film about?',
        options: ['Costa Rica', 'Panama', 'Peru', 'Belize'],
        answer: 0,
      },
      {
        id: 'cr-2',
        atSecond: 48,
        prompt: 'Costa Rica is best known for which kind of nature?',
        options: ['Rainforests and volcanoes', 'Ice sheets and tundra', 'Sand dunes only', 'Coral atolls only'],
        answer: 0,
      },
      {
        id: 'cr-3',
        atSecond: 76,
        prompt: 'Who produced this Costa Rica 4K nature reel?',
        options: ['Jacob + Katie Schwarz', 'Blender Foundation', 'Cashcade Studio', 'National Geographic'],
        answer: 0,
      },
      {
        id: 'cr-4',
        atSecond: 102,
        prompt: 'Which scenery is shown in the Costa Rica reel?',
        options: ['Rainforests, volcanoes and beaches', 'Icebergs and polar bears', 'Only city skyscrapers', 'Lunar craters'],
        answer: 0,
      },
    ],
    steps: [],
  },
];

export function findOffer(slug: string): Offer | undefined {
  return OFFERS.find((offer) => offer.slug === slug);
}

/** Strips quiz answer keys before an offer is sent to the browser. */
export function publicOffer(
  offer: Offer,
): Omit<Offer, 'steps' | 'videoQuiz' | 'qualify'> & {
  steps: TaskStep[];
  videoQuiz?: PublicVideoQuiz[];
  qualify?: PublicQualifyQuestion[];
} {
  const { qualify, ...rest } = offer;
  return {
    ...rest,
    qualify: qualify?.map(({ allow: _allow, ...question }) => question),
    steps: offer.steps.map((step) => {
      if (step.type === 'quiz') {
        // The browser only needs options; 'survey' keeps the payload free of answer keys.
        return { id: step.id, type: 'survey' as const, prompt: step.prompt, options: step.options };
      }
      return step;
    }),
    videoQuiz: offer.videoQuiz?.map(({ answer: _answer, ...question }) => question),
  };
}

/**
 * Total time a task is expected to take: every timed wait step plus a real
 * read-through allowance for each question. The runner has the same per-question
 * hold, so the number shown on the card is the time the task actually takes.
 */
export function requiredSeconds(offer: Offer): number {
  const waits = offer.steps.reduce((total, step) => total + (step.type === 'wait' ? step.seconds : 0), 0);
  const questions = offer.steps.filter((step) => step.type !== 'wait').length;
  return waits + questions * QUESTION_SECONDS + (offer.steps.length ? 2 : 0);
}

export const CATEGORY_LABEL: Record<OfferCategory, string> = {
  survey: 'Survey',
  shopping: 'Shopping',
  gaming: 'Game',
  finance: 'Finance',
  apps: 'App',
  video: 'Video',
  daily: 'Daily',
};
