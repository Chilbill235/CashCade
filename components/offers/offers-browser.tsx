'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Bookmark, BookmarkCheck, Check, Filter, Loader2, Lock, Search, SlidersHorizontal } from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { Badge, Empty } from '@/components/ui';
import { CATEGORY_FILTERS, CATEGORY_LABEL, DIFFICULTY_TONE, type OfferSummary } from '@/lib/offer-ui';
import { formatCents } from '@/lib/format';
import { DailyReset } from '@/components/ui/live-time';

type Sort = 'payout' | 'fastest' | 'easiest';

export function OffersBrowser() {
  const { tick } = useLive();
  const [offers, setOffers] = useState<OfferSummary[] | null>(null);
  const [category, setCategory] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('payout');
  const [hideDone, setHideDone] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const filtersReady = useRef(false);

  // Filters live in the URL so a shared link, a refresh or the back button all
  // land on the same view instead of resetting the wall.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const cat = params.get('cat');
    if (cat) setCategory(cat);
    const q = params.get('q');
    if (q) setQuery(q);
    const nextSort = params.get('sort');
    if (nextSort === 'fastest' || nextSort === 'easiest' || nextSort === 'payout') setSort(nextSort);
    if (params.get('done') === '1') setHideDone(true);
    if (params.get('saved') === '1') setSavedOnly(true);
    filtersReady.current = true;
  }, []);

  useEffect(() => {
    if (!filtersReady.current) return;
    const params = new URLSearchParams();
    if (category !== 'all') params.set('cat', category);
    if (query.trim()) params.set('q', query.trim());
    if (sort !== 'payout') params.set('sort', sort);
    if (hideDone) params.set('done', '1');
    if (savedOnly) params.set('saved', '1');
    const search = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${search ? `?${search}` : ''}`);
  }, [category, query, sort, hideDone, savedOnly]);

  useEffect(() => {
    let active = true;
    fetch('/api/offers', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : { offers: [] }))
      .then((data) => {
        if (active) setOffers(data.offers ?? []);
      })
      .catch(() => {
        if (active) setOffers([]);
      });
    return () => {
      active = false;
    };
  }, [tick]);

  const filtered = useMemo(() => {
    if (!offers) return [];
    const list = offers.filter((offer) => {
      if (category !== 'all' && offer.category !== category) return false;
      if (hideDone && (offer.completed || offer.locked)) return false;
      if (savedOnly && !offer.saved) return false;
      if (query) {
        const haystack = `${offer.title} ${offer.brand} ${offer.tagline}`.toLowerCase();
        if (!haystack.includes(query.toLowerCase())) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      if (sort === 'fastest') return a.minutes - b.minutes;
      if (sort === 'easiest') {
        const rank = { Easy: 0, Medium: 1, Hard: 2 } as Record<string, number>;
        return (rank[a.difficulty] ?? 1) - (rank[b.difficulty] ?? 1);
      }
      return b.payoutCents - a.payoutCents;
    });
  }, [offers, category, query, sort, hideDone, savedOnly]);

  async function toggleSaved(offer: OfferSummary) {
    const next = !offer.saved;
    setOffers((prev) => prev?.map((item) => (item.slug === offer.slug ? { ...item, saved: next } : item)) ?? prev);
    const response = await fetch('/api/saved-offers', {
      method: next ? 'POST' : 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ slug: offer.slug }),
    }).catch(() => null);
    if (!response?.ok) {
      setOffers((prev) => prev?.map((item) => (item.slug === offer.slug ? { ...item, saved: !next } : item)) ?? prev);
    }
  }

  const totalValue = filtered.reduce((sum, offer) => sum + offer.payoutCents, 0);

  return (
    <div className="space-y-5">
      <div
        data-tour="offers-toolbar"
        className="sticky top-[calc(env(safe-area-inset-top)+3.5rem)] z-20 rounded-2xl border border-white/[0.07] bg-ink-900/95 p-3.5 shadow-card sm:top-[calc(env(safe-area-inset-top)+4rem)] sm:p-4 lg:static lg:bg-white/[0.025] lg:shadow-none lg:backdrop-blur-none"
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search offers, brands or tasks…"
              className="input pl-10"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <div className="relative col-span-2 sm:col-span-1">
              <SlidersHorizontal className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value as Sort)}
                className="input appearance-none py-2 pl-8 pr-8 text-xs"
              >
                <option value="payout">Highest payout</option>
                <option value="fastest">Fastest</option>
                <option value="easiest">Easiest</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => setHideDone((value) => !value)}
              className={`btn-ghost btn-sm ${hideDone ? 'border-mint-400/30 text-mint-300' : ''}`}
            >
              <Filter className="h-3.5 w-3.5" />
              {hideDone ? 'Hiding done' : 'Hide completed'}
            </button>
            <button
              type="button"
              onClick={() => setSavedOnly((value) => !value)}
              className={`btn-ghost btn-sm ${savedOnly ? 'border-gold/40 text-gold' : ''}`}
            >
              <Bookmark className="h-3.5 w-3.5" />
              Saved
            </button>
          </div>
        </div>

        <div className="no-scrollbar -mx-1 mt-3 flex snap-x gap-1.5 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
          {CATEGORY_FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setCategory(item.id)}
              className={`shrink-0 snap-start rounded-full px-3 py-1.5 text-[11px] font-medium transition active:scale-95 ${
                category === item.id
                  ? 'bg-mint-400 text-ink-950'
                  : 'border border-white/10 bg-white/[0.03] text-slate-400 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>
          {offers === null ? 'Loading offers…' : `${filtered.length} offers · ${formatCents(totalValue)} available`}
        </span>
        <span className="hidden sm:inline">Credited instantly after server verification</span>
      </div>

      {offers === null ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="card h-52 animate-pulse p-5">
              <div className="h-10 w-10 rounded-xl bg-white/[0.05]" />
              <div className="mt-4 h-4 w-2/3 rounded bg-white/[0.05]" />
              <div className="mt-2 h-3 w-full rounded bg-white/[0.03]" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Empty
          title="No offers match those filters"
          body="Try another category or clear the search to see the full wall."
          action={
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={() => {
                setCategory('all');
                setQuery('');
                setSort('payout');
                setHideDone(false);
                setSavedOnly(false);
              }}
            >
              Reset filters
            </button>
          }
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((offer, cardIndex) => {
            const locked = offer.locked;
            const completed = offer.completed;
            return (
              <div
                key={offer.slug}
                data-tour={cardIndex === 0 ? 'offer-card' : undefined}
                className="card card-hover group relative flex flex-col overflow-hidden p-5"
              >
                <div className="flex items-start justify-between">
                  <span
                    className="grid h-11 w-11 place-items-center rounded-xl text-lg"
                    style={{ background: `${offer.accent}1f`, color: offer.accent }}
                  >
                    {offer.glyph}
                  </span>
                  <div className="flex flex-col items-end gap-1.5">
                    <span className="num text-lg font-semibold text-mint-300">{formatCents(offer.payoutCents)}</span>
                    <span className="text-[10px] text-slate-600">
                      {Math.round(offer.payoutCents / Math.max(1, offer.minutes))}¢/min
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <Badge tone="slate">{CATEGORY_LABEL[offer.category] ?? offer.category}</Badge>
                  <Badge tone={DIFFICULTY_TONE[offer.difficulty] ?? 'slate'}>{offer.difficulty}</Badge>
                  {offer.repeatable && <Badge tone="blue">Daily</Badge>}
                  {offer.premium && <Badge tone="gold">Premium</Badge>}
                  {offer.hot && <Badge tone="coral">Hot</Badge>}
                  <button
                    type="button"
                    onClick={() => void toggleSaved(offer)}
                    aria-label={offer.saved ? 'Remove from saved offers' : 'Save offer'}
                    className={`ml-auto grid h-7 w-7 place-items-center rounded-lg border transition ${
                      offer.saved
                        ? 'border-gold/40 bg-gold/10 text-gold'
                        : 'border-white/10 text-slate-500 hover:text-gold'
                    }`}
                  >
                    {offer.saved ? <BookmarkCheck className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
                  </button>
                </div>

                <h3 className="h-display mt-3 text-base font-semibold leading-snug">{offer.title}</h3>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">{offer.tagline}</p>

                <div className="mt-auto flex flex-col gap-2 pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <span className="truncate text-[11px] text-slate-600">
                    {offer.brand} · {offer.minutes} min · {offer.platform}
                  </span>
                  {completed ? (
                    <span className="flex items-center gap-1 text-[11px] font-medium text-mint-300">
                      <Check className="h-3.5 w-3.5" /> Credited
                    </span>
                  ) : locked ? (
                    <span className="flex flex-wrap items-center gap-1 text-[11px] font-medium text-slate-500">
                      <Lock className="h-3.5 w-3.5" />
                      <DailyReset prefix="Resets in" />
                    </span>
                  ) : (
                    <Link
                      href={`/dashboard/offers/${offer.slug}`}
                      className="btn-primary btn-sm w-full justify-center sm:w-auto"
                    >
                      Start offer
                      <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function OffersLoading() {
  return (
    <div className="flex items-center gap-2 text-sm text-slate-500">
      <Loader2 className="h-4 w-4 animate-spin" /> Loading offer wall…
    </div>
  );
}
