'use client';

import { useEffect, useRef, useState } from 'react';
import { GameObjective, RoundBar, useRoundTimer, type GameComponentProps } from './shared';

type Mark = 'ok' | 'up' | 'down';

function newSecret(): number[] {
  return [0, 1, 2].map(() => Math.floor(Math.random() * 10));
}

function compare(guess: number[], secret: number[]): Mark[] {
  return guess.map((digit, index) => {
    if (digit === secret[index]) return 'ok';
    return secret[index] > digit ? 'up' : 'down';
  });
}

/** Cipher Breaker — crack the 3-digit vault using higher/lower hints. */
export default function CipherBreaker({ level, duration, active, onFinish }: GameComponentProps) {
  const target = Math.min(8, 4 + Math.floor((level - 1) / 3));

  const [secret, setSecret] = useState<number[]>(() => newSecret());
  const [guess, setGuess] = useState<number[]>([]);
  const [marks, setMarks] = useState<Mark[] | null>(null);
  const [score, setScore] = useState(0);
  const [flash, setFlash] = useState<'cracked' | 'wrong' | null>(null);

  const scoreRef = useRef(0);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const targetRef = useRef(target);
  targetRef.current = target;

  const { secondsLeft, fraction } = useRoundTimer(duration, active, () =>
    onFinishRef.current(scoreRef.current >= targetRef.current),
  );

  function pressDigit(digit: number) {
    if (!active) return;
    setGuess((prev) => (prev.length >= 3 ? prev : [...prev, digit]));
    setFlash(null);
  }

  function erase() {
    if (!active) return;
    setGuess((prev) => prev.slice(0, -1));
    setMarks(null);
  }

  function submit() {
    if (!active || guess.length !== 3) return;
    const result = compare(guess, secret);
    if (result.every((mark) => mark === 'ok')) {
      scoreRef.current += 1;
      setScore(scoreRef.current);
      setFlash('cracked');
      setMarks(null);
      setGuess([]);
      setSecret(newSecret());
      window.setTimeout(() => setFlash((value) => (value === 'cracked' ? null : value)), 650);
    } else {
      setMarks(result);
      setFlash('wrong');
    }
  }

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key >= '0' && event.key <= '9') {
        event.preventDefault();
        pressDigit(Number(event.key));
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        erase();
      } else if (event.key === 'Enter') {
        event.preventDefault();
        submit();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const slots = [0, 1, 2].map((index) => guess[index] ?? null);

  return (
    <div className="space-y-2.5">
      <RoundBar fraction={fraction} tone="gold" />
      <div className="flex items-center justify-between gap-2 text-[10px]">
        <span className="num font-semibold text-slate-300">{secondsLeft}s left</span>
        <div className="flex-1 px-2">
          <GameObjective label="Vaults cracked" value={score} target={target} />
        </div>
        {flash === 'cracked' && (
          <span className="rounded-full border border-mint-400/40 bg-mint-400/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-mint-200">
            Cracked!
          </span>
        )}
      </div>

      <div className="rounded-2xl border border-white/[0.09] bg-[radial-gradient(120%_90%_at_50%_0%,rgba(247,201,72,0.12),transparent_60%)] p-4">
        <div className="flex justify-center gap-2">
          {slots.map((digit, index) => {
            const mark = marks?.[index];
            const tone =
              mark === 'ok'
                ? 'border-mint-400/60 bg-mint-400/15 text-mint-200'
                : mark === 'up'
                  ? 'border-gold/50 bg-gold/10 text-gold'
                  : mark === 'down'
                    ? 'border-coral/50 bg-coral/10 text-coral'
                    : 'border-white/12 bg-ink-950/70 text-white';
            return (
              <div key={index} className="flex flex-col items-center gap-1">
                <span
                  className={`num grid h-14 w-14 place-items-center rounded-xl border text-2xl font-bold sm:h-16 sm:w-16 ${tone} ${
                    flash === 'cracked' ? 'animate-pop-in' : ''
                  }`}
                >
                  {digit ?? '·'}
                </span>
                <span className="h-4 text-[11px] font-bold">
                  {mark === 'ok' ? (
                    <span className="text-mint-300">✓</span>
                  ) : mark === 'up' ? (
                    <span className="text-gold">↑ higher</span>
                  ) : mark === 'down' ? (
                    <span className="text-coral">↓ lower</span>
                  ) : null}
                </span>
              </div>
            );
          })}
        </div>

        <div className="mx-auto mt-3 grid max-w-[18rem] grid-cols-3 gap-1.5">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => pressDigit(digit)}
              disabled={!active}
              className="btn-ghost btn-sm min-h-11 justify-center text-base font-semibold"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            onClick={erase}
            disabled={!active || guess.length === 0}
            className="btn-ghost btn-sm min-h-11 justify-center text-xs text-coral"
          >
            Erase
          </button>
          <button
            type="button"
            onClick={() => pressDigit(0)}
            disabled={!active}
            className="btn-ghost btn-sm min-h-11 justify-center text-base font-semibold"
          >
            0
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={!active || guess.length !== 3}
            className="btn-primary btn-sm min-h-11 justify-center text-xs"
          >
            Test
          </button>
        </div>
        <p className="mt-2.5 text-center text-[10px] text-slate-600">
          Green ✓ = correct digit · ↑ = the real digit is higher · ↓ = lower. Keys 0–9, Enter to test.
        </p>
      </div>
    </div>
  );
}
