'use client';

/**
 * Tiny synthesized cues for state changes that matter (account restored, new
 * sign-in request). No audio files: two soft sine notes through the Web Audio
 * API, created lazily and unlocked on the first pointer/key interaction.
 *
 * Everything is best-effort — a blocked AudioContext must never throw into a
 * component, so failures are swallowed.
 */

type Tone = 'restored' | 'alert';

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

/** Notes for each cue, in Hz. */
const NOTES: Record<Tone, number[]> = {
  restored: [523.25, 783.99],
  alert: [440, 329.63],
};

export function playChime(tone: Tone = 'restored') {
  if (typeof document === 'undefined') return;
  // A hidden tab has nobody to hear it, and autoplay rules would block it.
  if (document.visibilityState === 'hidden') return;
  bindUnlock();
  const ctx = audioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);

  try {
    const start = ctx.currentTime;
    NOTES[tone].forEach((frequency, index) => {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      const at = start + index * 0.13;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.09, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.28);
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(at);
      oscillator.stop(at + 0.3);
    });
  } catch {
    /* audio unavailable */
  }
}
