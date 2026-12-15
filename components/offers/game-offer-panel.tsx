'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Gamepad2, Heart, Loader2, Play, RefreshCw, ShieldCheck, Sparkles } from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { formatCents } from '@/lib/format';
import type { PublicOffer } from '@/lib/offer-ui';

type CreditResult = {
  payoutCents: number;
  balanceCents: number;
  streakBonusCents: number;
  streakDays: number;
};

type GameState = {
  sessionId: string;
  maxLevel: number;
  completed: boolean;
  levels: number;
};

const LANES = 4;
const DODGES_PER_LEVEL = 3;
const WAVE_MS = 850;
const storageKey = (slug: string) => `cashcade.game.${slug}`;

/**
 * Built-in playable arcade game. Cashcade owns the game loop, so install, open
 * and every level completion are tracked on our own server — no App Store,
 * Apple SDK or attribution partner is needed for these offers to pay.
 */
export function GameOfferPanel({ offer }: { offer: PublicOffer }) {
  const { refresh, toast } = useLive();
  const totalLevels = offer.game?.levels ?? 5;
  const instructions = offer.game?.instructions ?? 'Move your ship between the lanes and dodge the falling meteors.';

  const [phase, setPhase] = useState<'idle' | 'playing' | 'paused' | 'done'>('idle');
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [level, setLevel] = useState(1);
  const [dodges, setDodges] = useState(0);
  const [lives, setLives] = useState(3);
  const [playerLane, setPlayerLane] = useState(1);
  const [hazardLane, setHazardLane] = useState<number | null>(null);
  const [waveLeft, setWaveLeft] = useState(1);
  const [flash, setFlash] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CreditResult | null>(null);
  const [resumeLevel, setResumeLevel] = useState<number | null>(null);

  const playerLaneRef = useRef(1);
  const dodgesRef = useRef(0);
  const levelRef = useRef(1);
  const livesRef = useRef(3);

  function moveTo(lane: number) {
    const next = Math.max(0, Math.min(LANES - 1, lane));
    playerLaneRef.current = next;
    setPlayerLane(next);
  }

  const finishGame = useCallback(
    async (sid: string) => {
      const response = await fetch(`/api/games/${offer.slug}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'complete', sessionId: sid }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.error ?? 'Could not credit this game run.');
        setPhase('paused');
        return false;
      }
      try {
        localStorage.removeItem(storageKey(offer.slug));
      } catch {
        /* storage blocked */
      }
      setResult(data.result as CreditResult);
      setPhase('done');
      await refresh();
      toast(
        `+${formatCents(data.result.payoutCents)} credited`,
        'success',
        'Game completed',
        undefined,
        `offer-credit:${offer.slug}`,
      );
      return true;
    },
    [offer.slug, refresh, toast],
  );

  const reportLevel = useCallback(
    async (levelNumber: number, sid: string): Promise<'continue' | 'done' | 'halt'> => {
      const response = await fetch(`/api/games/${offer.slug}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'event', sessionId: sid, level: levelNumber }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.error ?? 'Could not save that level. Try again.');
        setPhase('paused');
        return 'halt';
      }
      if (levelNumber >= totalLevels) {
        const ok = await finishGame(sid);
        return ok ? 'done' : 'halt';
      }
      levelRef.current = levelNumber + 1;
      setLevel(levelNumber + 1);
      dodgesRef.current = 0;
      setDodges(0);
      setFlash('level');
      window.setTimeout(() => setFlash((current) => (current === 'level' ? null : current)), 900);
      return 'continue';
    },
    [finishGame, offer.slug, totalLevels],
  );

  // Restore an unfinished run after a reload or app switch.
  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(storageKey(offer.slug));
    } catch {
      stored = null;
    }
    if (!stored) return;
    let active = true;
    fetch(`/api/games/${offer.slug}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'state', sessionId: stored }),
    })
      .then(async (response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!active || !data?.state) return;
        const state = data.state as GameState;
        setSessionId(state.sessionId);
        if (state.maxLevel >= totalLevels) {
          void finishGame(state.sessionId);
        } else {
          setResumeLevel(state.maxLevel + 1);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [finishGame, offer.slug, totalLevels]);

  // Keyboard controls on desktop.
  useEffect(() => {
    if (phase !== 'playing') return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') {
        event.preventDefault();
        moveTo(playerLaneRef.current - 1);
      } else if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') {
        event.preventDefault();
        moveTo(playerLaneRef.current + 1);
      } else if (event.key >= '1' && event.key <= '4') {
        moveTo(Number(event.key) - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase]);

  // Pause the round if the tab is hidden so a background app cannot take hits.
  useEffect(() => {
    if (phase !== 'playing') return;
    const onVisible = () => {
      if (document.visibilityState !== 'visible') {
        setPhase('paused');
        setFlash(null);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [phase]);

  // Main game loop: one meteor wave per ~0.85s.
  useEffect(() => {
    if (phase !== 'playing' || !sessionId) return;
    let cancelled = false;
    let progressTimer: number | undefined;
    let timeout: number | undefined;
    let flashTimer: number | undefined;

    const showFlash = (value: string) => {
      setFlash(value);
      if (flashTimer) window.clearTimeout(flashTimer);
      flashTimer = window.setTimeout(() => {
        if (!cancelled) setFlash((current) => (current === value ? null : current));
      }, 650);
    };

    const runWave = () => {
      if (cancelled) return;
      const hazard = Math.floor(Math.random() * LANES);
      setHazardLane(hazard);
      setWaveLeft(1);
      const started = Date.now();
      progressTimer = window.setInterval(() => {
        setWaveLeft(Math.max(0, 1 - (Date.now() - started) / WAVE_MS));
      }, 50);

      timeout = window.setTimeout(() => {
        if (cancelled) return;
        if (progressTimer) window.clearInterval(progressTimer);
        setHazardLane(null);
        setWaveLeft(1);

        if (playerLaneRef.current === hazard) {
          livesRef.current -= 1;
          dodgesRef.current = 0;
          setDodges(0);
          if (livesRef.current <= 0) {
            livesRef.current = 3;
            setLives(3);
            showFlash('restart');
          } else {
            setLives(livesRef.current);
            showFlash('hit');
          }
          runWave();
          return;
        }

        dodgesRef.current += 1;
        setDodges(dodgesRef.current);
        if (dodgesRef.current >= DODGES_PER_LEVEL) {
          dodgesRef.current = 0;
          setDodges(0);
          const nextLevel = levelRef.current;
          void reportLevel(nextLevel, sessionId).then((outcome) => {
            if (cancelled) return;
            if (outcome === 'continue') runWave();
          });
          return;
        }
        showFlash('dodge');
        runWave();
      }, WAVE_MS);
    };

    runWave();
    return () => {
      cancelled = true;
      if (progressTimer) window.clearInterval(progressTimer);
      if (timeout) window.clearTimeout(timeout);
      if (flashTimer) window.clearTimeout(flashTimer);
    };
  }, [phase, sessionId, reportLevel]);

  function beginPlay(levelNumber: number) {
    levelRef.current = levelNumber;
    setLevel(levelNumber);
    dodgesRef.current = 0;
    setDodges(0);
    livesRef.current = 3;
    setLives(3);
    moveTo(1);
    setError(null);
    setFlash(null);
    setPhase('playing');
  }

  async function startOrResume() {
    if (sessionId) {
      if (resumeLevel) {
        const next = resumeLevel;
        setResumeLevel(null);
        beginPlay(next);
        return;
      }
      beginPlay(1);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/games/${offer.slug}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'start' }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.error ?? 'Could not start the game.');
        return;
      }
      const state = data.state as GameState;
      try {
        localStorage.setItem(storageKey(offer.slug), state.sessionId);
      } catch {
        /* storage blocked */
      }
      setSessionId(state.sessionId);
      if (state.maxLevel >= totalLevels) {
        await finishGame(state.sessionId);
        return;
      }
      beginPlay(state.maxLevel + 1);
    } catch {
      setError('Network error — the game could not start.');
    } finally {
      setBusy(false);
    }
  }

  if (result) {
    return (
      <div className="text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-mint-400/15 text-mint-300 animate-pulse-ring">
          <CheckCircle2 className="h-7 w-7" />
        </span>
        <h2 className="h-display mt-4 text-xl font-semibold">Game completed</h2>
        <p className="num mt-1 text-3xl font-semibold text-mint-300">
          +{formatCents(result.payoutCents + result.streakBonusCents)}
        </p>
        <p className="mt-2 text-xs text-slate-500">
          New balance {formatCents(result.balanceCents)} · {result.streakDays} day streak
        </p>
        <div className="mt-5 space-y-2">
          <Link href="/dashboard/cashout" className="btn-primary w-full py-2.5">
            Cash out in crypto <ArrowRight className="h-4 w-4" />
          </Link>
          <Link href="/dashboard/offers" className="btn-ghost w-full py-2.5">
            Next offer
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center gap-3 rounded-2xl border border-plum-500/25 bg-gradient-to-r from-plum-500/[0.12] via-ink-950/30 to-mint-400/[0.08] p-3.5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-plum-500/20 text-plum-200">
          <Gamepad2 className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-white">Built-in Cashcade game · {totalLevels} levels</p>
          <p className="truncate text-[10px] text-slate-500">Install, open and every level are tracked on our server</p>
        </div>
        <span className="num shrink-0 text-sm font-semibold text-mint-300">{formatCents(offer.payoutCents)}</span>
      </div>

      <p className="mt-3 text-[11px] leading-relaxed text-slate-400">{instructions}</p>

      {(phase === 'playing' || phase === 'paused') && (
        <>
          <div className="mt-3 flex items-center justify-between gap-2 text-[10px]">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.03] px-2 py-1 font-semibold text-slate-300">
              <Sparkles className="h-3 w-3 text-mint-300" /> Level {level} / {totalLevels}
            </span>
            <span className="flex items-center gap-1" aria-label={`${lives} lives left`}>
              {Array.from({ length: 3 }).map((_, index) => (
                <Heart
                  key={index}
                  className={`h-3.5 w-3.5 ${index < lives ? 'fill-coral text-coral' : 'text-slate-700'}`}
                />
              ))}
            </span>
            <span className="text-slate-500">
              Dodges {dodges}/{DODGES_PER_LEVEL}
            </span>
          </div>

          <div
            className={`relative mt-2 h-56 overflow-hidden rounded-2xl border bg-[radial-gradient(120%_90%_at_50%_0%,rgba(139,92,246,0.18),transparent_60%)] ${
              flash === 'hit' || flash === 'restart'
                ? 'border-coral/60'
                : flash === 'dodge' || flash === 'level'
                  ? 'border-mint-400/50'
                  : 'border-white/[0.09]'
            }`}
          >
            {/* starfield */}
            <span aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-50">
              {Array.from({ length: 10 }).map((_, index) => (
                <span
                  key={index}
                  className="absolute h-0.5 w-0.5 rounded-full bg-white"
                  style={{ left: `${(index * 37 + 11) % 95}%`, top: `${(index * 23 + 7) % 80}%` }}
                />
              ))}
            </span>

            <div className="relative grid h-full grid-cols-4">
              {Array.from({ length: LANES }).map((_, lane) => {
                const isPlayer = playerLane === lane;
                const isHazard = hazardLane === lane;
                return (
                  <button
                    key={lane}
                    type="button"
                    onClick={() => moveTo(lane)}
                    aria-label={`Move to lane ${lane + 1}`}
                    className={`relative h-full border-r border-white/[0.04] transition last:border-r-0 ${
                      isPlayer ? 'bg-mint-400/[0.06]' : 'hover:bg-white/[0.025]'
                    }`}
                  >
                    {isHazard && (
                      <span
                        className="absolute left-1/2 grid h-9 w-9 -translate-x-1/2 place-items-center rounded-full bg-coral/90 text-sm shadow-[0_0_24px_4px_rgba(255,107,107,0.55)]"
                        style={{ top: `${8 + (1 - waveLeft) * 58}%` }}
                        aria-hidden="true"
                      >
                        ☄
                      </span>
                    )}
                    {isPlayer && (
                      <span
                        className={`absolute bottom-3 left-1/2 grid h-9 w-9 -translate-x-1/2 place-items-center rounded-xl text-base shadow-[0_0_20px_-4px_rgba(78,242,192,0.9)] transition ${
                          flash === 'hit' || flash === 'restart'
                            ? 'bg-coral/25 text-coral'
                            : 'bg-mint-400/20 text-mint-200'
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

            {flash && (
              <span
                role="status"
                className={`pointer-events-none absolute inset-x-0 top-3 mx-auto w-fit animate-pop-in rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-wide ${
                  flash === 'hit' || flash === 'restart'
                    ? 'border-coral/40 bg-coral/15 text-coral'
                    : 'border-mint-400/40 bg-mint-400/15 text-mint-200'
                }`}
              >
                {flash === 'hit'
                  ? 'Hit! Dodges reset'
                  : flash === 'restart'
                    ? 'Lives refilled — keep going'
                    : flash === 'level'
                      ? `Level up! Now level ${level}`
                      : 'Dodged!'}
              </span>
            )}

            {phase === 'paused' && (
              <div className="absolute inset-0 grid place-items-center bg-ink-950/80 px-4 text-center">
                <div>
                  <p className="text-xs font-semibold text-white">Game paused</p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    {error ?? 'Your progress is saved. Resume when you are ready.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => (resumeLevel ? void startOrResume() : beginPlay(level))}
                    className="btn-primary btn-sm mt-3"
                  >
                    <Play className="h-3.5 w-3.5" /> Resume
                  </button>
                  {resumeLevel && (
                    <button
                      type="button"
                      onClick={() => void startOrResume()}
                      className="btn-ghost btn-sm mt-2"
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Resume level {resumeLevel}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="mt-2 flex items-center justify-center gap-2">
            {[
              ['←', 'Left'],
              ['→', 'Right'],
            ].map(([glyph, label]) => (
              <button
                key={label}
                type="button"
                onClick={() => moveTo(playerLaneRef.current + (label === 'Left' ? -1 : 1))}
                className="btn-ghost btn-sm min-h-11 flex-1 justify-center text-base sm:flex-none sm:px-6"
                aria-label={`Move ${label.toLowerCase()}`}
              >
                {glyph} {label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-center text-[10px] text-slate-600">
            Tap a lane or use ← → · step out of the flashing meteor lane before it lands
          </p>
          {error && (
            <div className="mt-3 rounded-xl border border-coral/30 bg-coral/10 px-3 py-2.5 text-[11px] text-coral">
              {error}
            </div>
          )}
        </>
      )}

      {phase === 'idle' && (
        <>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            {[
              ['Levels', String(totalLevels)],
              ['Dodges / level', String(DODGES_PER_LEVEL)],
              ['Payout', formatCents(offer.payoutCents)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-2 py-2.5">
                <p className="text-[9px] uppercase tracking-[0.1em] text-slate-600">{label}</p>
                <p className="num mt-0.5 text-xs font-semibold text-white">{value}</p>
              </div>
            ))}
          </div>

          <ul className="mt-4 space-y-2 text-[11px] leading-relaxed text-slate-400">
            {[
              'Starting the game logs install + open on Cashcade’s own server.',
              'Each level sends a server-checked completion event with real play time.',
              'Clear the last level and the payout is credited automatically.',
            ].map((line) => (
              <li key={line} className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-mint-400/80" />
                {line}
              </li>
            ))}
          </ul>

          {error && (
            <div className="mt-3 rounded-xl border border-coral/30 bg-coral/10 px-3 py-2.5 text-[11px] leading-relaxed text-coral">
              {error}
            </div>
          )}

          <button type="button" onClick={() => void startOrResume()} disabled={busy} className="btn-primary mt-4 w-full py-3">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            {busy
              ? 'Starting game…'
              : resumeLevel
                ? `Resume level ${resumeLevel}`
                : sessionId
                  ? 'Continue game'
                  : `Start game · earn ${formatCents(offer.payoutCents)}`}
          </button>
          <p className="mt-3 flex items-start gap-1.5 text-[10px] leading-relaxed text-slate-600">
            <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0" />
            No App Store download or Apple SDK needed. The game runs here and our server verifies install, open and every
            level before crediting.
          </p>
        </>
      )}
    </div>
  );
}
