export type NotificationView = {
  id: string;
  type: string;
  title: string;
  body: string;
  url: string | null;
  icon: string | null;
  priority: string;
  readAt: string | null;
  createdAt: string;
  /** Set for sign-in approval prompts, so Approve/Deny can render in-app. */
  approvalId?: string | null;
};

export type WalletAccount = {
  id: string;
  username: string;
  email: string;
  avatarSeed: string;
  country: string | null;
  referralCode: string;
  streakDays: number;
  memberSince: string;
  status: string;
  statusReason: string | null;
  /** End of a temporary ban/freeze/suspension/timeout; null when permanent or active. */
  statusUntil: string | null;
  /** Live role, so a promotion/demotion updates navigation without a reload. */
  role: string;
  /** False for Google sign-ups until they choose a password. */
  passwordSet: boolean;
};

export type LevelInfo = {
  level: number;
  title: string;
  perk: string;
  xp: number;
  nextXp: number | null;
  nextTitle: string | null;
  progress: number;
  xpToNext: number;
};

export type CashoutRuleView = {
  minCents: number;
  firstCashout: boolean;
  /** True for the owner account: no minimum and no first-cashout gate. */
  ownerBypass: boolean;
  percent: number;
  percentMinCents: number;
  label: string;
  detail: string;
};

export type WalletSnapshot = {
  account: WalletAccount;
  balanceCents: number;
  lifetimeEarnedCents: number;
  totalCashedOutCents: number;
  cashoutCount: number;
  /** Personal 7-day earnings target in cents; 0 when unset. */
  weeklyGoalCents: number;
  level: LevelInfo;
  cashoutRule: CashoutRuleView;
  /** Unread owner-console alerts (owners only, 0 for everyone else). */
  adminUnread: number;
  /** Unread support replies on the account's open tickets. */
  supportUnread: number;
  stats: {
    todayCents: number;
    weekCents: number;
    offersCompleted: number;
    pendingWithdrawals: number;
    unread: number;
    offersAvailable: number;
    dailyAvailable: boolean;
  };
  series: Array<{ date: string; cents: number }>;
  notifications: NotificationView[];
  serverTime: string;
  providers: {
    nowpayments: boolean;
    push: boolean;
    demoPayouts: boolean;
    database: boolean;
  };
};
