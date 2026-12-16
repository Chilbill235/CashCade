'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, LifeBuoy, RefreshCw } from '@/components/icons';
import type { SupportBootstrap } from '@/lib/support-types';
import { SupportAgentDesk } from './support-agent-desk';
import { UserSupportPortal } from './user-support-portal';

export function SupportShell() {
  const [bootstrap, setBootstrap] = useState<SupportBootstrap | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const response = await fetch('/api/support/bootstrap', { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.error ?? 'Could not load the support desk.');
        return;
      }
      setBootstrap(data as SupportBootstrap);
    } catch {
      setError('Network error while loading support.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) {
    return (
      <div className="card mx-auto max-w-lg p-6 text-center shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] sm:p-8">
        <span className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl border border-coral/25 bg-coral/[0.08] text-coral">
          <AlertTriangle className="h-5 w-5" />
        </span>
        <p className="text-sm font-semibold text-white">Support desk unavailable</p>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{error}</p>
        <button type="button" onClick={() => void load()} className="btn-primary mt-4 min-h-[44px] px-4 text-xs">
          <RefreshCw className="h-3.5 w-3.5" /> Try again
        </button>
      </div>
    );
  }

  if (!bootstrap) {
    return (
      <div className="space-y-4" role="status" aria-live="polite">
        <div className="h-28 animate-pulse rounded-[22px] border border-white/[0.06] bg-white/[0.03]" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="card h-72 animate-pulse lg:col-span-5" />
          <div className="card h-[520px] animate-pulse lg:col-span-7" />
        </div>
        <span className="sr-only">Loading support…</span>
      </div>
    );
  }

  if (bootstrap.account.isStaff && bootstrap.staff) {
    return <SupportAgentDesk bootstrap={bootstrap} />;
  }
  return <UserSupportPortal bootstrap={bootstrap} />;
}

export function SupportShellFallback() {
  return (
    <div className="card mx-auto flex max-w-md flex-col items-center gap-2 p-8 text-center">
      <LifeBuoy className="h-6 w-6 text-mint-300" />
      <p className="text-sm font-semibold text-white">Support</p>
    </div>
  );
}
