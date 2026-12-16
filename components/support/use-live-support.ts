'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { SupportStreamEvent, TypingMode } from '@/lib/support-types';

const CHANNEL_NAME = 'support_live_sync';

export type BroadcastPayload =
  | { type: 'ticket_refresh'; ticketId?: string }
  | { type: 'message_sent'; ticketId: string; nonce?: string };

/** Notify other open tabs about support activity. Failures are non-fatal. */
export function broadcastSupport(payload: BroadcastPayload) {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel(CHANNEL_NAME);
    channel.postMessage(payload);
    channel.close();
  } catch {
    /* BroadcastChannel blocked */
  }
}

/**
 * Hybrid live sync: EventSource SSE with automatic delta polling fallback and
 * BroadcastChannel multi-tab refresh. Pauses polling when the tab is hidden.
 */
export function useLiveSupportSync(options: {
  ticketId?: string | null;
  enabled?: boolean;
  pollMs?: number;
  onEvent?: (event: SupportStreamEvent) => void;
  onPoll?: () => void | Promise<void>;
  onBroadcast?: (payload: BroadcastPayload) => void;
}): { connected: boolean; transport: 'sse' | 'polling' | 'offline' } {
  const { ticketId, enabled = true, pollMs = 2000, onEvent, onPoll, onBroadcast } = options;
  const [connected, setConnected] = useState(false);
  const [transport, setTransport] = useState<'sse' | 'polling' | 'offline'>('offline');
  const eventRef = useRef(onEvent);
  const pollRef = useRef(onPoll);
  const broadcastRef = useRef(onBroadcast);
  eventRef.current = onEvent;
  pollRef.current = onPoll;
  broadcastRef.current = onBroadcast;

  useEffect(() => {
    if (!enabled) {
      setConnected(false);
      setTransport('offline');
      return;
    }
    let disposed = false;
    let source: EventSource | null = null;
    let pollTimer: number | null = null;
    let cursor = new Date(Date.now() - 1500).toISOString();
    let sseOpen = false;

    const runPoll = () => {
      if (disposed || document.visibilityState === 'hidden') return;
      void pollRef.current?.();
    };

    const startPolling = (active: boolean) => {
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
      if (active && !disposed) {
        pollTimer = window.setInterval(runPoll, pollMs);
      }
    };

    const connect = () => {
      if (disposed || typeof EventSource === 'undefined') {
        setTransport('polling');
        startPolling(true);
        return;
      }
      const params = new URLSearchParams({ since: cursor });
      if (ticketId) params.set('ticketId', ticketId);
      source = new EventSource(`/api/support/stream?${params.toString()}`);

      source.onopen = () => {
        if (disposed) return;
        sseOpen = true;
        setConnected(true);
        setTransport('sse');
        startPolling(false);
      };
      source.onerror = () => {
        if (disposed) return;
        sseOpen = false;
        setConnected(false);
        setTransport('polling');
        startPolling(true);
        void pollRef.current?.();
      };
      source.addEventListener('ticket_updated', (event) => {
        try {
          const data = JSON.parse((event as MessageEvent).data);
          eventRef.current?.({ type: 'ticket_updated', ticket: data.ticket });
        } catch {
          /* ignore malformed frame */
        }
      });
      source.addEventListener('new_message', (event) => {
        try {
          const data = JSON.parse((event as MessageEvent).data);
          eventRef.current?.({ type: 'new_message', ticketId: data.ticketId, message: data.message });
        } catch {
          /* ignore */
        }
      });
      source.addEventListener('read_receipt', (event) => {
        try {
          const data = JSON.parse((event as MessageEvent).data);
          eventRef.current?.({
            type: 'read_receipt',
            ticketId: data.ticketId,
            readerId: data.readerId ?? '',
            messageIds: data.messageIds ?? (data.messageId ? [data.messageId] : []),
          });
        } catch {
          /* ignore */
        }
      });
      source.addEventListener('presence_updated', (event) => {
        try {
          const data = JSON.parse((event as MessageEvent).data);
          eventRef.current?.({ type: 'presence_updated', ticketId: data.ticketId ?? null, presence: data.presence ?? [] });
        } catch {
          /* ignore */
        }
      });
      source.addEventListener('heartbeat', () => {
        if (!disposed) setConnected(true);
      });
      source.addEventListener('reconnect', (event) => {
        try {
          const data = JSON.parse((event as MessageEvent).data);
          if (data?.since) cursor = data.since;
        } catch {
          /* ignore */
        }
        source?.close();
        source = null;
        if (!disposed) connect();
      });
    };

    connect();

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(CHANNEL_NAME);
        channel.onmessage = (event: MessageEvent) => {
          const payload = event.data as BroadcastPayload | undefined;
          if (payload?.type === 'message_sent' && ticketId && payload.ticketId !== ticketId) return;
          broadcastRef.current?.(payload as BroadcastPayload);
        };
      } catch {
        channel = null;
      }
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        if (!sseOpen) runPoll();
        else void pollRef.current?.();
      }
    };
    const onFocus = () => runPoll();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);

    return () => {
      disposed = true;
      source?.close();
      if (pollTimer !== null) window.clearInterval(pollTimer);
      channel?.close();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
    };
  }, [enabled, ticketId, pollMs]);

  return { connected, transport };
}

/**
 * Typing heartbeat: sends a leading-edge update at most every 400ms, resets
 * after 3.5s of inactivity, and always clears on submit or mode change.
 */
export function useTypingHeartbeat(options: {
  ticketId: string | null;
  enabled?: boolean;
  mode: TypingMode;
}) {
  const { ticketId, enabled = true, mode } = options;
  const lastSent = useRef(0);
  const idleTimer = useRef<number | null>(null);
  const sentMode = useRef<TypingMode | null>(null);
  const isTyping = useRef(false);

  const post = useCallback(
    (typing: boolean, nextMode: TypingMode) => {
      if (!ticketId) return;
      lastSent.current = Date.now();
      if (typing) {
        sentMode.current = nextMode;
        isTyping.current = true;
      } else {
        sentMode.current = null;
        isTyping.current = false;
      }
      fetch(`/api/support/tickets/${ticketId}/typing`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ isTyping: typing, mode: nextMode }),
        keepalive: true,
      }).catch(() => undefined);
    },
    [ticketId],
  );

  const stop = useCallback(() => {
    if (idleTimer.current !== null) {
      window.clearTimeout(idleTimer.current);
      idleTimer.current = null;
    }
    if (isTyping.current && ticketId) post(false, mode);
  }, [mode, post, ticketId]);

  const notifyTyping = useCallback(() => {
    if (!enabled || !ticketId) return;
    const now = Date.now();
    if (!isTyping.current) {
      post(true, mode);
    } else if (sentMode.current !== mode || now - lastSent.current >= 400) {
      post(true, mode);
    }
    if (idleTimer.current !== null) window.clearTimeout(idleTimer.current);
    idleTimer.current = window.setTimeout(() => {
      idleTimer.current = null;
      if (isTyping.current) post(false, mode);
    }, 3500);
  }, [enabled, mode, post, ticketId]);

  // Mode flip while typing (reply -> internal note) must update immediately.
  useEffect(() => {
    if (isTyping.current && ticketId && sentMode.current !== mode) post(true, mode);
  }, [mode, post, ticketId]);

  useEffect(() => {
    if (!enabled) stop();
  }, [enabled, stop]);

  useEffect(
    () => () => {
      if (idleTimer.current !== null) window.clearTimeout(idleTimer.current);
      if (isTyping.current && ticketId) {
        fetch(`/api/support/tickets/${ticketId}/typing`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ isTyping: false, mode }),
          keepalive: true,
        }).catch(() => undefined);
      }
    },
    [mode, ticketId],
  );

  return { notifyTyping, stopTyping: stop };
}

/** Keeps the viewer listed as active on a ticket for the 8-second presence window. */
export function usePresenceHeartbeat(ticketId: string | null, enabled = true) {
  useEffect(() => {
    if (!enabled || !ticketId) return;
    const beat = () => {
      if (document.visibilityState === 'hidden') return;
      fetch(`/api/support/tickets/${ticketId}/typing`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ isTyping: false, heartbeat: true, mode: 'reply' }),
      }).catch(() => undefined);
    };
    beat();
    const timer = window.setInterval(beat, 5000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') beat();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled, ticketId]);
}

/** Zero-dependency two-tone glass chime using the Web Audio API. */
export function playSupportChime(type: 'new_ticket' | 'new_message' | 'agent_joined' = 'new_message') {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    const context = new AudioCtor();
    const tones: Record<string, Array<[number, number]>> = {
      new_ticket: [
        [880, 0],
        [1174.66, 0.09],
      ],
      new_message: [
        [740, 0],
        [987.77, 0.08],
      ],
      agent_joined: [
        [659.25, 0],
        [880, 0.1],
      ],
    };
    const start = context.currentTime + 0.01;
    for (const [frequency, offset] of tones[type] ?? tones.new_message) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start + offset);
      gain.gain.exponentialRampToValueAtTime(0.06, start + offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.32);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start + offset);
      oscillator.stop(start + offset + 0.35);
    }
    window.setTimeout(() => void context.close().catch(() => undefined), 900);
  } catch {
    /* audio blocked */
  }
}
