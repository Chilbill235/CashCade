import Link from 'next/link';
import { ArrowLeft, Download, Sparkles } from '@/components/icons';
import { InstallGuide } from '@/components/install-guide';
import { BrandMark } from '@/components/brand-mark';

import { getSessionAccount } from '@/lib/auth';

export const metadata = { title: 'Install Cashcade' };
export const dynamic = 'force-dynamic';
export default async function InstallPage() {
  const account = await getSessionAccount().catch(() => null);
  const signedIn = Boolean(account && account.status !== 'banned');
  return (
    <div className="relative min-h-dvh overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[520px] grid-lines opacity-25" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[-8rem] h-80 w-80 -translate-x-1/2 rounded-full bg-mint-400/[0.12] blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 top-1/3 h-72 w-72 rounded-full bg-plum-500/[0.10] blur-3xl"
      />
      <div className="shell relative py-8 sm:py-10">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark className="h-9 w-9" />
            <span className="h-display text-lg font-semibold">Cashcade</span>
          </Link>
          <Link href={signedIn ? '/dashboard' : '/login'} className="btn-ghost btn-sm">
            <ArrowLeft className="h-3.5 w-3.5" />
            {signedIn ? 'Dashboard' : 'Sign in'}
          </Link>
        </div>

        <div className="mx-auto mt-10 max-w-2xl animate-fade-up sm:mt-14">
          <div className="relative mb-6 overflow-hidden rounded-3xl border border-mint-400/20 bg-gradient-to-br from-mint-400/[0.10] via-[#0b1118] to-plum-500/[0.10] px-5 py-7 text-center sm:px-8">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-12 top-0 h-px bg-gradient-to-r from-transparent via-mint-400/70 to-transparent"
            />
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-mint-400/20 bg-gradient-to-br from-mint-400/[0.22] via-mint-400/[0.08] to-plum-500/[0.16] text-mint-300 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.14),0_20px_44px_-24px_rgba(78,242,192,0.8)]">
              <Download className="h-6 w-6" />
            </span>
            <span className="pill mt-5 border-mint-400/20 bg-mint-400/[0.08] text-mint-300">
              <Sparkles className="h-3 w-3" />
              Install as an app
            </span>
            <h1 className="h-display mx-auto mt-3 max-w-lg text-2xl font-semibold leading-tight sm:text-[2.25rem]">
              Install <span className="text-gradient">Cashcade</span> on your device
            </h1>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-400">
              Closed-app push, offline access and Home Screen shortcuts. Pick your platform and follow the short steps below.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Link href="/download" className="btn-primary btn-sm min-h-[44px]">
                <Download className="h-3.5 w-3.5" /> Open download page
              </Link>
              <Link href={signedIn ? '/dashboard/settings?tab=notifications' : '/signup'} className="btn-ghost btn-sm min-h-[44px]">
                {signedIn ? 'Notification settings' : 'Create an account'}
              </Link>
            </div>
          </div>
          <InstallGuide />
        </div>
      </div>
    </div>
  );
}
