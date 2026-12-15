import Link from 'next/link';
import { ArrowRight, Compass, Home } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden px-5 py-10">
      <div className="pointer-events-none absolute inset-0 grid-lines opacity-20" aria-hidden="true" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-0 h-80 w-80 -translate-x-1/2 -translate-y-1/3 rounded-full bg-mint-400/[0.12] blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 bottom-0 h-64 w-64 rounded-full bg-plum-500/[0.10] blur-3xl"
      />
      <div className="card glow-ring relative w-full max-w-md overflow-hidden p-7 text-center sm:p-8">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-mint-400/60 to-transparent"
        />
        <div className="relative mx-auto flex h-16 w-16 items-center justify-center">
          <span className="absolute inset-0 rounded-2xl bg-gradient-to-br from-mint-300 to-mint-500 opacity-25 blur-xl" aria-hidden="true" />
          <span className="relative grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-mint-300 to-mint-500 font-display text-2xl font-bold text-ink-950 shadow-glow">
            C
          </span>
        </div>
        <span className="pill mt-5 border-mint-400/25 bg-mint-400/10 text-mint-300">
          <Compass className="h-3 w-3" />
          404 · page not found
        </span>
        <h1 className="h-display mt-3 text-2xl font-semibold sm:text-3xl">That page cashed out</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-slate-400">
          The link is expired or the offer moved. Head back to the dashboard to find something that pays.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link href="/dashboard" className="btn-primary btn-sm justify-center">
            Dashboard
            <ArrowRight className="h-3.5 w-3.5" />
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
