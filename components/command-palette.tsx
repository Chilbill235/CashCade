'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Ban,
  BellRing,
  Compass,
  CornerDownLeft,
  Flag,
  Globe,
  Loader2,
  Mail,
  Search,
  ShieldHalf,
  Sparkles,
  Ticket,
  User as UserIcon,
  Wallet,
  Wrench,
} from '@/components/icons';
import { useLive } from '@/components/live-provider';
import { canAccessAdmin, sidebarGroupsFor } from '@/components/dashboard/nav-items';
import { tabsFor } from '@/components/admin/admin-tabs';
import { enablePush } from '@/lib/push-client';
import { formatCents, shortId } from '@/lib/format';
import type { AdminSearchResults } from '@/lib/admin';

type OfferRow = { slug: string; title: string; payoutCents: number; brand: string };

type PaletteItem = {
  id: string;
  label: string;
  hint?: string;
  group: string;
  glyph: React.ReactNode;
  run: () => void | Promise<void>;
};

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const { snapshot, refresh, toast } = useLive();
  const [query, setQuery] = useState('');
  const [offers, setOffers] = useState<OfferRow[] | null>(null);
  const [results, setResults] = useState<AdminSearchResults | null>(null);
  const [searching, setSearching] = useState(false);
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const role = snapshot.account.role || 'user';
  const staff = canAccessAdmin(role);
  const isOwner = role === 'owner';
  const adminAccess = role === 'owner' || role === 'admin';
  const consoleLabel = role === 'mod' ? 'Mod Console' : 'Owner Console';

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActive(0);
    setOffers(null);
    setResults(null);
    setSearching(false);
    const timer = setTimeout(() => inputRef.current?.focus(), 30);
    fetch('/api/offers', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : { offers: [] }))
      .then((data) => setOffers((data.offers ?? []).slice(0, 12)))
      .catch(() => setOffers([]));
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open || !staff) return;
    const needle = query.trim();
    if (needle.length < 2) {
      setResults(null);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(() => {
      fetch(`/api/admin/search?q=${encodeURIComponent(needle)}`, { cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : null))
        .then((data: AdminSearchResults | null) => {
          if (!cancelled) setResults(data);
        })
        .catch(() => {
          if (!cancelled) setResults(null);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, query, staff]);

  const items = useMemo<PaletteItem[]>(() => {
    const nav: PaletteItem[] = sidebarGroupsFor(role)
      .flatMap((group) => group.items)
      .map((item) => ({
        id: `nav:${item.href}`,
        label: item.label,
        hint: 'Go to',
        group: 'Quick navigation',
        glyph: <item.icon className="h-4 w-4" />,
        run: () => router.push(item.href),
      }));

    const adminNav: PaletteItem[] = staff
      ? tabsFor(role, adminAccess)
          .filter((tab) => !tab.locked)
          .map((tab) => ({
            id: `admin:${tab.key}`,
            label: `${consoleLabel} · ${tab.label}`,
            hint: 'Staff workspace',
            group: 'Quick navigation',
            glyph: <tab.icon className={`h-4 w-4 ${role === 'mod' ? 'text-emerald-300' : 'text-amber-300'}`} />,
            run: () => router.push(tab.key === 'overview' ? '/dashboard/admin' : `/dashboard/admin?tab=${tab.key}`),
          }))
      : [];

    const actions: PaletteItem[] = [
      {
        id: 'action:tour',
        label: 'Take the guided walkthrough',
        hint: 'From first offer to first cashout',
        group: 'Actions',
        glyph: <Compass className="h-4 w-4" />,
        run: () => {
          window.dispatchEvent(new CustomEvent('cashcade:tour:start'));
        },
      },
      {
        id: 'action:cashout',
        label: 'Request a crypto cashout',
        hint: `${formatCents(snapshot.balanceCents)} available`,
        group: 'Actions',
        glyph: <ArrowRight className="h-4 w-4" />,
        run: () => router.push('/dashboard/cashout'),
      },
      {
        id: 'action:daily',
        label: snapshot.stats.dailyAvailable ? 'Claim daily check-in' : 'Daily check-in already claimed',
        hint: snapshot.stats.dailyAvailable ? 'Bonus balance credit' : 'Resets at midnight UTC',
        group: 'Actions',
        glyph: <Sparkles className="h-4 w-4" />,
        run: async () => {
          if (!snapshot.stats.dailyAvailable) {
            toast('Already claimed today. Come back tomorrow.', 'info');
            return;
          }
          const response = await fetch('/api/rewards/daily', { method: 'POST' });
          const data = await response.json().catch(() => ({}));
          if (!response.ok) {
            toast(data?.error ?? 'Claim failed.', 'error');
            return;
          }
          toast(`+${formatCents(data.result.cents)} checked in`, 'success', 'Daily bonus', undefined, 'daily-claim', false, 'reward');
          await refresh();
        },
      },
      {
        id: 'action:push',
        label: 'Enable push notifications',
        hint: 'Alerts even when the site is closed',
        group: 'Actions',
        glyph: <BellRing className="h-4 w-4" />,
        run: async () => {
          setBusy(true);
          const result = await enablePush();
          setBusy(false);
          toast(result.message, result.ok ? 'success' : 'error');
          await refresh();
        },
      },
      {
        id: 'action:referral',
        label: 'Copy referral link',
        hint: snapshot.account.referralCode,
        group: 'Actions',
        glyph: <ArrowRight className="h-4 w-4" />,
        run: async () => {
          const url = `${window.location.origin}/join/${snapshot.account.referralCode}`;
          await navigator.clipboard.writeText(url).catch(() => undefined);
          toast('Referral link copied.', 'success');
        },
      },
    ];

    const staffActions: PaletteItem[] = staff
      ? [
          ...(isOwner
            ? [
                {
                  id: 'staff:mark-read',
                  label: 'Mark all owner alerts read',
                  hint: 'Clears the unread badge',
                  group: 'Staff actions',
                  glyph: <BellRing className="h-4 w-4 text-amber-300" />,
                  run: async () => {
                    const response = await fetch('/api/admin/alerts', {
                      method: 'POST',
                      headers: { 'content-type': 'application/json' },
                      body: JSON.stringify({}),
                    });
                    const data = await response.json().catch(() => ({}));
                    if (!response.ok) {
                      toast(data?.error ?? 'Could not mark alerts read.', 'error');
                      return;
                    }
                    toast('Owner alerts marked read.', 'success');
                    await refresh();
                  },
                } satisfies PaletteItem,
                {
                  id: 'staff:promo',
                  label: 'Open new promo email',
                  hint: 'Campaign composer',
                  group: 'Staff actions',
                  glyph: <Mail className="h-4 w-4 text-amber-300" />,
                  run: () => router.push('/dashboard/admin/emails'),
                } satisfies PaletteItem,
              ]
            : []),
          {
            id: 'staff:maintenance',
            label: 'Toggle maintenance mode',
            hint: 'Owner & senior moderator control',
            group: 'Staff actions',
            glyph: <Wrench className="h-4 w-4 text-amber-300" />,
            run: async () => {
              const current = await fetch('/api/admin/maintenance', { cache: 'no-store' });
              const data = await current.json().catch(() => ({}));
              if (!current.ok) {
                toast(data?.error ?? 'Maintenance controls are not available.', 'error');
                return;
              }
              const next = !data.enabled;
              if (next && !window.confirm('Turn on maintenance mode for all regular users?')) return;
              const response = await fetch('/api/admin/maintenance', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ enabled: next }),
              });
              const saved = await response.json().catch(() => ({}));
              if (!response.ok) {
                toast(saved?.error ?? 'Could not change maintenance mode.', 'error');
                return;
              }
              toast(next ? 'Maintenance mode is ON.' : 'Maintenance mode is OFF.', next ? 'info' : 'success');
              await refresh();
              router.refresh();
            },
          } satisfies PaletteItem,
          {
            id: 'staff:ban-ip',
            label: 'Ban an IP address',
            hint: 'Open the IP bans form',
            group: 'Staff actions',
            glyph: <Ban className="h-4 w-4 text-amber-300" />,
            run: () => router.push('/dashboard/admin/ip-bans?focus=ip'),
          } satisfies PaletteItem,
          {
            id: 'staff:support',
            label: 'Open live support desk',
            hint: 'Ticket queue',
            group: 'Staff actions',
            glyph: <ShieldHalf className="h-4 w-4 text-amber-300" />,
            run: () => router.push('/dashboard/support'),
          } satisfies PaletteItem,
        ]
      : [];

    const offerItems: PaletteItem[] = (offers ?? []).map((offer) => ({
      id: `offer:${offer.slug}`,
      label: offer.title,
      hint: `${offer.brand} · ${formatCents(offer.payoutCents)}`,
      group: 'Offers',
      glyph: <span className="text-xs">◆</span>,
      run: () => router.push(`/dashboard/offers/${offer.slug}`),
    }));

    const liveItems: PaletteItem[] = [];
    if (results) {
      for (const user of results.users) {
        liveItems.push({
          id: `user:${user.id}`,
          label: user.username,
          hint: `${user.email} · ${formatCents(user.balanceCents)} · ${user.status}`,
          group: 'Users',
          glyph: <UserIcon className="h-4 w-4 text-emerald-300" />,
          run: () => router.push(`/dashboard/admin/users?user=${user.id}`),
        });
      }
      for (const withdrawal of results.withdrawals) {
        liveItems.push({
          id: `withdrawal:${withdrawal.id}`,
          label: `${formatCents(withdrawal.amountCents)} · ${withdrawal.currency}`,
          hint: `#${shortId(withdrawal.id)} ${withdrawal.username ? `· ${withdrawal.username}` : ''} · ${withdrawal.status}`,
          group: 'Withdrawals',
          glyph: <Wallet className="h-4 w-4 text-sky-300" />,
          run: () => router.push(`/dashboard/withdrawals/${withdrawal.id}`),
        });
      }
      for (const entry of results.ips) {
        liveItems.push({
          id: `ip:${entry.ip}`,
          label: entry.ip,
          hint: `${entry.accounts} account${entry.accounts === 1 ? '' : 's'} · ${entry.banned ? 'Banned' : 'Not banned'}`,
          group: 'IP addresses',
          glyph: <Globe className="h-4 w-4 text-rose-300" />,
          run: () => router.push(`/dashboard/admin/ip-bans?ip=${encodeURIComponent(entry.ip)}`),
        });
      }
      for (const ticket of results.tickets) {
        liveItems.push({
          id: `ticket:${ticket.id}`,
          label: `#${ticket.ticketNumber ?? shortId(ticket.id)} · ${ticket.subject}`,
          hint: `${ticket.status.replace(/_/g, ' ')} · ${ticket.username ?? 'Guest'}`,
          group: 'Support tickets',
          glyph: <Ticket className="h-4 w-4 text-violet-300" />,
          run: () => router.push(`/dashboard/support?ticket=${ticket.id}`),
        });
      }
    }

    const all = [...liveItems, ...staffActions, ...actions, ...adminNav, ...nav, ...offerItems];
    const needle = query.trim().toLowerCase();
    if (!needle) {
      const base = [...staffActions.slice(0, 2), ...actions, ...adminNav, ...nav];
      return base.slice(0, 16);
    }
    if (staff && needle.length >= 2) {
      // Live matches lead; keep quick navigation only when it matches.
      const matchingStatic = all.slice(liveItems.length).filter((item) =>
        `${item.label} ${item.hint ?? ''}`.toLowerCase().includes(needle),
      );
      return [...liveItems, ...matchingStatic].slice(0, 20);
    }
    return all
      .filter((item) => `${item.label} ${item.hint ?? ''}`.toLowerCase().includes(needle))
      .slice(0, 16);
  }, [offers, query, router, snapshot, toast, refresh, results, staff, isOwner]);

  useEffect(() => {
    setActive(0);
  }, [query, results]);

  useEffect(() => {
    if (active >= items.length) setActive(0);
  }, [active, items.length]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActive((index) => Math.min(items.length - 1, index + 1));
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActive((index) => Math.max(0, index - 1));
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        const item = items[active];
        if (item) void Promise.resolve(item.run()).finally(onClose);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, items, active, onClose]);

  if (!open) return null;

  let lastGroup = '';

  return (
    <div
      className="fixed inset-0 z-[80] flex items-start justify-center bg-black/70 px-3 pt-[8vh] backdrop-blur-md sm:px-4 sm:pt-[10vh]"
      onMouseDown={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div
        className="w-full max-w-xl animate-pop-in overflow-hidden rounded-2xl border border-white/10 bg-[#0B0E14] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.95)]"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-white/[0.07] px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-slate-500" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={staff ? 'Search users, payouts, IPs, tickets or pages…' : 'Search offers, pages or actions…'}
            className="min-h-[36px] w-full min-w-0 bg-transparent text-sm text-white outline-none placeholder:text-slate-500"
            aria-label="Search commands"
          />
          {searching || busy ? <Loader2 className="h-4 w-4 animate-spin text-emerald-300" /> : <kbd className="kbd shrink-0">esc</kbd>}
        </div>

        <div className="max-h-[56vh] overflow-y-auto overscroll-contain p-2">
          {items.length === 0 && !searching && (
            <p className="px-3 py-8 text-center text-xs text-slate-500">Nothing matches “{query}”.</p>
          )}
          {searching && items.length === 0 && (
            <p className="flex items-center justify-center gap-2 px-3 py-8 text-center text-xs text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Searching live database…
            </p>
          )}
          {items.map((item, index) => {
            const header = item.group !== lastGroup ? item.group : null;
            lastGroup = item.group;
            return (
              <div key={item.id}>
                {header && (
                  <p className="flex items-center gap-1.5 px-3 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-600">
                    {header === 'Staff actions' && <Flag className="h-3 w-3 text-amber-300/70" />}
                    {header}
                  </p>
                )}
                <button
                  type="button"
                  onMouseEnter={() => setActive(index)}
                  onClick={() => void Promise.resolve(item.run()).finally(onClose)}
                  className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                    active === index ? 'bg-white/[0.07] text-white' : 'text-slate-300 hover:bg-white/[0.04]'
                  }`}
                >
                  <span
                    className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${
                      active === index ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/[0.04] text-slate-500'
                    }`}
                  >
                    {item.glyph}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium">{item.label}</span>
                    {item.hint && <span className="block truncate text-[10px] tabular-nums text-slate-600">{item.hint}</span>}
                  </span>
                  {active === index && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-slate-500" />}
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between border-t border-white/[0.07] px-4 py-2.5 text-[10px] text-slate-600">
          <span className="flex items-center gap-3">
            <span className="flex items-center gap-1"><kbd className="kbd">↑</kbd><kbd className="kbd">↓</kbd> navigate</span>
            <span className="flex items-center gap-1"><kbd className="kbd">↵</kbd> select</span>
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="kbd">⌘K</kbd>
            <span>toggle</span>
          </span>
        </div>
      </div>
    </div>
  );
}
