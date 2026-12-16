'use client';

import { useEffect, useRef, useState } from 'react';
import { GameObjective, RoundBar, useRoundTimer, type GameComponentProps } from './shared';

const TILES = 9; // 3 × 3

function makeSequence(length: number): number[] {
  const result: number[] = [];
  let last = -1;
  for (let i = 0; i < length; i += 1) {
    let pick = Math.floor(Math.random() * TILES);
    if (pick === last) pick = (pick + 1 + Math.floor(Math.random() * (TILES - 1))) % TILES;
    result.push(pick);
    last = pick;
  }
  return result;
}

/** Memory Matrix — watch the tile pattern and repeat it. */
export default function MemoryMatrix({ level, duration, active, onFinish }: GameComponentProps) {
  const target = Math.min(9, 4 + Math.floor((level - 1) / 2));
  const [score, setScore] = useState(0);
  const [seq, setSeq] = useState<number[]>(() => makeSequence(3));
  const [phase, setPhase] = useState<'show' | 'input'>('show');
  const [lit, setLit] = useState<number | null>(null);
  const [inputIndex, setInputIndex] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [roundKey, setRoundKey] = useState(0);

  const scoreRef = useRef(0);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const targetRef = useRef(target);
  targetRef.current = target;

  const { secondsLeft, fraction } = useRoundTimer(duration, active, () =>
    onFinishRef.current(scoreRef.current >= targetRef.current),
  );

  // Play the sequence back, one tile at a time.
  useEffect(() => {
    if (!active || phase !== 'show') return;
    let cancelled = false;
    const timers: number[] = [];
    const step = 460;
    seq.forEach((tile, index) => {
      timers.push(
        window.setTimeout(() => {
          if (!cancelled) setLit(tile);
        }, 420 + index * step),
      );
      timers.push(
        window.setTimeout(() => {
          if (!cancelled) setLit(null);
        }, 420 + index * step + 300),
      );
    });
    timers.push(
      window.setTimeout(() => {
        if (!cancelled) {
          setPhase('input');
          setInputIndex(0);
          setMessage(null);
        }
      }, 420 + seq.length * step),
    );
    return () => {
      cancelled = true;
      timers.forEach((timer) => window.clearTimeout(timer));
      setLit(null);
    };
  }, [active, phase, seq, roundKey]);

  function tapTile(tile: number) {
    if (!active || phase !== 'input') return;
    if (tile !== seq[inputIndex]) {
      setMessage('Wrong tile — watch the pattern again.');
      setInputIndex(0);
      setPhase('show');
      setRoundKey((value) => value + 1);
      return;
    }
    const next = inputIndex + 1;
    if (next >= seq.length) {
      scoreRef.current += 1;
      setScore(scoreRef.current);
      const nextLength = Math.min(7, 3 + Math.floor(scoreRef.current / 2) + Math.floor((level - 1) / 4));
      setSeq(makeSequence(nextLength));
      setInputIndex(0);
      setPhase('show');
      setRoundKey((value) => value + 1);
      setMessage('Pattern cleared!');
    } else {
      setInputIndex(next);
    }
  }

  return (
    <div className="space-y-2.5">
      <RoundBar fraction={fraction} tone="plum" />
      <div className="flex items-center justify-between gap-2 text-[10px]">
        <span className="num font-semibold text-slate-300">{secondsLeft}s left</span>
        <div className="flex-1 px-2">
          <GameObjective label="Patterns" value={score} target={target} />
        </div>
        <span
          className={`rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide ${
            phase === 'show'
              ? 'border-plum-500/40 bg-plum-500/10 text-plum-200'
              : message === 'Wrong tile — watch the pattern again.'
                ? 'border-coral/40 bg-coral/10 text-coral'
                : 'border-mint-400/40 bg-mint-400/10 text-mint-200'
          }`}
        >
          {phase === 'show' ? 'Watch' : message === 'Wrong tile — watch the pattern again.' ? 'Try again' : message ?? 'Repeat'}
        </span>
      </div>

      <div className="rounded-2xl border border-white/[0.09] bg-[radial-gradient(120%_90%_at_50%_0%,rgba(139,92,246,0.18),transparent_60%)] p-4">
        <div className="mx-auto grid max-w-[20rem] grid-cols-3 gap-2">
          {Array.from({ length: TILES }).map((_, tile) => {
            const isLit = lit === tile;
            return (
              <button
                key={tile}
                type="button"
                onClick={() => tapTile(tile)}
                disabled={!active || phase !== 'input'}
                aria-label={`Tile ${tile + 1}`}
                className={`aspect-square rounded-2xl border text-lg font-semibold transition duration-100 ${
                  isLit
                    ? 'scale-[1.04] border-mint-300 bg-mint-400 text-ink-950 shadow-[0_0_28px_rgba(78,242,192,0.75)]'
                    : phase === 'input'
                      ? 'border-white/10 bg-white/[0.05] text-slate-500 hover:border-mint-400/45 hover:bg-mint-400/10 active:scale-95'
                      : 'border-white/[0.06] bg-white/[0.025] text-slate-700'
                }`}
              >
                {tile + 1}
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-center text-[10px] text-slate-600">
          {phase === 'show'
            ? `Watch ${seq.length} tile${seq.length === 1 ? '' : 's'} flash, then repeat the order.`
            : `Tap ${seq.length - inputIndex} more tile${seq.length - inputIndex === 1 ? '' : 's'}.`}
        </p>
      </div>
    </div>
  );
}
