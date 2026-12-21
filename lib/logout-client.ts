'use client';

/**
 * Sign out from this browser.
 *
 * The server deletes the session row, drops this device's push subscription
 * and clears the cookie. The client then clears the OS badge and does a full
 * navigation, because a soft `router.push` can re-render from the client router
 * cache with the old account still attached — which made sign-out look broken.
 */
export async function signOutToLogin(): Promise<void> {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      keepalive: true,
    });
  } catch {
    /* the cookie is cleared server-side regardless; navigate anyway */
  }

  // Remove everything this session left in the browser. The cookie is gone
  // server-side, and this also clears cached account data so it cannot be read
  // from a shared machine. Only the device id and appearance preference stay,
  // so the next sign-in on this browser is still recognised.
  try {
    window.sessionStorage.clear();
  } catch {
    /* storage unavailable */
  }
  try {
    const keep = new Set(['cashcade_device_id', 'cashcade:appearance']);
    const remove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && !keep.has(key)) remove.push(key);
    }
    remove.forEach((key) => window.localStorage.removeItem(key));
  } catch {
    /* storage unavailable */
  }
  try {
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((key) => window.caches.delete(key)));
    }
  } catch {
    /* cache storage unavailable */
  }

  try {
    const nav = navigator as Navigator & { clearAppBadge?: () => Promise<void> };
    await nav.clearAppBadge?.().catch(() => undefined);
    if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.getRegistration('/sw.js');
      registration?.active?.postMessage({ type: 'SET_BADGE', count: 0 });
    }
  } catch {
    /* the badge is cosmetic */
  }

  window.location.replace('/login');
}
