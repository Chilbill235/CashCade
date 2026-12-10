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
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-white/[0.08] bg-white/[0.03] p-6 text-center shadow-card">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-coral/10 text-coral">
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
