'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowLeft, Check, Download, Loader2, Radio, Rocket, Smartphone } from 'lucide-react';
import { Badge } from '@/components/ui';

export function DownloadClient({
  campaign,
  platform,
  clickId,
}: {
  campaign: string;
  platform: string;
  clickId: string | null;
}) {
  const [state, setState] = useState<'idle' | 'installing' | 'installed' | 'error'>('idle');
  const [message, setMessage] = useState<string | null>(null);

  async function recordInstall() {
    setState('installing');
    setMessage(null);
    try {
      const response = await fetch('/api/track/app', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          campaign,
          event: 'install',
          version: '1.4.2',
          trackingId: clickId ?? undefined,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setState('error');
        setMessage(
          response.status === 401
            ? 'Sign in to record installs against your account, then reopen this tracked link.'
            : data?.error ?? 'Could not record the install.',
        );
        return;
      }
      setState('installed');
      setMessage('Install recorded. Open the app or finish the tutorial level to keep the event chain going.');
    } catch {
      setState('error');
      setMessage('Network error while recording the install.');
    }
  }

  return (
    <div className="relative min-h-dvh overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[560px] grid-lines opacity-30" />
      <div className="shell relative py-8">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-mint-400 font-display text-lg font-bold text-ink-950">
              C
            </span>
            <span className="h-display text-lg font-semibold">Cashcade</span>
          </Link>
          <Link href="/dashboard" className="btn-ghost btn-sm">
            Dashboard
          </Link>
        </div>

        <div className="mx-auto mt-14 max-w-md animate-fade-up">
          <div className="card glow-ring p-6 text-center">
            <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-mint-400/15 text-mint-300">
              <Smartphone className="h-7 w-7" />
            </span>
            <h1 className="h-display mt-4 text-2xl font-semibold">Cashcade for {platform === 'ios' ? 'iOS' : platform === 'desktop' ? 'desktop' : 'Android'}</h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              Track offers, watch payouts confirm and keep your streak alive from the app. Install events, opens and
              level completions sync back to your dashboard in real time.
            </p>

            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Badge tone="mint">
                <Radio className="h-3 w-3" />
                {campaign}
              </Badge>
              {clickId && <Badge tone="plum">click #{clickId}</Badge>}
              <Badge tone="slate">v1.4.2 · demo build</Badge>
            </div>

            <button type="button" onClick={recordInstall} disabled={state === 'installing'} className="btn-primary mt-6 w-full py-3">
              {state === 'installing' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : state === 'installed' ? (
                <Check className="h-4 w-4" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              {state === 'installed' ? 'Install recorded' : 'Install demo build'}
            </button>

            {message && (
              <p
                className={`mt-3 rounded-xl border px-3 py-2.5 text-[11px] leading-relaxed ${
                  state === 'error'
                    ? 'border-coral/30 bg-coral/10 text-coral'
                    : 'border-mint-400/25 bg-mint-400/[0.07] text-mint-300'
                }`}
              >
                {message}
              </p>
            )}

            <div className="mt-6 space-y-2 text-left">
              {[
                ['1', 'Install event posted to /api/track/app'],
                ['2', 'Open the app — the signed pixel records the launch'],
                ['3', 'Complete levels — each one is deduped and notified'],
              ].map(([step, body]) => (
                <div key={step} className="flex items-start gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-md bg-mint-400/15 text-[10px] font-semibold text-mint-300">
                    {step}
                  </span>
                  <p className="text-[11px] text-slate-500">{body}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between text-[11px] text-slate-600">
            <Link href="/dashboard/apps" className="inline-flex items-center gap-1 hover:text-slate-300">
              <Rocket className="h-3 w-3" /> Tracking console
            </Link>
            <Link href="/signup" className="inline-flex items-center gap-1 text-mint-300 hover:underline">
              Create an account <ArrowLeft className="h-3 w-3 rotate-180" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
