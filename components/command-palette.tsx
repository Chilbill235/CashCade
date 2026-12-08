'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Command, Compass, CornerDownLeft, Loader2, Search, Sparkles } from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { ALL_NAV } from '@/components/dashboard/nav-items';
import { enablePush } from '@/lib/push-client';
import { formatCents } from '@/lib/format';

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
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActive(0);
    setOffers(null);
    const timer = setTimeout(() => inputRef.current?.focus(), 30);
    fetch('/api/offers', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : { offers: [] }))
      .then((data) => setOffers((data.offers ?? []).slice(0, 12)))
      .catch(() => setOffers([]));
    return () => clearTimeout(timer);
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const nav: PaletteItem[] = ALL_NAV.map((item) => ({
      id: `nav:${item.href}`,
      label: item.label,
      hint: 'Go to',
      group: 'Navigate',
      glyph: <item.icon className="h-4 w-4" />,
      run: () => router.push(item.href),
    }));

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
          toast(`+${formatCents(data.result.cents)} checked in`, 'success', 'Daily bonus', undefined, 'daily-claim');
          await refresh();
        },
      },
      {
        id: 'action:push',
        label: 'Enable push notifications',
        hint: 'Alerts even when the site is closed',
        group: 'Actions',
        glyph: <Command className="h-4 w-4" />,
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
          const url = `${window.location.origin}/signup?ref=${snapshot.account.referralCode}`;
          await navigator.clipboard.writeText(url).catch(() => undefined);
          toast('Referral link copied.', 'success');
        },
      },
    ];

    const offerItems: PaletteItem[] = (offers ?? []).map((offer) => ({
      id: `offer:${offer.slug}`,
      label: offer.title,
      hint: `${offer.brand} · ${formatCents(offer.payoutCents)}`,
      group: 'Offers',
      glyph: <span className="text-xs">◆</span>,
      run: () => router.push(`/dashboard/offers/${offer.slug}`),
    }));

    const all = [...actions, ...nav, ...offerItems];
    const needle = query.trim().toLowerCase();
    if (!needle) return all.slice(0, 14);
    return all.filter((item) => `${item.label} ${item.hint ?? ''}`.toLowerCase().includes(needle)).slice(0, 14);
  }, [offers, query, router, snapshot, toast, refresh]);

  useEffect(() => {
    setActive(0);
  }, [query]);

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
      className="fixed inset-0 z-[80] flex items-start justify-center bg-ink-950/75 px-4 pt-[10vh] backdrop-blur-sm"
      onMouseDown={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div
        className="w-full max-w-xl animate-pop-in overflow-hidden rounded-2xl border border-white/10 bg-ink-900 shadow-card"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-white/[0.07] px-4 py-3">
          <Search className="h-4 w-4 text-slate-500" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search offers, pages or actions…"
            className="w-full bg-transparent text-sm text-white outline-none placeholder:text-slate-500"
            aria-label="Search commands"
          />
          {busy ? <Loader2 className="h-4 w-4 animate-spin text-mint-300" /> : <kbd className="kbd">esc</kbd>}
        </div>

        <div className="max-h-[56vh] overflow-y-auto p-2">
          {items.length === 0 && (
            <p className="px-3 py-8 text-center text-xs text-slate-500">Nothing matches “{query}”.</p>
          )}
          {items.map((item, index) => {
            const header = item.group !== lastGroup ? item.group : null;
            lastGroup = item.group;
            return (
              <div key={item.id}>
                {header && <p className="px-3 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-600">{header}</p>}
                <button
                  type="button"
                  onMouseEnter={() => setActive(index)}
                  onClick={() => void Promise.resolve(item.run()).finally(onClose)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                    active === index ? 'bg-white/[0.07] text-white' : 'text-slate-300 hover:bg-white/[0.04]'
                  }`}
                >
                  <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${active === index ? 'bg-mint-400/15 text-mint-300' : 'bg-white/[0.04] text-slate-500'}`}>
                    {item.glyph}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium">{item.label}</span>
                    {item.hint && <span className="block truncate text-[10px] text-slate-600">{item.hint}</span>}
                  </span>
                  {active === index && <CornerDownLeft className="h-3.5 w-3.5 text-slate-500" />}
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between border-t border-white/[0.07] px-4 py-2 text-[10px] text-slate-600">
          <span className="flex items-center gap-3">
            <span className="flex items-center gap-1"><kbd className="kbd">↑</kbd><kbd className="kbd">↓</kbd> navigate</span>
            <span className="flex items-center gap-1"><kbd className="kbd">↵</kbd> select</span>
          </span>
          <span className="font-mono">cashcade</span>
        </div>
      </div>
    </div>
  );
}
