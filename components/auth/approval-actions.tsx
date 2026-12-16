'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Check, Loader2, ShieldX } from '@/components/icons';

type Decision = 'approve' | 'deny';

/**
 * The two decisions that matter on a phone. Buttons are sized for a thumb
 * (56px tall, full width) and every outcome is stated plainly, because this is
 * the screen a push notification drops the user onto.
 */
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
  // A 401 means this browser is signed out, which the generic "expired" copy
  // hides. Keep the two outcomes separate.
  const [needsSignIn, setNeedsSignIn] = useState(false);

  async function resolve(decision: Decision) {
    setBusy(decision);
    setError(null);
    setNeedsSignIn(false);
    try {
      const response = await fetch('/api/auth/approvals', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: approvalId, decision }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 401) {
          setNeedsSignIn(true);
          setError('Sign in on this device to approve the request.');
          return;
        }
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
    const approved = result === 'approved';
    return (
      <div
        role="status"
        className={`animate-pop-in rounded-2xl border px-4 py-5 text-center ${
          approved ? 'border-mint-400/30 bg-mint-400/[0.08]' : 'border-coral/30 bg-coral/[0.08]'
        }`}
      >
        <span
          className={`mx-auto grid h-12 w-12 place-items-center rounded-full ${
            approved ? 'bg-mint-400/15 text-mint-300' : 'bg-coral/15 text-coral'
          }`}
        >
          {approved ? <Check className="h-6 w-6" /> : <ShieldX className="h-6 w-6" />}
        </span>
        <p className={`mt-3 text-sm font-semibold ${approved ? 'text-mint-300' : 'text-coral'}`}>
          {approved ? 'Sign-in approved' : 'Sign-in denied'}
        </p>
        <p className="mt-1 text-[12px] leading-relaxed text-slate-400">
          {approved
            ? 'The other device is unlocking now and will finish signing in on its own.'
            : 'The other device stays signed out. Nothing was shared with it.'}
        </p>
      </div>
    );
  }

  return (
    <div className={compact ? 'flex flex-wrap items-center gap-2' : 'space-y-2.5'}>
      <button
        type="button"
        onClick={() => void resolve('approve')}
        disabled={busy !== null}
        className={`btn-primary btn-xl justify-center ${compact ? 'btn-sm' : 'w-full'}`}
      >
        {busy === 'approve' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
        {compact ? 'Approve' : 'Approve sign-in'}
      </button>
      <button
        type="button"
        onClick={() => void resolve('deny')}
        disabled={busy !== null}
        className={`btn-ghost justify-center border-coral/25 bg-coral/[0.06] text-coral hover:border-coral/40 hover:bg-coral/[0.1] ${
          compact ? 'btn-sm' : 'btn-xl w-full'
        }`}
      >
        {busy === 'deny' ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldX className="h-4 w-4" />}
        Deny
      </button>
      {error && (
        <div role="alert" className="text-center">
          <p className="text-[11px] text-coral">{error}</p>
          {needsSignIn && (
            <Link
              href={`/login?next=${encodeURIComponent(
                typeof window === 'undefined' ? '/dashboard/security' : window.location.pathname + window.location.search,
              )}`}
              className="mt-1 inline-block text-[11px] font-semibold text-mint-300 hover:text-mint-200"
            >
              Sign in to approve →
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
