'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

/**
 * The suspended page is outside the dashboard shell, so it has no live event
 * stream. A short poll still makes an unban/unfreeze appear without a reload.
 */
export function SuspendedWatcher({
  status,
  statusReason,
  blocked = false,
}: {
  status: string;
  statusReason: string | null;
  blocked?: boolean;
}) {
  const router = useRouter();
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);
  const lastState = useRef(`${status}|${statusReason ?? ''}`);

  useEffect(() => {
    let active = true;

    async function check() {
      const response = await fetch('/api/auth/session', { cache: 'no-store' }).catch(() => null);
      if (!active || !response?.ok) return;
      const data = await response.json().catch(() => null);
      if (!active || !data?.authenticated) return;
      setCheckedAt(new Date());
      if (data.account?.status === 'active' && !blocked) {
        router.replace('/dashboard');
        router.refresh();
        return;
      }
      const nextState = `${data.account?.status ?? ''}|${data.account?.statusReason ?? ''}`;
      if (nextState !== lastState.current) {
        lastState.current = nextState;
        router.refresh();
      }
    }

    void check();
    // Faster than the old 10s so an unban/unfreeze lands while the person is
    // looking at the page, not long after.
    const timer = setInterval(check, 4_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [router, blocked]);

  return (
    <p className="mt-4 text-center text-[11px] text-slate-600" aria-live="polite">
      {checkedAt
        ? `Status checked ${checkedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · updates automatically`
        : 'Checking your account status…'}
    </p>
  );
}
