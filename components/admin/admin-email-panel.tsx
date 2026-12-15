'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Mail, Send } from 'lucide-react';

type EmailStatus = {
  email: {
    configured: boolean;
    provider: string;
    fromEmail: string;
    fromName: string;
    missing: string[];
    dailyLimit: number;
    docsUrl: string;
  };
  optedIn: number;
  dailyLimit: number;
};

export function AdminEmailPanel() {
  const [status, setStatus] = useState<EmailStatus | null>(null);
  const [subject, setSubject] = useState('New paid offers are live on Cashcade');
  const [message, setMessage] = useState(
    'Fresh offers and bonus tasks are ready on your dashboard.\n\nOpen Cashcade to see what pays best today.',
  );
  const [testEmail, setTestEmail] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/email', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (active && data?.email) setStatus(data);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  async function send(test: boolean) {
    setBusy(test ? 'test' : 'broadcast');
    setResult(null);
    setError(null);
    try {
      const response = await fetch('/api/admin/email', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          subject,
          message,
          ...(test ? { testEmail } : {}),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.error ?? 'Could not send the email.');
        return;
      }
      setResult(
        test
          ? `Test email sent to ${data.recipient}.`
          : `Sent ${data.sent} email${data.sent === 1 ? '' : 's'}${data.failed ? `, ${data.failed} failed` : ''}.${data.limited ? ` ${data.limited}` : ''}`,
      );
    } catch {
      setError('Network error — the email was not sent.');
    } finally {
      setBusy(null);
    }
  }

  const email = status?.email;
  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
        <p className="flex items-center gap-2 text-sm font-semibold text-white">
          <Mail className="h-4 w-4 text-mint-300" /> Promo email campaigns
        </p>
        <span
          className={`pill ${
            email?.configured
              ? 'border-mint-400/25 bg-mint-400/10 text-mint-300'
              : 'border-gold/25 bg-gold/10 text-gold'
          }`}
        >
          {email ? (email.configured ? `Brevo · ${email.fromEmail}` : `Setup needed · ${email.missing.join(', ')}`) : 'Checking…'}
        </span>
      </div>
      <div className="space-y-3 p-4">
        <p className="text-[11px] leading-relaxed text-slate-500">
          Sends only to active accounts with <span className="text-slate-300">Promotional emails</span> enabled in Settings → Notifications.
          Current opted-in audience: <span className="font-semibold text-white">{status?.optedIn ?? '—'}</span>. Brevo free plan allows{' '}
          {status?.dailyLimit ?? 300} emails/day.
        </p>
        {!email?.configured && email && (
          <p className="rounded-xl border border-gold/25 bg-gold/[0.06] px-3 py-2 text-[10px] leading-relaxed text-gold">
            Add {email.missing.join(' and ')} to your hosting environment and redeploy to turn on sending. Get the API key at{' '}
            {email.docsUrl}.
          </p>
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          <input
            className="input text-xs"
            placeholder="Subject"
            maxLength={120}
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
          />
          <input
            className="input text-xs"
            placeholder="Test recipient email (optional for broadcast)"
            type="email"
            value={testEmail}
            onChange={(event) => setTestEmail(event.target.value)}
          />
        </div>
        <textarea
          className="input min-h-[96px] text-xs"
          placeholder="Message body"
          maxLength={5000}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void send(true)}
            disabled={Boolean(busy) || !email?.configured || !testEmail.trim() || subject.trim().length < 2 || message.trim().length < 5}
            className="btn-ghost btn-sm"
          >
            {busy === 'test' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            Send test
          </button>
          <button
            type="button"
            onClick={() => void send(false)}
            disabled={Boolean(busy) || !email?.configured || subject.trim().length < 2 || message.trim().length < 5 || !status?.optedIn}
            className="btn-primary btn-sm"
          >
            {busy === 'broadcast' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />}
            Send to {status?.optedIn ?? 0} opted-in users
          </button>
        </div>
        {result && (
          <p className="flex items-start gap-1.5 rounded-xl border border-mint-400/20 bg-mint-400/[0.06] px-3 py-2 text-[11px] text-mint-200">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {result}
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-xl border border-coral/25 bg-coral/[0.07] px-3 py-2 text-[11px] leading-relaxed text-coral">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
