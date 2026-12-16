'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { RefreshCw } from '@/components/icons';

const FINAL_STATUSES = new Set(['completed', 'failed', 'cancelled']);

/**
 * A receipt is a public, read-only page, but a payout can still be moving when
 * it is shared. Refresh the server component while the payout is live so the
 * status and transaction hash do not stay stale on the viewer's screen.
 */
export function ReceiptLive({ status }: { status: string }) {
  const router = useRouter();

  useEffect(() => {
    if (FINAL_STATUSES.has(status)) return;
    const refresh = () => router.refresh();
    const timer = window.setInterval(refresh, 6_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [router, status]);

  return null;
}

/** Force a fresh status read on the public receipt while the payout is live. */
export function ReceiptRefreshButton({ status }: { status: string }) {
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);
  if (FINAL_STATUSES.has(status)) return null;

  function refresh() {
    setRefreshing(true);
    router.refresh();
    window.setTimeout(() => setRefreshing(false), 700);
  }

  return (
    <button
      type="button"
      onClick={refresh}
      disabled={refreshing}
      className="press btn-ghost min-h-[44px] w-full justify-center"
    >
      <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
      Refresh status
    </button>
  );
}
