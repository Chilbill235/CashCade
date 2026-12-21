import { clientDeviceLabel, getClientDevice } from './device-client';
import { desktopBridge } from './desktop-client';

const SW_PATH = '/sw.js';

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}

/** ArrayBuffer key → the same base64url string the server/env uses. */
function keyToBase64Url(key: ArrayBuffer | null | undefined): string {
  if (!key) return '';
  const bytes = new Uint8Array(key);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Runtime public key, not the build-time inlined one. Falling back to the env
 * keeps older deployments working; the fetch is the source of truth so a key
 * rotated after the bundle was built cannot leave stale subscriptions behind.
 */
async function serverPublicKey(): Promise<string | null> {
  try {
    const response = await fetch('/api/push/key', { cache: 'no-store' });
    if (response.ok) {
      const data = (await response.json()) as { key?: string | null; configured?: boolean };
      // Check `configured` first: a mismatched key pair still returns a key,
      // and subscribing with it makes every future push fail with 400/401.
      if (data?.configured === false) return null;
      if (data?.key) return data.key;
    }
  } catch {
    /* offline: use the bundled key */
  }
  return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || null;
}

export function pushSupported(): boolean {
  if (desktopBridge()) return true;
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

/**
 * Silent repair for an already-granted browser: verifies the subscription was
 * created with the VAPID key this deployment uses (a rotated key makes every
 * send fail with 401/403), re-subscribes if not, and re-registers it so a
 * missing device id is backfilled. Safe to call on every page load.
 */
export async function syncPushSubscription(): Promise<void> {
  // The Windows app uses native Electron notifications, not browser web push.
  if (desktopBridge()) return;
  if (!pushSupported() || Notification.permission !== 'granted') return;
  const key = await serverPublicKey();
  if (!key) return;
  try {
    const registration = await navigator.serviceWorker.getRegistration('/');
    if (!registration) {
      // Permission exists but the worker is gone (storage cleared, update).
      await navigator.serviceWorker.register(SW_PATH, { scope: '/' });
    }
    const active = await navigator.serviceWorker.getRegistration('/');
    if (!active) return;

    let subscription = await active.pushManager.getSubscription();
    if (subscription) {
      const current = keyToBase64Url(subscription.options.applicationServerKey);
      if (current && current !== key.replace(/=+$/, '')) {
        await subscription.unsubscribe().catch(() => undefined);
        subscription = null;
      }
    }
    subscription ??= await active.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(key) as unknown as BufferSource,
    });

    const device = getClientDevice();
    const response = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        ...subscription.toJSON(),
        deviceId: device.id || undefined,
        deviceLabel: clientDeviceLabel(),
        platform: device.platform || undefined,
        // Re-save this browser after login without a fresh welcome push.
        silent: true,
      }),
    });
    if (response.ok) window.dispatchEvent(new Event('cashcade:push-synced'));
  } catch {
    /* the toggle in settings reports real errors; this path retries next visit */
  }
}

export async function enablePush(): Promise<{ ok: boolean; message: string }> {
  const desktop = desktopBridge();
  if (desktop) {
    try {
      return await desktop.enablePush();
    } catch {
      return { ok: false, message: 'Could not turn on Windows notifications. Try again.' };
    }
  }
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (!pushSupported()) {
    return {
      ok: false,
      message: isIos
        ? 'On iPhone and iPad, add Cashcade to your Home Screen first, open it from there, then enable push.'
        : 'This browser does not support web push.',
    };
  }
  if (Notification.permission === 'denied') {
    return {
      ok: false,
      message: 'Notifications are blocked for this site. Allow them in your browser site settings, then try again.',
    };
  }

  try {
    // iOS Safari only shows the permission prompt when requestPermission is
    // called directly inside the tap. Fetching the VAPID key first lost that
    // gesture and the prompt never appeared, so ask for permission before any
    // network wait.
    const permission =
      Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (permission !== 'granted') {
      return { ok: false, message: 'Notification permission was denied. Enable it in your browser settings.' };
    }

    const key = await serverPublicKey();
    if (!key) return { ok: false, message: 'Push is not configured on this deployment (missing VAPID public key).' };

    const registration = await navigator.serviceWorker.register(SW_PATH, { scope: '/' });
    await navigator.serviceWorker.ready;

    let existing = await registration.pushManager.getSubscription();
    // Rotating the VAPID key pair (or moving to a new deployment) leaves the old
    // subscription signed with a key the server can no longer use, and every
    // send then fails with 401/403. Re-subscribe instead of reusing it.
    if (existing) {
      const current = keyToBase64Url(existing.options.applicationServerKey);
      const expected = key.replace(/=+$/, '');
      if (current && current !== expected) {
        await existing.unsubscribe().catch(() => undefined);
        existing = null;
      }
    }

    const subscription =
      existing ??
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(key) as unknown as BufferSource,
      }));

    const device = getClientDevice();
    const response = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        ...subscription.toJSON(),
        deviceId: device.id || undefined,
        deviceLabel: clientDeviceLabel(),
        platform: device.platform || undefined,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401) {
        return { ok: false, message: 'Your session expired. Sign in again, then enable push.' };
      }
      return { ok: false, message: data?.error ?? 'Could not register this device for push.' };
    }
    return {
      ok: true,
      message: data.delivered
        ? 'Push enabled — a welcome notification is on its way.'
        : 'Push enabled for this device.',
    };
  } catch (error) {
    // Permission prompts, service-worker install and the push service can all
    // reject (private mode, blocked notifications, offline). Say which failed
    // instead of leaving the button spinning with no explanation.
    const name = error instanceof Error ? error.name : '';
    if (name === 'NotAllowedError') {
      return { ok: false, message: 'This browser blocked notifications. Allow them for this site and retry.' };
    }
    if (name === 'AbortError' || name === 'InvalidStateError') {
      return { ok: false, message: 'The push service could not be reached. Check your connection and retry.' };
    }
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'Push registration failed on this device.',
    };
  }
}

export async function disablePush(): Promise<{ ok: boolean; message: string }> {
  const desktop = desktopBridge();
  if (desktop) {
    try {
      return await desktop.disablePush();
    } catch {
      return { ok: false, message: 'Could not turn off Windows notifications. Try again.' };
    }
  }
  if (!pushSupported()) return { ok: false, message: 'This browser does not support web push.' };
  try {
    const registration = await navigator.serviceWorker.getRegistration('/');
    const subscription = await registration?.pushManager.getSubscription();
    if (subscription) {
      await fetch('/api/push/subscribe', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ endpoint: subscription.endpoint }),
      });
      await subscription.unsubscribe();
    } else {
      await fetch('/api/push/subscribe', { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: '{}' });
    }
    return { ok: true, message: 'Push notifications disabled on this device.' };
  } catch {
    return { ok: false, message: 'Could not disable push on this device.' };
  }
}

export async function currentPushState(): Promise<boolean> {
  const desktop = desktopBridge();
  if (desktop) {
    try {
      return await desktop.pushEnabled();
    } catch {
      return false;
    }
  }
  if (!pushSupported()) return false;
  try {
    const registration = await navigator.serviceWorker.getRegistration('/');
    const subscription = await registration?.pushManager.getSubscription();
    return Boolean(subscription) && Notification.permission === 'granted';
  } catch {
    return false;
  }
}
