'use client';

import { useMemo, useState } from 'react';
import { Check, ChevronDown, Search } from '@/components/icons';
import { CryptoIcon } from '@/components/crypto-icon';
import { formatCents } from '@/lib/format';
import type { Currency } from './types';

const QUICK_ORDER = ['usdttrc20', 'sol', 'usdcsol', 'ltc'];

export function CompactNetworkPicker({
  currencies,
  selectedCode,
  onSelect,
  cheapestCode,
  fastestCode,
}: {
  currencies: Currency[];
  selectedCode: string;
  onSelect: (code: string) => void;
  cheapestCode: string | null;
  fastestCode: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const quickPicks = useMemo(() => {
    const picks: Currency[] = [];
    for (const code of QUICK_ORDER) {
      const match = currencies.find((item) => item.code === code);
      if (match) picks.push(match);
    }
    for (const item of currencies) {
      if (picks.length >= 4) break;
      if (!picks.some((pick) => pick.code === item.code)) picks.push(item);
    }
    return picks.slice(0, 4);
  }, [currencies]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return currencies;
    return currencies.filter((item) =>
      `${item.ticker} ${item.name} ${item.network} ${item.code}`.toLowerCase().includes(q),
    );
  }, [currencies, query]);

  function select(code: string) {
    onSelect(code);
    setOpen(false);
  }

  return (
    <section className="space-y-3">
      <div className="flex min-h-7 items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-lg border border-mint-400/25 bg-mint-400/10 text-[11px] font-bold text-mint-300">
            2
          </span>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-300">Network</p>
        </span>
        <span className="num text-[11px] tabular-nums text-slate-400">{currencies.length} networks</span>
      </div>

      <div className="grid grid-cols-2 items-stretch gap-2.5 sm:grid-cols-4">
        {quickPicks.map((item) => {
          const active = item.code === selectedCode;
          const cheapest = item.code === cheapestCode;
          const fastest = item.code === fastestCode;
          return (
            <button
              key={item.code}
              type="button"
              onClick={() => select(item.code)}
              style={active ? { borderColor: `${item.brand}80`, backgroundColor: `${item.brand}14` } : undefined}
              className={`press relative flex h-full min-h-[96px] w-full flex-col rounded-2xl border p-3.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0E1117] sm:p-4 ${
                active
                  ? 'shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),0_0_0_1px_rgba(78,242,192,0.12)]'
                  : 'border-white/[0.08] bg-[#141821] hover:border-white/[0.16] hover:bg-white/[0.045]'
              }`}
              aria-pressed={active}
              aria-label={`${item.name} on ${item.network}, fee ${formatCents(item.feeCents)}, about ${item.arrivalMinutes} minutes${cheapest ? ', lowest fee' : ''}${fastest ? ', fastest arrival' : ''}`}
            >
              <span className="flex items-start justify-between gap-2">
                <span
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-xl"
                  style={{ background: `${item.brand}1f` }}
                >
                  <CryptoIcon
                    src={item.iconPath}
                    ticker={item.ticker}
                    network={null}
                    badge={false}
                    alt={`${item.name} logo`}
                    size={28}
                  />
                </span>
                <span className="flex min-w-0 flex-wrap items-center justify-end gap-1">
                  {cheapest && (
                    <span className="rounded-md bg-mint-400/10 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-mint-300">
                      Low fee
                    </span>
                  )}
                  {fastest && !cheapest && (
                    <span className="rounded-md bg-sky-400/10 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-sky-300">
                      Fast
                    </span>
                  )}
                  {active && (
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-mint-400/15 text-mint-300">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                  )}
                </span>
              </span>

              <span className="mt-2.5 flex min-w-0 flex-nowrap items-center gap-1.5 whitespace-nowrap">
                <span className="text-[13px] font-bold leading-none text-white">{item.ticker}</span>
                <span
                  className="min-w-0 truncate rounded-md px-1.5 py-0.5 text-[9.5px] font-semibold uppercase leading-none tracking-wide"
                  style={{ background: `${item.brand}22`, color: item.brand }}
                >
                  {item.network}
                </span>
              </span>

              <span className="mt-auto block w-full space-y-1 pt-2.5 text-[10.5px] tabular-nums">
                <span className="flex items-center justify-between gap-1">
                  <span className="text-slate-400">Fee</span>
                  <span className={`num font-medium ${cheapest ? 'text-mint-300' : 'text-slate-200'}`}>
                    ~{formatCents(item.feeCents)}
                  </span>
                </span>
                <span className="flex items-center justify-between gap-1">
                  <span className="text-slate-400">Arrival</span>
                  <span className={`num font-medium ${fastest ? 'text-sky-300' : 'text-slate-200'}`}>
                    ~{item.arrivalMinutes} min
                  </span>
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls="all-networks-panel"
        aria-label={`Show all ${currencies.length} networks`}
        className="press flex h-11 min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 text-xs font-semibold text-slate-300 transition hover:border-mint-400/30 hover:text-mint-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
      >
        <span className="num tabular-nums">All {currencies.length} networks</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          id="all-networks-panel"
          className="animate-fade-up rounded-2xl border border-white/[0.08] bg-[#0e1117] p-2.5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]"
        >
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search USDT, BTC, Solana…"
              className="input min-h-11 !rounded-xl py-2.5 pl-10 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0E1117] sm:text-[13px]"
              aria-label="Search networks"
            />
          </div>
          <div className="mt-2 max-h-64 space-y-1 overflow-y-auto overscroll-contain pr-0.5">
            {filtered.length === 0 ? (
              <p className="px-2 py-4 text-center text-[11px] text-slate-400">No network matches “{query}”.</p>
            ) : (
              filtered.map((item) => {
                const active = item.code === selectedCode;
                const cheapest = item.code === cheapestCode;
                const fastest = item.code === fastestCode;
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => select(item.code)}
                    aria-pressed={active}
                    aria-label={`${item.name} on ${item.network}, fee ${formatCents(item.feeCents)}, about ${item.arrivalMinutes} minutes`}
                    className={`press flex min-h-[52px] w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0E1117] ${
                      active
                        ? 'border-mint-400/40 bg-mint-400/[0.09]'
                        : 'border-transparent hover:border-white/[0.08] hover:bg-white/[0.035]'
                    }`}
                  >
                    <span
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-xl"
                      style={{ background: `${item.brand}1f` }}
                    >
                      <CryptoIcon
                        src={item.iconPath}
                        ticker={item.ticker}
                        network={null}
                        badge={false}
                        alt={`${item.name} logo`}
                        size={24}
                      />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold text-white">{item.ticker}</span>
                        <span
                          className="rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase leading-none tracking-wide"
                          style={{ background: `${item.brand}22`, color: item.brand }}
                        >
                          {item.network}
                        </span>
                        <span className="truncate text-[11px] text-slate-400">{item.name}</span>
                        {active && <Check className="h-3.5 w-3.5 shrink-0 text-mint-300" />}
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] tabular-nums">
                        <span className={`num ${cheapest ? 'text-mint-300' : 'text-slate-400'}`}>
                          fee ~{formatCents(item.feeCents)}
                        </span>
                        <span className="text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        <span className={`num ${fastest ? 'text-sky-300' : 'text-slate-400'}`}>
                          ~{item.arrivalMinutes} min
                        </span>
                        {cheapest && (
                          <span className="rounded bg-mint-400/10 px-1.5 py-0.5 text-[9.5px] font-semibold text-mint-300">
                            low fee
                          </span>
                        )}
                        {fastest && !cheapest && (
                          <span className="rounded bg-sky-400/10 px-1.5 py-0.5 text-[9.5px] font-semibold text-sky-300">
                            fastest
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </section>
  );
}
