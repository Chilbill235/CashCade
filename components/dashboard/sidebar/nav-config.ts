import {
  Activity,
  BadgeDollarSign,
  Bell,
  Crown,
  Flame,
  Gamepad2,
  Gem,
  Headset,
  Home,
  KeyRound,
  ReceiptText,
  Settings,
  ShieldCheck,
  Smartphone,
  Trophy,
  UsersRound,
  Wallet,
  type IconComponent,
} from '@/components/icons';

export type SidebarTone = 'amber' | 'emerald' | 'teal' | 'violet' | 'sky';

export type SidebarBadgeKey = 'owner-alerts' | 'unread' | 'pending' | 'daily' | 'offers' | 'support';

export type SidebarNavItem = {
  href: string;
  label: string;
  /** Short label shown under the icon in the collapsed 80px rail. */
  shortLabel: string;
  /** One-line helper shown in the collapsed hover/focus tooltip. */
  description: string;
  icon: IconComponent;
  tone: SidebarTone;
  exact?: boolean;
  badge?: SidebarBadgeKey;
  /** Marks an entry that is only shown to owner / moderator accounts. */
  staffOnly?: boolean;
  /** Green "online" dot on the icon well (live support). */
  onlineDot?: boolean;
};

export type SidebarGroup = {
  id: string;
  label: string;
  tone: SidebarTone;
  items: SidebarNavItem[];
};

export type SidebarToneStyle = {
  /** 34x34 icon container classes when the item is not active. */
  well: string;
  /** Icon colour when not active. */
  icon: string;
  /** Group label / divider accent. */
  accentText: string;
  accentDot: string;
};

/**
 * Static class strings so Tailwind's content scanner always keeps them.
 * Each section has a distinct semantic tint, so the collapsed rail is easy to
 * read by colour and spatial memory instead of guessing from grey icons.
 */
export const SIDEBAR_TONES: Record<SidebarTone, SidebarToneStyle> = {
  amber: {
    well: 'bg-gradient-to-br from-amber-400/[0.2] via-amber-500/[0.08] to-amber-500/[0.02] ring-1 ring-inset ring-amber-400/30 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.14)]',
    icon: 'text-amber-300',
    accentText: 'text-amber-300/80',
    accentDot: 'bg-amber-400',
  },
  emerald: {
    well: 'bg-gradient-to-br from-emerald-400/[0.18] via-emerald-500/[0.08] to-emerald-500/[0.02] ring-1 ring-inset ring-emerald-400/25 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12)]',
    icon: 'text-emerald-300',
    accentText: 'text-emerald-300/80',
    accentDot: 'bg-emerald-400',
  },
  teal: {
    well: 'bg-gradient-to-br from-teal-300/[0.18] via-teal-500/[0.08] to-teal-500/[0.02] ring-1 ring-inset ring-teal-300/25 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12)]',
    icon: 'text-teal-300',
    accentText: 'text-teal-300/80',
    accentDot: 'bg-teal-400',
  },
  violet: {
    well: 'bg-gradient-to-br from-violet-400/[0.2] via-violet-500/[0.08] to-violet-500/[0.02] ring-1 ring-inset ring-violet-400/25 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12)]',
    icon: 'text-violet-300',
    accentText: 'text-violet-300/80',
    accentDot: 'bg-violet-400',
  },
  sky: {
    well: 'bg-gradient-to-br from-sky-400/[0.18] via-sky-500/[0.08] to-sky-500/[0.02] ring-1 ring-inset ring-sky-400/25 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12)]',
    icon: 'text-sky-300',
    accentText: 'text-sky-300/80',
    accentDot: 'bg-sky-400',
  },
};

export const SIDEBAR_GROUPS: SidebarGroup[] = [
  {
    id: 'owner',
    label: 'Owner',
    tone: 'amber',
    items: [
      {
        href: '/dashboard/admin',
        label: 'Owner console',
        shortLabel: 'Owner',
        description: 'Moderation, payouts and site controls',
        icon: Crown,
        tone: 'amber',
        badge: 'owner-alerts',
        staffOnly: true,
      },
    ],
  },
  {
    id: 'earn',
    label: 'Earn',
    tone: 'emerald',
    items: [
      {
        href: '/',
        label: 'Home',
        shortLabel: 'Home',
        description: 'Public home page',
        icon: Home,
        tone: 'emerald',
        exact: true,
      },
      {
        href: '/dashboard/offers',
        label: 'Offer wall',
        shortLabel: 'Offers',
        description: 'Paid surveys, app trials and tasks',
        icon: BadgeDollarSign,
        tone: 'emerald',
        badge: 'offers',
      },
      {
        href: '/dashboard/games',
        label: 'Games',
        shortLabel: 'Games',
        description: 'Play skill games for rewards',
        icon: Gamepad2,
        tone: 'emerald',
      },
      {
        href: '/dashboard/rewards',
        label: 'Rewards',
        shortLabel: 'Rewards',
        description: 'Daily bonuses and reward history',
        icon: Gem,
        tone: 'emerald',
      },
      {
        href: '/dashboard/quests',
        label: 'Daily quests',
        shortLabel: 'Quests',
        description: 'Daily check-ins and streak quests',
        icon: Flame,
        tone: 'emerald',
        badge: 'daily',
      },
    ],
  },
  {
    id: 'wallet',
    label: 'Wallet',
    tone: 'teal',
    items: [
      {
        href: '/dashboard/cashout',
        label: 'Cash out',
        shortLabel: 'Cash out',
        description: 'Withdraw crypto via NOWPayments',
        icon: Wallet,
        tone: 'teal',
      },
      {
        href: '/dashboard/withdrawals',
        label: 'Payout history',
        shortLabel: 'History',
        description: 'Track withdrawals and receipts',
        icon: ReceiptText,
        tone: 'teal',
        badge: 'pending',
      },
    ],
  },
  {
    id: 'grow',
    label: 'Grow',
    tone: 'violet',
    items: [
      {
        href: '/dashboard/leaderboard',
        label: 'Leaderboard',
        shortLabel: 'Ranks',
        description: 'Top earners and weekly ranks',
        icon: Trophy,
        tone: 'violet',
      },
      {
        href: '/dashboard/apps',
        label: 'App tracking',
        shortLabel: 'Tracking',
        description: 'Tracked installs and app milestones',
        icon: Smartphone,
        tone: 'violet',
      },
      {
        href: '/dashboard/partners',
        label: 'Partners',
        shortLabel: 'Partners',
        description: 'Referrals and partner program',
        icon: UsersRound,
        tone: 'violet',
      },
    ],
  },
  {
    id: 'account',
    label: 'Account',
    tone: 'sky',
    items: [
      {
        href: '/dashboard/activity',
        label: 'Activity',
        shortLabel: 'Activity',
        description: 'Ledger and account activity feed',
        icon: Activity,
        tone: 'sky',
      },
      {
        href: '/dashboard/notifications',
        label: 'Notifications',
        shortLabel: 'Alerts',
        description: 'Payout, offer and security alerts',
        icon: Bell,
        tone: 'sky',
        badge: 'unread',
      },
      {
        href: '/dashboard/security',
        label: 'Security',
        shortLabel: 'Security',
        description: 'Sessions, devices and two-factor auth',
        icon: KeyRound,
        tone: 'sky',
      },
      {
        href: '/dashboard/settings',
        label: 'Settings',
        shortLabel: 'Settings',
        description: 'Profile and notification preferences',
        icon: Settings,
        tone: 'sky',
      },
      {
        href: '/dashboard/support',
        label: 'Help & support',
        shortLabel: 'Support',
        description: 'Live support chat and tickets',
        icon: Headset,
        tone: 'sky',
        badge: 'support',
        onlineDot: true,
      },
    ],
  },
];

export const OWNER_GROUP: SidebarGroup = SIDEBAR_GROUPS[0];

export function canAccessAdmin(role?: string | null) {
  return role === 'owner' || role === 'admin' || role === 'mod';
}

/** Staff console entry is role-specific: Mod Console for mods, Owner Console for owners/admins. */
function staffGroupFor(role?: string | null): SidebarGroup | null {
  if (!canAccessAdmin(role)) return null;
  const isMod = role === 'mod';
  return {
    ...OWNER_GROUP,
    label: isMod ? 'Mod' : 'Owner',
    tone: isMod ? 'emerald' : 'amber',
    items: [
      {
        ...OWNER_GROUP.items[0],
        label: isMod ? 'Mod Console' : 'Owner Console',
        shortLabel: isMod ? 'Mod' : 'Owner',
        description: isMod
          ? 'Alerts, users, fraud reports, IP bans and mod log'
          : 'Moderation, payouts and site controls',
        icon: isMod ? ShieldCheck : Crown,
        tone: isMod ? 'emerald' : 'amber',
      },
    ],
  };
}

/** Staff tools first, then the regular earn, wallet, grow and account groups. */
export function sidebarGroupsFor(role?: string | null): SidebarGroup[] {
  const staff = staffGroupFor(role);
  return [...(staff ? [staff] : []), ...SIDEBAR_GROUPS.filter((group) => group.id !== 'owner')];
}

export function isNavActive(pathname: string, href: string, exact?: boolean) {
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

export const ALL_SIDEBAR_NAV: SidebarNavItem[] = SIDEBAR_GROUPS.flatMap((group) => group.items);
