'use client';

import { AlertTriangle, RefreshCw } from 'lucide-react';

export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const missingDb = /DATABASE_URL|relation|does not exist/i.test(error.message);

  return (
    <div className="card glow-ring relative mx-auto mt-10 max-w-lg overflow-hidden p-7 text-center">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-coral/50 to-transparent"
      />
      <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-coral/25 bg-gradient-to-br from-coral/20 to-transparent text-coral shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)]">
        <AlertTriangle className="h-5 w-5" />
      </span>
      <h1 className="h-display mt-4 text-xl font-semibold">Dashboard could not load</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-400">
        {missingDb
          ? 'The Neon database is not initialised. Set DATABASE_URL and run npm run db:push, then reload.'
          : 'Something failed while loading your wallet data. The error was logged server-side.'}
      </p>
      <pre className="mt-4 max-h-32 overflow-auto rounded-xl border border-white/[0.06] bg-ink-950/70 p-3 text-left font-mono text-[10px] text-slate-500">
        {error.message}
      </pre>
      <button type="button" onClick={reset} className="btn-primary btn-sm mt-5">
        <RefreshCw className="h-3.5 w-3.5" />
        Retry
      </button>
    </div>
  );
}
