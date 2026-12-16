import {
  ALL_SIDEBAR_NAV,
  OWNER_GROUP,
  SIDEBAR_GROUPS,
  canAccessAdmin,
  isNavActive,
  sidebarGroupsFor,
  type SidebarGroup,
  type SidebarNavItem,
} from './sidebar/nav-config';

/** Backwards-compatible aliases for older dashboard imports. */
export type NavItem = SidebarNavItem;
export type NavGroup = SidebarGroup;

export const OWNER_NAV: NavGroup = OWNER_GROUP;
export const NAV_GROUPS: NavGroup[] = SIDEBAR_GROUPS.filter((group) => group.id !== 'owner');
export const ALL_NAV: NavItem[] = ALL_SIDEBAR_NAV;

export { canAccessAdmin, isNavActive, sidebarGroupsFor };

export function navGroupsFor(role?: string | null): NavGroup[] {
  return sidebarGroupsFor(role);
}
