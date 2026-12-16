'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BellRing, Check, Coins, Compass, Gift, Sparkles, UserRound, Wallet, X, type IconComponent } from '@/components/icons';
import { useLive } from '@/components/live-provider';
import { Progress } from '@/components/ui';
import { formatCents } from '@/lib/format';

type Step = {
  id: string;
  title: string;
  hint: string;
  href: string;
  done: boolean;
  icon: IconComponent;
};

/**
 * First-run checklist for accounts that have not cashed out yet. Every step is
 * derived from live wallet state, so finishing an offer or claiming the daily
 * bonus ticks it off without a reload. Dismissal is stored per account.
 */
export function OnboardingChecklist() {
  const { snapshot } = useLive();
  const [dismissed, setDismissed] = useState(false);
  const [pushState, setPushState] = useState<NotificationPermission | 'unsupported'>('default');

  const storageKey = `cashcade:setup:v1:${snapshot.account.id}`;

  useEffect(() => {
    try {
      setDismissed(window.localStorage.getItem(storageKey) === 'done');
    } catch {
      /* storage blocked (private mode or embedded browser) */
    }
  }, [storageKey]);

  useEffect(() => {
    const sync = () => {
      setPushState('Notification' in window ? Notification.permission : 'unsupported');
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);

  const steps = useMemo<Step[]>(() => {
    const list: Step[] = [
      {
        id: 'profile',
        title: 'Confirm your profile',
        hint: snapshot.account.country ? 'Country saved' : 'Country unlocks local offers',
        href: '/dashboard/settings',
        done: Boolean(snapshot.account.country),
        icon: UserRound,
      },
      {
        id: 'offer',
        title: 'Complete an offer',
        hint: snapshot.stats.offersCompleted
          ? `${snapshot.stats.offersCompleted} credited so far`
          : 'Credited instantly',
        href: '/dashboard/offers',
        done: snapshot.stats.offersCompleted > 0,
        icon: Gift,
      },
      {
        id: 'daily',
        title: 'Claim the daily bonus',
        hint: snapshot.stats.dailyAvailable ? 'Free balance today' : 'Claimed today',
        href: '/dashboard/quests',
        done: !snapshot.stats.dailyAvailable,
        icon: Coins,
      },
    ];

    if (snapshot.providers.push) {
      list.push({
        id: 'push',
        title: 'Turn on alerts',
        hint: pushState === 'granted' ? 'Live on this device' : 'Payout + login alerts',
        href: '/dashboard/notifications',
        done: pushState === 'granted',
        icon: BellRing,
      });
    }

    list.push({
      id: 'cashout',
      title: 'Request your first payout',
      hint:
        snapshot.cashoutCount > 0
          ? `${snapshot.cashoutCount} payout${snapshot.cashoutCount === 1 ? '' : 's'} requested`
          : snapshot.cashoutRule.ownerBypass
            ? 'No minimum on this account'
            : `${formatCents(Math.max(0, snapshot.cashoutRule.minCents - snapshot.balanceCents))} to unlock`,
      href: '/dashboard/cashout',
      done: snapshot.cashoutCount > 0,
      icon: Wallet,
    });

    return list;
  }, [snapshot, pushState]);

  const completed = steps.filter((step) => step.done).length;
  const percent = Math.round((completed / Math.max(1, steps.length)) * 100);

  // Everything is done or the account hid the guide — stay out of the way.
  if (dismissed || completed === steps.length) return null;

  function hide() {
    setDismissed(true);
    try {
      window.localStorage.setItem(storageKey, 'done');
    } catch {
      /* dismissal is best-effort */
    }
  }

  return (
    <section aria-label="Setup checklist" data-tour="setup" className="card relative overflow-hidden p-5">
      <div className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-mint-400/[0.07] blur-3xl" />
      <div className="relative">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-mint-400/15 text-mint-300">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-white">Get to your first payout</p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {completed} of {steps.length} done · {percent}% ready
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('cashcade:tour:start'))}
              aria-label="Start the guided walkthrough"
              title="Take the guided walkthrough"
              className="grid h-7 w-7 place-items-center rounded-lg text-slate-600 transition hover:bg-white/[0.06] hover:text-mint-300"
            >
              <Compass className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={hide}
              aria-label="Hide setup checklist"
              className="grid h-7 w-7 place-items-center rounded-lg text-slate-600 transition hover:bg-white/[0.06] hover:text-slate-300"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <Progress value={percent} className="mt-4" />

        <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
          {steps.map((step) => {
            const tile = (
              <div
                className={`flex h-full items-center gap-2.5 rounded-xl border px-3 py-2.5 transition ${
                  step.done
                    ? 'border-mint-400/20 bg-mint-400/[0.06]'
                    : 'border-white/[0.08] bg-white/[0.02] hover:border-mint-400/30 hover:bg-white/[0.04]'
                }`}
              >
                <span
                  className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${
                    step.done ? 'bg-mint-400 text-ink-950' : 'bg-white/[0.05] text-slate-400'
                  }`}
                >
                  {step.done ? <Check className="h-3.5 w-3.5" /> : <step.icon className="h-3.5 w-3.5" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-[11px] font-medium ${step.done ? 'text-slate-400' : 'text-white'}`}>
                    {step.title}
                  </span>
                  <span className="block truncate text-[10px] text-slate-500">{step.hint}</span>
                </span>
                {!step.done && <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-600" />}
              </div>
            );

            return step.done ? (
              <div key={step.id}>{tile}</div>
            ) : (
              <Link key={step.id} href={step.href} className="group h-full">
                {tile}
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
