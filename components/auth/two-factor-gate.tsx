'use client';

import { useEffect, useRef, useState } from 'react';
import { BrandMark } from '@/components/brand-mark';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Loader2,
  LockKeyhole,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';

export type TwoFactorMode = 'app' | 'backup';

function maskEmail(email: string): string {
  const [name, domain] = email.split('@');
  if (!name || !domain) return email;
  const head = name.slice(0, Math.min(2, name.length));
  return `${head}${'•'.repeat(Math.max(2, Math.min(6, name.length - head.length)))}@${domain}`;
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3 px-3.5 py-2.5">
      <dt className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-500">{label}</dt>
      <dd className="min-w-0 truncate text-right text-[11.5px] font-medium text-slate-200">{value}</dd>
    </div>
  );
}

/**
 * Full-screen second-factor prompt.
 *
 * It deliberately mirrors the sign-in approval lock: the page behind it is
 * blocked, the account and device are visible, and the only action is to prove
 * possession. It is used for both password sign-in and Google sign-in so the
 * 2FA step feels like one secure product instead of a small inline form.
 */
export function TwoFactorGate({
  email,
  methodLabel = 'Email & password',
  deviceLabel = 'This browser',
  onVerify,
  onBack,
  backLabel = 'Back to password',
}: {
  email: string;
  methodLabel?: string;
  deviceLabel?: string;
  onVerify: (code: string, mode: TwoFactorMode) => Promise<void>;
  onBack: () => void;
  backLabel?: string;
}) {
  const [mounted, setMounted] = useState(false);
  const [mode, setMode] = useState<TwoFactorMode>('app');
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [backupCode, setBackupCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const inputs = useRef<Array<HTMLInputElement | null>>([]);

  const code = mode === 'app' ? digits.join('') : backupCode.trim();
  const ready = mode === 'app' ? /^\d{6}$/.test(code) : code.replace(/[^a-zA-Z0-9]/g, '').length >= 6;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    cardRef.current?.focus();
    const timer = window.setTimeout(() => {
      if (mode === 'app') inputs.current[0]?.focus();
    }, 80);
    return () => {
      document.body.style.overflow = previous;
      window.clearTimeout(timer);
    };
  }, [mounted, mode]);

  function setDigit(index: number, raw: string) {
    const clean = raw.replace(/[^0-9]/g, '');
    if (!clean) {
      setDigits((prev) => prev.map((value, i) => (i === index ? '' : value)));
      return;
    }
    setDigits((prev) => {
      const next = [...prev];
      for (let offset = 0; offset < clean.length && index + offset < 6; offset += 1) {
        next[index + offset] = clean[offset];
      }
      return next;
    });
    const nextIndex = Math.min(5, index + clean.length);
    inputs.current[nextIndex]?.focus();
    setError(null);
  }

  function onDigitKeyDown(index: number, event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Backspace' && !digits[index] && index > 0) {
      event.preventDefault();
      setDigits((prev) => prev.map((value, i) => (i === index - 1 ? '' : value)));
      inputs.current[index - 1]?.focus();
    }
    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      inputs.current[index - 1]?.focus();
    }
    if (event.key === 'ArrowRight' && index < 5) {
      event.preventDefault();
      inputs.current[index + 1]?.focus();
    }
  }

  function onPaste(event: React.ClipboardEvent<HTMLDivElement>) {
    if (mode !== 'app') return;
    const pasted = event.clipboardData.getData('text').replace(/[^0-9]/g, '').slice(0, 6);
    if (!pasted) return;
    event.preventDefault();
    setDigits(Array.from({ length: 6 }, (_, index) => pasted[index] ?? ''));
    inputs.current[Math.min(5, pasted.length - 1)]?.focus();
    setError(null);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onVerify(code, mode);
      setDone(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'That code was not accepted. Try again.');
      setBusy(false);
    }
  }

  if (!mounted) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="two-factor-title"
      aria-describedby="two-factor-desc"
      className="fixed inset-0 z-[110] overflow-y-auto overscroll-contain bg-[#05060b]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(60%_48%_at_50%_0%,rgba(78,242,192,0.12),transparent_72%),radial-gradient(45%_40%_at_100%_100%,rgba(139,92,246,0.12),transparent_70%)]"
      />
      <div className="pointer-events-none fixed inset-0 grid-lines opacity-[0.18]" aria-hidden="true" />

      <div className="relative flex min-h-full flex-col items-center justify-center px-4 py-8 sm:py-10">
        <div className="w-full max-w-[27rem]">
          <div className="mb-4 flex items-center justify-between gap-3">
            <span className="flex items-center gap-2.5">
              <BrandMark className="h-9 w-9" />
              <span className="h-display text-[15px] font-semibold">Cashcade</span>
            </span>
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl px-2.5 text-[11.5px] font-medium text-slate-400 transition hover:bg-white/[0.05] hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {backLabel}
            </button>
          </div>

          <div
            ref={cardRef}
            tabIndex={-1}
            className="relative animate-pop-in overflow-hidden rounded-[26px] border border-mint-400/15 bg-[#0a0d17]/95 p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.055),0_40px_120px_-48px_rgba(0,0,0,0.98)] outline-none sm:p-6"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-mint-400/55 to-transparent"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-16 -top-20 h-44 w-44 rounded-full bg-mint-400/[0.07] blur-2xl"
            />

            <div className="relative flex flex-col items-center text-center">
              <span className="relative grid h-16 w-16 place-items-center rounded-[22px] border border-mint-400/25 bg-gradient-to-br from-mint-400/[0.2] to-mint-400/[0.035] text-mint-300 shadow-[0_0_44px_-14px_rgba(78,242,192,0.6)]">
                {done ? <CheckCircle2 className="h-8 w-8" /> : <LockKeyhole className="h-8 w-8" />}
                <span className="absolute -bottom-1 -right-1 grid h-6 w-6 place-items-center rounded-full border-2 border-[#0a0d17] bg-mint-400 text-ink-950">
                  <Smartphone className="h-3 w-3" />
                </span>
              </span>
              <p className="mt-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-mint-300">
                {done ? 'Verified' : 'Two-step verification'}
              </p>
              <h1 id="two-factor-title" className="h-display mt-1.5 text-[1.5rem] font-semibold leading-tight text-white sm:text-[1.7rem]">
                {done ? 'You’re in' : 'Enter your security code'}
              </h1>
              <p id="two-factor-desc" className="mt-2 max-w-[21rem] text-[12.5px] leading-relaxed text-slate-400">
                {done ? (
                  'Opening your dashboard…'
                ) : (
                  <>
                    Signing in as <span className="font-medium text-slate-200">{maskEmail(email)}</span> with{' '}
                    <span className="font-medium text-slate-200">{methodLabel}</span>.
                  </>
                )}
              </p>
            </div>

            {!done && (
              <>
                <dl className="mt-4 divide-y divide-white/[0.055] rounded-2xl border border-white/[0.07] bg-white/[0.02] text-left">
                  <DetailRow label="Account" value={maskEmail(email)} />
                  <DetailRow label="Method" value={methodLabel} />
                  <DetailRow label="Device" value={deviceLabel} />
                </dl>

                <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl border border-white/[0.065] bg-[#05060b]/70 p-1" role="tablist" aria-label="Code type">
                  {[
                    { id: 'app' as const, label: 'Authenticator app' },
                    { id: 'backup' as const, label: 'Backup code' },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={mode === item.id}
                      onClick={() => {
                        setMode(item.id);
                        setError(null);
                      }}
                      className={`min-h-9 rounded-lg px-2 text-[11.5px] font-semibold transition ${
                        mode === item.id
                          ? 'bg-mint-400/[0.13] text-mint-100 shadow-[inset_0_0_0_1px_rgba(78,242,192,0.22)]'
                          : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <form onSubmit={submit} className="mt-4 space-y-3">
                  {mode === 'app' ? (
                    <div>
                      <div className="flex items-center justify-between">
                        <label className="label" htmlFor="two-factor-digit-0">
                          Authenticator code
                        </label>
                        <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[9.5px] font-medium text-slate-500">
                          6 digits
                        </span>
                      </div>
                      <div className="mt-2 flex justify-between gap-1.5 sm:gap-2" onPaste={onPaste}>
                        {digits.map((digit, index) => (
                          <input
                            key={index}
                            id={`two-factor-digit-${index}`}
                            ref={(node) => {
                              inputs.current[index] = node;
                            }}
                            value={digit}
                            onChange={(event) => setDigit(index, event.target.value)}
                            onKeyDown={(event) => onDigitKeyDown(index, event)}
                            inputMode="numeric"
                            pattern="[0-9]*"
                            autoComplete={index === 0 ? 'one-time-code' : 'off'}
                            maxLength={1}
                            aria-label={`Digit ${index + 1} of 6`}
                            className={`h-14 w-full min-w-0 rounded-xl border bg-[#080b13] text-center font-mono text-2xl font-semibold text-white outline-none transition ${
                              digit
                                ? 'border-mint-400/45 shadow-[0_0_0_3px_rgba(78,242,192,0.06)]'
                                : 'border-white/[0.09]'
                            } focus:border-mint-400/70 focus:ring-2 focus:ring-mint-400/15`}
                          />
                        ))}
                      </div>
                      <p className="mt-2 text-[10.5px] leading-relaxed text-slate-500">
                        Open your authenticator app and type the current 6-digit code. It changes every 30 seconds.
                      </p>
                    </div>
                  ) : (
                    <div>
                      <div className="flex items-center justify-between">
                        <label className="label" htmlFor="two-factor-backup">
                          Backup code
                        </label>
                        <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[9.5px] font-medium text-slate-500">
                          Single use
                        </span>
                      </div>
                      <div className="relative mt-2">
                        <KeyRound className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-mint-300" />
                        <input
                          id="two-factor-backup"
                          className="input input-auth !h-14 pl-11 text-center font-mono text-[15px] font-semibold tracking-[0.16em]"
                          placeholder="XXXX-XXXX"
                          autoComplete="one-time-code"
                          autoCapitalize="characters"
                          spellCheck={false}
                          maxLength={20}
                          value={backupCode}
                          onChange={(event) => {
                            setBackupCode(event.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20));
                            setError(null);
                          }}
                        />
                      </div>
                      <p className="mt-2 text-[10.5px] leading-relaxed text-slate-500">
                        Enter one of the backup codes you saved when you turned on 2FA. Each code works once.
                      </p>
                    </div>
                  )}

                  {error && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-2xl border border-coral/30 bg-coral/10 px-3.5 py-2.5 text-[12px] leading-relaxed text-coral animate-pop-in"
                    >
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    className="btn-primary w-full py-3.5 text-[14px]"
                    disabled={busy || !ready}
                    aria-busy={busy}
                  >
                    {busy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Checking your code…
                      </>
                    ) : (
                      <>
                        Verify and continue <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </form>

                <div className="mt-3 flex items-start gap-2 rounded-2xl border border-mint-400/15 bg-mint-400/[0.04] px-3.5 py-3">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-mint-400/80" />
                  <p className="text-[10.5px] leading-relaxed text-slate-400">
                    Your code proves this sign-in on this device. Cashcade never asks for your authenticator code by
                    email or support chat.
                  </p>
                </div>
              </>
            )}

            {done && (
              <p className="mt-4 flex items-center justify-center gap-2 rounded-xl border border-mint-400/20 bg-mint-400/[0.06] px-3 py-2.5 text-[11px] text-mint-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Signing you in…
              </p>
            )}
          </div>

          <p className="mt-4 text-center text-[10px] leading-relaxed text-slate-600">
            Protected by Cashcade two-step verification
          </p>
        </div>
      </div>
    </div>,
    document.body,
  );
}
