import Link from 'next/link';
import { InstallGuide } from '@/components/install-guide';

export const metadata = { title: 'Install Cashcade' };

export default function InstallPage() {
  return (
    <div className="relative min-h-dvh overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] grid-lines opacity-25" />
      <div className="shell relative py-8">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-mint-400 font-display text-lg font-bold text-ink-950">
              C
            </span>
            <span className="h-display text-lg font-semibold">Cashcade</span>
          </Link>
          <Link href="/dashboard" className="btn-ghost btn-sm">
            Dashboard
          </Link>
        </div>

        <div className="mx-auto mt-10 max-w-lg animate-fade-up">
          <div className="mb-5 text-center">
            <h1 className="h-display text-2xl font-semibold">Install Cashcade</h1>
            <p className="mt-1 text-sm text-slate-500">
              Closed-app push, offline access and Home Screen shortcuts.
            </p>
          </div>
          <InstallGuide />
        </div>
      </div>
    </div>
  );
}
