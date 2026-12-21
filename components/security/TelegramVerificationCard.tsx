'use client';

import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Loader2,
  MessageCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  Unlink,
} from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { formatDateTime } from '@/lib/format';

type Overview = {
  telegramChatId: string | null;
  telegramUsername: string | null;
  telegramVerified: boolean;
  telegramVerifiedAt: string | null;
};

type Props = {
  overview: Overview | null;
  onRefresh: () => Promise<void> | void;
};

const PRIMARY_BUTTON =
  'inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-mint-400/40 bg-mint-400/90 px-4 text-xs font-bold text-ink-950 shadow-[0_0_24px_-10px_rgba(78,242,192,0.8)] transition hover:bg-mint-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint-300/70 disabled:cursor-not-allowed disabled:opacity-50';
const SECONDARY_BUTTON =
  'inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-xs font-semibold text-slate-200 transition hover:border-mint-400/35 hover:text-mint-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint-400/60 disabled:cursor-not-allowed disabled:opacity-50';
const DANGER_BUTTON =
  'inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-rose-500/25 bg-rose-500/[0.06] px-4 text-xs font-semibold text-rose-300 transition hover:border-rose-400/45 hover:bg-rose-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/50 disabled:cursor-not-allowed disabled:opacity-50';

function maskChatId(chatId: string | null): string {
  if (!chatId) return 'Telegram chat';
  const tail = chatId.slice(-4);
  return `Chat ••••${tail}`;
}

function CardIcon() {
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-500/25 bg-sky-500/10 text-sky-300">
      <MessageCircle className="h-5 w-5" />
    </span>
  );
}

export function TelegramVerificationCard({ overview, onRefresh }: Props) {
  const { toast } = useLive();
  const [busy, setBusy] = useState<'start' | 'verify' | 'resend' | 'unlink' | 'test' | null>(null);
  const [awaitingLink, setAwaitingLink] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [botUsername, setBotUsername] = useState<string | null>(null);
  const [deepLink, setDeepLink] = useState<string | null>(null);
  const [linkToken, setLinkToken] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [copied, setCopied] = useState(false);

  // Any linked chat counts as linked, even before the first code was confirmed.
  const linked = Boolean(overview?.telegramVerified || overview?.telegramChatId);
  const linkedUsername = overview?.telegramUsername ?? null;
  const linkedChatId = overview?.telegramChatId ?? null;

  useEffect(() => {
    if (!linked) return;
    setAwaitingLink(false);
    setCodeSent(false);
    setDeepLink(null);
    setLinkToken(null);
    setCode('');
  }, [linked]);

  function resetFlow() {
    setAwaitingLink(false);
    setCodeSent(false);
    setDeepLink(null);
    setLinkToken(null);
    setBotUsername(null);
    setCode('');
    setCopied(false);
  }

  async function readResponse(response: Response): Promise<any> {
    return response.json().catch(() => ({}));
  }

  async function startVerification(mode: 'connect' | 'resend' | 'test' = 'connect') {
    const nextBusy = mode === 'resend' ? 'resend' : mode === 'test' ? 'test' : 'start';
    setBusy(nextBusy);
    try {
      const response = await fetch('/api/security/telegram/start', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      });
      const data = await readResponse(response);
      if (!response.ok) {
        toast(data?.error ?? 'Could not start Telegram verification.', 'error');
        return;
      }

      const name = data?.botUsername ? String(data.botUsername) : null;
      setBotUsername(name);

      if (data?.state === 'awaiting_bot_start') {
        const nextDeepLink = data?.deepLink ? String(data.deepLink) : null;
        setAwaitingLink(true);
        setCodeSent(false);
        setDeepLink(nextDeepLink);
        setLinkToken(data?.linkToken ? String(data.linkToken) : null);
        setCode('');
        if (nextDeepLink) {
          window.open(nextDeepLink, '_blank', 'noopener,noreferrer');
        }
        toast('Telegram opened. Tap Start in the bot chat to get your code.', 'info');
        return;
      }

      setAwaitingLink(false);
      setCodeSent(true);
      setDeepLink(null);
      setLinkToken(null);
      setCode('');
      toast(
        mode === 'test'
          ? 'Test verification code sent in Telegram.'
          : '6-digit verification code sent in Telegram.',
        'success',
      );
    } catch {
      toast('Network error. Please try again.', 'error');
    } finally {
      setBusy(null);
    }
  }

  async function verifyCode() {
    const clean = code.replace(/\D/g, '').slice(0, 6);
    if (clean.length !== 6) {
      toast('Enter the 6-digit code from Telegram.', 'error');
      return;
    }
    setBusy('verify');
    try {
      const response = await fetch('/api/security/telegram/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code: clean }),
      });
      const data = await readResponse(response);
      if (!response.ok) {
        toast(data?.error ?? 'Could not verify that code.', 'error');
        return;
      }
      resetFlow();
      toast('Telegram mobile verification enabled.', 'success');
      await onRefresh();
    } catch {
      toast('Network error. Please try again.', 'error');
    } finally {
      setBusy(null);
    }
  }

  async function unlinkTelegram() {
    setBusy('unlink');
    try {
      const response = await fetch('/api/security/telegram', { method: 'DELETE' });
      const data = await readResponse(response);
      if (!response.ok) {
        toast(data?.error ?? 'Could not unlink Telegram.', 'error');
        return;
      }
      resetFlow();
      toast('Telegram unlinked from your account.', 'info');
      await onRefresh();
    } catch {
      toast('Network error. Please try again.', 'error');
    } finally {
      setBusy(null);
    }
  }

  async function copyCommand() {
    if (!linkToken) return;
    try {
      await navigator.clipboard.writeText(`/start ${linkToken}`);
      setCopied(true);
      toast('Command copied.', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast('Could not copy the command. Copy it manually.', 'error');
    }
  }

  // Still loading: keep the card small so it never flashes the link steps.
  if (!overview) {
    return (
      <section
        id="security-telegram"
        className="scroll-mt-24 rounded-2xl border border-white/[0.07] bg-[#0E1117]/80 p-4 sm:p-5"
      >
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/[0.06] bg-white/[0.02] text-slate-600">
            <MessageCircle className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="h-3 w-40 max-w-full animate-pulse rounded-full bg-white/[0.07]" />
            <div className="mt-2 h-2.5 w-56 max-w-full animate-pulse rounded-full bg-white/[0.04]" />
          </div>
        </div>
      </section>
    );
  }

  const showCodeEntry = awaitingLink || codeSent || busy === 'verify' || code.length > 0 || Boolean(linkToken);
  const openBotUrl = botUsername ? `https://t.me/${botUsername}` : null;

  return (
    <section
      id="security-telegram"
      className="scroll-mt-24 rounded-2xl border border-white/[0.07] bg-[#0E1117]/80 p-4 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <CardIcon />
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-sky-400">Mobile verification</p>
            <h2 className="mt-0.5 text-[15px] font-bold tracking-tight text-white">Telegram Mobile Verification</h2>
            {!linked && (
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                Receive free 6-digit security codes in Telegram.
              </p>
            )}
          </div>
        </div>
        {linked ? (
          <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-500/35 bg-emerald-500/[0.12] px-2.5 py-1 text-[10.5px] font-bold text-emerald-300">
            <ShieldCheck className="h-3 w-3" /> Linked
          </span>
        ) : (
          <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[10.5px] font-semibold text-amber-300">
            Not linked
          </span>
        )}
      </div>

      {linked ? (
        /* Already linked: one compact row + actions. No setup steps. */
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] p-3">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 truncate text-[13px] font-bold text-white">
              <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              {linkedUsername ? `@${linkedUsername}` : maskChatId(linkedChatId)}
            </p>
            {overview.telegramVerifiedAt && (
              <p className="mt-0.5 text-[10px] text-slate-500">
                Active since {formatDateTime(overview.telegramVerifiedAt)}
              </p>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => void startVerification('test')}
              disabled={busy !== null}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 text-[11px] font-semibold text-slate-200 transition hover:border-mint-400/35 hover:text-mint-200 disabled:opacity-50"
            >
              {busy === 'test' ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
              Send test code
            </button>
            <button
              type="button"
              onClick={() => void unlinkTelegram()}
              disabled={busy !== null}
              aria-label="Unlink Telegram"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-rose-500/25 bg-rose-500/[0.06] px-2.5 text-[11px] font-semibold text-rose-300 transition hover:border-rose-400/45 hover:bg-rose-500/10 disabled:opacity-50"
            >
              {busy === 'unlink' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Unlink className="h-3 w-3" />}
              Unlink
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          {!showCodeEntry && (
            <button
              type="button"
              onClick={() => void startVerification('connect')}
              disabled={busy !== null}
              className={`${PRIMARY_BUTTON} w-full sm:w-auto`}
            >
              {busy === 'start' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              Connect Telegram
            </button>
          )}

          {showCodeEntry && (
            <div className="space-y-3">
              {awaitingLink ? (
                <div className="rounded-xl border border-sky-500/20 bg-sky-500/[0.045] p-3">
                  <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-sky-300">Step 1 · Link Telegram</p>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-slate-400">
                    Tap <span className="font-semibold text-slate-200">Start</span> in the bot chat. Your code arrives
                    there.
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {deepLink && (
                      <a
                        href={deepLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-sky-400/30 bg-sky-400/10 px-3 text-[11px] font-semibold text-sky-200 transition hover:border-sky-300/50 hover:bg-sky-400/15"
                      >
                        Open Telegram Bot <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {linkToken && (
                      <button
                        type="button"
                        onClick={() => void copyCommand()}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-3 text-[11px] font-semibold text-slate-300 transition hover:border-mint-400/35 hover:text-mint-200"
                      >
                        {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        {copied ? 'Copied' : 'Copy /start command'}
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.05] p-3">
                  <p className="text-[11.5px] leading-relaxed text-emerald-200/90">
                    Code sent in Telegram
                    {linkedUsername ? (
                      <>
                        {' '}
                        (<span className="font-semibold">@{linkedUsername}</span>)
                      </>
                    ) : null}
                    . Enter it below.
                  </p>
                  {openBotUrl && (
                    <a
                      href={openBotUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 text-[10.5px] font-semibold text-emerald-200 transition hover:border-emerald-400/45"
                    >
                      Open Telegram Bot <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              )}

              <div>
                <label htmlFor="telegram-otp-code" className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-400">
                  Step 2 · Enter 6-digit code
                </label>
                <input
                  id="telegram-otp-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]*"
                  maxLength={6}
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') void verifyCode();
                  }}
                  placeholder="••••••"
                  className="code-input mt-1.5 h-12 w-full text-xl tracking-[0.35em] sm:max-w-xs sm:tracking-[0.45em]"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void verifyCode()}
                  disabled={busy !== null || code.length !== 6}
                  className={PRIMARY_BUTTON}
                >
                  {busy === 'verify' ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                  Verify Code
                </button>
                <button
                  type="button"
                  onClick={() => void startVerification('resend')}
                  disabled={busy !== null}
                  className={SECONDARY_BUTTON}
                >
                  {busy === 'resend' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                  Resend
                </button>
              </div>
              <p className="text-[10px] leading-relaxed text-slate-500">
                Codes expire in 10 minutes. Never share your code with anyone.
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
