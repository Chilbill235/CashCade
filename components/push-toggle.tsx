'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BellRing, Download, Loader2, Send, ShieldAlert } from 'lucide-react';
import { currentPushState, disablePush, enablePush, pushSupported } from '@/lib/push-client';
import { useLive } from '@/components/live-provider';

export function PushToggle({ configured }: { configured: boolean }) {
  const { toast, refresh } = useLive();
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [supported, setSupported] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [iosGate, setIosGate] = useState(false);

  useEffect(() => {
    setSupported(pushSupported());
    void currentPushState().then(setEnabled);

    if (typeof window === 'undefined') return;
    const isIos = /iphone|ipad|ipod/i.test(window.navigator.userAgent);
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIosGate(isIos && !standalone);
  }, []);

  async function toggle() {
    setBusy(true);
    setMessage(null);
    try {
      if (enabled) {
        const result = await disablePush();
        setMessage(result.message);
        setEnabled(false);
        toast(result.message, result.ok ? 'info' : 'error');
      } else {
        const result = await enablePush();
        setMessage(result.message);
        setEnabled(result.ok);
        toast(result.message, result.ok ? 'success' : 'error');
        if (result.ok) await refresh();
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Push registration failed.');
    } finally {
      setBusy(false);
    }
  }

  async function sendTest() {
    setBusy(true);
    try {
      const response = await fetch('/api/push/test', { method: 'POST' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage(data?.error ?? 'Could not send test notification.');
        toast(data?.error ?? 'Could not send test notification.', 'error');
      } else {
        setMessage(`Delivered to ${data.delivered} device${data.delivered === 1 ? '' : 's'}.`);
        toast('Test push sent.', 'success');
      }
    } finally {
      setBusy(false);
    }
  }

  const blocked = !configured || !supported;

  return (
    <div className="card p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-mint-400/10 text-mint-300">
            <BellRing className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-semibold text-white">Browser push notifications</p>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
              Get pinged the moment an offer is approved, a payout moves on-chain, or a new device signs in.
            </p>
          </div>
        </div>
        <span
          className={`pill shrink-0 ${
            enabled ? 'border-mint-400/30 bg-mint-400/10 text-mint-300' : 'border-white/10 bg-white/[0.04] text-slate-400'
          }`}
        >
          {enabled ? 'on' : 'off'}
        </span>
      </div>

      {!configured && (
        <p className="mt-4 flex items-start gap-2 rounded-xl border border-gold/25 bg-gold/[0.07] px-3 py-2.5 text-[11px] text-gold">
          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Add NEXT_PUBLIC_VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY to this deployment to deliver real pushes. You can still
          preview the in-app notification center.
        </p>
      )}
      {!supported && (
        <p className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-[11px] text-slate-400">
          This browser does not support the Push API. Try Chrome, Edge or Firefox on desktop/Android.
        </p>
      )}

      {iosGate && (
        <div className="mt-4 rounded-xl border border-gold/25 bg-gold/[0.07] p-3">
          <p className="text-[11px] font-semibold text-gold">iOS needs the Home Screen app</p>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
            Apple only delivers web push to apps installed from Safari 16.4+. Add Cashcade to your Home Screen, open it
            from there, then enable push — it will arrive even when the app is closed. Long-press a notification to
            open it; sign-in approvals are confirmed from there.
          </p>
          <Link href="/install" className="btn-primary btn-sm mt-2.5">
            <Download className="h-3.5 w-3.5" /> Add to Home Screen
          </Link>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={toggle} disabled={busy || blocked || iosGate} className={enabled ? 'btn-ghost btn-sm' : 'btn-primary btn-sm'}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
          {enabled ? 'Disable on this device' : 'Enable push'}
        </button>
        <button type="button" onClick={sendTest} disabled={busy || !enabled} className="btn-ghost btn-sm">
          <Send className="h-3.5 w-3.5" />
          Send test
        </button>
      </div>

      {message && <p className="mt-3 text-[11px] text-slate-500">{message}</p>}
    </div>
  );
}
