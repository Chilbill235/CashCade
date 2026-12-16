import Link from 'next/link';
import { ArrowLeft, CloudOff, Home } from '@/components/icons';

export const metadata = { title: 'Offline' };

export default function OfflinePage() {
  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden px-5 py-10">
      <div className="pointer-events-none absolute inset-0 grid-lines opacity-20" aria-hidden="true" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-0 h-72 w-72 -translate-x-1/2 -translate-y-1/3 rounded-full bg-plum-500/[0.12] blur-3xl"
      />
      <div className="card glow-ring relative w-full max-w-md overflow-hidden p-7 text-center sm:p-8">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-plum-400/50 to-transparent"
        />
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-white/[0.08] bg-gradient-to-br from-plum-500/[0.22] via-white/[0.04] to-transparent text-plum-200 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.1)]">
          <CloudOff className="h-6 w-6" />
        </span>
        <span className="pill mt-4 border-white/10 bg-white/[0.04] text-slate-400">
          <span className="h-1.5 w-1.5 rounded-full bg-slate-500" />
          No connection
        </span>
        <h1 className="h-display mt-3 text-2xl font-semibold">You’re offline</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-slate-400">
          Cashcade cached this shell so the app still opens. Balances and payouts will refresh as soon as you reconnect.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link href="/dashboard" className="btn-primary btn-sm justify-center">
            <ArrowLeft className="h-3.5 w-3.5" />
            Retry dashboard
          </Link>
          <Link href="/" className="btn-ghost btn-sm justify-center">
            <Home className="h-3.5 w-3.5" />
            Home
          </Link>
        </div>
      </div>
    </div>
  );
}
