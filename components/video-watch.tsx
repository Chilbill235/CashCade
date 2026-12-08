'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, ExternalLink, Loader2, PauseCircle, PlayCircle, ShieldCheck, Timer } from 'lucide-react';
import { formatCents } from '@/lib/format';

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
  const [playerReady, setPlayerReady] = useState(false);
  const [playerError, setPlayerError] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [watched, setWatched] = useState(initialWatched);
  const [required, setRequired] = useState(requiredSeconds);
  const [verifying, setVerifying] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);

  const heartbeat = useCallback(
    async (isPlaying: boolean) => {
      if (beatingRef.current || result) return;
      beatingRef.current = true;
      try {
        const position = Number(playerRef.current?.getCurrentTime?.() ?? 0);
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
        setWatched(Number(data.progress?.watchedSeconds ?? 0));
        setRequired(Number(data.progress?.requiredSeconds ?? requiredSeconds));
        if (data.result) {
          setResult(data.result as Result);
          setPlaying(false);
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
    [token, requiredSeconds, result],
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
          onReady: () => setPlayerReady(true),
          onStateChange: (event: { data: number }) => {
            if (event.data === 1) {
              setPlaying(true);
              void heartbeat(true);
            } else {
              setPlaying(false);
              if (event.data === 2) void heartbeat(false);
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

  // If the embed is blocked, say so instead of showing "Loading player…" forever.
  useEffect(() => {
    if (playerReady) return;
    const timer = setTimeout(() => setPlayerError(true), 12_000);
    return () => clearTimeout(timer);
  }, [playerReady]);

  // Heartbeats only while the tab is visible and the player says it is playing.
  useEffect(() => {
    if (!playing || result) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void heartbeat(true);
    }, 4000);
    return () => clearInterval(timer);
  }, [playing, result, heartbeat]);

  // Hiding the tab pauses the player, so background playback cannot farm time.
  useEffect(() => {
    function onVisibility() {
      if (document.hidden) {
        playerRef.current?.pauseVideo?.();
        setPlaying(false);
        setError('Paused because the tab was hidden. Press play again to continue.');
      }
    }
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const percent = Math.min(100, Math.round((watched / Math.max(1, required)) * 100));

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
          {!playerReady && (
            <div className="absolute inset-0 grid place-items-center bg-ink-950 px-6 text-center">
              {playerError ? (
                <div>
                  <p className="text-xs font-medium text-white">The video embed did not load</p>
                  <p className="mt-1 text-[10px] leading-relaxed text-slate-500">
                    An extension, tracker blocker or network rule may be blocking YouTube. Allow the player and reload to
                    resume this tracked session.
                  </p>
                  <button type="button" onClick={() => window.location.reload()} className="btn-ghost btn-sm mt-3">
                    Reload player
                  </button>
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
          <div className="flex items-center justify-between text-[11px]">
            <span className="flex items-center gap-1.5 text-slate-400">
              {playing ? <PlayCircle className="h-3.5 w-3.5 text-mint-300" /> : <PauseCircle className="h-3.5 w-3.5 text-slate-500" />}
              {playing ? 'Watching — keep this tab visible' : playerReady ? 'Press play in the video to start the clock' : 'Preparing player'}
            </span>
            <span className="num text-slate-400">
              {Math.min(watched, required)}s / {required}s
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-mint-500 to-mint-300 transition-all"
              style={{ width: `${percent}%` }}
            />
          </div>
          <p className="flex items-start gap-1.5 text-[10px] leading-relaxed text-slate-600">
            <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0" />
            Server-side wall clock + player position. Seeking, pausing, muting the tab or backgrounding it stops the
            count. Completion credits automatically the moment both clocks reach {required}s.
          </p>
        </div>
      </div>

      {verifying && !result && (
        <div className="card flex items-center gap-2 p-4 text-xs text-mint-300">
          <Loader2 className="h-4 w-4 animate-spin" /> Verified — crediting your balance…
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-gold/30 bg-gold/[0.07] px-4 py-3 text-[11px] leading-relaxed text-gold">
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
