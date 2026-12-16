'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { GameObjective, RoundBar, scaledTarget, useRoundTimer, type GameComponentProps } from './shared';

/** Pixel Dash — tap when the sweeping marker crosses the glowing zone. */
export default function PixelDash({ level, duration, active, onFinish }: GameComponentProps) {
  const target = scaledTarget(12, level, 1, 24);
  const zoneWidth = Math.max(14, 30 - level * 1.4);
  const period = Math.max(880, 1700 - level * 55);

  const [cursor, setCursor] = useState(0);
  const [zoneCenter, setZoneCenter] = useState(() => 30 + Math.random() * 40);
  const [hits, setHits] = useState(0);
  const [flash, setFlash] = useState<'hit' | 'miss' | null>(null);

  const cursorRef = useRef(0);
  const zoneRef = useRef(zoneCenter);
  zoneRef.current = zoneCenter;
  const hitsRef = useRef(0);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const targetRef = useRef(target);
  targetRef.current = target;

  const { secondsLeft, fraction } = useRoundTimer(duration, active, () =>
    onFinishRef.current(hitsRef.current >= targetRef.current),
  );

  // Sweep the marker back and forth across the track.
  useEffect(() => {
    if (!active) return;
    let frame: number | undefined;
    const started = Date.now();
    const tick = () => {
      const cycle = ((Date.now() - started) % (period * 2)) / period;
      const position = cycle <= 1 ? cycle * 100 : (2 - cycle) * 100;
      cursorRef.current = position;
      setCursor(position);
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [active, period]);

  const tap = useCallback(() => {
    if (!active) return;
    const position = cursorRef.current;
    const center = zoneRef.current;
    const inside = Math.abs(position - center) <= zoneWidth / 2;
    if (inside) {
      hitsRef.current += 1;
      setHits(hitsRef.current);
      setFlash('hit');
      const nextCenter = 18 + Math.random() * 64;
      setZoneCenter(nextCenter);
      zoneRef.current = nextCenter;
    } else {
      setFlash('miss');
    }
    window.setTimeout(() => setFlash((current) => (current ? null : current)), 220);
  }, [active, zoneWidth]);

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === ' ' || event.key === 'Spacebar' || event.key === 'Enter') {
        event.preventDefault();
        if (!event.repeat) tap();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, tap]);

  return (
    <div className="space-y-2.5">
      <RoundBar fraction={fraction} tone="mint" />
      <div className="flex items-center justify-between gap-2 text-[10px]">
        <span className="num font-semibold text-slate-300">{secondsLeft}s left</span>
        <div className="flex-1 px-2">
          <GameObjective label="Clean hits" value={hits} target={target} />
        </div>
        {flash && (
          <span
            className={`rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide ${
              flash === 'hit'
                ? 'border-mint-400/40 bg-mint-400/10 text-mint-200'
                : 'border-coral/40 bg-coral/10 text-coral'
            }`}
          >
            {flash === 'hit' ? 'Perfect' : 'Too early'}
          </span>
        )}
      </div>

      <div className="rounded-2xl border border-white/[0.09] bg-[radial-gradient(120%_90%_at_50%_0%,rgba(78,242,192,0.12),transparent_60%)] p-4 sm:p-5">
        <div className="relative h-14 overflow-hidden rounded-full border border-white/10 bg-ink-950/80">
          <div
            className="absolute inset-y-1.5 rounded-full border border-mint-400/50 bg-mint-400/20 shadow-[0_0_24px_-4px_rgba(78,242,192,0.8)] transition-[width] duration-150"
            style={{ left: `${zoneCenter - zoneWidth / 2}%`, width: `${zoneWidth}%` }}
          />
          <div
            className="absolute top-1 bottom-1 w-1.5 -translate-x-1/2 rounded-full bg-white shadow-[0_0_16px_rgba(255,255,255,0.9)]"
            style={{ left: `${cursor}%` }}
          />
        </div>
        <button
          type="button"
          onPointerDown={(event) => {
            event.preventDefault();
            tap();
          }}
          disabled={!active}
          className="btn-primary mt-4 min-h-14 w-full py-3 text-base font-semibold select-none touch-manipulation"
        >
          Tap when the marker is in the zone
        </button>
        <p className="mt-2 text-center text-[10px] text-slate-600">
          On a keyboard: press Space or Enter. The zone moves after every clean hit.
        </p>
      </div>
    </div>
  );
}
