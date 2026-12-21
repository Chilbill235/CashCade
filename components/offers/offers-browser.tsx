'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Bookmark, BookmarkCheck, Check, Filter, Loader2, Lock, Search, SlidersHorizontal } from '@/components/icons';
import { useLive } from '@/components/live-provider';
import { Badge, Empty } from '@/components/ui';
import { CATEGORY_FILTERS, CATEGORY_LABEL, DIFFICULTY_TONE, type OfferSummary } from '@/lib/offer-ui';
import { formatCents } from '@/lib/format';
import { DailyReset } from '@/components/ui/live-time';

type Sort = 'payout' | 'fastest' | 'easiest';

export function OffersBrowser({ initialCategory = 'all' }: { initialCategory?: string } = {}) {
  const { tick } = useLive();
  const [offers, setOffers] = useState<OfferSummary[] | null>(null);
  const [category, setCategory] = useState<string>(initialCategory);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('payout');
  const [hideDone, setHideDone] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  // Phones get a compact toolbar: the full filter stack used to eat ~190px of
  // a 640px screen and stay stuck there while scrolling.
  const [filtersOpen, setFiltersOpen] = useState(false);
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
      if (hideDone && (offer.completed || offer.locked || offer.pendingReview)) return false;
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

  const totalValue = filtered.reduce(
    (sum, offer) => sum + (offer.variablePayout ? (offer.maxPayoutCents ?? offer.payoutCents) : offer.payoutCents),
    0,
  );
  const activeFilters = Number(hideDone) + Number(savedOnly) + Number(sort !== 'payout');

  return (
    <div className="space-y-5">
      <div
        data-tour="offers-toolbar"
        className="sticky top-[calc(env(safe-area-inset-top)+3.5rem)] z-20 rounded-2xl border border-white/[0.07] bg-ink-900/95 p-3.5 shadow-card sm:top-[calc(env(safe-area-inset-top)+4rem)] sm:p-4 lg:static lg:bg-white/[0.025] lg:shadow-none lg:backdrop-blur-none"
      >
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:gap-3">
          <div className="flex items-center gap-2 lg:flex-1">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search offers or brands…"
                aria-label="Search offers or brands"
                className="input !h-11 !min-h-11 rounded-xl pl-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
              />
            </div>
            <button
              type="button"
              onClick={() => setFiltersOpen((value) => !value)}
              aria-expanded={filtersOpen}
              className={`btn-ghost btn-sm h-11 !min-h-11 shrink-0 rounded-xl sm:hidden ${
                filtersOpen || activeFilters ? 'border-mint-400/30 text-mint-300' : ''
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filters
              {activeFilters > 0 && (
                <span className="grid h-4 min-w-4 place-items-center rounded-full bg-mint-400 px-1 text-[9px] font-bold text-ink-950">
                  {activeFilters}
                </span>
              )}
            </button>
          </div>
          <div
            className={`${filtersOpen ? 'grid' : 'hidden'} grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center`}
          >
            <div className="relative col-span-2 sm:col-span-1">
              <SlidersHorizontal className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value as Sort)}
                aria-label="Sort offers"
                className="input !h-11 !min-h-11 appearance-none rounded-xl py-2 pl-8 pr-8 text-xs"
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

        <div
          role="tablist"
          aria-label="Offer categories"
          className="no-scrollbar -mr-1 mt-3 flex flex-nowrap gap-1.5 overflow-x-auto scroll-smooth px-1 pb-0.5"
          style={{
            maskImage: 'linear-gradient(to right, black calc(100% - 24px), transparent)',
            WebkitMaskImage: 'linear-gradient(to right, black calc(100% - 24px), transparent)',
          }}
        >
          {CATEGORY_FILTERS.map((item) => {
            const active = category === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(item.id)}
                className={`inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b] ${
                  active
                    ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300'
                    : 'border-white/[0.08] bg-white/[0.02] text-slate-400 hover:border-white/20 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>
          {offers === null ? 'Loading offers…' : `${filtered.length} offers · ${formatCents(totalValue)} available`}
        </span>
        <span className="hidden sm:inline">Verified server-side · risky submissions may be held for review</span>
      </div>

      {offers === null ? (
        <div className="grid items-stretch gap-3 sm:gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="card h-56 p-5">
              <div className="shimmer h-10 w-10 rounded-xl" />
              <div className="shimmer mt-4 h-4 w-2/3 rounded-lg" />
              <div className="shimmer mt-2.5 h-3 w-full rounded-lg" />
              <div className="shimmer mt-2 h-3 w-4/5 rounded-lg" />
              <div className="shimmer mt-6 h-9 w-full rounded-xl" />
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
        <div className="grid items-stretch gap-3 sm:gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((offer, cardIndex) => {
            const locked = offer.locked;
            const completed = offer.completed;
            return (
              <div
                key={offer.slug}
                data-tour={cardIndex === 0 ? 'offer-card' : undefined}
                style={{ animationDelay: `${Math.min(cardIndex, 8) * 35}ms` }}
                className="card card-hover group relative flex h-full animate-row-in flex-col justify-between overflow-hidden p-4 sm:p-5"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-24 opacity-0 transition duration-300 group-hover:opacity-100"
                  style={{ background: `linear-gradient(180deg, ${offer.accent}18, transparent)` }}
                />
                {offer.hot && (
                  <span className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-coral/70 to-transparent" aria-hidden="true" />
                )}
                {/* Icon and save button share a row; badges and the payout
                    each own a full-width line. That keeps the title from
                    fighting the price in a 320px column, which is what made
                    offer cards look ragged on phones. */}
                <div className="relative flex items-start justify-between gap-2">
                  <span
                    className="grid h-11 w-11 place-items-center rounded-xl text-lg shadow-[inset_0_1px_0_0_rgba(255,255,255,0.1)] ring-1 ring-white/[0.06] transition duration-300 group-hover:scale-105 sm:h-12 sm:w-12 sm:text-xl"
                    style={{ background: `${offer.accent}24`, color: offer.accent }}
                  >
                    {offer.glyph}
                  </span>
                  <button
                    type="button"
                    onClick={() => void toggleSaved(offer)}
                    aria-label={offer.saved ? 'Remove from saved offers' : 'Save offer'}
                    aria-pressed={offer.saved}
                    className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b] ${
                      offer.saved
                        ? 'border-gold/40 bg-gold/10 text-gold'
                        : 'border-white/10 text-slate-500 hover:border-gold/40 hover:text-gold'
                    }`}
                  >
                    {offer.saved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
                  </button>
                </div>

                <div className="relative mt-3 flex flex-wrap items-center gap-1.5">
                  <Badge tone="slate">{CATEGORY_LABEL[offer.category] ?? offer.category}</Badge>
                  <Badge tone={DIFFICULTY_TONE[offer.difficulty] ?? 'slate'}>{offer.difficulty}</Badge>
                  {offer.repeatable && <Badge tone="blue">Daily</Badge>}
                  {offer.requiresQualify && <Badge tone="violet">Qualification</Badge>}
                  {offer.premium && <Badge tone="gold">Premium</Badge>}
                  {offer.hot && <Badge tone="coral">Hot</Badge>}
                </div>

                <h3 className="h-display relative mt-2.5 line-clamp-2 text-[15px] font-semibold leading-snug sm:text-base">{offer.title}</h3>
                <p className="relative mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-500 sm:text-xs">{offer.tagline}</p>

                <div className="relative mt-auto flex items-end justify-between gap-3 pt-4">
                  <div className="min-w-0">
                    <p className="num text-[19px] font-semibold leading-none tabular-nums text-mint-300">
                      {offer.variablePayout
                        ? `${formatCents(offer.minPayoutCents ?? offer.payoutCents)}–${formatCents(
                            offer.maxPayoutCents ?? offer.payoutCents,
                          )}`
                        : formatCents(offer.payoutCents)}
                    </p>
                    <p className="mt-1.5 truncate text-[10px] text-slate-600">
                      {offer.brand} ·{' '}
                      {offer.variablePayout ? offer.watchLabel ?? 'tracked video' : `${offer.minutes} min`}{' '}
                      · {offer.platform}
                    </p>
                  </div>
                  {!offer.variablePayout && (
                    <span className="shrink-0 rounded-lg border border-white/[0.08] bg-white/[0.03] px-1.5 py-1 text-[10px] font-medium tabular-nums text-slate-500">
                      {Math.round(offer.payoutCents / Math.max(1, offer.minutes))}¢/min
                    </span>
                  )}
                </div>

                <div className="relative mt-3">
                  {offer.pendingReview ? (
                    <Link
                      href={`/dashboard/offers/${offer.slug}`}
                      className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-gold/25 bg-gold/[0.08] text-[11px] font-semibold text-gold transition hover:bg-gold/[0.14]"
                    >
                      <Check className="h-3.5 w-3.5" /> Pending review
                    </Link>
                  ) : completed ? (
                    <span className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-mint-400/20 bg-mint-400/[0.07] text-[11px] font-semibold text-mint-300">
                      <Check className="h-3.5 w-3.5" /> Credited
                    </span>
                  ) : locked ? (
                    <span className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.025] text-[11px] font-medium text-slate-500">
                      <Lock className="h-3.5 w-3.5 shrink-0" />
                      <DailyReset prefix="Unlocks in" />
                    </span>
                  ) : (
                    <Link
                      href={`/dashboard/offers/${offer.slug}`}
                      className="btn-primary h-11 min-h-11 w-full justify-center rounded-xl font-semibold"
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
