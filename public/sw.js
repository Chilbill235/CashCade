/* Cashcade service worker: closed-browser push, deep links, badge, offline shell.
 *
 * It also loads the 5gvci/Monetag ad worker. That load is optional: it is
 * imported last and guarded, because ad blockers and flaky networks block that
 * host and an unguarded importScripts failure fails the whole worker install —
 * which used to take push, approvals and the offline shell down with it.
 */
const VERSION = 'cashcade-v11';
const SHELL = ['/offline', '/icon.svg', '/manifest.webmanifest'];

// Ad notifications are gated by the same switch the site uses. The flag lives in
// its own cache (never cleared by a version bump) so a cold worker start still
// knows whether the Monetag ad worker may show anything.
const FLAGS_CACHE = 'cashcade-flags';
const ADS_FLAG_URL = '/__flags/ads-allowed';
/** null until we have read the persisted flag. */
let adsAllowed = null;

async function readAdsFlag() {
  try {
    const cache = await caches.open(FLAGS_CACHE);
    const stored = await cache.match(ADS_FLAG_URL);
    if (!stored) return true;
    return (await stored.text()) !== '0';
  } catch (error) {
    return true;
  }
}

async function writeAdsFlag(allowed) {
  try {
    const cache = await caches.open(FLAGS_CACHE);
    await cache.put(ADS_FLAG_URL, new Response(allowed ? '1' : '0'));
  } catch (error) {
    /* storage unavailable: the in-memory flag still applies this session */
  }
}

readAdsFlag().then((value) => {
  adsAllowed = value;
});

/**
 * Closes notifications the ad worker rendered. Our own notifications always
 * carry `data.kind`; an ad notification does not, so those are safe to remove.
 * A short grace period covers an ad that the other handler shows a moment after
 * this one starts.
 */
async function closeAdNotifications(delay = 900) {
  try {
    await new Promise((resolve) => setTimeout(resolve, delay));
    const list = await self.registration.getNotifications();
    for (const notification of list) {
      if (!notification.data || !notification.data.kind) {
        try {
          notification.close();
        } catch (error) {
          /* already gone */
        }
      }
    }
  } catch (error) {
    /* getNotifications unsupported */
  }
}

// The ad worker reads these the moment it is imported, so they are set up front,
// before any listener is registered and long before the import at the bottom.
self.options = {
  domain: '5gvci.com',
  zoneId: 11275968,
};
self.lary = '';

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
      // Keep the flags cache: deleting it reset "sponsored ads off" back to on
      // after every worker update, which is exactly when ads reappeared.
      await Promise.all(
        keys.filter((key) => key !== VERSION && key !== FLAGS_CACHE).map((key) => caches.delete(key)),
      );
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
function notificationActions(raw, approvalId) {
  const actions = [];
  const add = (action, title) => {
    const id = String(action || '')
      .replace(/[^a-z_]/gi, '')
      .slice(0, 24);
    const label = String(title || '')
      .trim()
      .slice(0, 40);
    if (!id || !label || actions.some((item) => item.action === id)) return;
    actions.push({ action: id, title: label });
  };

  if (approvalId) {
    add('approve', 'Approve');
    add('deny', 'Deny');
  }
  if (Array.isArray(raw)) {
    for (const item of raw) add(item && item.action, item && item.title);
  }
  if (!actions.length) add('open', 'Open');
  return actions.slice(0, 2);
}

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SET_BADGE') setBadge(Number(event.data.count) || 0);
  if (event.data?.type === 'SET_ADS_ALLOWED') {
    const allowed = Boolean(event.data.allowed);
    adsAllowed = allowed;
    event.waitUntil(
      (async () => {
        await writeAdsFlag(allowed);
        // Turning ads off also clears an ad notification that is already on
        // screen — that is the whole point of the switch.
        if (!allowed) await closeAdNotifications(0);
      })(),
    );
  }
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
  // notificationId. Anything else is the ad worker's payload, so it is left to
  // the ad worker's own listener instead of being rendered twice — once as a
  // blank "Cashcade" notification and once as the ad.
  const ours = Boolean(payload && (payload.kind || payload.approvalId || payload.notificationId));

  // Our handler is registered before the ad worker is imported, so this stops
  // the ad worker from stacking its own notification on top of an app alert
  // (a sign-in approval must not arrive twice) — and, when ads are switched
  // off, from showing a sponsored notification at all. It must run
  // synchronously, before the early return for the ad worker's own payloads,
  // because deferred work reaches the next listener too late.
  if (typeof event.stopImmediatePropagation === 'function' && (ours || adsAllowed === false)) {
    event.stopImmediatePropagation();
  }

  if (!ours) {
    // An ad push: never rendered here. If ads are on, the ad worker's own
    // listener shows it; if they are off, it was stopped just above.
    if (adsAllowed === null) {
      event.waitUntil(readAdsFlag().then((value) => (adsAllowed = value)));
    }
    return;
  }

  // Safari 18.4+ can hand a declarative message here with no data; fall back to
  // the notification it proposed instead of showing an empty one.
  const proposed = event.notification || null;
  const title = payload.title || proposed?.title || 'Cashcade';
  const bodyText = payload.body || proposed?.body || 'New activity on your account.';
  // `navigate` is what Safari 18.4+ opens on tap and is the only way an iPhone
  // reaches the approval screen, because notificationclick is unreliable there.
  const target = absoluteUrl(payload.navigate) || absoluteUrl(payload.url) || absoluteUrl('/dashboard');
  const icon = absoluteUrl(payload.icon) || absoluteUrl('/icons/icon-192.png');

  const options = {
    body: bodyText,
    icon,
    badge: absoluteUrl(payload.badge) || icon,
    tag: payload.tag || undefined,
    renotify: Boolean(payload.renotify),
    requireInteraction: Boolean(payload.requireInteraction),
    data: {
      url: target,
      notificationId: payload.notificationId || null,
      approvalId: payload.approvalId || null,
      kind: payload.kind || 'system',
      timestamp: payload.timestamp || Date.now(),
    },
    vibrate: payload.approvalId ? [120, 60, 120, 60, 120] : [90, 40, 90],
    timestamp: payload.timestamp || Date.now(),
    actions: notificationActions(payload.actions, payload.approvalId),
    // Safari 18.4+ opens this URL on tap (and on long-press → View) without
    // firing notificationclick, which fixes iOS starting the app at its root.
    navigate: target,
  };

  event.waitUntil(
    (async () => {
      // Resolve the ad flag for a worker that had not read it yet, and make sure
      // a sponsored notification never survives when ads are off.
      if (adsAllowed === null) adsAllowed = await readAdsFlag();
      // Not awaited: the app notification must not wait on an ad cleanup pass.
      if (adsAllowed === false) void closeAdNotifications(600);

      // Keep the app-icon badge honest even when no tab is open.
      if (Number.isFinite(Number(payload.badgeCount))) await setBadge(Number(payload.badgeCount));
      const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clientList) {
        client.postMessage({ type: 'PUSH_RECEIVED', title, body: options.body, url: target });
      }
      // If a tab is already in front of the user — focused or just visible, as
      // an installed app usually is — the in-app toast plus its sound is the
      // notification. That includes sign-in approvals: the message above has
      // already told the open tab to show its dialog, so a system notification
      // on the same screen was a second prompt for something the user was
      // looking at. Only a closed or backgrounded app gets the OS banner.
      const onScreen = clientList.some(
        (client) => client.visibilityState === 'visible' || client.focused,
      );
      if (onScreen) return;
      try {
        await self.registration.showNotification(title, options);
      } catch (error) {
        // One bad option should never turn a push into a silent one.
        await self.registration
          .showNotification(title, { body: bodyText, icon, data: options.data })
          .catch(() => undefined);
      }
    })(),
  );
});

async function focusOrOpen(raw) {
  const target = absoluteUrl(raw) || absoluteUrl('/dashboard');
  const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const targetPath = new URL(target).pathname;

  for (const client of clients) {
    let clientPath = '';
    try {
      clientPath = new URL(client.url).pathname;
    } catch {
      clientPath = '';
    }
    if (clientPath !== targetPath) continue;
    if (!('focus' in client)) continue;
    await client.focus();
    if (client.url !== target && 'navigate' in client) {
      await client.navigate(target).catch(() => undefined);
    }
    return;
  }
  await self.clients.openWindow(target);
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
      const response = await fetch('/api/auth/approvals', {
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
      if (data.notificationId) {
        await fetch('/api/notifications', {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ ids: [data.notificationId] }),
          credentials: 'same-origin',
        }).catch(() => undefined);
      }
      await focusOrOpen(data.url || '/dashboard');
      close();
    })(),
  );
});

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const existing = await self.registration.pushManager.getSubscription();
        const key = existing?.options?.applicationServerKey;
        if (!key) return;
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

// Imported last on purpose. Everything this app needs is already registered
// above, so a blocked host (ad blockers and some mobile networks block
// 5gvci.com) or an offline device can no longer fail the install and kill push,
// sign-in approvals and the offline shell. When the ad worker does load, it
// runs alongside these handlers.
try {
  importScripts('https://5gvci.com/act/files/service-worker.min.js?r=sw');
} catch (error) {
  /* ad worker unavailable — app push is unaffected */
}
