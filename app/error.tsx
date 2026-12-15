'use client';

import { useEffect } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

/**
 * Route-level fallback. Without one, a thrown client error swapped the whole
 * page for a bare "Application error: a client-side exception" line with no way
 * back. This keeps the brand, explains that no money moved, and offers a real
 * reload (which also picks up any stale chunk after a deployment).
 */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[app] client error', error);
  }, [error]);

  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-10">
      <div className="pointer-events-none absolute inset-0 grid-lines opacity-20" aria-hidden="true" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-0 h-72 w-72 -translate-x-1/2 -translate-y-1/3 rounded-full bg-coral/[0.10] blur-3xl"
      />
      <div className="card glow-ring relative w-full max-w-md overflow-hidden p-6 text-center sm:p-7">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-coral/50 to-transparent"
        />
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-coral/25 bg-gradient-to-br from-coral/20 to-transparent text-coral shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)]">
          <AlertTriangle className="h-5 w-5" />
        </span>
        <h1 className="h-display mt-4 text-xl font-semibold text-white">That page hit a snag</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">
          Nothing changed on your account — balances, offers and payouts are stored server-side. Reload to pick up
          where you left off.
        </p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <button type="button" onClick={() => reset()} className="btn-primary justify-center">
            <RefreshCw className="h-4 w-4" /> Try again
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="btn-ghost justify-center"
          >
            Reload page
          </button>
        </div>
        <p className="mt-4 break-all font-mono text-[10px] text-slate-600">{error.message || 'Unknown error'}</p>
      </div>
    </main>
  );
}
