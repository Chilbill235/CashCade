'use client';

import Link from 'next/link';
import { AlertTriangle, Home, RefreshCw } from '@/components/icons';

export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const missingDb = /DATABASE_URL|relation|does not exist/i.test(error.message);

  return (
    <div className="card glow-ring relative mx-auto mt-10 max-w-lg overflow-hidden border-coral/25 p-7 text-center">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-coral/50 to-transparent"
      />
      <div className="flex items-center justify-center gap-3">
        <span className="grid h-12 w-12 place-items-center rounded-2xl border border-coral/25 bg-gradient-to-br from-coral/25 to-transparent text-coral">
          <AlertTriangle className="h-5 w-5" />
        </span>
        <span className="font-display text-4xl font-bold tracking-tighter text-white/90">500</span>
      </div>
      <span className="pill mt-4 border-coral/30 bg-coral/10 text-coral">Dashboard error</span>
      <h1 className="h-display mt-3 text-xl font-semibold">Dashboard could not load</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-400">
        {missingDb
          ? 'The Neon database is not initialised. Set DATABASE_URL and run npm run db:push, then reload.'
          : 'Something failed while loading your wallet data. The error was logged server-side.'}
      </p>
      <pre className="mt-4 max-h-32 overflow-auto rounded-xl border border-white/[0.06] bg-ink-950/70 p-3 text-left font-mono text-[10px] text-slate-500">
        {error.digest ? `ref ${error.digest}\n` : ''}
        {error.message}
      </pre>
      <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
        <button type="button" onClick={reset} className="btn-primary btn-sm justify-center">
          <RefreshCw className="h-3.5 w-3.5" /> Retry
        </button>
        <Link href="/dashboard" className="btn-ghost btn-sm justify-center">
          <Home className="h-3.5 w-3.5" /> Dashboard home
        </Link>
      </div>
    </div>
  );
}
