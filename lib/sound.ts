'use client';

/**
 * Tiny synthesized cues for state changes that matter — an offer credited, a
 * payout moving, a new sign-in request, an owner alert. No audio files: short
 * sine/triangle notes through the Web Audio API, created lazily and unlocked on
 * the first pointer/key interaction.
 *
 * Everything is best-effort — a blocked AudioContext, a muted-by-preference
 * device or a hidden tab must never throw into a component, so every failure is
 * swallowed.
 */

export type SoundCue = 'success' | 'reward' | 'cashout' | 'message' | 'alert' | 'error' | 'restored';

/** Older call sites use these two names; both stay supported. */
type AliasCue = 'bonus';
export type Tone = SoundCue | AliasCue;

type Note = {
  freq: number;
  /** Seconds from the start of the cue. */
  at: number;
  dur?: number;
  type?: OscillatorType;
  gain?: number;
};

const MUTE_KEY = 'cashcade:sound:off';

let context: AudioContext | null = null;
let unlockBound = false;

function audioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (context) return context;
  const Ctor =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    context = new Ctor();
    return context;
  } catch {
    return null;
  }
}

function bindUnlock() {
  if (unlockBound || typeof document === 'undefined') return;
  unlockBound = true;
  const unlock = () => {
    const ctx = audioContext();
    ctx?.resume().catch(() => undefined);
  };
  document.addEventListener('pointerdown', unlock, { once: true, passive: true });
  document.addEventListener('keydown', unlock, { once: true });
}

export function isSoundMuted(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    // Sound is opt-in: only play after the user turns it on in Settings, so a
    // fresh visit never makes unexpected noise.
    return window.localStorage.getItem(MUTE_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setSoundMuted(muted: boolean) {
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    /* storage unavailable */
  }
}

/**
 * Cue shapes. Ascending for money in, a warm two-step for payouts, a low thud
 * for failures, and the old two-note "alert" for anything that needs eyes.
 */
const CUES: Record<SoundCue, Note[]> = {
  success: [
    { freq: 659.25, at: 0 },
    { freq: 880, at: 0.085 },
    { freq: 1174.66, at: 0.17, dur: 0.32, gain: 0.075 },
  ],
  reward: [
    { freq: 783.99, at: 0, type: 'triangle' },
    { freq: 1046.5, at: 0.08, type: 'triangle' },
    { freq: 1318.51, at: 0.16, dur: 0.42, type: 'triangle', gain: 0.07 },
  ],
  cashout: [
    { freq: 523.25, at: 0, type: 'triangle' },
    { freq: 659.25, at: 0.1, type: 'triangle' },
    { freq: 783.99, at: 0.2, dur: 0.38, type: 'triangle' },
  ],
  message: [{ freq: 880, at: 0, dur: 0.16, gain: 0.05 }],
  alert: [
    { freq: 440, at: 0, dur: 0.16 },
    { freq: 329.63, at: 0.14, dur: 0.34 },
  ],
  error: [
    { freq: 233.08, at: 0, dur: 0.13, type: 'sawtooth', gain: 0.045 },
    { freq: 174.61, at: 0.12, dur: 0.28, type: 'sawtooth', gain: 0.045 },
  ],
  restored: [
    { freq: 523.25, at: 0 },
    { freq: 783.99, at: 0.13 },
  ],
};

/** Which cue a toast tone should play. */
export function cueForTone(tone: 'success' | 'error' | 'info'): SoundCue {
  if (tone === 'success') return 'success';
  if (tone === 'error') return 'error';
  return 'message';
}

export function playChime(tone: Tone = 'restored') {
  if (typeof document === 'undefined') return;
  // A hidden tab has nobody to hear it, and autoplay rules would block it.
  if (document.visibilityState === 'hidden') return;
  if (isSoundMuted()) return;
  bindUnlock();
  const ctx = audioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);

  const cue: SoundCue = tone === 'bonus' ? 'reward' : tone;
  const notes = CUES[cue];
  if (!notes) return;

  try {
    const start = ctx.currentTime + 0.01;
    for (const note of notes) {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      const duration = note.dur ?? 0.28;
      const peak = note.gain ?? 0.07;
      oscillator.type = note.type ?? 'sine';
      oscillator.frequency.value = note.freq;
      const at = start + note.at;
      // A tiny ramp instead of a hard start: a square-edged sine clicks on
      // cheap phone speakers.
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(peak, at + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(at);
      oscillator.stop(at + duration + 0.02);
    }
  } catch {
    /* audio unavailable */
  }
}
