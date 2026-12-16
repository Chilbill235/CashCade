'use client';

import { GameShell } from '@/components/games/game-shell';
import type { PublicOffer } from '@/lib/offer-ui';

/**
 * Game task runner. Each game has its own standalone component under
 * components/games; this panel mounts the shared session shell.
 */
export function GameOfferPanel({ offer }: { offer: PublicOffer }) {
  return <GameShell offer={offer} />;
}
