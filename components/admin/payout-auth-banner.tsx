'use client';

import { useEffect } from 'react';

/**
 * Silent payout-auth warm-up.
 *
 * The owner console used to print a bright "Payout auth live · JWT minted"
 * banner. It wasted a row on every admin page, so the status UI is gone. The
 * check still runs automatically in the background (and every cashout request
 * runs the same cached preflight), which is all the payout flow needs.
 */
export function PayoutAuthBanner() {
  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      if (cancelled) return;
      await fetch('/api/admin/payout-auth', { cache: 'no-store' }).catch(() => undefined);
    };
    void check();
    const timer = window.setInterval(() => void check(), 5 * 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  return null;
}
