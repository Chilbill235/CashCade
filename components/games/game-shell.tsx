'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Copy,
  Gamepad2,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from '@/components/icons';
import { useLive } from '@/components/live-provider';
import { formatCents } from '@/lib/format';
import type { PublicOffer } from '@/lib/offer-ui';
import type { GameComponentProps } from './shared';
import GalaxyRun from './galaxy-run';
import PixelDash from './pixel-dash';
import NeonSnake from './neon-snake';
import MemoryMatrix from './memory-matrix';
import CipherBreaker from './cipher-breaker';
import WordForge from './word-forge';

type CreditResult = {
  payoutCents: number;
  balanceCents: number;
  streakBonusCents: number;
  streakDays: number;
  pendingReview?: boolean;
};

type GameEventRow = { event: string; level: number | null; at: string };

type GameState = {
  sessionId: string;
  campaign: string;
  levels: number;
  secondsPerLevel: number;
  instructions: string;
  requiredEvents: string[];
  events: GameEventRow[];
  maxLevel: number;
  missingEvents: string[];
  completed: boolean;
};

const ENGINE_COMPONENTS: Record<string, ComponentType<GameComponentProps>> = {
  lanes: GalaxyRun,
  timing: PixelDash,
  snake: NeonSnake,
  memory: MemoryMatrix,
  cipher: CipherBreaker,
  word: WordForge,
};

const storageKey = (slug: string) => `cashcade.game.${slug}`;

function secondsLabel(seconds: number): string {
  if (seconds >= 60 && seconds % 60 === 0) return `${seconds / 60} min`;
  return `${seconds}s`;
}

/**
 * Session wrapper shared by every built-in arcade game. It logs install/open,
 * reports each finished level to the server, restores progress after a reload,
 * and credits the payout only after the server verifies every event.
 */
export function GameShell({ offer }: { offer: PublicOffer }) {
  const { refresh, toast } = useLive();
  const totalLevels = offer.game?.levels ?? 10;
  const secondsPerLevel = offer.game?.secondsPerLevel ?? 60;
  const instructions = offer.game?.instructions ?? 'Clear each level before its timer runs out.';
  const engine = offer.game?.engine ?? 'lanes';
  const GameComponent = useMemo(() => ENGINE_COMPONENTS[engine] ?? GalaxyRun, [engine]);

  const [phase, setPhase] = useState<'idle' | 'playing' | 'paused' | 'finishing' | 'done'>('idle');
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [level, setLevel] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingLevel, setPendingLevel] = useState<number | null>(null);
  const [result, setResult] = useState<CreditResult | null>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const restoringRef = useRef(false);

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
      setPendingLevel(null);
      setResult(data.result as CreditResult);
      setPhase('done');
      await refresh();
      if (data.result.pendingReview) {
        toast(
          `Submitted for review · ${formatCents(data.result.payoutCents)} pending`,
          'info',
          'Waiting for moderator',
          undefined,
          `offer-pending:${offer.slug}`,
        );
      } else {
        toast(
          `+${formatCents(data.result.payoutCents)} credited`,
          'success',
          'Game completed',
          undefined,
          `offer-credit:${offer.slug}`,
          false,
          'reward',
        );
      }
      return true;
    },
    [offer.slug, refresh, toast],
  );

  const saveLevel = useCallback(
    async (levelNumber: number, sid: string): Promise<'continue' | 'done' | 'halt'> => {
      setBusy(true);
      setError(null);
      try {
        const response = await fetch(`/api/games/${offer.slug}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action: 'event', sessionId: sid, level: levelNumber }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          setError(data?.error ?? 'Could not save that level. Retry when ready.');
          setPendingLevel(levelNumber);
          setPhase('paused');
          return 'halt';
        }
        const state = data.state as GameState;
        setGameState(state);
        setPendingLevel(null);
        if (levelNumber >= totalLevels || state.completed) {
          const ok = await finishGame(sid);
          return ok ? 'done' : 'halt';
        }
        setLevel(levelNumber + 1);
        setAttempt(0);
        setNotice(`Level ${levelNumber} cleared — level ${levelNumber + 1} started.`);
        window.setTimeout(() => setNotice((value) => (value?.startsWith('Level ') ? null : value)), 2200);
        setPhase('playing');
        return 'continue';
      } catch {
        setError('Network error — the level was not saved. Retry when ready.');
        setPendingLevel(levelNumber);
        setPhase('paused');
        return 'halt';
      } finally {
        setBusy(false);
      }
    },
    [finishGame, offer.slug, totalLevels],
  );

  // Restore an unfinished run after a reload or app switch.
  useEffect(() => {
    if (restoringRef.current) return;
    restoringRef.current = true;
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
        setGameState(state);
        if (state.maxLevel >= totalLevels) {
          void finishGame(state.sessionId);
        } else {
          setLevel(state.maxLevel + 1);
          setNotice('Saved game found. Press continue to pick up where you stopped.');
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [finishGame, offer.slug, totalLevels]);

  // Pause the round when the tab is hidden.
  useEffect(() => {
    if (phase !== 'playing') return;
    const onVisible = () => {
      if (document.visibilityState !== 'visible') {
        setPhase('paused');
        setNotice('Paused because the tab was hidden. Press resume to continue.');
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [phase]);

  const handleLevelFinish = useCallback(
    (success: boolean) => {
      if (phaseRef.current !== 'playing') return;
      if (!sessionId) return;
      if (!success) {
        setAttempt((value) => value + 1);
        setNotice('Target missed — the round restarted. Keep playing.');
        return;
      }
      setPhase('finishing');
      void saveLevel(level, sessionId);
    },
    [level, saveLevel, sessionId],
  );

  async function startOrResume() {
    setError(null);
    if (sessionId) {
      if (pendingLevel) {
        setPhase('finishing');
        await saveLevel(pendingLevel, sessionId);
        return;
      }
      setNotice(null);
      setPhase('playing');
      return;
    }
    setBusy(true);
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
      setGameState(state);
      if (state.maxLevel >= totalLevels) {
        await finishGame(state.sessionId);
        return;
      }
      setLevel(state.maxLevel + 1);
      setAttempt(0);
      setPendingLevel(null);
      setPhase('playing');
    } catch {
      setError('Network error — the game could not start.');
    } finally {
      setBusy(false);
    }
  }

  function copyStartLink() {
    const url = `${window.location.origin}/dashboard/offers/${offer.slug}`;
    navigator.clipboard
      ?.writeText(url)
      .then(() => toast('Game start link copied.', 'success'))
      .catch(() => toast('Could not copy the link on this browser.', 'error'));
  }

  if (result) {
    const held = Boolean(result.pendingReview);
    return (
      <div className="text-center">
        <span className={`mx-auto grid h-14 w-14 place-items-center rounded-2xl animate-pulse-ring ${held ? 'bg-gold/15 text-gold' : 'bg-mint-400/15 text-mint-300'}`}>
          <CheckCircle2 className="h-7 w-7" />
        </span>
        <h2 className="h-display mt-4 text-xl font-semibold">{held ? 'Game submitted for review' : 'Game completed'}</h2>
        <p className={`num mt-1 text-3xl font-semibold ${held ? 'text-gold' : 'text-mint-300'}`}>
          {held ? formatCents(result.payoutCents) : `+${formatCents(result.payoutCents + result.streakBonusCents)}`}
        </p>
        <p className="mt-2 text-xs text-slate-500">
          {held
            ? 'Pending moderator confirmation. The credit lands automatically once approved.'
            : `New balance ${formatCents(result.balanceCents)} · ${result.streakDays} day streak`}
        </p>
        <div className="mt-5 space-y-2">
          {!held && (
            <Link href="/dashboard/cashout" className="btn-primary w-full py-2.5">
              Cash out in crypto <ArrowRight className="h-4 w-4" />
            </Link>
          )}
          <Link href="/dashboard/games" className={`${held ? 'btn-primary' : 'btn-ghost'} w-full py-2.5`}>
            Play another game
          </Link>
        </div>
      </div>
    );
  }

  const active = phase === 'playing';
  const installLogged = Boolean(gameState?.events.some((event) => event.event === 'install'));
  const openLogged = Boolean(gameState?.events.some((event) => event.event === 'open'));
  const levelsDone = gameState?.maxLevel ?? 0;

  return (
    <div>
      <div className="flex items-center gap-3 rounded-2xl border border-plum-500/25 bg-gradient-to-r from-plum-500/[0.12] via-ink-950/30 to-mint-400/[0.08] p-3.5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-plum-500/20 text-plum-200">
          <Gamepad2 className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-white">
            Built-in Cashcade game · {totalLevels} levels · ~{Math.round((totalLevels * secondsPerLevel) / 60)} min
          </p>
          <p className="truncate text-[10px] text-slate-500">
            Install, open and every level are tracked on our server
          </p>
        </div>
        <span className="num shrink-0 text-sm font-semibold text-mint-300">{formatCents(offer.payoutCents)}</span>
      </div>

      <p className="mt-3 text-[11px] leading-relaxed text-slate-400">{instructions}</p>

      {(phase === 'playing' || phase === 'paused' || phase === 'finishing') && (
        <>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[10px]">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.03] px-2 py-1 font-semibold text-slate-300">
              <Sparkles className="h-3 w-3 text-mint-300" /> Level {level} / {totalLevels}
            </span>
            <span className="flex items-center gap-1.5">
              {phase === 'playing' ? (
                <button
                  type="button"
                  onClick={() => setPhase('paused')}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-semibold text-slate-300 transition hover:border-white/20 hover:text-white"
                >
                  <Pause className="h-3 w-3" /> Pause
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startOrResume()}
                  disabled={busy}
                  className="inline-flex items-center gap-1 rounded-lg border border-mint-400/30 bg-mint-400/10 px-2.5 py-1 text-[10px] font-semibold text-mint-200 transition hover:bg-mint-400/20 disabled:opacity-50"
                >
                  {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
                  {pendingLevel ? `Retry level ${pendingLevel}` : 'Resume'}
                </button>
              )}
              {gameState && (
                <span className="rounded-lg border border-white/[0.07] bg-white/[0.03] px-2 py-1 text-slate-500">
                  {levelsDone}/{totalLevels} levels saved
                </span>
              )}
            </span>
          </div>

          <div className="relative mt-2 overflow-hidden rounded-2xl border border-white/[0.08] bg-ink-950/40 p-3">
            <GameComponent
              key={`${offer.slug}-${level}-${attempt}`}
              level={level}
              duration={secondsPerLevel}
              active={active}
              onFinish={handleLevelFinish}
            />

            {(phase === 'paused' || phase === 'finishing') && (
              <div className="absolute inset-0 z-10 grid place-items-center bg-ink-950/85 px-4 text-center backdrop-blur-sm">
                <div>
                  <p className="text-xs font-semibold text-white">
                    {phase === 'finishing' ? 'Saving level…' : 'Game paused'}
                  </p>
                  <p className="mt-1 max-w-[16rem] text-[10px] leading-relaxed text-slate-400">
                    {phase === 'finishing'
                      ? 'Checking your level with the server.'
                      : error ?? notice ?? 'Your progress is saved. Resume when you are ready.'}
                  </p>
                  {phase === 'paused' && (
                    <button
                      type="button"
                      onClick={() => void startOrResume()}
                      disabled={busy}
                      className="btn-primary btn-sm mt-3"
                    >
                      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                      {pendingLevel ? `Retry saving level ${pendingLevel}` : 'Resume'}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {notice && phase === 'playing' && (
            <p className="mt-2 rounded-xl border border-gold/25 bg-gold/[0.06] px-3 py-2 text-[10px] leading-relaxed text-gold">
              {notice}
            </p>
          )}
          {error && phase === 'playing' && (
            <div className="mt-2 rounded-xl border border-coral/30 bg-coral/10 px-3 py-2.5 text-[11px] text-coral">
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
              ['Time', `~${Math.round((totalLevels * secondsPerLevel) / 60)} min`],
              ['Payout', formatCents(offer.payoutCents)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-2 py-2.5">
                <p className="text-[9px] uppercase tracking-[0.1em] text-slate-600">{label}</p>
                <p className="num mt-0.5 text-xs font-semibold text-white">{value}</p>
              </div>
            ))}
          </div>

          <div className="mt-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
              <ShieldCheck className="h-3 w-3 text-mint-300" /> Task tracking
            </p>
            <ul className="mt-2 space-y-1.5 text-[10.5px]">
              {[
                ['Install', installLogged],
                ['Open', openLogged],
                [`Levels (${levelsDone}/${totalLevels})`, levelsDone >= totalLevels],
              ].map(([label, done]) => (
                <li key={String(label)} className="flex items-center gap-2">
                  <CheckCircle2 className={`h-3 w-3 shrink-0 ${done ? 'text-mint-300' : 'text-slate-600'}`} />
                  <span className={done ? 'text-slate-200' : 'text-slate-500'}>{label}</span>
                  <span className="ml-auto text-[9px] uppercase tracking-wide text-slate-600">
                    {done ? 'logged' : 'pending'}
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-white/[0.06] bg-ink-950/50 px-2.5 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-[9px] uppercase tracking-[0.1em] text-slate-600">Game start link</p>
                <p className="truncate font-mono text-[10px] text-slate-300">/dashboard/offers/{offer.slug}</p>
              </div>
              <button
                type="button"
                onClick={copyStartLink}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1 text-[10px] font-medium text-slate-300 transition hover:border-mint-400/35 hover:text-mint-200"
              >
                <Copy className="h-3 w-3" /> Copy
              </button>
            </div>
            <p className="mt-2 text-[9.5px] leading-relaxed text-slate-600">
              Opening the start link and pressing start logs the install + open events for this game. Every level
              lasts {secondsLabel(secondsPerLevel)} of real play time.
            </p>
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

          {notice && (
            <p className="mt-3 rounded-xl border border-mint-400/25 bg-mint-400/[0.06] px-3 py-2 text-[10.5px] leading-relaxed text-mint-200">
              {notice}
            </p>
          )}

          {error && (
            <div className="mt-3 rounded-xl border border-coral/30 bg-coral/10 px-3 py-2.5 text-[11px] leading-relaxed text-coral">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={() => void startOrResume()}
            disabled={busy}
            className="btn-primary mt-4 w-full py-3"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : sessionId ? <Play className="h-4 w-4" /> : <RefreshCw className="h-4 w-4" />}
            {busy
              ? 'Starting game…'
              : sessionId
                ? `Continue level ${level}`
                : `Install & start game · earn ${formatCents(offer.payoutCents)}`}
          </button>
          <p className="mt-3 flex items-start gap-1.5 text-[10px] leading-relaxed text-slate-600">
            <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0" /> No App Store download or Apple SDK needed. The game
            runs here and our server verifies install, open and every level before crediting.
          </p>
        </>
      )}
    </div>
  );
}
