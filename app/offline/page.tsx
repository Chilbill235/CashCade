import Link from 'next/link';
import { CloudOff } from 'lucide-react';

export const metadata = { title: 'Offline' };

export default function OfflinePage() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-2xl bg-white/[0.05] text-slate-400">
        <CloudOff className="h-6 w-6" />
      </span>
      <h1 className="h-display mt-5 text-2xl font-semibold">You’re offline</h1>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-500">
        Cashcade cached this shell so the app still opens. Balances and payouts will refresh as soon as you reconnect.
      </p>
      <div className="mt-6 flex gap-2">
        <Link href="/dashboard" className="btn-primary btn-sm">
          Retry dashboard
        </Link>
        <Link href="/" className="btn-ghost btn-sm">
          Home
        </Link>
      </div>
    </div>
  );
}
