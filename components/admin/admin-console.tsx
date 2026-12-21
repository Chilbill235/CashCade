'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AlertTriangle, Check, Lock, X } from '@/components/icons';
import type { AdminSummary } from '@/lib/admin';
import type { OwnerAlert } from '@/lib/alerts';
import { AdminHeaderBanner } from './admin-header-banner';
import { AdminTabRail } from './admin-tab-rail';
import { AdminOverviewTab } from './admin-overview-tab';
import { AdminAlertsTab } from './admin-alerts-tab';
import { AdminUsersTab } from './admin-users-tab';
import { AdminPromoEmailsTab } from './admin-promo-emails-tab';
import { AdminFraudTab } from './admin-fraud-tab';
import { AdminIpBansTab } from './admin-ip-bans-tab';
import { AdminModLogTab } from './admin-mod-log-tab';
import { AdminMaintenanceTab } from './admin-maintenance-tab';
import { AdminReviewTab } from './admin-review-tab';
import { AdminModerationTab } from './admin-moderation-tab';
import { DEFAULT_MODERATION_SETTINGS } from '@/lib/moderation-defaults';
import { UserInspectorDrawer, type DrawerTarget } from './user-inspector-drawer';
import { PayoutAuthBanner } from './payout-auth-banner';
import { tabsFor, type AdminSection } from './admin-tabs';

export type { AdminSection } from './admin-tabs';

const ALL_KEYS: AdminSection[] = [
  'overview',
  'alerts',
  'review',
  'users',
  'emails',
  'reports',
  'ip-bans',
  'moderation',
  'audit',
  'maintenance',
];

export function AdminConsole({
  initial,
  section,
  role,
  viewerId,
  canAdjustBalances,
  canManageMaintenance = false,
}: {
  initial: AdminSummary;
  section: AdminSection;
  role: string;
  viewerId?: string;
  canAdjustBalances?: boolean;
  canManageMaintenance?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const canManageRoles = role === 'owner' || role === 'admin';
  const isOwner = role === 'owner';
  const canAdjust = canAdjustBalances ?? canManageRoles;
  const [data, setData] = useState<AdminSummary>(initial);
  const [activeSection, setActiveSection] = useState<AdminSection>(section);
  const [query, setQuery] = useState(initial.search);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [lastRefreshedAt, setLastRefreshedAt] = useState(initial.generatedAt);
  const [drawerTarget, setDrawerTarget] = useState<DrawerTarget | null>(null);
  const [ipParam, setIpParam] = useState<string | null>(null);
  const [focusIpForm, setFocusIpForm] = useState(false);

  const queryRef = useRef(query);
  queryRef.current = query;
  const allowedTabs = useMemo(() => tabsFor(role, canManageMaintenance), [role, canManageMaintenance]);
  const allowedKeys = useMemo(() => new Set(allowedTabs.map((tab) => tab.key)), [allowedTabs]);
  const unlockedKeys = useMemo(() => new Set(allowedTabs.filter((tab) => !tab.locked).map((tab) => tab.key)), [allowedTabs]);

  // Keep the tab in sync when navigating between /dashboard/admin subroutes.
  useEffect(() => {
    if (allowedKeys.has(section)) setActiveSection(section);
  }, [section, allowedKeys]);

  // Deep links: ?tab=, ?user=, ?ip=, ?focus=ip
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab');
    if (tab && ALL_KEYS.includes(tab as AdminSection) && allowedKeys.has(tab as AdminSection)) {
      setActiveSection(tab as AdminSection);
    }
    const user = params.get('user');
    if (user) setDrawerTarget({ userId: user });
    const ip = params.get('ip');
    if (ip) {
      setIpParam(ip);
      setFocusIpForm(true);
      if (!tab && !pathname.includes('/ip-bans')) {
        setActiveSection('ip-bans');
      }
    }
    if (params.get('focus') === 'ip') {
      setFocusIpForm(true);
      if (!tab && !pathname.includes('/ip-bans')) setActiveSection('ip-bans');
    }
    // Runs once on mount for deep links.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Browser back/forward restores the tab from the query string.
  useEffect(() => {
    function onPop() {
      const tab = new URLSearchParams(window.location.search).get('tab');
      if (tab && ALL_KEYS.includes(tab as AdminSection) && allowedKeys.has(tab as AdminSection)) {
        setActiveSection(tab as AdminSection);
      } else if (!tab && allowedKeys.has('overview')) {
        setActiveSection('overview');
      }
    }
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [allowedKeys]);

  const loadSummary = useCallback(async (silent = false, q?: string) => {
    if (!silent) setRefreshing(true);
    try {
      const term = q ?? queryRef.current;
      const response = await fetch(`/api/admin/summary?q=${encodeURIComponent(term)}`, { cache: 'no-store' });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (!silent) setError(json?.error ?? 'Could not refresh the console.');
        return;
      }
      setData(json as AdminSummary);
      setLastRefreshedAt(new Date().toISOString());
    } catch {
      if (!silent) setError('Network error while refreshing the console.');
    } finally {
      if (!silent) window.setTimeout(() => setRefreshing(false), 500);
    }
  }, []);

  // Live updates: owner alert feed + staff moderation events.
  useEffect(() => {
    const onOwnerAlert = () => void loadSummary(true);
    const onMaintenance = () => void loadSummary(true);
    window.addEventListener('cashcade:owner-alert', onOwnerAlert);
    window.addEventListener('cashcade:admin-refresh', onOwnerAlert);
    window.addEventListener('cashcade:maintenance-changed', onMaintenance);
    return () => {
      window.removeEventListener('cashcade:owner-alert', onOwnerAlert);
      window.removeEventListener('cashcade:admin-refresh', onOwnerAlert);
      window.removeEventListener('cashcade:maintenance-changed', onMaintenance);
    };
  }, [loadSummary]);

  // Optional 10-second auto refresh, paused while the tab is hidden.
  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void loadSummary(true);
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, loadSummary]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!error) return;
    const timer = window.setTimeout(() => setError(null), 9000);
    return () => window.clearTimeout(timer);
  }, [error]);

  const selectSection = useCallback(
    (next: AdminSection) => {
      if (!allowedKeys.has(next)) return;
      setActiveSection(next);
      const url = next === 'overview' ? '/dashboard/admin' : `/dashboard/admin?tab=${next}`;
      window.history.replaceState(null, '', url);
    },
    [allowedKeys],
  );

  const searchUsers = useCallback(async (term: string) => {
    setQuery(term);
    queryRef.current = term;
    setSearching(true);
    try {
      const response = await fetch(`/api/admin/summary?q=${encodeURIComponent(term)}`, { cache: 'no-store' });
      const json = await response.json().catch(() => ({}));
      if (response.ok) {
        setData(json as AdminSummary);
        setLastRefreshedAt(new Date().toISOString());
      } else {
        setError(json?.error ?? 'Search failed.');
      }
    } catch {
      setError('Search failed.');
    } finally {
      setSearching(false);
    }
  }, []);

  async function runAction(body: Record<string, unknown>, successText: string) {
    const key = `${String(body.action)}${String(body.accountId ?? body.progressId ?? body.ip ?? body.deviceId ?? '')}`;
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch('/api/admin/actions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...body, search: queryRef.current }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(json?.error ?? 'That action failed.');
        return false;
      }
      if (json?.summary) {
        setData(json.summary as AdminSummary);
        setLastRefreshedAt(new Date().toISOString());
      }
      setNotice(successText);
      router.refresh();
      return true;
    } catch {
      setError('Network error — nothing was changed.');
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function markAlertsRead(ids?: number[]) {
    setBusy('alerts');
    setError(null);
    try {
      const response = await fetch('/api/admin/alerts', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(ids?.length ? { ids } : {}),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(json?.error ?? 'Could not update alerts.');
        return;
      }
      setData((prev) => ({
        ...prev,
        alerts: (json.alerts as OwnerAlert[]) ?? prev.alerts,
        alertCount: json.alertCount ?? { unread: 0, total: prev.alertCount.total },
      }));
      setNotice(ids?.length ? 'Alert marked read.' : 'All owner alerts marked read.');
    } catch {
      setError('Network error — alerts were not updated.');
    } finally {
      setBusy(null);
    }
  }

  async function clearAlerts(ids?: number[]) {
    setBusy('alerts');
    setError(null);
    try {
      const response = await fetch('/api/admin/alerts', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(ids?.length ? { ids } : {}),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(json?.error ?? 'Could not archive alerts.');
        return;
      }
      setData((prev) => ({
        ...prev,
        alerts: (json.alerts as OwnerAlert[]) ?? [],
        alertCount: json.alertCount ?? { unread: 0, total: 0 },
      }));
      setNotice(ids?.length ? 'Selected alerts dismissed.' : 'Owner alerts cleared.');
    } catch {
      setError('Network error — alerts were not cleared.');
    } finally {
      setBusy(null);
    }
  }

  function handleRefresh() {
    setRefreshing(true);
    void loadSummary(false).then(() => router.refresh());
  }

  function openUsersByIp(ip: string) {
    setQuery(ip);
    queryRef.current = ip;
    void searchUsers(ip);
    selectSection('users');
  }

  const hasAccessToCurrent = unlockedKeys.has(activeSection);

  return (
    <div className="admin-console mx-auto w-full max-w-7xl space-y-3.5 overflow-x-clip">
      <AdminHeaderBanner
        role={role}
        maintenanceEnabled={data.maintenance.enabled}
        maintenanceEndsAt={data.maintenance.endsAt}
        refreshing={refreshing}
        lastRefreshedAt={lastRefreshedAt}
        autoRefresh={autoRefresh}
        onRefresh={handleRefresh}
        onToggleAutoRefresh={() => setAutoRefresh((value) => !value)}
        onOpenMaintenance={() => selectSection('maintenance')}
      />

      <AdminTabRail
        tabs={allowedTabs}
        active={activeSection}
        onSelect={selectSection}
        alertCount={data.alertCount.unread}
        reportCount={data.reports.filter((report) => report.status === 'open' || report.status === 'investigating').length}
        reviewCount={data.offerReviews?.length ?? 0}
        ipBanCount={data.ipBans.length}
      />

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5"
        >
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-rose-500/15 text-rose-300">
            <AlertTriangle className="h-3.5 w-3.5" />
          </span>
          <p className="min-w-0 flex-1 break-words text-[12px] leading-relaxed text-rose-300">{error}</p>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss error"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-rose-300/70 hover:bg-rose-500/10 hover:text-rose-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2.5"
        >
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-emerald-500/15 text-emerald-300">
            <Check className="h-3.5 w-3.5" />
          </span>
          <p className="min-w-0 flex-1 break-words text-[12px] leading-relaxed text-emerald-100">{notice}</p>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss confirmation"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-emerald-300/70 hover:bg-emerald-500/10 hover:text-emerald-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {isOwner && <PayoutAuthBanner />}

      {!hasAccessToCurrent ? (
        <div className="rounded-2xl border border-white/[0.07] bg-[#0E1117] p-8 text-center">
          <span className="mx-auto grid h-10 w-10 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-slate-400">
            <Lock className="h-5 w-5" />
          </span>
          <p className="mt-2 text-sm font-semibold text-white">This section is restricted</p>
          <p className="mt-1 text-xs text-slate-500">
            {activeSection === 'emails' ? 'Promo emails are available to owners and admins only.' : 'Maintenance controls are available to owners, admins and senior moderators only.'}
          </p>
          <span className="pill mt-3 border-amber-500/30 bg-amber-500/10 text-amber-300">
            <Lock className="h-3 w-3" /> Owner / Admin only
          </span>
        </div>
      ) : activeSection === 'overview' ? (
        <AdminOverviewTab
          data={data}
          busy={busy}
          onNavigate={selectSection}
          onOpenUser={setDrawerTarget}
          onMarkRead={markAlertsRead}
          onClearAlerts={() => clearAlerts()}
          onRefreshStaff={() => loadSummary(false)}
        />
      ) : activeSection === 'alerts' ? (
        <AdminAlertsTab
          data={data}
          busy={busy}
          onMarkRead={markAlertsRead}
          onClearAlerts={clearAlerts}
          onOpenUser={setDrawerTarget}
        />
      ) : activeSection === 'review' ? (
        <AdminReviewTab
          data={data}
          busy={busy}
          runAction={runAction}
          onOpenUser={setDrawerTarget}
        />
      ) : activeSection === 'moderation' ? (
        <AdminModerationTab
          role={role}
          initial={data.moderation ?? DEFAULT_MODERATION_SETTINGS}
          bot={data.bot ?? null}
          runAction={runAction}
        />
      ) : activeSection === 'users' ? (
        <AdminUsersTab
          data={data}
          query={query}
          searching={searching}
          canManageRoles={canManageRoles}
          onSearch={(term) => void searchUsers(term)}
          onOpenUser={setDrawerTarget}
          onRefresh={() => void loadSummary(false)}
        />
      ) : activeSection === 'emails' ? (
        <AdminPromoEmailsTab />
      ) : activeSection === 'reports' ? (
        <AdminFraudTab
          data={data}
          busy={busy}
          onOpenUser={setDrawerTarget}
          runAction={runAction}
        />
      ) : activeSection === 'ip-bans' ? (
        <AdminIpBansTab
          data={data}
          busy={busy}
          canManageRoles={isOwner}
          initialIp={ipParam}
          focusForm={focusIpForm}
          onSearchUsersByIp={openUsersByIp}
          runAction={runAction}
        />
      ) : activeSection === 'audit' ? (
        <AdminModLogTab data={data} onOpenUser={setDrawerTarget} />
      ) : activeSection === 'maintenance' ? (
        <AdminMaintenanceTab data={data} refreshSummary={(silent) => loadSummary(silent ?? true)} />
      ) : null}

      <UserInspectorDrawer
        target={drawerTarget}
        viewerRole={role}
        viewerId={viewerId}
        canAdjustBalances={canAdjust}
        onClose={() => setDrawerTarget(null)}
        runAction={runAction}
        refreshSummary={(silent) => loadSummary(silent ?? true)}
      />
    </div>
  );
}
