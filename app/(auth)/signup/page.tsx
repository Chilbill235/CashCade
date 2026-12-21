import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthForm } from '@/components/auth/auth-form';
import { getSessionAccount } from '@/lib/auth';
import { googleConfigured } from '@/lib/google';
import { supportSiteName } from '@/lib/support';
import { telegramWebhookConfigured } from '@/lib/telegram-otp';

export const metadata: Metadata = { title: 'Create account' };
export const dynamic = 'force-dynamic';

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string; next?: string }>;
}) {
  const { ref, next } = await searchParams;
  const target = next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
  const account = await getSessionAccount().catch(() => null);
  if (account) redirect(target);
  const siteName = supportSiteName();

  return (
    <div>
      <div className="auth-stagger mb-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-mint-400/20 bg-mint-400/[0.08] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-mint-300">
            <span className="h-1.5 w-1.5 rounded-full bg-mint-400 animate-blink" />
            Free account
          </span>
          <span className="text-[10px] font-medium text-slate-500">Takes under a minute</span>
        </div>
        <h1 className="h-display mt-3 text-[2.05rem] font-semibold leading-[1.08] tracking-tight sm:text-[2.35rem]">
          Create your <span className="text-gradient">{siteName}</span> account
        </h1>
        <p className="mt-2 max-w-md text-[13px] leading-relaxed text-slate-400">
          No card, no subscription. Your first crypto cashout unlocks at $10.00.
        </p>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {[
            ['Free', 'To join'],
            ['Verified', 'Tasks and offers'],
            ['Instant', 'Balance credits'],
          ].map(([value, label]) => (
            <div
              key={label}
              className="rounded-xl border border-white/[0.06] bg-white/[0.025] px-2 py-2.5 text-center"
            >
              <p className="num text-sm font-semibold text-white">{value}</p>
              <p className="mt-0.5 text-[10px] text-slate-500">{label}</p>
            </div>
          ))}
        </div>
      </div>
      <AuthForm
        mode="signup"
        referral={ref}
        nextPath={next}
        googleEnabled={googleConfigured()}
        telegramEnabled={telegramWebhookConfigured()}
      />
    </div>
  );
}
