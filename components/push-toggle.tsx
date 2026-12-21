'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BellRing, Download, Loader2, Send, ShieldAlert, Smartphone, Trash2 } from '@/components/icons';
import { currentPushState, disablePush, enablePush, pushSupported } from '@/lib/push-client';
import { desktopBridge } from '@/lib/desktop-client';
import { getClientDevice } from '@/lib/device-client';
import { useLive } from '@/components/live-provider';

export function PushToggle({ configured }: { configured: boolean }) {
  const { toast, refresh } = useLive();
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [supported, setSupported] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [iosGate, setIosGate] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('default');
  const [devices, setDevices] = useState<
    Array<{ key: string; deviceId: string | null; label: string; lastUsedAt: string | null }>
  >([]);
  const [thisDeviceId, setThisDeviceId] = useState<string | null>(null);
  const [nativeDevices, setNativeDevices] = useState<
    Array<{ id: string; platform: string; deviceId: string | null; label: string }>
  >([]);
  const [nativeConfigured, setNativeConfigured] = useState(false);
  const [desktop, setDesktop] = useState(false);

  async function loadDevices() {
    try {
      const response = await fetch('/api/push/subscribe', { cache: 'no-store' });
      const data = response.ok ? await response.json() : null;
      if (data) setDevices(data.devices ?? []);
      const nativeResponse = await fetch('/api/push/native', { cache: 'no-store' });
      const nativeData = nativeResponse.ok ? await nativeResponse.json() : null;
      if (nativeData) {
        setNativeDevices(nativeData.devices ?? []);
        setNativeConfigured(Boolean(nativeData.configured));
      }
    } catch {
      /* keep the previous list */
    }
  }

  async function removeNative(id: string) {
    setBusy(true);
    try {
      await fetch('/api/push/native', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      await loadDevices();
      toast('Native push removed for that device.', 'info');
    } finally {
      setBusy(false);
    }
  }

  async function removeDevice(deviceId: string) {
    setBusy(true);
    try {
      await fetch('/api/push/subscribe', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ deviceId }),
      });
      await loadDevices();
      toast('Push notifications removed for that device.', 'info');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    setDesktop(Boolean(desktopBridge()));
    setSupported(pushSupported());
    setPermission(
      typeof Notification !== 'undefined' && 'permission' in Notification ? Notification.permission : 'unsupported',
    );
    void currentPushState().then(setEnabled);
    void loadDevices();
    try {
      setThisDeviceId(getClientDevice().id || null);
    } catch {
      setThisDeviceId(null);
    }

    if (typeof window === 'undefined') return;
    const isIos = /iphone|ipad|ipod/i.test(window.navigator.userAgent);
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIosGate(isIos && !standalone);

    // Returning from the browser's site settings or another tab should show
    // the new permission state without a full page reload.
    const sync = () => {
      if (typeof Notification !== 'undefined' && 'permission' in Notification) {
        setPermission(Notification.permission);
      }
      void currentPushState().then((on) => {
        setEnabled(on);
        if (on) void loadDevices();
      });
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') sync();
    };
    const onSynced = () => void loadDevices();
    window.addEventListener('focus', sync);
    window.addEventListener('cashcade:push-synced', onSynced);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('focus', sync);
      window.removeEventListener('cashcade:push-synced', onSynced);
      document.removeEventListener('visibilitychange', onVisible);
    };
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
        if (typeof Notification !== 'undefined' && 'permission' in Notification) {
          setPermission(Notification.permission);
        }
        if (result.ok) {
          await refresh();
          await loadDevices();
        }
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Push registration failed.');
    } finally {
      setBusy(false);
    }
  }

  async function sendTest(kind: 'offer' | 'approval' = 'offer') {
    setBusy(true);
    try {
      const bridge = desktopBridge();
      if (bridge) {
        const result = await bridge.testNotification(kind === 'approval' ? 'security' : 'offer');
        setMessage(result.message);
        toast(result.message, result.ok ? 'success' : 'error');
        return;
      }
      const response = await fetch('/api/push/test', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ kind }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage(data?.error ?? 'Could not send test notification.');
        toast(data?.error ?? 'Could not send test notification.', 'error');
        return;
      }
      const delivered = Number(data.delivered ?? 0);
      const failed = Number(data.failed ?? 0);
      if (!delivered) {
        // Say *why* nothing arrived instead of "Delivered to 0 devices".
        const reason =
          data.skipped === 'unconfigured'
            ? 'Push is not configured on the server (VAPID keys).'
            : data.skipped === 'no_subscriptions'
              ? 'No device is registered for push yet — enable it above first.'
              : data.skipped === 'filtered'
                ? 'This notification was filtered out for every device.'
                : failed
                  ? `${failed} subscription${failed === 1 ? '' : 's'} failed at the push service.`
                  : 'No device received the test notification.';
        setMessage(reason);
        toast(reason, 'error');
        return;
      }
      setMessage(
        `Delivered to ${delivered} device${delivered === 1 ? '' : 's'}${failed ? ` · ${failed} failed` : ''}.`,
      );
      toast(kind === 'approval' ? 'Test approval push sent.' : 'Test push sent.', 'success');
    } catch {
      setMessage('Network error while sending the test notification.');
      toast('Network error while sending the test notification.', 'error');
    } finally {
      setBusy(false);
    }
  }

  const blocked = (!configured && !desktop) || !supported;
  const permissionDenied = !desktop && permission === 'denied' && !enabled;

  return (
    <div className="card p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-mint-400/10 text-mint-300">
            <BellRing className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-semibold text-white">
              {desktop ? 'Windows desktop notifications' : 'Browser push notifications'}
            </p>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
              {desktop
                ? 'Native Windows toasts from the desktop app. They work while the window is hidden or in the tray, without a browser push service. While the app is visible you get the in-app toast instead — never both.'
                : 'OS push is for when Cashcade is closed or in the background. While any Cashcade tab or app window is visible, you get an in-app toast instead — never both.'}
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

      {!configured && !desktop && (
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

      {permissionDenied && (
        <div className="mt-4 rounded-xl border border-coral/25 bg-coral/[0.07] p-3">
          <p className="text-[11px] font-semibold text-coral">Notifications are blocked in this browser</p>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
            Open this site&apos;s settings in your browser (the padlock or sliders icon in the address bar), change
            Notifications to Allow, then come back and enable push again. On iPhone this is under Settings →
            Notifications → Cashcade once the app is on your Home Screen.
          </p>
        </div>
      )}

      {iosGate && !desktop && (
        <div className="mt-4 rounded-xl border border-gold/25 bg-gold/[0.07] p-3">
          <p className="text-[11px] font-semibold text-gold">iOS needs the Home Screen app</p>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
            Apple only delivers web push to apps installed from Safari 16.4+. Add Cashcade to your Home Screen, open it
            from there, then enable push — it will arrive even when the app is closed. iOS Safari does not draw action
            buttons on notifications, so tapping one opens the matching Cashcade screen with the same two buttons
            (Approve/Deny, Track payout/Got it). Android and desktop browsers show the buttons on the notification
            itself.
          </p>
          <Link href="/install" className="btn-primary btn-sm mt-2.5">
            <Download className="h-3.5 w-3.5" /> Add to Home Screen
          </Link>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={toggle}
          disabled={busy || blocked || iosGate || permissionDenied}
          className={enabled ? 'btn-ghost btn-sm' : 'btn-primary btn-sm'}
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
          {enabled ? 'Disable on this device' : desktop ? 'Enable notifications' : 'Enable push'}
        </button>
        <button type="button" onClick={() => void sendTest('offer')} disabled={busy || !enabled} className="btn-ghost btn-sm">
          <Send className="h-3.5 w-3.5" />
          {desktop ? 'Test Windows alert' : 'Send test'}
        </button>
        {!desktop && (
          <button
            type="button"
            onClick={() => void sendTest('approval')}
            disabled={busy || !enabled || iosGate}
            className="btn-ghost btn-sm"
            title="Sends a real Approve/Deny prompt to this device"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            Test approval
          </button>
        )}
      </div>

      <p className="mt-3 text-[10px] leading-relaxed text-slate-500">
        {desktop
          ? 'Tip: click a Windows toast to open the matching Cashcade screen. The tray icon shows unread count and the app flashes on the taskbar when a new alert arrives while hidden.'
          : 'Tip: after tapping Send test, press and hold the notification on Android (or expand it on desktop) to see its action buttons. iOS Safari does not draw action buttons; tapping the push opens the matching screen with the same actions.'}
      </p>

      {!desktop && devices.length > 0 && (
        <div className="mt-4 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
            Devices receiving push
          </p>
          <ul className="mt-2 space-y-1.5">
            {devices.map((device) => {
              const current = Boolean(device.deviceId && thisDeviceId && device.deviceId === thisDeviceId);
              return (
                <li key={device.key} className="flex items-center gap-2">
                  <Smartphone className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                  <span className="min-w-0 flex-1 truncate text-[11px] text-slate-300">{device.label}</span>
                  {current ? (
                    <span className="shrink-0 rounded-md bg-mint-400/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-mint-300">
                      this device
                    </span>
                  ) : device.deviceId ? (
                    <button
                      type="button"
                      onClick={() => void removeDevice(device.deviceId!)}
                      disabled={busy}
                      aria-label={`Stop push for ${device.label}`}
                      className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-slate-500 transition hover:bg-coral/10 hover:text-coral disabled:opacity-40"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  ) : (
                    <span className="shrink-0 text-[9px] text-slate-600">linked on next visit</span>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-[10px] leading-relaxed text-slate-600">
            Sign-in approvals are sent only to the device already signed in on your network — never to the browser
            asking to sign in.
          </p>
        </div>
      )}

      {nativeDevices.length > 0 && (
        <div className="mt-4 rounded-xl border border-mint-400/20 bg-mint-400/[0.04] p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-mint-300/90">
              Native app push (iOS)
            </p>
            <span className="text-[9px] text-slate-500">{nativeConfigured ? 'APNs ready' : 'APNs keys needed'}</span>
          </div>
          <ul className="mt-2 space-y-1.5">
            {nativeDevices.map((device) => (
              <li key={device.id} className="flex items-center gap-2">
                <Smartphone className="h-3.5 w-3.5 shrink-0 text-mint-300/80" />
                <span className="min-w-0 flex-1 truncate text-[11px] text-slate-300">{device.label}</span>
                <button
                  type="button"
                  onClick={() => void removeNative(device.id)}
                  disabled={busy}
                  aria-label={`Stop native push for ${device.label}`}
                  className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-slate-500 transition hover:bg-coral/10 hover:text-coral disabled:opacity-40"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[10px] leading-relaxed text-slate-600">
            Push buttons on the iPhone lock screen come from the native app build. See IOS-APP.md for the APNs setup.
          </p>
        </div>
      )}

      {message && <p className="mt-3 text-[11px] text-slate-500">{message}</p>}
    </div>
  );
}
