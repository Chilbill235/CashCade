'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Download, KeyRound, Loader2, QrCode, RefreshCw, ShieldAlert, X } from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { getClientDevice } from '@/lib/device-client';

type Overview = {
  totpEnabled: boolean;
  totpPending: boolean;
  totpConfirmedAt: string | null;
  backupCodesRemaining: number;
};

type Props = {
  overview: Overview | null;
  onRefresh: () => Promise<void> | void;
};

function formatDate(iso: string | null): string {
  if (!iso) return 'recently';
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function AuthenticatorTwoFactorCard({ overview, onRefresh }: Props) {
  const { toast } = useLive();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'backup' | 'disable'>('backup');
  const [setup, setSetup] = useState<{ secret: string; qrDataUrl: string; otpauthUri?: string } | null>(null);
  const [codes, setCodes] = useState<string[]>([]);
  const [code, setCode] = useState('');
  const [manageCode, setManageCode] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [copiedCodes, setCopiedCodes] = useState(false);
  const [mounted, setMounted] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  const enabled = Boolean(overview?.totpEnabled);
  const codesLeft = overview?.backupCodesRemaining ?? 0;

  const startSetup = useCallback(async () => {
    setBusy('setup');
    setSetup(null);
    setCodes([]);
    setCode('');
    try {
      const response = await fetch('/api/security/totp/setup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ device: getClientDevice() }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(data?.error ?? 'Could not start authenticator setup.', 'error');
        setOpen(false);
        return;
      }
      setSetup({ secret: data.secret, qrDataUrl: data.qrDataUrl, otpauthUri: data.otpauthUri });
    } catch {
      toast('Network error. Please try again.', 'error');
    } finally {
      setBusy(null);
    }
  }, [toast]);

  async function openManager() {
    setOpen(true);
    setTab('backup');
    setCodes([]);
    setCode('');
    setManageCode('');
    if (!enabled) await startSetup();
  }

  useEffect(() => setMounted(true), []);

  // Lock the page behind the modal (both html and body scroll), move focus into
  // the dialog, close on Escape and restore focus to the trigger on close.
  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = document.documentElement;
    const previousRootOverflow = root.style.overflow;
    const previousBodyOverflow = document.body.style.overflow;
    root.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => closeButtonRef.current?.focus(), 60);
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(focusTimer);
      root.style.overflow = previousRootOverflow;
      document.body.style.overflow = previousBodyOverflow;
      document.removeEventListener('keydown', onKey);
      previouslyFocused?.focus?.();
    };
  }, [open]);

  async function verifySetup() {
    const clean = code.replace(/\D/g, '');
    if (clean.length !== 6) {
      toast('Enter the 6-digit code from your authenticator app.', 'error');
      return;
    }
    setBusy('verify');
    try {
      const response = await fetch('/api/security/totp/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code: clean, device: getClientDevice() }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(data?.error ?? 'That code was not accepted.', 'error');
        return;
      }
      setCodes(Array.isArray(data.backupCodes) ? data.backupCodes.map(String) : []);
      setCode('');
      // The server notification stream already raises the single "2FA enabled" toast.
      await onRefresh();
    } catch {
      toast('Network error. Please try again.', 'error');
    } finally {
      setBusy(null);
    }
  }

  async function regenerate() {
    const clean = manageCode.replace(/\D/g, '');
    if (clean.length < 6) {
      toast('Enter a 6-digit authenticator or backup code first.', 'error');
      return;
    }
    setBusy('regenerate');
    try {
      const response = await fetch('/api/security/totp/backup-codes', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code: clean, device: getClientDevice() }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(data?.error ?? 'Could not generate new backup codes.', 'error');
        return;
      }
      setCodes(Array.isArray(data.backupCodes) ? data.backupCodes.map(String) : []);
      setManageCode('');
      toast('New backup codes generated. Old codes no longer work.', 'success');
      await onRefresh();
    } catch {
      toast('Network error. Please try again.', 'error');
    } finally {
      setBusy(null);
    }
  }

  async function disable() {
    const clean = manageCode.replace(/\D/g, '');
    if (clean.length < 6) {
      toast('Enter your current password or a 6-digit code to turn off 2FA.', 'error');
      return;
    }
    setBusy('disable');
    try {
      const response = await fetch('/api/security/totp/disable', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code: clean, device: getClientDevice() }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(data?.error ?? 'Could not turn off 2FA.', 'error');
        return;
      }
      setManageCode('');
      setCodes([]);
      setSetup(null);
      setOpen(false);
      toast('Authenticator 2FA is turned off.', 'info');
      await onRefresh();
    } catch {
      toast('Network error. Please try again.', 'error');
    } finally {
      setBusy(null);
    }
  }

  function copy(value: string, kind: 'secret' | 'codes') {
    if (!value) return;
    void navigator.clipboard?.writeText(value).then(
      () => {
        if (kind === 'secret') {
          setCopiedSecret(true);
          window.setTimeout(() => setCopiedSecret(false), 1500);
        } else {
          setCopiedCodes(true);
          window.setTimeout(() => setCopiedCodes(false), 1500);
        }
      },
      () => toast('Could not copy. Select and copy manually.', 'error'),
    );
  }

  function downloadCodes() {
    if (!codes.length) return;
    const blob = new Blob(
      [`Authenticator backup codes\nGenerated ${new Date().toISOString()}\n\n${codes.join('\n')}\n\nEach code works once.\n`],
      { type: 'text/plain;charset=utf-8' },
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'backup-codes.txt';
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <div id="security-authenticator" className="scroll-mt-24 rounded-2xl border border-white/[0.08] bg-[#0E1117] p-5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-300">
              <QrCode className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[15px] font-bold tracking-tight text-white">Authenticator app</h2>
              <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
                Google Authenticator, Authy, 1Password, Bitwarden
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span
              className={`hidden rounded-full border px-2.5 py-1 text-[10px] font-bold sm:inline-flex ${
                enabled
                  ? 'border-emerald-500/30 bg-emerald-500/12 text-emerald-300'
                  : 'border-white/[0.08] bg-white/[0.03] text-slate-400'
              }`}
            >
              {enabled ? 'ON · Protected' : 'OFF'}
            </span>
            <button
              type="button"
              onClick={() => void openManager()}
              className="inline-flex min-h-[40px] items-center rounded-xl border border-white/10 bg-[#151A24] px-3.5 text-xs font-semibold text-white transition hover:bg-[#1C2230] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
            >
              Manage
            </button>
          </div>
        </div>

        {enabled ? (
          <>
            <p className="mt-3 text-xs leading-relaxed text-slate-400 sm:text-[12.5px]">
              2FA is active. Each sign-in asks for a 6-digit code from your authenticator app or a single-use backup code.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-[10.5px] text-slate-400">
                Enabled {formatDate(overview?.totpConfirmedAt ?? null)}
              </span>
              <span
                className={`rounded-full border px-2.5 py-1 text-[10.5px] font-semibold tabular-nums ${
                  codesLeft <= 2
                    ? 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                    : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                }`}
              >
                {codesLeft} backup {codesLeft === 1 ? 'code' : 'codes'} left
              </span>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-[#090B10] p-3.5">
              <p className="flex min-w-0 items-center gap-2 text-[11px] text-slate-400">
                <KeyRound className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                Single-use recovery codes if you lose your authenticator device.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void openManager()}
                  className="inline-flex min-h-[40px] items-center rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 text-[11px] font-semibold text-slate-200 transition hover:border-emerald-500/30 hover:text-emerald-300"
                >
                  View / Copy Codes
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab('backup');
                    void openManager();
                  }}
                  className="inline-flex min-h-[40px] items-center rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 text-[11px] font-semibold text-slate-200 transition hover:border-emerald-500/30 hover:text-emerald-300"
                >
                  Regenerate
                </button>
              </div>
            </div>
          </>
        ) : (
          <>
            <p className="mt-3 text-xs leading-relaxed text-slate-400 sm:text-[12.5px]">
              Add an authenticator app as a second factor at sign-in. Your password alone will not be enough.
            </p>
            <button
              type="button"
              onClick={() => void openManager()}
              disabled={busy === 'setup'}
              className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
            >
              {busy === 'setup' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <QrCode className="h-3.5 w-3.5" />}
              Set up authenticator
            </button>
          </>
        )}
      </div>

      {open &&
        mounted &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center overflow-hidden p-3 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="authenticator-manager-title"
          >
            <button
              type="button"
              aria-label="Close authenticator manager"
              tabIndex={-1}
              onClick={() => setOpen(false)}
              className="verify-modal-backdrop absolute inset-0 cursor-default bg-black/75 backdrop-blur-sm"
            />
            <div className="verify-modal-card relative z-10 flex max-h-[calc(100dvh_-_1.5rem)] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0B0E14] shadow-[0_30px_90px_-20px_rgba(0,0,0,1)] sm:max-h-[min(90dvh,calc(100dvh_-_2rem))]">
              <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/[0.08] bg-[#0B0E14] px-5 py-4">
                <div className="min-w-0">
                  <p id="authenticator-manager-title" className="text-[15px] font-bold tracking-tight text-white">
                    Manage Authenticator 2FA
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {enabled ? 'Backup codes and disable controls' : 'Scan the QR code, then verify a 6-digit code'}
                  </p>
                </div>
                <button
                  ref={closeButtonRef}
                  type="button"
                  onClick={() => setOpen(false)}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-white/[0.07] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="no-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6">
              {!enabled && (
                <>
                  {busy === 'setup' && !setup ? (
                    <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-400">
                      <Loader2 className="h-4 w-4 animate-spin" /> Preparing authenticator setup…
                    </div>
                  ) : codes.length > 0 ? (
                    <BackupCodesView codes={codes} onCopy={() => copy(codes.join('\n'), 'codes')} copied={copiedCodes} onDownload={downloadCodes} />
                  ) : setup ? (
                    <>
                      <div className="flex flex-col items-center gap-3 rounded-xl border border-white/[0.07] bg-[#090B10] p-4 sm:flex-row sm:items-start">
                        <div className="shrink-0 rounded-xl border border-white/10 bg-white p-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={setup.qrDataUrl} alt="Authenticator QR code" className="h-40 w-40" />
                        </div>
                        <div className="min-w-0 flex-1 text-center sm:text-left">
                          <p className="text-xs font-semibold text-white">1. Scan with your authenticator app</p>
                          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                            Or enter this setup key manually:
                          </p>
                          <div className="mt-2 flex items-center gap-2">
                            <code className="min-w-0 flex-1 break-all rounded-lg border border-white/[0.08] bg-[#0E1117] px-2.5 py-2 font-mono text-[11px] text-emerald-300">
                              {setup.secret}
                            </code>
                            <button
                              type="button"
                              onClick={() => copy(setup.secret, 'secret')}
                              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/[0.08] bg-[#151A24] text-slate-300 transition hover:text-white"
                              aria-label="Copy setup key"
                            >
                              {copiedSecret ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                            </button>
                          </div>
                        </div>
                      </div>

                      <div>
                        <label htmlFor="totp-enable-code" className="text-[11px] font-semibold text-slate-300">
                          2. Enter the 6-digit code from the app
                        </label>
                        <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                          <input
                            id="totp-enable-code"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={6}
                            value={code}
                            onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                            className="code-input h-12 flex-1 text-lg tracking-[0.35em]"
                            placeholder="000000"
                          />
                          <button
                            type="button"
                            onClick={() => void verifySetup()}
                            disabled={busy !== null || code.length !== 6}
                            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 px-4 text-xs font-extrabold text-[#04130D] transition hover:brightness-110 disabled:opacity-50"
                          >
                            {busy === 'verify' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-4 w-4" />}
                            Verify &amp; Enable 2FA
                          </button>
                        </div>
                      </div>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void startSetup()}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 text-xs font-semibold text-emerald-300"
                    >
                      <QrCode className="h-4 w-4" /> Retry setup
                    </button>
                  )}
                </>
              )}

              {enabled && (
                <>
                  <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/[0.06] bg-[#07080C] p-1">
                    {(
                      [
                        ['backup', 'Backup Codes'],
                        ['disable', 'Disable 2FA'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setTab(key);
                          setManageCode('');
                          setCodes([]);
                        }}
                        className={`min-h-[38px] rounded-lg text-xs font-semibold transition ${
                          tab === key
                            ? key === 'disable'
                              ? 'bg-rose-500/15 text-rose-300'
                              : 'bg-emerald-500/12 text-emerald-300'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {tab === 'backup' && (
                    <>
                      {codes.length > 0 ? (
                        <BackupCodesView codes={codes} onCopy={() => copy(codes.join('\n'), 'codes')} copied={copiedCodes} onDownload={downloadCodes} />
                      ) : (
                        <p className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-3 text-[11px] leading-relaxed text-slate-400">
                          You have <span className="font-semibold text-white">{codesLeft}</span> backup codes remaining.
                          For safety, existing codes are not shown again — generate a new set below to view and save them.
                        </p>
                      )}
                      <div>
                        <label htmlFor="totp-backup-code" className="text-[11px] font-semibold text-slate-300">
                          Enter a 6-digit code to generate new codes
                        </label>
                        <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                          <input
                            id="totp-backup-code"
                            type="text"
                            autoComplete="off"
                            value={manageCode}
                            onChange={(event) => setManageCode(event.target.value)}
                            className="code-input h-12 flex-1 text-sm tracking-[0.12em]"
                            placeholder="Authenticator or backup code"
                          />
                          <button
                            type="button"
                            onClick={() => void regenerate()}
                            disabled={busy !== null || manageCode.replace(/\D/g, '').length < 6}
                            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#151A24] px-4 text-xs font-semibold text-white transition hover:border-emerald-500/40 hover:bg-emerald-500/10 disabled:opacity-50"
                          >
                            {busy === 'regenerate' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                            Generate New Codes
                          </button>
                        </div>
                        <p className="mt-1.5 text-[10.5px] text-slate-500">This invalidates all old backup codes immediately.</p>
                      </div>
                    </>
                  )}

                  {tab === 'disable' && (
                    <>
                      <p className="flex items-start gap-2 rounded-xl border border-amber-500/25 bg-amber-500/[0.07] px-3.5 py-3 text-[11px] leading-relaxed text-amber-300">
                        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        Turning off 2FA removes the second factor from every sign-in. Backup codes are deleted at the same time.
                      </p>
                      <div>
                        <label htmlFor="totp-disable-code" className="text-[11px] font-semibold text-slate-300">
                          Current password or 6-digit code
                        </label>
                        <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                          <input
                            id="totp-disable-code"
                            type="text"
                            autoComplete="off"
                            value={manageCode}
                            onChange={(event) => setManageCode(event.target.value)}
                            className="code-input code-input-danger h-12 flex-1 text-sm tracking-[0.12em]"
                            placeholder="Password or 6-digit code"
                          />
                          <button
                            type="button"
                            onClick={() => void disable()}
                            disabled={busy !== null || manageCode.replace(/\D/g, '').length < 6}
                            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/15 disabled:opacity-50"
                          >
                            {busy === 'disable' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldAlert className="h-3.5 w-3.5" />}
                            Turn Off 2FA
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </>
              )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

function BackupCodesView({
  codes,
  onCopy,
  copied,
  onDownload,
}: {
  codes: string[];
  onCopy: () => void;
  copied: boolean;
  onDownload: () => void;
}) {
  return (
    <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.05] p-3.5">
      <p className="text-[11px] font-semibold text-emerald-300">
        Save these single-use backup codes now. Each code works once.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-1.5">
        {codes.map((item) => (
          <code
            key={item}
            className="rounded-lg border border-white/[0.07] bg-[#090B10] px-2 py-1.5 text-center font-mono text-[11px] tabular-nums text-emerald-200"
          >
            {item}
          </code>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onCopy}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-3 text-[11px] font-semibold text-white transition hover:border-emerald-500/35"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          Copy All Codes
        </button>
        <button
          type="button"
          onClick={onDownload}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-3 text-[11px] font-semibold text-white transition hover:border-emerald-500/35"
        >
          <Download className="h-3.5 w-3.5" /> Download .txt
        </button>
      </div>
    </div>
  );
}
