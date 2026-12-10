'use client';

import { useEffect } from 'react';

/**
 * Monetag zones from the ad dashboard. Loaded after hydration and guarded by
 * id, so React's double-mount in strict mode cannot inject the same zone twice.
 *
 * The tags are left in place on unmount: these networks expect a persistent
 * collector for the page lifetime, and re-injecting them per navigation would
 * stack duplicate collectors.
 */
const ZONES = ['322827', '258926'];
const SRC = 'https://quge5.com/88/tag.min.js';
/** Let the dashboard paint and become interactive before an ad collector runs. */
const START_DELAY_MS = 4_000;

function inject() {
  for (const zone of ZONES) {
    const id = `monetag-zone-${zone}`;
    if (document.getElementById(id)) continue;
    const script = document.createElement('script');
    script.id = id;
    script.src = SRC;
    script.async = true;
    script.dataset.zone = zone;
    script.dataset.cfasync = 'false';
    document.body.appendChild(script);
  }
}

export function AdScripts() {
  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;

    // The same switch as the sponsored break: the owner's pause and the user's
    // own ad preference both stop these network collectors, so turning ads off
    // in settings actually means fewer ads, not just fewer break cards.
    fetch('/api/ads', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (cancelled || !data?.allowed) return;
        timer = window.setTimeout(() => {
          if (!cancelled) inject();
        }, START_DELAY_MS);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  return null;
}
