'use client';

import { useEffect } from 'react';
import { AlertTriangle, Home, RefreshCw } from '@/components/icons';
import Link from 'next/link';

/**
 * Route-level fallback. Keeps the brand, explains that no money moved, and
 * offers a real reload (which also picks up a stale chunk after deployment).
 */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[app] client error', error);
  }, [error]);

  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-10">
      <div className="pointer-events-none absolute inset-0 grid-lines opacity-25" aria-hidden="true" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-0 h-80 w-80 -translate-x-1/2 -translate-y-1/3 rounded-full bg-coral/[0.12] blur-3xl"
      />
      <div className="card glow-ring relative w-full max-w-lg overflow-hidden border-coral/25 p-6 text-center sm:p-8">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-coral/50 to-transparent"
        />
        <div className="flex items-center justify-center gap-3">
          <span className="grid h-14 w-14 place-items-center rounded-2xl border border-coral/25 bg-gradient-to-br from-coral/25 to-transparent text-coral shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)]">
            <AlertTriangle className="h-6 w-6" />
          </span>
          <span className="font-display text-5xl font-bold tracking-tighter text-white/90 sm:text-6xl">500</span>
        </div>
        <span className="pill mt-5 border-coral/30 bg-coral/10 text-coral">
          <span className="h-1.5 w-1.5 rounded-full bg-current" /> Error 500
        </span>
        <h1 className="h-display mt-3 text-2xl font-semibold text-white">That page hit a snag</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">
          Nothing changed on your account — balances, offers and payouts are stored server-side. Reload to pick up
          where you left off.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <button type="button" onClick={() => reset()} className="btn-primary btn-sm justify-center">
            <RefreshCw className="h-3.5 w-3.5" /> Try again
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="btn-ghost btn-sm justify-center"
          >
            Reload page
          </button>
          <Link href="/" className="btn-ghost btn-sm justify-center">
            <Home className="h-3.5 w-3.5" /> Home
          </Link>
        </div>
        <p className="mt-4 break-all rounded-xl border border-white/[0.06] bg-ink-950/60 px-3 py-2 font-mono text-[10px] text-slate-600">
          {error.digest ? `ref ${error.digest} · ` : ''}
          {error.message || 'Unknown error'}
        </p>
      </div>
    </main>
  );
}
