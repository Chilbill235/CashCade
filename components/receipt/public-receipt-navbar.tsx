import Link from 'next/link';
import { ArrowLeft } from '@/components/icons';
import { BrandMark } from '@/components/brand-mark';

export function PublicReceiptNavbar() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#07080C]/95 pt-[env(safe-area-inset-top)] backdrop-blur-md shadow-[inset_0_-1px_0_rgba(255,255,255,0.025),0_18px_50px_-42px_rgba(0,0,0,0.95)]">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex min-w-0 items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
        >
          <BrandMark className="h-9 w-9 shrink-0" />
          <span className="h-display truncate text-lg font-semibold">Cashcade</span>
        </Link>
        <Link
          href="/"
          className="press inline-flex h-9 min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 text-xs font-medium text-slate-300 transition hover:border-white/[0.15] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" /> Back to site
        </Link>
      </div>
    </header>
  );
}
