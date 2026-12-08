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
  Smartphone,
  Target,
  Trophy,
} from 'lucide-react';

export type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  exact?: boolean;
  badge?: 'unread' | 'pending' | 'daily';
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

export const ALL_NAV = NAV_GROUPS.flatMap((group) => group.items);

export function isNavActive(pathname: string, href: string, exact?: boolean) {
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}
