import { Ban, BellRing, ClipboardCheck, Flag, Mail, ScrollText, ShieldHalf, SlidersHorizontal, Users, Wrench, type IconComponent } from '@/components/icons';

export type AdminSection =
  | 'overview'
  | 'alerts'
  | 'review'
  | 'users'
  | 'emails'
  | 'reports'
  | 'ip-bans'
  | 'audit'
  | 'moderation'
  | 'maintenance';

export type AdminTabAccess = 'staff' | 'admin' | 'maintenance';

export type AdminTabMeta = {
  key: AdminSection;
  href: string;
  label: string;
  shortLabel: string;
  icon: IconComponent;
  access?: AdminTabAccess;
  /** True when the current viewer can see the tab rail item but cannot use it. */
  locked?: boolean;
};

export const ADMIN_TABS: AdminTabMeta[] = [
  { key: 'overview', href: '/dashboard/admin', label: 'Overview', shortLabel: 'Overview', icon: ShieldHalf },
  { key: 'alerts', href: '/dashboard/admin/alerts', label: 'Alerts', shortLabel: 'Alerts', icon: BellRing, access: 'staff' },
  { key: 'review', href: '/dashboard/admin/review', label: 'Review queue', shortLabel: 'Review', icon: ClipboardCheck, access: 'staff' },
  { key: 'moderation', href: '/dashboard/admin/moderation', label: 'Moderation', shortLabel: 'Moderation', icon: SlidersHorizontal, access: 'staff' },
  { key: 'users', href: '/dashboard/admin/users', label: 'Users', shortLabel: 'Users', icon: Users },
  { key: 'emails', href: '/dashboard/admin/emails', label: 'Promo emails', shortLabel: 'Promo', icon: Mail, access: 'admin' },
  { key: 'reports', href: '/dashboard/admin/reports', label: 'Fraud reports', shortLabel: 'Fraud', icon: Flag },
  { key: 'ip-bans', href: '/dashboard/admin/ip-bans', label: 'IP bans', shortLabel: 'IP bans', icon: Ban },
  { key: 'audit', href: '/dashboard/admin/audit', label: 'Mod log', shortLabel: 'Mod log', icon: ScrollText },
  { key: 'maintenance', href: '/dashboard/admin/maintenance', label: 'Maintenance', shortLabel: 'Maintenance', icon: Wrench, access: 'maintenance' },
];

/** Owner/admin accounts can manage user/mod roles, promo emails and site maintenance. */
export function isAdminViewer(role: string | null | undefined): boolean {
  return role === 'owner' || role === 'admin';
}

/** Every tab stays visible; tabs the viewer cannot open are returned with `locked: true`. */
export function tabsFor(role: string | null | undefined, canManageMaintenance: boolean): AdminTabMeta[] {
  const admin = isAdminViewer(role);
  return ADMIN_TABS.map((tab) => {
    const locked =
      tab.access === 'admin'
        ? !admin
        : tab.access === 'maintenance'
          ? !canManageMaintenance
          : false;
    return { ...tab, locked };
  });
}
