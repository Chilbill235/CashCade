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
  Mail,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from '@/components/icons';

export type TwoFactorMode = 'app' | 'email' | 'backup';

type EmailSendResult = { maskedEmail?: string; expiresInMinutes?: number };

function maskEmail(email: string): string {
  const [name, domain] = email.split('@');
  if (!name || !domain) return email;
  const head = name.slice(0, Math.min(2, name.length));
  return `${head}${'•'.repeat(Math.max(2, Math.min(6, name.length - head.length)))}@${domain}`;
}

/**
 * Full-screen second-factor prompt.
 *
 * The card is kept compact so every control fits on one phone screen. Users
 * can verify with the authenticator app, request a one-time code to the linked
 * email, or enter a backup code.
 */
export function TwoFactorGate({
  email,
  methodLabel = 'Email & password',
  deviceLabel = 'This browser',
  onVerify,
  onSendEmailCode,
  onBack,
  backLabel = 'Back to password',
}: {
  email: string;
  methodLabel?: string;
  deviceLabel?: string;
  onVerify: (code: string, mode: TwoFactorMode) => Promise<void>;
  onSendEmailCode?: () => Promise<EmailSendResult>;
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
  const [sending, setSending] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [emailMasked, setEmailMasked] = useState<string | null>(null);
  const [emailExpires, setEmailExpires] = useState(10);
  const [sendError, setSendError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const cardRef = useRef<HTMLDivElement>(null);
  const inputs = useRef<Array<HTMLInputElement | null>>([]);

  const code = mode === 'backup' ? backupCode.trim() : digits.join('');
  const ready =
    mode === 'backup'
      ? code.replace(/[^a-zA-Z0-9]/g, '').length >= 6
      : /^\d{6}$/.test(code) && (mode !== 'email' || emailSent);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    cardRef.current?.focus();
    const timer = window.setTimeout(() => {
      if (mode !== 'backup' && (mode !== 'email' || emailSent)) inputs.current[0]?.focus();
    }, 80);
    return () => {
      document.body.style.overflow = previous;
      window.clearTimeout(timer);
    };
  }, [mounted, mode, emailSent]);

  // Resend cooldown for emailed codes.
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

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
    if (mode === 'backup') return;
    const pasted = event.clipboardData.getData('text').replace(/[^0-9]/g, '').slice(0, 6);
    if (!pasted) return;
    event.preventDefault();
    setDigits(Array.from({ length: 6 }, (_, index) => pasted[index] ?? ''));
    inputs.current[Math.min(5, pasted.length - 1)]?.focus();
    setError(null);
  }

  function switchMode(next: TwoFactorMode) {
    setMode(next);
    setError(null);
    setSendError(null);
    setDigits(['', '', '', '', '', '']);
    setBackupCode('');
  }

  async function sendEmailCode() {
    if (sending || cooldown > 0 || !onSendEmailCode) return;
    setSending(true);
    setSendError(null);
    try {
      const result = await onSendEmailCode();
      setEmailSent(true);
      setEmailMasked(result?.maskedEmail ?? maskEmail(email));
      setEmailExpires(result?.expiresInMinutes ?? 10);
      setCooldown(30);
      setDigits(['', '', '', '', '', '']);
      window.setTimeout(() => inputs.current[0]?.focus(), 80);
    } catch (cause) {
      setSendError(cause instanceof Error ? cause.message : 'Could not send the email code. Try again.');
    } finally {
      setSending(false);
    }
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

  const tabs: Array<{ id: TwoFactorMode; label: string }> = [
    { id: 'app', label: 'Authenticator' },
    { id: 'email', label: 'Email code' },
    { id: 'backup', label: 'Backup code' },
  ];

  const digitInputs = (
    <div className="flex justify-between gap-1.5 sm:gap-2" onPaste={onPaste}>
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
          className={`h-12 w-full min-w-0 rounded-xl border bg-[#080b13] text-center font-mono text-xl font-semibold text-white outline-none transition sm:text-2xl ${
            digit
              ? 'border-mint-400/45 shadow-[0_0_0_3px_rgba(78,242,192,0.06)]'
              : 'border-white/[0.09]'
          } focus:border-mint-400/70 focus:ring-2 focus:ring-mint-400/15`}
        />
      ))}
    </div>
  );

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

      <div className="relative flex min-h-full flex-col items-center justify-center px-3 py-4 sm:px-4">
        <div className="w-full max-w-[25.5rem]">
          <div className="mb-2.5 flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <BrandMark className="h-8 w-8" />
              <span className="h-display text-[14px] font-semibold">Cashcade</span>
            </span>
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-xl px-2 text-[11px] font-medium text-slate-400 transition hover:bg-white/[0.05] hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {backLabel}
            </button>
          </div>

          <div
            ref={cardRef}
            tabIndex={-1}
            className="relative animate-pop-in overflow-hidden rounded-[22px] border border-mint-400/15 bg-[#0a0d17]/95 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.055),0_40px_120px_-48px_rgba(0,0,0,0.98)] outline-none sm:p-5"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-mint-400/55 to-transparent"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-16 -top-20 h-44 w-44 rounded-full bg-mint-400/[0.07] blur-2xl"
            />

            <div className="relative flex items-center gap-3 text-left">
              <span className="relative grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-mint-400/25 bg-gradient-to-br from-mint-400/[0.2] to-mint-400/[0.035] text-mint-300 shadow-[0_0_36px_-14px_rgba(78,242,192,0.6)]">
                {done ? <CheckCircle2 className="h-6 w-6" /> : <LockKeyhole className="h-6 w-6" />}
                <span className="absolute -bottom-1 -right-1 grid h-5 w-5 place-items-center rounded-full border-2 border-[#0a0d17] bg-mint-400 text-ink-950">
                  <Smartphone className="h-2.5 w-2.5" />
                </span>
              </span>
              <div className="min-w-0">
                <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-mint-300">
                  {done ? 'Verified' : 'Two-step verification'}
                </p>
                <h1 id="two-factor-title" className="h-display mt-0.5 text-[1.35rem] font-semibold leading-tight text-white sm:text-[1.45rem]">
                  {done ? 'You’re in' : 'Enter your security code'}
                </h1>
                <p id="two-factor-desc" className="mt-1 text-[11.5px] leading-snug text-slate-400">
                  {done ? (
                    'Opening your dashboard…'
                  ) : (
                    <>
                      Signing in as <span className="font-medium text-slate-200">{maskEmail(email)}</span> with{' '}
                      <span className="font-medium text-slate-200">{methodLabel}</span>
                    </>
                  )}
                </p>
              </div>
            </div>

            {!done && (
              <>
                <p className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-1.5 text-[10px] text-slate-500">
                  <span className="truncate">{maskEmail(email)}</span>
                  <span className="shrink-0 truncate">{deviceLabel}</span>
                </p>

                <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl border border-white/[0.065] bg-[#05060b]/70 p-1" role="tablist" aria-label="Code type">
                  {tabs.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={mode === item.id}
                      onClick={() => switchMode(item.id)}
                      className={`min-h-8 rounded-lg px-1.5 text-[11px] font-semibold transition ${
                        mode === item.id
                          ? 'bg-mint-400/[0.13] text-mint-100 shadow-[inset_0_0_0_1px_rgba(78,242,192,0.22)]'
                          : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <form onSubmit={submit} className="mt-3 space-y-2.5">
                  {mode === 'app' && (
                    <div>
                      <div className="flex items-center justify-between">
                        <label className="label" htmlFor="two-factor-digit-0">
                          Authenticator code
                        </label>
                        <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[9px] font-medium text-slate-500">
                          6 digits
                        </span>
                      </div>
                      <div className="mt-1.5">{digitInputs}</div>
                      <p className="mt-1.5 text-[10px] leading-relaxed text-slate-500">
                        Open your authenticator app and type the current 6-digit code.
                      </p>
                    </div>
                  )}

                  {mode === 'email' && (
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="label">Email code</span>
                        {emailSent && (
                          <button
                            type="button"
                            onClick={() => void sendEmailCode()}
                            disabled={sending || cooldown > 0 || !onSendEmailCode}
                            className="inline-flex items-center gap-1 text-[10px] font-medium text-mint-300 transition hover:text-mint-200 disabled:text-slate-600"
                          >
                            {sending ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
                            {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
                          </button>
                        )}
                      </div>
                      {!emailSent ? (
                        <div className="mt-1.5 rounded-xl border border-mint-400/15 bg-mint-400/[0.04] px-3 py-2.5">
                          <p className="text-[11px] leading-relaxed text-slate-300">
                            We can send a 6-digit code to{' '}
                            <span className="font-medium text-mint-200">{maskEmail(email)}</span>. It works once and
                            expires in 10 minutes.
                          </p>
                          <button
                            type="button"
                            onClick={() => void sendEmailCode()}
                            disabled={sending || !onSendEmailCode}
                            className="btn-primary mt-2.5 w-full py-2.5 text-[12.5px]"
                          >
                            {sending ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Sending code…
                              </>
                            ) : (
                              <>
                                <Mail className="h-3.5 w-3.5" /> Send code to my email
                              </>
                            )}
                          </button>
                          {!onSendEmailCode && (
                            <p className="mt-2 text-[10px] text-slate-500">Email codes are not available here.</p>
                          )}
                        </div>
                      ) : (
                        <>
                          <p className="mt-1.5 rounded-lg border border-mint-400/20 bg-mint-400/[0.06] px-2.5 py-1.5 text-[10.5px] leading-relaxed text-mint-200">
                            Code sent to {emailMasked ?? maskEmail(email)}. It expires in {emailExpires} minutes.
                          </p>
                          <div className="mt-1.5">{digitInputs}</div>
                        </>
                      )}
                      {sendError && (
                        <p role="alert" className="mt-1.5 rounded-lg border border-coral/30 bg-coral/10 px-2.5 py-1.5 text-[11px] leading-relaxed text-coral">
                          {sendError}
                        </p>
                      )}
                    </div>
                  )}

                  {mode === 'backup' && (
                    <div>
                      <div className="flex items-center justify-between">
                        <label className="label" htmlFor="two-factor-backup">
                          Backup code
                        </label>
                        <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[9px] font-medium text-slate-500">
                          Single use
                        </span>
                      </div>
                      <div className="relative mt-1.5">
                        <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-mint-300" />
                        <input
                          id="two-factor-backup"
                          className="input input-auth !h-12 pl-10 text-center font-mono text-[14px] font-semibold tracking-[0.16em]"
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
                      <p className="mt-1.5 text-[10px] leading-relaxed text-slate-500">
                        Use one of the backup codes you saved when you turned on 2FA.
                      </p>
                    </div>
                  )}

                  {error && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-coral/30 bg-coral/10 px-3 py-2 text-[11.5px] leading-relaxed text-coral animate-pop-in"
                    >
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    className="btn-primary w-full py-3 text-[13.5px]"
                    disabled={busy || !ready}
                    aria-busy={busy}
                  >
                    {busy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> Checking your code…
                      </>
                    ) : (
                      <>
                        Verify and continue <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </form>

                <p className="mt-2.5 flex items-start gap-1.5 text-[10px] leading-relaxed text-slate-500">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint-400/80" />
                  Cashcade never asks for your authenticator code or email code by chat or support.
                </p>
              </>
            )}

            {done && (
              <p className="mt-3 flex items-center justify-center gap-2 rounded-xl border border-mint-400/20 bg-mint-400/[0.06] px-3 py-2.5 text-[11px] text-mint-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Signing you in…
              </p>
            )}
          </div>

          <p className="mt-2.5 text-center text-[9.5px] leading-relaxed text-slate-600">
            Protected by Cashcade two-step verification
          </p>
        </div>
      </div>
    </div>,
    document.body,
  );
}
