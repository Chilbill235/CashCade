'use client';

import { useState } from 'react';
import { Check, Loader2, ShieldX } from 'lucide-react';

type Decision = 'approve' | 'deny';

export function ApprovalActions({
  approvalId,
  onResolved,
  compact = false,
}: {
  approvalId: string;
  onResolved?: (status: 'approved' | 'denied') => void;
  compact?: boolean;
}) {
  const [busy, setBusy] = useState<Decision | null>(null);
  const [result, setResult] = useState<'approved' | 'denied' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function resolve(decision: Decision) {
    setBusy(decision);
    setError(null);
    try {
      const response = await fetch('/api/auth/approvals', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: approvalId, decision }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.error ?? 'This request can no longer be confirmed.');
        return;
      }
      const status = data.status === 'denied' ? 'denied' : 'approved';
      setResult(status);
      onResolved?.(status);
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setBusy(null);
    }
  }

  if (result) {
    return (
      <p
        className={`flex items-center gap-1.5 text-xs font-medium ${
          result === 'approved' ? 'text-mint-300' : 'text-coral'
        }`}
      >
        {result === 'approved' ? <Check className="h-3.5 w-3.5" /> : <ShieldX className="h-3.5 w-3.5" />}
        {result === 'approved' ? 'Sign-in approved.' : 'Sign-in denied.'}
      </p>
    );
  }

  return (
    <div className={compact ? 'flex flex-wrap items-center gap-2' : 'space-y-2'}>
      <button
        type="button"
        onClick={() => void resolve('approve')}
        disabled={busy !== null}
        className={`btn-primary btn-sm justify-center ${compact ? '' : 'w-full'}`}
      >
        {busy === 'approve' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
        Approve
      </button>
      <button
        type="button"
        onClick={() => void resolve('deny')}
        disabled={busy !== null}
        className={`btn-ghost btn-sm justify-center border-coral/30 text-coral ${compact ? '' : 'w-full'}`}
      >
        {busy === 'deny' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldX className="h-3.5 w-3.5" />}
        Deny
      </button>
      {error && <p className="text-[11px] text-coral">{error}</p>}
    </div>
  );
}
