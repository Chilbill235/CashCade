'use client';

import { useEffect } from 'react';

const RELOAD_KEY = 'cashcade:chunk-reload';

/**
 * After a deployment the browser can still hold an HTML document that points at
 * the previous build's JS chunks. Those 404, React never hydrates, and Next
 * shows "Application error: a client-side exception". A single hard reload
 * loads the new document and fixes it, so do that automatically — but only once
 * per session so a genuinely broken build cannot loop.
 */
export function ChunkRecovery() {
  useEffect(() => {
    // Once the document has loaded and stayed alive for a moment, the reload
    // worked. Clear the guard so a later deployment can recover again.
    const clearGuard = window.setTimeout(() => {
      try {
        sessionStorage.removeItem(RELOAD_KEY);
      } catch {
        /* storage blocked */
      }
    }, 4000);

    function reloadOnce() {
      try {
        if (sessionStorage.getItem(RELOAD_KEY)) return;
        sessionStorage.setItem(RELOAD_KEY, '1');
      } catch {
        /* storage blocked: still attempt the reload once */
      }
      window.location.reload();
    }

    function isChunkError(value: unknown): boolean {
      const text =
        value instanceof Error
          ? `${value.name} ${value.message}`
          : typeof value === 'string'
            ? value
            : '';
      return /ChunkLoadError|Loading chunk [\w-]+ failed|Importing a module script failed|error loading dynamically imported module|Failed to fetch dynamically imported module/i.test(
        text,
      );
    }

    function onError(event: ErrorEvent) {
      const target = event.target as HTMLElement | null;
      // A <script>/<link> that failed to load fires an error event with no
      // message; the src/href is on the element.
      if (target && (target.tagName === 'SCRIPT' || target.tagName === 'LINK')) {
        const src = (target as HTMLScriptElement).src || (target as HTMLLinkElement).href || '';
        if (src.includes('/_next/static/')) reloadOnce();
        return;
      }
      if (isChunkError(event.error) || isChunkError(event.message)) reloadOnce();
    }

    function onRejection(event: PromiseRejectionEvent) {
      if (isChunkError(event.reason)) reloadOnce();
    }

    window.addEventListener('error', onError, true);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.clearTimeout(clearGuard);
      window.removeEventListener('error', onError, true);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);

  return null;
}
