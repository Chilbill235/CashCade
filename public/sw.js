/* Cashcade service worker: closed-browser push, deep links, badge, offline shell. */
const VERSION = 'cashcade-v4';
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

  if (url.pathname.startsWith('/_next/static') || /\.(css|js|svg|woff2?|png|jpg|webp)$/.test(url.pathname)) {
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
    payload = { title: 'Cashcade', body: event.data ? event.data.text() : 'New activity on your account.' };
  }

  const title = payload.title || 'Cashcade';
  const actions = Array.isArray(payload.actions) && payload.actions.length
    ? payload.actions.slice(0, 2)
    : [{ action: 'open', title: 'Open' }];

  const options = {
    body: payload.body || 'New activity on your account.',
    icon: payload.icon || '/icon.svg',
    badge: payload.badge || '/icon.svg',
    tag: payload.tag || undefined,
    renotify: Boolean(payload.renotify),
    requireInteraction: Boolean(payload.requireInteraction),
    data: {
      url: payload.url || '/dashboard',
      notificationId: payload.notificationId || null,
      kind: payload.kind || 'system',
      timestamp: payload.timestamp || Date.now(),
    },
    vibrate: [90, 40, 90],
    timestamp: payload.timestamp || Date.now(),
    actions,
  };

  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clientList) {
        client.postMessage({ type: 'PUSH_RECEIVED', title, body: options.body, url: options.data.url });
      }
      // If a tab is actually focused, the in-app toast is the notification.
      // Do not also raise an OS notification (the server normally suppresses
      // this push already; this is a second guard for stale presence).
      if (clientList.some((client) => client.focused)) return;
      await self.registration.showNotification(title, options);
    })(),
  );
});

self.addEventListener('notificationclick', (event) => {
  const data = event.notification.data || {};
  const action = event.action;
  event.notification.close();

  if (action === 'dismiss') return;

  if (action === 'mark_read' && data.notificationId) {
    event.waitUntil(
      fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ids: [data.notificationId] }),
      }).catch(() => undefined),
    );
    return;
  }

  const target = new URL(data.url || '/dashboard', self.location.origin).href;
  event.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clients) {
        if (client.url === target && 'focus' in client) {
          await client.focus();
          return;
        }
      }
      await self.clients.openWindow(target);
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
          body: JSON.stringify(subscription.toJSON()),
        });
      } catch (error) {
        /* next app open re-registers */
      }
    })(),
  );
});
