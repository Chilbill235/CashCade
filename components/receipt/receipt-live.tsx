'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Copy, RefreshCw } from 'lucide-react';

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

/** Copy the share link and force a fresh status read on the public receipt. */
export function ReceiptActions({ status }: { status: string }) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1_600);
    } catch {
      /* clipboard blocked */
    }
  }

  function refresh() {
    setRefreshing(true);
    router.refresh();
    window.setTimeout(() => setRefreshing(false), 700);
  }

  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={() => void copyLink()} className="btn-ghost btn-sm justify-center">
        {copied ? <Check className="h-3.5 w-3.5 text-mint-300" /> : <Copy className="h-3.5 w-3.5" />}
        {copied ? 'Link copied' : 'Copy receipt link'}
      </button>
      {!FINAL_STATUSES.has(status) && (
        <button type="button" onClick={refresh} disabled={refreshing} className="btn-ghost btn-sm justify-center">
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh status
        </button>
      )}
    </div>
  );
}
