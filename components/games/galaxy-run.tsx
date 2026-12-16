'use client';

import { useEffect, useRef, useState } from 'react';
import { GameObjective, RoundBar, scaledTarget, useRoundTimer, type GameComponentProps } from './shared';

const LANES = 4;

/** Galaxy Run — dodge the falling meteor across 4 lanes. */
export default function GalaxyRun({ level, duration, active, onFinish }: GameComponentProps) {
  const target = scaledTarget(10, level, 2, 34);
  const [lane, setLane] = useState(1);
  const [hazardLane, setHazardLane] = useState<number | null>(null);
  const [drop, setDrop] = useState(0);
  const [dodges, setDodges] = useState(0);
  const [flash, setFlash] = useState<'hit' | 'dodge' | null>(null);

  const laneRef = useRef(1);
  const dodgesRef = useRef(0);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const targetRef = useRef(target);
  targetRef.current = target;

  const { secondsLeft, fraction } = useRoundTimer(duration, active, () =>
    onFinishRef.current(dodgesRef.current >= targetRef.current),
  );

  function moveTo(next: number) {
    const value = Math.max(0, Math.min(LANES - 1, next));
    laneRef.current = value;
    setLane(value);
  }

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') {
        event.preventDefault();
        moveTo(laneRef.current - 1);
      } else if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') {
        event.preventDefault();
        moveTo(laneRef.current + 1);
      } else if (event.key >= '1' && event.key <= '4') {
        moveTo(Number(event.key) - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let waveTimer: number | undefined;
    let frame: number | undefined;
    let flashTimer: number | undefined;
    const waveMs = Math.max(520, 900 - level * 28);

    const runWave = () => {
      if (cancelled) return;
      const hazard = Math.floor(Math.random() * LANES);
      setHazardLane(hazard);
      const started = Date.now();
      const animate = () => {
        if (cancelled) return;
        const t = Math.min(1, (Date.now() - started) / waveMs);
        setDrop(t);
        if (t < 1) frame = window.requestAnimationFrame(animate);
      };
      frame = window.requestAnimationFrame(animate);
      waveTimer = window.setTimeout(() => {
        if (cancelled) return;
        setHazardLane(null);
        setDrop(0);
        if (laneRef.current === hazard) {
          setFlash('hit');
        } else {
          dodgesRef.current += 1;
          setDodges(dodgesRef.current);
          setFlash('dodge');
        }
        if (flashTimer) window.clearTimeout(flashTimer);
        flashTimer = window.setTimeout(() => {
          if (!cancelled) setFlash(null);
        }, 260);
        runWave();
      }, waveMs);
    };

    runWave();
    return () => {
      cancelled = true;
      if (waveTimer) window.clearTimeout(waveTimer);
      if (frame) window.cancelAnimationFrame(frame);
      if (flashTimer) window.clearTimeout(flashTimer);
      setHazardLane(null);
      setDrop(0);
    };
  }, [active, level]);

  return (
    <div className="space-y-2.5">
      <RoundBar fraction={fraction} tone="plum" />
      <div className="flex items-center justify-between gap-2 text-[10px]">
        <span className="num font-semibold text-slate-300">{secondsLeft}s left</span>
        <div className="flex-1 px-2">
          <GameObjective label="Dodges" value={dodges} target={target} />
        </div>
        {flash && (
          <span
            className={`rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide ${
              flash === 'hit'
                ? 'border-coral/40 bg-coral/10 text-coral'
                : 'border-mint-400/40 bg-mint-400/10 text-mint-200'
            }`}
          >
            {flash === 'hit' ? 'Hit!' : 'Dodge'}
          </span>
        )}
      </div>

      <div className="relative h-64 overflow-hidden rounded-2xl border border-white/[0.09] bg-[radial-gradient(120%_90%_at_50%_0%,rgba(139,92,246,0.18),transparent_60%)] sm:h-72">
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-50">
          {Array.from({ length: 12 }).map((_, index) => (
            <span
              key={index}
              className="absolute h-0.5 w-0.5 rounded-full bg-white"
              style={{ left: `${(index * 37 + 11) % 95}%`, top: `${(index * 23 + 7) % 80}%` }}
            />
          ))}
        </span>
        <div className="relative grid h-full grid-cols-4">
          {Array.from({ length: LANES }).map((_, index) => {
            const isPlayer = lane === index;
            const isHazard = hazardLane === index;
            return (
              <button
                key={index}
                type="button"
                onClick={() => moveTo(index)}
                aria-label={`Move to lane ${index + 1}`}
                className={`relative h-full border-r border-white/[0.04] transition last:border-r-0 ${
                  isPlayer ? 'bg-mint-400/[0.07]' : 'hover:bg-white/[0.025]'
                }`}
              >
                {isHazard && (
                  <span
                    className="absolute left-1/2 top-0 grid h-9 w-9 -translate-x-1/2 place-items-center rounded-full bg-coral/90 text-sm shadow-[0_0_24px_4px_rgba(255,107,107,0.55)]"
                    style={{ transform: `translate(-50%, ${drop * 170}px)` }}
                    aria-hidden="true"
                  >
                    ☄
                  </span>
                )}
                {isPlayer && (
                  <span
                    className={`absolute bottom-3 left-1/2 grid h-9 w-9 -translate-x-1/2 place-items-center rounded-xl text-base shadow-[0_0_20px_-4px_rgba(78,242,192,0.9)] transition ${
                      flash === 'hit' ? 'bg-coral/25 text-coral' : 'bg-mint-400/20 text-mint-200'
                    }`}
                    aria-hidden="true"
                  >
                    🚀
                  </span>
                )}
                <span className="pointer-events-none absolute bottom-1 left-1/2 h-1 w-6 -translate-x-1/2 rounded-full bg-white/10" />
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => moveTo(laneRef.current - 1)}
          disabled={!active}
          className="btn-ghost btn-sm min-h-11 flex-1 justify-center text-sm sm:flex-none sm:px-7"
          aria-label="Move left"
        >
          ← Left
        </button>
        <button
          type="button"
          onClick={() => moveTo(laneRef.current + 1)}
          disabled={!active}
          className="btn-ghost btn-sm min-h-11 flex-1 justify-center text-sm sm:flex-none sm:px-7"
          aria-label="Move right"
        >
          Right →
        </button>
      </div>
      <p className="text-center text-[10px] text-slate-600">Tap a lane or use ← → · keys 1–4 jump straight to a lane</p>
    </div>
  );
}
