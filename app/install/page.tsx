import Link from 'next/link';
import { ArrowLeft, ArrowRight, Check, Download, Monitor, ShieldCheck, Smartphone, Sparkles } from '@/components/icons';
import { InstallGuide } from '@/components/install-guide';
import { BrandMark } from '@/components/brand-mark';
import { DESKTOP_APP_VERSION } from '@/lib/desktop-downloads';
import { getSessionAccount } from '@/lib/auth';

export const metadata = { title: 'Install Cashcade' };
export const dynamic = 'force-dynamic';

export default async function InstallPage() {
  const account = await getSessionAccount().catch(() => null);
  const signedIn = Boolean(account && account.status !== 'banned');

  return (
    <div className="relative min-h-dvh overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[620px] grid-lines opacity-25" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[-9rem] h-96 w-96 -translate-x-1/2 rounded-full bg-mint-400/[0.14] blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 top-1/3 h-80 w-80 rounded-full bg-plum-500/[0.12] blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 bottom-8 h-72 w-72 rounded-full bg-gold/[0.07] blur-3xl"
      />

      <div className="shell relative py-5 sm:py-8">
        <header className="flex items-center justify-between gap-3">
          <Link href="/" className="flex min-w-0 items-center gap-2.5">
            <BrandMark className="h-9 w-9 shrink-0" />
            <span className="h-display truncate text-lg font-semibold">Cashcade</span>
          </Link>
          <nav className="flex items-center gap-1.5 sm:gap-2.5">
            {!signedIn && (
              <Link
                href="/signup"
                className="hidden text-xs font-medium text-slate-400 transition hover:text-white sm:inline"
              >
                Create account
              </Link>
            )}
            <Link href={signedIn ? '/dashboard' : '/login'} className="btn-ghost btn-sm min-h-[40px]">
              {signedIn ? (
                <>
                  <ArrowLeft className="h-3.5 w-3.5" /> Dashboard
                </>
              ) : (
                <>
                  Sign in <ArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </Link>
          </nav>
        </header>

        <div className="mx-auto mt-6 max-w-5xl sm:mt-10">
          {/* Hero */}
          <div className="relative mb-5 overflow-hidden rounded-[28px] border border-mint-400/20 bg-gradient-to-br from-mint-400/[0.12] via-[#0b1118] to-plum-500/[0.12] px-5 py-7 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_30px_70px_-48px_rgba(78,242,192,0.75)] sm:px-8 sm:py-9">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-14 top-0 h-px bg-gradient-to-r from-transparent via-mint-400/70 to-transparent"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -left-16 -top-20 h-48 w-48 rounded-full bg-mint-400/[0.10] blur-3xl"
            />
            <span
              className="stagger-item mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-mint-400/25 bg-gradient-to-br from-mint-400/[0.24] via-mint-400/[0.08] to-plum-500/[0.16] text-mint-300 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.14),0_20px_44px_-24px_rgba(78,242,192,0.8)]"
              style={{ animationDelay: '40ms' }}
            >
              <Download className="h-6 w-6" />
            </span>
            <span
              className="pill stagger-item mx-auto mt-4 w-fit border-mint-400/20 bg-mint-400/[0.08] text-mint-300"
              style={{ animationDelay: '100ms' }}
            >
              <Sparkles className="h-3 w-3" />
              Install as an app · Windows v{DESKTOP_APP_VERSION}
            </span>
            <h1 className="h-display mx-auto mt-3 max-w-2xl text-[1.75rem] font-semibold leading-[1.08] tracking-tight sm:text-[2.6rem]">
              <span className="reveal-line block" style={{ animationDelay: '170ms' }}>
                Install <span className="text-gradient">Cashcade</span>
              </span>
              <span className="reveal-line block" style={{ animationDelay: '250ms' }}>
                on your device
              </span>
            </h1>
            <p className="mx-auto mt-2.5 max-w-xl text-[13px] leading-relaxed text-slate-400 sm:text-sm">
              <span className="reveal-line block" style={{ animationDelay: '330ms' }}>
                Full-screen access, alerts while the app is closed and one-tap launch
              </span>
              <span className="reveal-line block" style={{ animationDelay: '390ms' }}>
                from your home screen, taskbar or Start menu. Pick your platform below.
              </span>
            </p>
            <div className="mx-auto mt-5 grid max-w-2xl grid-cols-3 gap-2">
              {[
                { icon: Smartphone, label: 'Phone app', delay: 450 },
                { icon: Monitor, label: 'Windows app', delay: 510 },
                { icon: ShieldCheck, label: 'Secure session', delay: 570 },
              ].map((item) => (
                <div
                  key={item.label}
                  className="stagger-item flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/[0.07] bg-white/[0.025] px-2 py-2.5 text-center text-[10.5px] font-semibold text-slate-300"
                  style={{ animationDelay: `${item.delay}ms` }}
                >
                  <item.icon className="h-3.5 w-3.5 shrink-0 text-mint-300" />
                  <span className="min-w-0">{item.label}</span>
                </div>
              ))}
            </div>
            <div
              className="stagger-item mt-5 flex flex-col items-center justify-center gap-2 sm:flex-row"
              style={{ animationDelay: '630ms' }}
            >
              <a
                href="#install-guide"
                className="btn-primary min-h-[48px] w-full justify-center gap-2 px-5 py-3 sm:w-auto"
              >
                <Download className="h-4 w-4" /> Choose your platform
              </a>
              <Link
                href={signedIn ? '/dashboard' : '/signup'}
                className="btn-ghost min-h-[48px] w-full justify-center gap-2 px-5 py-3 sm:w-auto"
              >
                {signedIn ? 'Open dashboard' : 'Create an account'} <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <p
              className="reveal-line mx-auto mt-3 flex max-w-md items-start justify-center gap-1.5 text-[10.5px] leading-relaxed text-slate-500"
              style={{ animationDelay: '700ms' }}
            >
              <Check className="mt-0.5 h-3 w-3 shrink-0 text-mint-300/80" />
              <span className="min-w-0 text-left">
                Pick your platform below. Windows download and browser install open right on this page.
              </span>
            </p>
          </div>

          <div>
            <InstallGuide signedIn={signedIn} />
          </div>

          <footer className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-5 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-mint-300/70" /> Cashcade apps use the same secure account and
              payouts.
            </span>
            {!signedIn && (
              <Link href="/signup" className="inline-flex items-center gap-1 font-semibold text-mint-300 hover:underline">
                Create an account <ArrowRight className="h-3 w-3" />
              </Link>
            )}
          </footer>
        </div>
      </div>
    </div>
  );
}
