'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  ShieldCheck,
  Timer,
} from 'lucide-react';
import { formatCents } from '@/lib/format';
import { playChime } from '@/lib/sound';

type Result = {
  payoutCents: number;
  streakBonusCents: number;
  balanceCents: number;
  streakDays: number;
};

type YTPlayer = {
  getCurrentTime?: () => number;
  pauseVideo?: () => void;
  playVideo?: () => void;
  seekTo?: (seconds: number, allowSeekAhead?: boolean) => void;
  destroy?: () => void;
};

declare global {
  interface Window {
    YT?: { Player: new (element: HTMLElement, options: Record<string, unknown>) => YTPlayer };
    onYouTubeIframeAPIReady?: () => void;
  }
}

export function VideoWatch({
  token,
  videoId,
  title,
  channel,
  requiredSeconds,
  initialWatched,
  payoutCents,
}: {
  token: string;
  videoId: string;
  title: string;
  channel: string;
  requiredSeconds: number;
  initialWatched: number;
  payoutCents: number;
}) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const beatingRef = useRef(false);
  const lastPositionRef = useRef(0);
  const baseWatchedRef = useRef(initialWatched);
  const lastBeatAtRef = useRef(Date.now());
  const lastResetAtRef = useRef(0);

  const [playerReady, setPlayerReady] = useState(false);
  const [playerError, setPlayerError] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [watched, setWatched] = useState(initialWatched);
  const [displayWatched, setDisplayWatched] = useState(initialWatched);
  const [required, setRequired] = useState(requiredSeconds);
  const [verifying, setVerifying] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  const restartPlayer = useCallback((message: string) => {
    if (Date.now() - lastResetAtRef.current < 1200) return;
    lastResetAtRef.current = Date.now();
    lastPositionRef.current = 0;
    lastBeatAtRef.current = Date.now();
    baseWatchedRef.current = 0;
    setWatched(0);
    setDisplayWatched(0);
    setWarning(message);
    setNotice(null);
    setPlaying(true);
    try {
      playerRef.current?.seekTo?.(0, true);
      playerRef.current?.playVideo?.();
    } catch {
      /* player may not be ready yet */
    }
  }, []);

  const heartbeat = useCallback(
    async (isPlaying: boolean) => {
      if (beatingRef.current || result) return;
      beatingRef.current = true;
      try {
        let position = Number(playerRef.current?.getCurrentTime?.() ?? 0);
        const previous = lastPositionRef.current;
        const secondsSinceBeat = Math.max(0, (Date.now() - lastBeatAtRef.current) / 1000);
        const expectedMax = Math.max(5, secondsSinceBeat + 3);
        const jumped = position - previous > expectedMax || position - previous < -1.5;

        // Catch a seek before the round trip so the player restarts immediately.
        if (jumped) {
          restartPlayer('Seek detected — the video restarted and the watch timer went back to 0.');
          position = 0;
        } else {
          lastPositionRef.current = position;
        }
        lastBeatAtRef.current = Date.now();

        const response = await fetch(`/api/watch/${token}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ position, playing: isPlaying }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          setError(data?.error ?? 'The watch tracker rejected that heartbeat.');
          if (response.status === 429) setPlaying(false);
          return;
        }

        setError(null);
        const nextWatched = Number(data.progress?.watchedSeconds ?? 0);
        setWatched(nextWatched);
        baseWatchedRef.current = nextWatched;
        lastBeatAtRef.current = Date.now();
        setRequired(Number(data.progress?.requiredSeconds ?? requiredSeconds));

        if (data.progress?.reset) {
          restartPlayer('The server detected a skip — the video and timer were reset.');
        }

        if (data.result) {
          setResult(data.result as Result);
          setPlaying(false);
          setVerifying(false);
          playerRef.current?.pauseVideo?.();
        } else if (data.progress?.ready) {
          setVerifying(true);
        }
      } catch {
        setError('Network error — the watch clock is paused until you reconnect.');
      } finally {
        beatingRef.current = false;
      }
    },
    [token, requiredSeconds, result, restartPlayer],
  );

  // Load the YouTube IFrame API once and attach it to this session's player.
  useEffect(() => {
    let cancelled = false;

    function boot() {
      if (cancelled || !mountRef.current || !window.YT?.Player) return;
      playerRef.current?.destroy?.();
      playerRef.current = new window.YT.Player(mountRef.current, {
        videoId,
        playerVars: {
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: () => {
            setPlayerReady(true);
            setPlayerError(false);
          },
          // Codes 2/5/100/101/150 all mean the clip itself will not play. Say so
          // instead of letting the user sit on a player that never starts the
          // clock, and give them a way out of this session.
          onError: () => {
            setPlayerError(true);
            setPlaying(false);
          },
          onStateChange: (event: { data: number }) => {
            if (event.data === 1) {
              setPlaying(true);
              setNotice(null);
              lastBeatAtRef.current = Date.now();
              void heartbeat(true);
            } else {
              setPlaying(false);
              if (event.data === 2) {
                setNotice('Paused — the watch clock is frozen until you press play again.');
                void heartbeat(false);
              } else if (event.data === 0) {
                setNotice('Video ended. Replay it to keep watching.');
                void heartbeat(false);
              }
            }
          },
        },
      });
    }

    if (window.YT?.Player) {
      boot();
    } else {
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        previous?.();
        boot();
      };
      if (!document.getElementById('youtube-iframe-api')) {
        const script = document.createElement('script');
        script.id = 'youtube-iframe-api';
        script.src = 'https://www.youtube.com/iframe_api';
        script.async = true;
        document.head.appendChild(script);
      }
    }

    return () => {
      cancelled = true;
      try {
        playerRef.current?.destroy?.();
      } catch {
        /* player already gone */
      }
      playerRef.current = null;
    };
  }, [videoId, heartbeat]);

  useEffect(() => {
    if (playerReady) return;
    const timer = setTimeout(() => setPlayerError(true), 12_000);
    return () => clearTimeout(timer);
  }, [playerReady]);

  // The server is the source of truth; between beats the counter is advanced
  // from the player's own clock so it moves every 100ms instead of stepping once
  // per second. Clamped by both the last server count and the time since it
  // arrived, so a stalled player cannot inflate the number.
  useEffect(() => {
    if (!playing || result) {
      setDisplayWatched(Math.min(watched, required));
      return;
    }
    const tick = () => {
      const sinceBeat = (Date.now() - lastBeatAtRef.current) / 1000;
      const estimate = baseWatchedRef.current + Math.max(0, sinceBeat);
      setDisplayWatched(Math.min(required, Math.max(watched, estimate)));
    };
    tick();
    const timer = setInterval(tick, 100);
    return () => clearInterval(timer);
  }, [playing, result, watched, required]);

  // One beat a second keeps the authoritative count within a tick of the player,
  // which is what makes the credit land the instant the clip reaches its target
  // instead of up to two seconds later.
  useEffect(() => {
    if (!playing || result) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void heartbeat(true);
    }, 1000);
    return () => clearInterval(timer);
  }, [playing, result, heartbeat]);

  useEffect(() => {
    if (!warning) return;
    const timer = setTimeout(() => setWarning(null), 8000);
    return () => clearTimeout(timer);
  }, [warning]);

  useEffect(() => {
    function onVisibility() {
      if (document.hidden) {
        playerRef.current?.pauseVideo?.();
        setPlaying(false);
        setNotice('Paused because the tab was hidden. Press play again to continue the clock.');
        void heartbeat(false);
      }
    }
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [heartbeat]);

  // A verified watch is the moment the money lands: give it the reward cue on
  // the page that produced it, even if notifications are switched off.
  useEffect(() => {
    if (result) playChime('reward');
  }, [result]);

  const percent = Math.min(100, Math.round((displayWatched / Math.max(1, required)) * 100));

  if (result) {
    return (
      <div className="card glow-ring p-6 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-mint-400/15 text-mint-300">
          <CheckCircle2 className="h-7 w-7" />
        </span>
        <h1 className="h-display mt-4 text-2xl font-semibold">Watch verified</h1>
        <p className="num mt-2 text-3xl font-semibold text-mint-300">
          +{formatCents(result.payoutCents + result.streakBonusCents)}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          {result.streakDays}-day streak · new balance {formatCents(result.balanceCents)}
        </p>
        <div className="mt-5 space-y-2">
          <Link href="/dashboard/rewards" className="btn-primary w-full py-3">
            View ledger
          </Link>
          <Link href="/dashboard/offers" className="btn-ghost w-full py-3">
            Back to offers
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{title}</p>
            <p className="truncate text-[11px] text-slate-500">{channel} · tracked watch session</p>
          </div>
          <span className="pill border-mint-400/25 bg-mint-400/10 text-mint-300">
            <Timer className="h-3 w-3" /> {formatCents(payoutCents)}
          </span>
        </div>

        <div className="relative aspect-video bg-ink-950">
          <div ref={mountRef} className="h-full w-full" />
          {(!playerReady || playerError) && (
            <div className="absolute inset-0 grid place-items-center bg-ink-950 px-5 text-center">
              {playerError ? (
                <div>
                  <p className="text-xs font-medium text-white">This clip will not play here</p>
                  <p className="mt-1 text-[10px] leading-relaxed text-slate-500">
                    A blocker, extension or regional restriction may be stopping the player. Reload to retry this session,
                    or open another video offer — nothing has been credited yet.
                  </p>
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:justify-center">
                    <button type="button" onClick={() => window.location.reload()} className="btn-ghost btn-sm justify-center">
                      Reload player
                    </button>
                    <Link href="/dashboard/offers/watch-and-earn-video" className="btn-primary btn-sm justify-center">
                      Another clip
                    </Link>
                  </div>
                </div>
              ) : (
                <span className="flex items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading player…
                </span>
              )}
            </div>
          )}
        </div>

        <div className="space-y-3 p-4">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="flex min-w-0 items-center gap-1.5 text-slate-400">
              {playing ? (
                <>
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-mint-400" />
                  <PlayCircle className="h-3.5 w-3.5 text-mint-300" />
                  <span className="truncate">Tracking live — keep this tab visible</span>
                </>
              ) : (
                <>
                  <PauseCircle className="h-3.5 w-3.5 text-slate-500" />
                  <span className="truncate">
                    {playerReady ? 'Paused — the clock is stopped' : 'Preparing player'}
                  </span>
                </>
              )}
            </span>
            <span className="num shrink-0 text-slate-300" aria-live="polite">
              {Math.min(displayWatched, required).toFixed(1)}s
              <span className="text-slate-600"> / {required}s</span>
              <span className="ml-2 text-[10px] font-semibold text-mint-300">{percent}%</span>
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-mint-500 to-mint-300 transition-[width] duration-150 ease-linear"
              style={{ width: `${percent}%` }}
            />
          </div>
          <p className="flex items-center justify-between text-[10px] text-slate-600">
            <span>
              {playing
                ? `${Math.max(0, required - displayWatched).toFixed(0)}s left · counting live`
                : playerReady
                  ? 'Paused — the clock is stopped'
                  : 'Starting the verified clock…'}
            </span>
            <span>server clock · {required}s required</span>
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-start gap-1.5 text-[10px] leading-relaxed text-slate-600">
              <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0" />
              Server clock + player position. Seeking, skipping, pausing or hiding the tab restarts/stops the count.
            </p>
            <button
              type="button"
              onClick={() => restartPlayer('Timer restarted from 0.')}
              className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 transition hover:text-slate-300"
            >
              <RotateCcw className="h-3 w-3" /> Restart timer
            </button>
          </div>
        </div>
      </div>

      {verifying && !result && (
        <div className="card flex items-center gap-2 p-4 text-xs text-mint-300">
          <Loader2 className="h-4 w-4 animate-spin" /> Verified — crediting your balance…
        </div>
      )}

      {(warning || notice) && (
        <div className="flex items-start gap-2 rounded-xl border border-gold/30 bg-gold/[0.07] px-4 py-3 text-[11px] leading-relaxed text-gold" role="status">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {warning || notice}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-coral/30 bg-coral/[0.07] px-4 py-3 text-[11px] leading-relaxed text-coral">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
        <Link href="/dashboard/offers" className="hover:text-slate-300">
          ← Back to offers
        </Link>
        <a
          href={`https://www.youtube.com/watch?v=${videoId}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 hover:text-slate-300"
        >
          Open on YouTube <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </div>
  );
}
