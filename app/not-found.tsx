import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-2xl bg-mint-400 font-display text-xl font-bold text-ink-950">
        C
      </span>
      <p className="label mt-6">404</p>
      <h1 className="h-display mt-2 text-3xl font-semibold">That page cashed out</h1>
      <p className="mt-2 max-w-sm text-sm text-slate-500">
        The link is expired or the offer moved. Head back to the dashboard to find something that pays.
      </p>
      <div className="mt-6 flex gap-2">
        <Link href="/dashboard" className="btn-primary btn-sm">
          Dashboard
        </Link>
        <Link href="/" className="btn-ghost btn-sm">
          Home
        </Link>
      </div>
    </div>
  );
}
