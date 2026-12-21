/* Cashcade service worker: closed-browser push, deep links, badge, offline shell.
 *
 * No third-party ad worker is imported here any more. That worker registered its
 * own push listener, so sponsored "notifications" and click/pop ads kept
 * arriving even after the app was closed and even with sponsored breaks turned
 * off in settings. Every notification this worker shows is now one of our own
 * pushes, and the app's rewarded break is in-app only.
 */
const VERSION = 'cashcade-v21';
const SHELL = ['/offline', '/icon.svg', '/manifest.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(SHELL))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      // Also clears the old ad-flag cache from previous versions.
      await Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

async function setBadge(count) {
  try {
    if (count > 0) await self.navigator.setAppBadge?.(count);
    else await self.navigator.clearAppBadge?.();
  } catch (error) {
    /* Badging API not available */
  }
}

/** Absolute http(s) URL or null. Safari rejects relative navigation targets. */
function absoluteUrl(value) {
  if (!value || typeof value !== 'string') return null;
  try {
    const url = new URL(value, self.location.origin);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * Keep only actions the Notifications API accepts. Safari ignores actions
 * entirely (long-press shows only "View"), while Chrome/Android render two.
 * A sign-in approval always gets Approve/Deny even if the payload forgot them,
 * and a malformed entry never strips the buttons off the whole notification.
 */
function notificationActions(raw, approvalId, notificationId, kind) {
  const actions = [];
  const add = (action, title, icon, first) => {
    const id = String(action || '')
      .replace(/[^a-z_]/gi, '')
      .slice(0, 24);
    const label = String(title || '')
      .trim()
      .slice(0, 40);
    if (!id || !label || actions.some((item) => item.action === id)) return;
    const entry = { action: id, title: label };
    const safeIcon = absoluteUrl(icon);
    if (safeIcon) entry.icon = safeIcon;
    if (first) actions.unshift(entry);
    else actions.push(entry);
  };
  const openTitle =
    kind === 'cashout'
      ? 'Track payout'
      : kind === 'login' || kind === 'security'
        ? 'Review'
        : kind === 'offer'
          ? 'View credit'
          : kind === 'bonus'
            ? 'View bonus'
            : kind === 'marketing'
              ? 'Open offer'
              : 'Open';

  if (approvalId) {
    add('approve', 'Approve');
    add('deny', 'Deny');
  }
  if (Array.isArray(raw)) {
    for (const item of raw) add(item && item.action, item && item.title, item && item.icon);
  }
  if (!approvalId && !actions.some((item) => item.action === 'open')) {
    add('open', openTitle, null, true);
  }
  if (!approvalId && actions.length < 2) {
    if (notificationId) add('mark_read', kind === 'login' ? 'That was me' : 'Got it');
    else add('dismiss', 'Dismiss');
  }
  return actions.slice(0, 2);
}

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SET_BADGE') setBadge(Number(event.data.count) || 0);
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cached = await caches.match('/offline');
        return cached || new Response('Offline', { status: 503, headers: { 'content-type': 'text/plain' } });
      }),
    );
    return;
  }

  // Build assets are content-hashed and immutable, so the HTTP cache already
  // handles them. Keeping them in this worker's cache was what served an old
  // JS chunk after a deploy, and React died on the mismatch (the white "client
  // side exception" page). Leave them to the network entirely.
  if (url.pathname.startsWith('/_next/') || /\.(css|js)$/.test(url.pathname)) return;

  // Images and fonts are safe and slow, so a cache-first copy still helps.
  if (/\.(svg|woff2?|png|jpg|jpeg|webp|ico)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(VERSION).then((cache) => cache.put(request, copy)).catch(() => undefined);
          }
          return response;
        });
      }),
    );
  }
});

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (error) {
    payload = {};
  }

  // Every Cashcade push carries `kind`; approvals also carry approvalId and
  // notificationId. Anything else is not ours (a stray or third-party payload)
  // and is dropped, so it can never raise a "Cashcade" banner.
  const ours = Boolean(payload && (payload.kind || payload.approvalId || payload.notificationId));
  if (!ours) return;

  // Safari 18.4+ can hand a declarative message here with no data; fall back to
  // the notification it proposed instead of showing an empty one.
  const proposed = event.notification || null;
  const title = payload.title || proposed?.title || 'Cashcade';
  const bodyText = payload.body || proposed?.body || 'New activity on your account.';
  // `navigate` is what Safari 18.4+ opens on tap and is the only way an iPhone
  // reaches the approval screen, because notificationclick is unreliable there.
  const baseTarget = absoluteUrl(payload.url) || absoluteUrl('/dashboard');
  let target = absoluteUrl(payload.navigate) || baseTarget;
  const icon = absoluteUrl(payload.icon) || absoluteUrl('/api/brand/icon?size=192&variant=default');
  const badge = absoluteUrl(payload.badge) || absoluteUrl('/api/brand/icon?size=72&variant=badge');
  const image = absoluteUrl(payload.image) || undefined;
  const approvalModal =
    absoluteUrl(payload.modalUrl) ||
    (payload.approvalId
      ? absoluteUrl(`/dashboard/security?notifModal=security_approval&requestId=${encodeURIComponent(payload.approvalId)}`)
      : null);
  const ua = self.navigator.userAgent || '';
  const appleSafari = /safari/i.test(ua) && !/chrome|chromium|crios|edg|firefox/i.test(ua);
  // Safari ignores notification action buttons. For those devices, open the
  // deep-linked in-app action sheet on tap so the same actions (Approve / Deny,
  // Track payout, Reply, etc.) are one tap away inside the app.
  if (approvalModal) target = approvalModal;
  if (appleSafari && payload.notificationId && !payload.approvalId && baseTarget) {
    try {
      const sheet = new URL('/dashboard/notifications', self.location.origin);
      sheet.searchParams.set('open', String(payload.notificationId));
      target = sheet.href;
    } catch (error) {
      /* keep the deep link */
    }
  }
  const important = Boolean(
    payload.important ||
      payload.approvalId ||
      payload.requireInteraction ||
      payload.kind === 'cashout' ||
      payload.kind === 'login' ||
      payload.kind === 'security',
  );

  const actions = notificationActions(payload.actions, payload.approvalId, payload.notificationId, payload.kind);
  const options = {
    body: bodyText,
    icon,
    badge,
    tag: payload.tag || undefined,
    renotify: Boolean(payload.renotify),
    requireInteraction: Boolean(payload.requireInteraction),
    data: {
      url: baseTarget || target,
      sheetUrl: approvalModal || target,
      title,
      notificationId: payload.notificationId || null,
      approvalId: payload.approvalId || null,
      kind: payload.kind || 'system',
      important,
      timestamp: payload.timestamp || Date.now(),
    },
    vibrate: payload.approvalId ? [120, 60, 120, 60, 120] : [90, 40, 90],
    timestamp: payload.timestamp || Date.now(),
    actions,
    dir: 'ltr',
    lang: 'en',
  };

  // `image` is ignored by browsers that do not support expandable previews,
  // but is a real raster PNG so iOS/Android render it when supported.
  if (image) options.image = image;
  // `navigate` is a Safari extension. Keeping it out of Chrome/Firefox options
  // avoids any chance that one unsupported member makes showNotification throw
  // and fall back to a notification without the Approve/Deny buttons.
  if (appleSafari) options.navigate = target;

  event.waitUntil(
    (async () => {
      // Keep the app-icon badge honest even when no tab is open.
      if (Number.isFinite(Number(payload.badgeCount))) await setBadge(Number(payload.badgeCount));
      const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clientList) {
        client.postMessage({ type: 'PUSH_RECEIVED', title, body: options.body, url: target });
        // Only a tab the user can actually see gets the in-app toast. A hidden
        // tab would otherwise queue a stale toast for when it is opened again.
        if (client.visibilityState !== 'visible') continue;
        client.postMessage({
          type: 'SW_PUSH_RECEIVED',
          payload: {
            title,
            body: options.body,
            url: target,
            kind: payload.kind || 'system',
            notificationId: payload.notificationId || null,
            approvalId: payload.approvalId || null,
            icon,
            image: image || null,
          },
        });
      }
      // Notification policy, identical on phone and desktop:
      //  - When any Cashcade tab or app window is visible (focused or just on
      //    screen), the user is already in the app. Show ONLY the in-app toast —
      //    never an OS push banner, even for important events.
      //  - The OS push banner is used only when the app is closed or hidden.
      // Test pushes opt out with forceShow so buttons can be checked.
      const focused = clientList.some((client) => client.focused);
      const visible = clientList.some((client) => client.visibilityState === 'visible');
      if (!payload.forceShow) {
        if (focused || visible) return;
      }
      try {
        await self.registration.showNotification(title, options);
      } catch (error) {
        // One bad option should never turn a push into a silent one. Keep the
        // actions in the fallback: losing Approve/Deny was worse than the
        // original error.
        await self.registration
          .showNotification(title, {
            body: bodyText,
            icon,
            badge,
            tag: options.tag,
            data: options.data,
            actions,
            requireInteraction: options.requireInteraction,
            ...(image ? { image } : {}),
            ...(appleSafari ? { navigate: target } : {}),
          })
          .catch(() => undefined);
      }
    })(),
  );
});

async function focusOrOpen(raw, sheetMessage) {
  const target = absoluteUrl(raw) || absoluteUrl('/dashboard');
  const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const targetUrl = new URL(target);

  for (const client of clients) {
    let clientUrl = null;
    try {
      clientUrl = new URL(client.url);
    } catch (error) {
      clientUrl = null;
    }
    if (!clientUrl) continue;
    // Any open Cashcade window can be reused. The old check needed both paths
    // to be prefixes of each other, so tapping a payout push while the app sat
    // on /dashboard/offers opened a second window instead of focusing the app
    // and navigating to the deep link.
    if (clientUrl.origin !== targetUrl.origin) continue;
    if (!('focus' in client)) continue;
    await client.focus();
    if (sheetMessage && client.postMessage) {
      try {
        client.postMessage(sheetMessage);
      } catch (error) {
        /* client went away */
      }
    }
    if (client.url !== target && 'navigate' in client) {
      await client.navigate(target).catch(() => undefined);
    }
    return;
  }
  const opened = await self.clients.openWindow(target);
  if (opened && 'focus' in opened) await opened.focus().catch(() => undefined);
}

/**
 * Approve/deny straight from the notification. Chrome/Android render these as
 * buttons; Safari (macOS and iOS) has no action buttons at all, so there the
 * notification’s tap target is /approve/<token> and this path is never used.
 *
 * A failed POST almost always means the phone is not signed in (or the request
 * already expired). Rather than claim success, send the user to the approval
 * page where the real state is shown.
 */
async function confirmApproval(data, decision) {
  const approved = decision === 'approve';
  let ok = false;
  // Approve/Deny without an id cannot do anything; send the user to the page
  // instead of reporting a fake failure.
  if (!data.approvalId) {
    await focusOrOpen(data.url || '/dashboard/security');
    return;
  }
  if (data.approvalId) {
    try {
      const response = await fetch('/api/security/device-approval', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: data.approvalId, decision }),
        credentials: 'same-origin',
      });
      ok = response.ok;
    } catch (error) {
      ok = false;
    }
  }

  if (ok) {
    try {
      await self.navigator.clearAppBadge?.();
    } catch (error) {
      /* badge unsupported */
    }
    // Open dashboards should drop the prompt now even if the live stream is
    // disconnected — the decision already happened here.
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clients) {
      client.postMessage({ type: 'APPROVAL_RESOLVED', approvalId: data.approvalId, decision });
    }
  }

  const doneTarget = absoluteUrl(ok ? '/dashboard/security' : data.url || '/dashboard/security');
  try {
    await self.registration.showNotification(
      ok ? (approved ? 'Sign-in approved' : 'Sign-in denied') : 'Finish this approval in the app',
      {
        body: ok
          ? approved
            ? 'The other device is unlocking now and will finish signing in on its own.'
            : 'The other device stays signed out. Nothing was shared with it.'
          : 'Sign in to Cashcade on this device, then tap the notification again to approve or deny.',
        icon: absoluteUrl('/icons/icon-192.png'),
        badge: absoluteUrl('/icons/icon-192.png'),
        tag: 'sign-in-approval-result',
        data: { url: doneTarget },
        actions: ok ? [] : [{ action: 'open', title: 'Sign in & approve' }],
        navigate: doneTarget,
      },
    );
  } catch (error) {
    /* the notification centre already reflected the action */
  }
}

self.addEventListener('notificationclick', (event) => {
  const data = event.notification.data || {};
  const action = event.action || '';
  // Safari (and iOS standalone apps in particular) lose the user gesture when
  // the notification is closed before a window is opened, so every branch below
  // does its work first and closes the notification afterwards.
  const close = () => {
    try {
      event.notification.close();
    } catch (error) {
      /* already gone */
    }
  };

  if (action === 'dismiss') {
    close();
    return;
  }

  if (action === 'mark_read' && data.notificationId) {
    event.waitUntil(
      fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ids: [data.notificationId] }),
      })
        .catch(() => undefined)
        .then(close),
    );
    return;
  }

  if (action === 'approve' || action === 'deny') {
    event.waitUntil(
      (async () => {
        await confirmApproval(data, action);
        close();
      })(),
    );
    return;
  }

  // A plain tap — the only path iOS gives at all — must land on the deep link.
  // Opening a notification also counts as reading it: marking it here keeps the
  // bell badge honest even when the tap only resumes a suspended app.
  event.waitUntil(
    (async () => {
      // When Safari is routed to the in-app action sheet, leave the row unread
      // until the user taps one of the two actions there (Got it / Track
      // payout), so both buttons still render on arrival.
      const opensSheet = Boolean(data.sheetUrl && data.url && data.sheetUrl !== data.url);
      if (data.notificationId && !opensSheet) {
        await fetch('/api/notifications', {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ ids: [data.notificationId] }),
          credentials: 'same-origin',
        }).catch(() => undefined);
      }
      await focusOrOpen(
        data.sheetUrl || data.url || '/dashboard',
        data.approvalId
          ? {
              type: 'SW_OPEN_ACTION_SHEET',
              payload: {
                approvalId: data.approvalId,
                title: data.title || 'Sign-in waiting for approval',
                url: data.sheetUrl || data.url || '/dashboard/security',
                kind: 'security_approval',
              },
            }
          : null,
      );
      close();
    })(),
  );
});

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      try {
        // When a subscription expires, getSubscription() is often already null.
        // Prefer the old subscription's key, then ask the server for the key
        // this deployment currently signs with, so a rotated VAPID pair still
        // re-subscribes cleanly instead of silently dropping the device.
        let key = event.oldSubscription?.options?.applicationServerKey || null;
        if (!key) {
          const response = await fetch('/api/push/key', { credentials: 'same-origin' });
          const data = await response.json().catch(() => ({}));
          if (!data?.configured || !data?.key) return;
          key = urlBase64ToUint8Array(data.key);
        }
        const subscription = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: key,
        });
        await fetch('/api/push/subscribe', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify(subscription.toJSON()),
        });
      } catch (error) {
        /* next app open re-registers */
      }
    })(),
  );
});
