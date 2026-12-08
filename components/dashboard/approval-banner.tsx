'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { ApprovalActions } from '@/components/auth/approval-actions';
import { LiveTime } from '@/components/ui/live-time';

type PendingApproval = {
  id: string;
  label: string;
  ip: string | null;
  createdAt: string;
  expiresAt: string;
};

/**
 * Surfaces a pending device sign-in right away. It refreshes on the live
 * `cashcade:approval` event (SSE notification or a web push message) so the
 * prompt appears the moment the request arrives, and polls slowly as a fallback.
 */
export function ApprovalBanner() {
  const [approvals, setApprovals] = useState<PendingApproval[]>([]);

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/auth/approvals', { cache: 'no-store' });
      const data = response.ok ? await response.json() : null;
      if (data) setApprovals(data.approvals ?? []);
    } catch {
      /* keep the last known state */
    }
  }, []);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;

    async function tick() {
      if (!active) return;
      await load();
      if (active) timer = setTimeout(tick, 20_000);
    }

    const onApproval = () => void load();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void load();
    };

    void tick();
    window.addEventListener('cashcade:approval', onApproval);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      active = false;
      clearTimeout(timer);
      window.removeEventListener('cashcade:approval', onApproval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [load]);

  if (!approvals.length) return null;
  const newest = approvals[0];

  return (
    <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-gold/25 bg-gold/[0.07] px-4 py-3 sm:flex-row sm:items-center">
      <div className="flex items-start gap-2">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
        <div>
          <p className="text-sm font-semibold text-gold">
            {approvals.length === 1 ? 'Sign-in waiting for approval' : `${approvals.length} sign-ins waiting`}
          </p>
          <p className="text-[11px] text-slate-400">
            {newest.label} · {newest.ip ?? 'unknown ip'} · <LiveTime iso={newest.createdAt} /> · expires <LiveTime iso={newest.expiresAt} />
          </p>
        </div>
      </div>
      <div className="sm:ml-auto">
        <ApprovalActions
          approvalId={newest.id}
          compact
          onResolved={() => setApprovals((prev) => prev.filter((item) => item.id !== newest.id))}
        />
      </div>
      <Link href="/dashboard/security" className="text-[11px] font-medium text-gold/90 hover:underline">
        Review
      </Link>
    </div>
  );
}
