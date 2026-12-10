'use client';

import { useEffect } from 'react';
import { useLive } from '@/components/live-provider';

/**
 * Monetag zones from the ad dashboard. Loaded after hydration and guarded by
 * id, so React's double-mount in strict mode cannot inject the same zone twice.
 *
 * The tags are removed again the moment sponsored ads are switched off — either
 * by the owner's kill switch or by this account's own preference — so turning
 * ads off takes effect without a reload. Turning them back on injects fresh
 * tags. Removing a tag stops new loads; timers the network already started
 * cannot be recalled.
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

function remove() {
  for (const zone of ZONES) {
    document.getElementById(`monetag-zone-${zone}`)?.remove();
  }
}

export function AdScripts() {
  const { ads } = useLive();
  const allowed = ads?.allowed ?? false;

  useEffect(() => {
    // Off means off: nothing new is scheduled and any tag already in the page is
    // taken out now.
    if (!allowed) {
      remove();
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (!cancelled) inject();
    }, START_DELAY_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [allowed]);

  return null;
}
