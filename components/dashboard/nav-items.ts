import {
  Banknote,
  Bell,
  Coins,
  Gift,
  Handshake,
  History,
  LayoutDashboard,
  LifeBuoy,
  Radio,
  Settings,
  ShieldCheck,
  ShieldHalf,
  Smartphone,
  Target,
  Trophy,
} from 'lucide-react';

export type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  exact?: boolean;
  badge?: 'unread' | 'pending' | 'daily' | 'owner-alerts';
  ownerOnly?: boolean;
};

export type NavGroup = { label: string; items: NavItem[] };

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Earn',
    items: [
      { href: '/dashboard', label: 'Overview', icon: LayoutDashboard, exact: true },
      { href: '/dashboard/offers', label: 'Offers', icon: Gift },
      { href: '/dashboard/rewards', label: 'Rewards', icon: Coins },
      { href: '/dashboard/quests', label: 'Quests', icon: Target, badge: 'daily' },
    ],
  },
  {
    label: 'Money',
    items: [
      { href: '/dashboard/cashout', label: 'Cashout', icon: Banknote },
      { href: '/dashboard/withdrawals', label: 'Withdrawals', icon: History, badge: 'pending' },
    ],
  },
  {
    label: 'Grow',
    items: [
      { href: '/dashboard/leaderboard', label: 'Leaderboard', icon: Trophy },
      { href: '/dashboard/apps', label: 'App tracking', icon: Smartphone },
      { href: '/dashboard/partners', label: 'Partners', icon: Handshake },
    ],
  },
  {
    label: 'Account',
    items: [
      { href: '/dashboard/activity', label: 'Activity', icon: Radio },
      { href: '/dashboard/notifications', label: 'Notifications', icon: Bell, badge: 'unread' },
      { href: '/dashboard/security', label: 'Security', icon: ShieldCheck },
      { href: '/dashboard/settings', label: 'Settings', icon: Settings },
      { href: '/dashboard/support', label: 'Support', icon: LifeBuoy },
    ],
  },
];

/**
 * One entry, so the sidebar still fits every account link. The console itself
 * carries the Users / Reports / IP bans / Mod log tabs.
 * Only rendered for owner/moderator roles.
 */
export const OWNER_NAV: NavGroup = {
  label: 'Owner',
  items: [{ href: '/dashboard/admin', label: 'Owner console', icon: ShieldHalf, ownerOnly: true, badge: 'owner-alerts' }],
};

export const ALL_NAV = [...NAV_GROUPS, OWNER_NAV].flatMap((group) => group.items);

export function canAccessAdmin(role?: string | null) {
  return role === 'owner' || role === 'mod';
}

export function navGroupsFor(role?: string | null): NavGroup[] {
  return canAccessAdmin(role) ? [...NAV_GROUPS, OWNER_NAV] : NAV_GROUPS;
}

export function isNavActive(pathname: string, href: string, exact?: boolean) {
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}
