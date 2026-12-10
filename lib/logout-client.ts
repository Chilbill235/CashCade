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
