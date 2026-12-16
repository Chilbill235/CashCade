'use client';

import { useEffect, useState } from 'react';
import { ArrowUpRight, Loader2, Megaphone } from '@/components/icons';
import { useLive } from '@/components/live-provider';
import { loadMonetag, openMonetagClick } from '@/lib/monetag';

/**
 * Monetag click ad block. It never pretends an ad played: the button opens the
 * real Monetag click ad (SDK first, then the configured direct click URL). When
 * the owner has not configured Monetag yet the block stays hidden.
 */
export function ClickAdBlock() {
  const { ads } = useLive();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const monetag = ads?.monetag;
  const available = Boolean(ads?.allowed && monetag?.clickConfigured);

  useEffect(() => {
    if (!available) return;
    void loadMonetag();
  }, [available]);

  if (!available) return null;

  async function open() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const opened = await openMonetagClick();
      if (!opened) {
        setError('The ad did not open. Allow pop-ups for Cashcade and try again.');
      }
    } catch {
      setError('The ad did not open. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card relative overflow-hidden p-4" aria-label="Sponsored ad">
      <span aria-hidden="true" className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full bg-gold/[0.12] blur-3xl" />
      <div className="relative flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-gold/25 bg-gold/10 text-gold">
          <Megaphone className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="text-xs font-semibold text-white">Sponsored offer</p>
            <span className="rounded-full border border-gold/25 bg-gold/[0.08] px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-[0.14em] text-gold">
              Monetag
            </span>
          </div>
          <p className="mt-1 text-[10.5px] leading-relaxed text-slate-500">
            Open a sponsored page to keep Cashcade free. It opens in a new tab and never blocks your dashboard.
          </p>
        </div>
      </div>
      {error && (
        <p className="relative mt-2 rounded-lg border border-coral/30 bg-coral/10 px-2.5 py-1.5 text-[10px] text-coral" role="alert">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={() => void open()}
        disabled={busy}
        className="btn-primary btn-sm relative mt-3 w-full justify-center"
      >
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
        {busy ? 'Opening sponsored ad…' : 'Open sponsored ad'}
      </button>
    </section>
  );
}
