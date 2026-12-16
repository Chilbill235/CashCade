import { Ban, BellRing, Flag, Mail, ScrollText, ShieldHalf, Users, Wrench, type IconComponent } from '@/components/icons';

export type AdminSection =
  | 'overview'
  | 'alerts'
  | 'users'
  | 'emails'
  | 'reports'
  | 'ip-bans'
  | 'audit'
  | 'maintenance';

export type AdminTabMeta = {
  key: AdminSection;
  href: string;
  label: string;
  shortLabel: string;
  icon: IconComponent;
  access?: 'owner' | 'maintenance';
};

export const ADMIN_TABS: AdminTabMeta[] = [
  { key: 'overview', href: '/dashboard/admin', label: 'Overview', shortLabel: 'Overview', icon: ShieldHalf },
  { key: 'alerts', href: '/dashboard/admin/alerts', label: 'Alerts', shortLabel: 'Alerts', icon: BellRing, access: 'owner' },
  { key: 'users', href: '/dashboard/admin/users', label: 'Users', shortLabel: 'Users', icon: Users },
  { key: 'emails', href: '/dashboard/admin/emails', label: 'Promo emails', shortLabel: 'Promo', icon: Mail, access: 'owner' },
  { key: 'reports', href: '/dashboard/admin/reports', label: 'Fraud reports', shortLabel: 'Fraud', icon: Flag },
  { key: 'ip-bans', href: '/dashboard/admin/ip-bans', label: 'IP bans', shortLabel: 'IP bans', icon: Ban },
  { key: 'audit', href: '/dashboard/admin/audit', label: 'Mod log', shortLabel: 'Mod log', icon: ScrollText },
  { key: 'maintenance', href: '/dashboard/admin/maintenance', label: 'Maintenance', shortLabel: 'Maintenance', icon: Wrench, access: 'maintenance' },
];

export function tabsFor(role: string | null | undefined, canManageMaintenance: boolean) {
  const owner = role === 'owner';
  return ADMIN_TABS.filter((tab) => {
    if (tab.access === 'owner') return owner;
    if (tab.access === 'maintenance') return canManageMaintenance;
    return true;
  });
}
