'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Circle,
  ExternalLink,
  HelpCircle,
  Loader2,
  Pause,
  PauseCircle,
  Play,
  PlayCircle,
  RotateCcw,
  ShieldCheck,
  Timer,
  XCircle,
} from '@/components/icons';
import { formatCents } from '@/lib/format';
import { playChime } from '@/lib/sound';

type Checkpoint = { id: string; atSecond: number; prompt: string; options: string[] };
type StoredAnswer = { option: number; correct: boolean; atSecond: number; shownAt: string | null; answeredAt: string };

type Result = {
  payoutCents: number;
  streakBonusCents: number;
  balanceCents: number;
  streakDays: number;
};

type ProgressQuiz = {
  total: number;
  answered: number;
  correct: number;
  nextId: string | null;
  answers: Record<string, StoredAnswer>;
};

type YTPlayer = {
  getCurrentTime?: () => number;
  getPlayerState?: () => number;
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
  initialAnswers,
  checkpoints,
  payoutCents,
  maxPayoutCents,
}: {
  token: string;
  videoId: string;
  title: string;
  channel: string;
  requiredSeconds: number;
  initialWatched: number;
  initialAnswers: Record<string, StoredAnswer>;
  checkpoints: Checkpoint[];
  payoutCents: number;
  maxPayoutCents: number;
}) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const beatingRef = useRef(false);
  const pendingBeatRef = useRef<boolean | null>(null);
  const lastPositionRef = useRef(0);
  const lastBeatAtRef = useRef(Date.now());
  const lastResetAtRef = useRef(0);
  const currentPositionRef = useRef(0);
  // Anchor for the smooth display: the authoritative server count plus how far
  // the actual player has advanced since that beat (not wall time, which would
  // over-count buffering and stalls).
  const anchorRef = useRef({ watched: initialWatched, position: 0 });
  const serverWatchedRef = useRef(initialWatched);
  // Smooth display refs. The shown value only ever moves forward while the
  // clip is playing; only a server-confirmed reset puts it back to zero.
  const displayWatchedRef = useRef(initialWatched);
  const lastDisplayedRef = useRef(initialWatched);
  const activeQuestionRef = useRef<Checkpoint | null>(null);
  const resultRef = useRef<Result | null>(null);
  const endedRef = useRef(false);
  const wasPausedRef = useRef(false);
  const replayPendingRef = useRef(false);
  const resumePendingRef = useRef(false);
  const answeredRef = useRef<Record<string, StoredAnswer>>(initialAnswers ?? {});
  const checkpointsRef = useRef(checkpoints);
  checkpointsRef.current = checkpoints;
  const heartbeatRef = useRef<(isPlaying: boolean) => Promise<void>>(async () => undefined);

  const [playerReady, setPlayerReady] = useState(false);
  const [playerError, setPlayerError] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [displayWatched, setDisplayWatched] = useState(initialWatched);
  const [required, setRequired] = useState(requiredSeconds);
  const [verifying, setVerifying] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, StoredAnswer>>(initialAnswers ?? {});
  const [livePayoutCents, setLivePayoutCents] = useState(payoutCents);
  const [activeQuestion, setActiveQuestion] = useState<Checkpoint | null>(null);
  const [quizChoice, setQuizChoice] = useState<number | null>(null);
  const [quizBusy, setQuizBusy] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);
  const [quizFeedback, setQuizFeedback] = useState<{ correct: boolean } | null>(null);
  const [quizWait, setQuizWait] = useState(0);
  const quizNextTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  resultRef.current = result;
  activeQuestionRef.current = activeQuestion;
  answeredRef.current = answers;

  const restartPlayer = useCallback((message: string) => {
    if (Date.now() - lastResetAtRef.current < 1400) return;
    lastResetAtRef.current = Date.now();
    lastPositionRef.current = 0;
    lastBeatAtRef.current = Date.now();
    anchorRef.current = { watched: 0, position: 0 };
    serverWatchedRef.current = 0;
    displayWatchedRef.current = 0;
    lastDisplayedRef.current = 0;
    currentPositionRef.current = 0;
    setDisplayWatched(0);
    setWarning(message);
    setNotice(null);
    if (!activeQuestionRef.current) setPlaying(true);
    try {
      playerRef.current?.seekTo?.(0, true);
      playerRef.current?.playVideo?.();
    } catch {
      /* player may not be ready yet */
    }
  }, []);

  const applyProgress = useCallback(
    (progress: any) => {
      if (!progress) return;
      const nextWatched = Number(progress.watchedSeconds ?? 0);
      serverWatchedRef.current = nextWatched;
      const nextRequired = Number(progress.requiredSeconds ?? requiredSeconds);
      setRequired((prev) => (prev === nextRequired ? prev : nextRequired));
      if (typeof progress.payoutCents === 'number') {
        const nextPayout = progress.payoutCents;
        setLivePayoutCents((prev) => (prev === nextPayout ? prev : nextPayout));
      }
      if (progress.quiz?.answers && typeof progress.quiz.answers === 'object') {
        const incoming = progress.quiz.answers as Record<string, StoredAnswer>;
        setAnswers((prev) => {
          let changed = false;
          const next = { ...prev };
          for (const [id, entry] of Object.entries(incoming)) {
            const current = prev[id];
            if (
              !current ||
              current.option !== entry.option ||
              current.correct !== entry.correct ||
              current.answeredAt !== entry.answeredAt
            ) {
              next[id] = entry;
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      }
      const pos = Number(playerRef.current?.getCurrentTime?.() ?? currentPositionRef.current ?? 0);
      currentPositionRef.current = pos;
      anchorRef.current = { watched: nextWatched, position: pos };
      lastBeatAtRef.current = Date.now();
      if (progress.reset) {
        restartPlayer('Seek detected — the video restarted and the live timer went back to 0.');
        return;
      }
      // The server tells us which checkpoint is now unlocked and unanswered.
      // Only open it after the server has actually recorded the question as
      // shown, which is what powers the read-time check on the answer.
      const due = progress.quiz?.nextId
        ? checkpointsRef.current.find((item) => item.id === progress.quiz.nextId)
        : null;
      if (due && !activeQuestionRef.current && !answeredRef.current[due.id] && !resultRef.current) {
        try {
          playerRef.current?.pauseVideo?.();
        } catch {
          /* player not ready */
        }
        setPlaying(false);
        setQuizChoice(null);
        setQuizError(null);
        setQuizFeedback(null);
        setQuizWait(1);
        activeQuestionRef.current = due;
        setActiveQuestion(due);
      }
    },
    [requiredSeconds, restartPlayer],
  );

  const heartbeat = useCallback(
    async (isPlaying: boolean) => {
      if (resultRef.current || activeQuestionRef.current) return;
      // A pause/replay event can fire while the previous beat is still in
      // flight. Queue the newest state instead of dropping it, so the server
      // always gets the final play/pause state.
      if (beatingRef.current) {
        pendingBeatRef.current = isPlaying;
        return;
      }
      beatingRef.current = true;
      try {
        let position = Number(playerRef.current?.getCurrentTime?.() ?? currentPositionRef.current ?? 0);
        const previous = lastPositionRef.current;
        const secondsSinceBeat = Math.max(0, (Date.now() - lastBeatAtRef.current) / 1000);
        // Generous window for slow mobile networks; the server still has the
        // final say and caps every beat to real elapsed time.
        const expectedMax = Math.max(8, secondsSinceBeat + 6);
        const replay = replayPendingRef.current;
        const resume = resumePendingRef.current;
        const jumped = !replay && !resume && (position - previous > expectedMax || position - previous < -1.5);

        if (jumped) {
          restartPlayer('Seek detected — the video restarted and the live timer went back to 0.');
          position = 0;
          lastPositionRef.current = 0;
        }
        currentPositionRef.current = position;
        // lastBeatAtRef is advanced only after the server accepts a beat. If a
        // request fails, the next successful position delta still counts the
        // outage instead of looking like a seek and resetting the clock.
        const response = await fetch(`/api/watch/${token}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          cache: 'no-store',
          keepalive: true,
          body: JSON.stringify({ action: 'heartbeat', position, playing: isPlaying, replay, resume }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          setError(data?.error ?? 'The watch tracker rejected that heartbeat.');
          if (response.status === 429) {
            setPlaying(false);
            playerRef.current?.pauseVideo?.();
          }
          return;
        }

        setError(null);
        if (replay) replayPendingRef.current = false;
        if (resume) resumePendingRef.current = false;
        lastPositionRef.current = position;
        applyProgress(data.progress);

        if (data.result) {
          activeQuestionRef.current = null;
          setResult(data.result as Result);
          setPlaying(false);
          setVerifying(false);
          setActiveQuestion(null);
          playerRef.current?.pauseVideo?.();
        } else if (data.progress?.ready) {
          setVerifying(true);
        }
      } catch {
        setError('Network error — the live watch clock is paused until you reconnect.');
      } finally {
        beatingRef.current = false;
        const next = pendingBeatRef.current;
        pendingBeatRef.current = null;
        if (next !== null && !resultRef.current && !activeQuestionRef.current) {
          void heartbeatRef.current(next);
        }
      }
    },
    [token, applyProgress, restartPlayer],
  );
  heartbeatRef.current = heartbeat;

  // Load the YouTube IFrame API once and attach it to this session's player.
  // `heartbeat` is read through a ref so status updates never destroy and
  // recreate the player (which was what caused visible stutters mid-watch).
  useEffect(() => {
    let cancelled = false;

    function boot() {
      if (cancelled || !mountRef.current || !window.YT?.Player) return;
      try {
        playerRef.current?.destroy?.();
      } catch {
        /* previous player already gone */
      }
      playerRef.current = new window.YT.Player(mountRef.current, {
        videoId,
        playerVars: {
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          controls: 0,
          disablekb: 1,
          fs: 0,
          iv_load_policy: 3,
          origin: window.location.origin,
        },
        events: {
          onReady: () => {
            if (cancelled) return;
            setPlayerReady(true);
            setPlayerError(false);
            const startPos = Number(playerRef.current?.getCurrentTime?.() ?? 0);
            currentPositionRef.current = startPos;
            lastPositionRef.current = startPos;
            lastBeatAtRef.current = Date.now();
            anchorRef.current = { watched: serverWatchedRef.current, position: startPos };
            // A resumed watch that already passed a checkpoint opens that
            // question before playback starts.
            const pending = checkpointsRef.current.find(
              (item) => !answeredRef.current[item.id] && serverWatchedRef.current >= item.atSecond,
            );
            if (pending) {
              activeQuestionRef.current = pending;
              setActiveQuestion(pending);
              setQuizWait(1);
              setPlaying(false);
            }
          },
          onError: () => {
            setPlayerError(true);
            setPlaying(false);
          },
          onStateChange: (event: { data: number }) => {
            if (event.data === 1) {
              setBuffering(false);
              if (activeQuestionRef.current) {
                playerRef.current?.pauseVideo?.();
                return;
              }
              const pos = Number(playerRef.current?.getCurrentTime?.() ?? 0);
              // A normal replay after the clip ends starts near 0; tell the
              // server this is a replay, not a seek, so earned seconds survive.
              if (endedRef.current && pos < 5) {
                replayPendingRef.current = true;
                endedRef.current = false;
                wasPausedRef.current = false;
                lastPositionRef.current = pos;
              } else if (wasPausedRef.current) {
                wasPausedRef.current = false;
                resumePendingRef.current = true;
              } else {
                lastPositionRef.current = pos;
              }
              setPlaying(true);
              setNotice(null);
              lastBeatAtRef.current = Date.now();
              currentPositionRef.current = pos;
              anchorRef.current = { watched: serverWatchedRef.current, position: pos };
              void heartbeatRef.current(true);
            } else if (event.data === 3) {
              // Buffering is not a pause. The player position stops moving, so
              // the timer waits naturally while heartbeats keep the session
              // alive. Treating it as paused used to flicker the UI and drop
              // beats in the middle of playback.
              setBuffering(true);
            } else if (event.data === 2) {
              setBuffering(false);
              wasPausedRef.current = true;
              setPlaying(false);
              if (!activeQuestionRef.current && !resultRef.current) {
                setNotice('Paused — the live clock is frozen until you press play again.');
                void heartbeatRef.current(false);
              }
            } else if (event.data === 0) {
              setBuffering(false);
              endedRef.current = true;
              wasPausedRef.current = false;
              setPlaying(false);
              if (!resultRef.current) setNotice('Video ended. Press play to replay and keep watching.');
              void heartbeatRef.current(false);
            } else {
              setBuffering(false);
              setPlaying(false);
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
  }, [videoId]);

  useEffect(() => {
    if (playerReady) return;
    const timer = setTimeout(() => setPlayerError(true), 12_000);
    return () => clearTimeout(timer);
  }, [playerReady]);

  // Smooth 100ms display driven by the real player position. The counter is
  // clamped by the server-approved watch total + actual forward playback, so it
  // moves in real time with no stutter and cannot jump ahead during a buffer.
  useEffect(() => {
    if (!playerReady || result) return;
    const tick = () => {
      const current = Number(playerRef.current?.getCurrentTime?.() ?? currentPositionRef.current ?? 0);
      currentPositionRef.current = current;
      if (!playing || activeQuestionRef.current) return;
      const anchor = anchorRef.current;
      const delta = Math.max(0, current - anchor.position);
      const estimate = Math.min(required, Math.max(serverWatchedRef.current, anchor.watched + delta));
      // Keep the face value monotonic while the video plays: a heartbeat that
      // arrives a fraction late can no longer pull the timer back a whole step.
      if (estimate > displayWatchedRef.current) {
        displayWatchedRef.current = estimate;
        const rounded = Math.round(Math.min(required, estimate) * 10) / 10;
        if (rounded !== lastDisplayedRef.current) {
          lastDisplayedRef.current = rounded;
          setDisplayWatched(rounded);
        }
      }
    };
    tick();
    const timer = setInterval(tick, 100);
    return () => clearInterval(timer);
  }, [playerReady, playing, required, result]);

  // One beat per second while playing keeps the authoritative count and
  // checkpoint unlocks within a beat of the player.
  useEffect(() => {
    if (!playing || result || activeQuestion) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void heartbeatRef.current(true);
    }, 1000);
    return () => clearInterval(timer);
  }, [playing, result, activeQuestion]);

  useEffect(() => {
    if (!warning) return;
    const timer = setTimeout(() => setWarning(null), 8000);
    return () => clearTimeout(timer);
  }, [warning]);

  // Read-time gate for the question overlay: the option buttons unlock after
  // one second and the server also checks the real shown-at timestamp.
  useEffect(() => {
    if (!activeQuestion || quizWait <= 0) return;
    const timer = setTimeout(() => setQuizWait((value) => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [activeQuestion, quizWait]);

  useEffect(() => {
    function onVisibility() {
      if (document.hidden) {
        playerRef.current?.pauseVideo?.();
        setPlaying(false);
        if (!activeQuestionRef.current && !resultRef.current) {
          setNotice('Paused because the tab was hidden. Press play again to continue the live clock.');
          void heartbeatRef.current(false);
        }
      }
    }
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    if (result) playChime('reward');
  }, [result]);

  useEffect(() => {
    return () => {
      if (quizNextTimer.current) clearTimeout(quizNextTimer.current);
    };
  }, []);

  async function answerQuestion(question: Checkpoint, index: number) {
    if (quizBusy || quizChoice !== null || quizWait > 0) return;
    setQuizBusy(true);
    setQuizChoice(index);
    setQuizError(null);
    try {
      const response = await fetch(`/api/watch/${token}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ action: 'answer', questionId: question.id, optionIndex: index }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setQuizChoice(null);
        setQuizError(data?.error ?? 'Could not save that answer. Try again.');
        if (data?.code === 'too_fast') setQuizWait(1);
        if (data?.code === 'already_answered') {
          void heartbeatRef.current(false);
        }
        return;
      }
      const progress = data.progress;
      const entry = progress?.quiz?.answers?.[question.id] as StoredAnswer | undefined;
      applyProgress(progress);
      if (entry) setAnswers((prev) => ({ ...prev, [question.id]: entry }));
      setQuizFeedback({ correct: Boolean(entry?.correct) });
      if (data.result) {
        activeQuestionRef.current = null;
        setResult(data.result as Result);
        setPlaying(false);
        setActiveQuestion(null);
        setQuizBusy(false);
        return;
      }
      quizNextTimer.current = setTimeout(() => {
        if (activeQuestionRef.current?.id && activeQuestionRef.current.id !== question.id) {
          setQuizBusy(false);
          return;
        }
        activeQuestionRef.current = null;
        setActiveQuestion(null);
        setQuizFeedback(null);
        setQuizChoice(null);
        setQuizBusy(false);
        if (!resultRef.current) {
          const pos = Number(playerRef.current?.getCurrentTime?.() ?? currentPositionRef.current ?? 0);
          lastPositionRef.current = pos;
          lastBeatAtRef.current = Date.now();
          anchorRef.current = { watched: serverWatchedRef.current, position: pos };
          try {
            playerRef.current?.playVideo?.();
          } catch {
            /* player not ready */
          }
          setPlaying(true);
        }
      }, 1100);
    } catch {
      setQuizChoice(null);
      setQuizError('Network error — your answer was not saved. Try again.');
    } finally {
      setQuizBusy(false);
    }
  }

  const togglePlayback = useCallback(() => {
    if (!playerReady || activeQuestionRef.current || resultRef.current) return;
    if (playing) {
      playerRef.current?.pauseVideo?.();
      return;
    }
    const pos = Number(playerRef.current?.getCurrentTime?.() ?? currentPositionRef.current ?? 0);
    lastPositionRef.current = pos;
    lastBeatAtRef.current = Date.now();
    currentPositionRef.current = pos;
    anchorRef.current = { watched: serverWatchedRef.current, position: pos };
    try {
      playerRef.current?.playVideo?.();
    } catch {
      /* player not ready */
    }
  }, [playing, playerReady]);

  const percent = Math.min(100, Math.round((displayWatched / Math.max(1, required)) * 100));
  const answeredCount = Object.keys(answers).length;
  const correctCount = Object.values(answers).filter((entry) => entry.correct).length;
  const isQuizVideo = checkpoints.length > 0;
  const pendingCheckpoint = useMemo(
    () => checkpoints.find((item) => !answers[item.id] && displayWatched >= item.atSecond),
    [checkpoints, answers, displayWatched],
  );

  if (result) {
    return (
      <div className="card glow-ring animate-pop-in p-6 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-mint-400/15 text-mint-300">
          <CheckCircle2 className="h-7 w-7" />
        </span>
        <h1 className="h-display mt-4 text-2xl font-semibold">Watch verified</h1>
        <p className="num mt-2 text-3xl font-semibold text-mint-300">
          +{formatCents(result.payoutCents + result.streakBonusCents)}
        </p>
        {isQuizVideo && (
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-[11px] text-slate-300">
            <HelpCircle className="h-3.5 w-3.5 text-plum-300" />
            {correctCount}/{checkpoints.length} quiz answers correct · bonus included
          </p>
        )}
        <p className="mt-1 text-xs text-slate-500">
          {result.streakDays}-day streak · new balance {formatCents(result.balanceCents)}
        </p>
        <div className="mt-5 space-y-2">
          <Link href="/dashboard/rewards" className="btn-primary w-full py-3">
            View ledger
          </Link>
          <Link href="/dashboard/offers?cat=video" className="btn-ghost w-full py-3">
            More video offers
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
            <p className="truncate text-[11px] text-slate-500">
              {channel} · {isQuizVideo ? `${checkpoints.length} mid-roll question${checkpoints.length === 1 ? '' : 's'}` : 'tracked watch session'}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="pill border-mint-400/25 bg-mint-400/10 text-mint-300">
              <Timer className="h-3 w-3" />
              {isQuizVideo ? `up to ${formatCents(maxPayoutCents)}` : formatCents(maxPayoutCents)}
            </span>
            <span className="pill border-plum-500/25 bg-plum-500/10 text-plum-200">
              now {formatCents(livePayoutCents)}
            </span>
          </div>
        </div>

        <div
          className="relative aspect-video select-none overflow-hidden bg-ink-950"
          onContextMenu={(event) => event.preventDefault()}
        >
          <div ref={mountRef} className="video-surface pointer-events-none h-full w-full [&_iframe]:pointer-events-none" />
          {/* Click shield: the whole video box ignores clicks/taps so a stray tap
              can never pause, rewind, scrub or open YouTube controls. */}
          <div className="absolute inset-0 z-[2] cursor-default" aria-hidden="true" />

          {(!playerReady || playerError) && !activeQuestion && (
            <div className="absolute inset-0 z-20 grid place-items-center bg-ink-950 px-5 text-center">
              {playerError ? (
                <div>
                  <p className="text-xs font-medium text-white">This clip will not play here</p>
                  <p className="mt-1 text-[10px] leading-relaxed text-slate-500">
                    A blocker, extension or regional restriction may be stopping the player. Reload to retry this
                    session, or open another video offer — nothing has been credited yet.
                  </p>
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:justify-center">
                    <button type="button" onClick={() => window.location.reload()} className="btn-ghost btn-sm justify-center">
                      Reload player
                    </button>
                    <Link href="/dashboard/offers?cat=video" className="btn-primary btn-sm justify-center">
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

          {/* Mid-video checkpoint: covers the player, pauses playback and locks
              the first choice so the answer is graded once on the server. */}
          {activeQuestion && (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-ink-950/90 p-3 backdrop-blur-md sm:p-5">
              <div className="max-h-full w-full max-w-md animate-pop-in overflow-y-auto rounded-2xl border border-plum-500/30 bg-ink-900/95 p-3.5 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.95)] sm:p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-plum-500/30 bg-plum-500/15 px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.16em] text-plum-200">
                    <HelpCircle className="h-3 w-3" /> Checkpoint {checkpoints.findIndex((item) => item.id === activeQuestion.id) + 1}/{checkpoints.length}
                  </span>
                  <span className="num text-[10px] text-slate-500">{activeQuestion.atSecond}s mark</span>
                </div>
                <p className="mt-2.5 text-sm font-semibold leading-snug text-white">{activeQuestion.prompt}</p>
                <div className="stagger mt-3 grid gap-1.5">
                  {activeQuestion.options.map((option, index) => {
                    const selected = quizChoice === index;
                    const locked = quizBusy || quizFeedback !== null || quizChoice !== null;
                    const correctAfter = quizFeedback && selected && quizFeedback.correct;
                    const wrongAfter = quizFeedback && selected && !quizFeedback.correct;
                    return (
                      <button
                        key={option}
                        type="button"
                        disabled={locked || quizWait > 0}
                        onClick={() => void answerQuestion(activeQuestion, index)}
                        className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-[12px] transition ${
                          selected
                            ? correctAfter
                              ? 'border-mint-400/60 bg-mint-400/15 text-mint-100'
                              : wrongAfter
                                ? 'border-coral/50 bg-coral/10 text-coral'
                                : 'border-plum-400/50 bg-plum-500/15 text-white'
                            : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-plum-400/40 hover:bg-white/[0.06]'
                        } disabled:cursor-wait disabled:opacity-60`}
                      >
                        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-md border border-white/10 bg-white/[0.04] text-[10px] font-semibold text-slate-400">
                          {String.fromCharCode(65 + index)}
                        </span>
                        <span className="min-w-0 flex-1">{option}</span>
                        {selected && quizFeedback && (quizFeedback.correct ? <Check className="h-4 w-4 text-mint-300" /> : <XCircle className="h-4 w-4 text-coral" />)}
                      </button>
                    );
                  })}
                </div>
                {quizWait > 0 && (
                  <p className="mt-2 text-[10px] text-slate-500">Read the question… options unlock in {quizWait}s.</p>
                )}
                {quizError && (
                  <p className="mt-2 rounded-lg border border-coral/30 bg-coral/10 px-2.5 py-2 text-[10px] leading-relaxed text-coral" role="alert">
                    {quizError}
                  </p>
                )}
                {quizFeedback && (
                  <p className={`mt-2 flex items-center gap-1.5 text-[11px] font-semibold ${quizFeedback.correct ? 'text-mint-300' : 'text-gold'}`}>
                    {quizFeedback.correct ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Correct — bonus added. Resuming video…
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="h-3.5 w-3.5" /> Not quite — answer locked in. Resuming video…
                      </>
                    )}
                  </p>
                )}
              </div>
            </div>
          )}

          {playerReady && !playerError && !activeQuestion && !result && !playing && (
            <button
              type="button"
              onClick={togglePlayback}
              aria-label="Play video"
              title="Play video"
              className="group absolute left-1/2 top-1/2 z-20 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 animate-pop-in place-items-center rounded-full bg-mint-400 text-ink-950 shadow-[0_0_0_6px_rgba(78,242,192,0.16),0_14px_40px_-8px_rgba(0,0,0,0.9)] transition hover:scale-105 hover:bg-mint-300 active:scale-95 sm:h-[4.5rem] sm:w-[4.5rem]"
            >
              <Play className="ml-0.5 h-7 w-7 fill-current transition group-hover:scale-105 sm:h-8 sm:w-8" strokeWidth={0} />
            </button>
          )}

          {playerReady && !playerError && !activeQuestion && !result && playing && (
            <button
              type="button"
              onClick={togglePlayback}
              aria-label="Pause video"
              title="Pause video"
              className="absolute bottom-3 right-3 z-20 grid h-11 w-11 place-items-center rounded-full border border-white/15 bg-ink-950/80 text-white shadow-[0_8px_24px_-10px_rgba(0,0,0,0.95)] backdrop-blur-sm transition hover:border-mint-400/45 hover:bg-ink-900 hover:text-mint-200 active:scale-95"
            >
              <Pause className="h-4 w-4 fill-current" strokeWidth={0} />
            </button>
          )}

          {playing && !activeQuestion && (
            <span className="pointer-events-none absolute left-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-full border border-mint-400/30 bg-ink-950/80 px-2 py-1 text-[9px] font-semibold uppercase tracking-[0.14em] text-mint-300 backdrop-blur-sm">
              <span className="live-dot h-1.5 w-1.5 rounded-full bg-mint-400" /> live tracking
            </span>
          )}
        </div>

        <div className="space-y-3 p-4">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="flex min-w-0 items-center gap-1.5 text-slate-400">
              {playing && buffering ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-gold" />
                  <span className="truncate">Buffering — the live clock waits for playback</span>
                </>
              ) : playing ? (
                <>
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-mint-400" />
                  <PlayCircle className="h-3.5 w-3.5 text-mint-300" />
                  <span className="truncate">Tracking live — keep this tab visible</span>
                </>
              ) : activeQuestion ? (
                <>
                  <HelpCircle className="h-3.5 w-3.5 text-plum-300" />
                  <span className="truncate">Paused for a checkpoint question</span>
                </>
              ) : (
                <>
                  <PauseCircle className="h-3.5 w-3.5 text-slate-500" />
                  <span className="truncate">{playerReady ? 'Paused — press play to continue' : 'Preparing player'}</span>
                </>
              )}
            </span>
            <span className="num shrink-0 text-slate-300" aria-live="polite">
              {Math.min(displayWatched, required).toFixed(1)}s
              <span className="text-slate-600"> / {required}s</span>
              <span className="ml-2 text-[10px] font-semibold text-mint-300">{percent}%</span>
            </span>
          </div>
          <div className={`relative h-2 overflow-hidden rounded-full bg-white/[0.08] ${playing && !buffering ? 'live-progress' : ''}`}>
            <div
              className="h-full rounded-full bg-gradient-to-r from-mint-500 via-mint-300 to-plum-300 transition-[width] duration-200 ease-linear"
              style={{ width: `${percent}%` }}
            />
            {checkpoints.map((checkpoint) => {
              const left = Math.min(100, (checkpoint.atSecond / Math.max(1, required)) * 100);
              const done = Boolean(answers[checkpoint.id]);
              return (
                <span
                  key={checkpoint.id}
                  title={`${checkpoint.prompt} · ${checkpoint.atSecond}s`}
                  className={`absolute top-0 h-full w-0.5 ${done ? 'bg-ink-950/80' : 'bg-plum-200/80'}`}
                  style={{ left: `${left}%` }}
                />
              );
            })}
          </div>
          <p className="flex items-center justify-between text-[10px] text-slate-600">
            <span>
              {playing
                ? `${Math.max(0, required - displayWatched).toFixed(1)}s left · player position synced`
                : activeQuestion
                  ? 'Answer the question to resume the live clock'
                  : playerReady
                    ? 'Paused — the live clock is stopped'
                    : 'Starting the verified clock…'}
            </span>
            <span>server-verified · {required}s required</span>
          </p>

          {isQuizVideo && (
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                  Mid-roll quiz
                </p>
                <span className="text-[10px] text-slate-500">
                  {answeredCount}/{checkpoints.length} answered · {correctCount} correct
                </span>
              </div>
              <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                {checkpoints.map((checkpoint) => {
                  const entry = answers[checkpoint.id];
                  const current = activeQuestion?.id === checkpoint.id;
                  return (
                    <div
                      key={checkpoint.id}
                      className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-[10px] ${
                        entry
                          ? entry.correct
                            ? 'border-mint-400/25 bg-mint-400/[0.06] text-mint-200'
                            : 'border-gold/25 bg-gold/[0.05] text-gold'
                          : current
                            ? 'border-plum-500/40 bg-plum-500/10 text-plum-100'
                            : 'border-white/[0.06] text-slate-500'
                      }`}
                    >
                      {entry ? (
                        entry.correct ? <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0" /> : <XCircle className="mt-0.5 h-3 w-3 shrink-0" />
                      ) : current ? (
                        <HelpCircle className="mt-0.5 h-3 w-3 shrink-0" />
                      ) : (
                        <Circle className="mt-0.5 h-3 w-3 shrink-0" />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{checkpoint.prompt}</span>
                        <span className="mt-0.5 block text-[9px] opacity-70">
                          {entry ? (entry.correct ? 'Correct · bonus applied' : 'Answered · no bonus') : `At ${checkpoint.atSecond}s${current ? ' · answering' : ''}`}
                        </span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-start gap-1.5 text-[10px] leading-relaxed text-slate-600">
              <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0" />
              Server wall clock + real player position. The video surface is click-locked so you cannot seek or rewind by accident. Use Play/Pause, the quiz, or restart below.
            </p>
            <button
              type="button"
              onClick={() => restartPlayer('Timer restarted from 0.')}
              disabled={Boolean(activeQuestion)}
              className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 transition hover:text-slate-300 disabled:opacity-40"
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
        <div className="flex animate-rise items-start gap-2 rounded-xl border border-gold/30 bg-gold/[0.07] px-4 py-3 text-[11px] leading-relaxed text-gold" role="status">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {warning || notice}
        </div>
      )}

      {pendingCheckpoint && !activeQuestion && !result && (
        <p className="rounded-xl border border-plum-500/25 bg-plum-500/[0.08] px-3 py-2 text-[10px] text-plum-200">
          Checkpoint at {pendingCheckpoint.atSecond}s is opening…
        </p>
      )}

      {error && (
        <div className="animate-rise rounded-xl border border-coral/30 bg-coral/[0.07] px-4 py-3 text-[11px] leading-relaxed text-coral">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
        <Link href="/dashboard/offers?cat=video" className="hover:text-slate-300">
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
