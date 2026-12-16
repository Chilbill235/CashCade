'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Coins,
  Eye,
  Gift,
  Loader2,
  Mail,
  Search,
  Send,
  Sparkles,
  Users,
  X,
} from '@/components/icons';
import { useLive } from '@/components/live-provider';
import {
  PROMO_REWARD_TYPES,
  promoEmailSubject,
  promoRewardCta,
  promoRewardDetail,
  promoRewardDisplay,
  promoRewardLabel,
  type PromoRewardType,
} from '@/lib/promo-shared';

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
  promoTypes?: Array<{ value: string; label: string; hint: string }>;
  optedIn: number;
  activeUsers: number;
  totalUsers: number;
  dailyLimit: number;
  users: Array<{
    id: string;
    username: string;
    email: string;
    promoEmails: boolean;
    createdAt: string;
  }>;
};

type Audience = 'selected' | 'opted-in';

export function AdminEmailPanel({
  initialSubject = '',
  initialMessage = '',
}: {
  initialSubject?: string;
  initialMessage?: string;
} = {}) {
  const { toast } = useLive();
  const [status, setStatus] = useState<EmailStatus | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [audience, setAudience] = useState<Audience>('selected');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [subject, setSubject] = useState(initialSubject);
  const [subjectTouched, setSubjectTouched] = useState(Boolean(initialSubject));
  const [message, setMessage] = useState(initialMessage);
  const [includeReward, setIncludeReward] = useState(false);
  const [promoType, setPromoType] = useState<PromoRewardType>('credit');
  const [rewardAmount, setRewardAmount] = useState('');
  const [testEmail, setTestEmail] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/email', { cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.error ?? 'Could not load email settings.');
        return data;
      })
      .then((data) => {
        if (active && data?.email) setStatus(data);
      })
      .catch((err) => {
        if (active) setLoadError(err instanceof Error ? err.message : 'Could not load email settings.');
      });
    return () => {
      active = false;
    };
  }, []);

  const users = status?.users ?? [];
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((user) => user.username.toLowerCase().includes(q) || user.email.toLowerCase().includes(q));
  }, [users, search]);

  const selectedUsers = users.filter((user) => selected.has(user.id));
  const selectedVisible = filtered.filter((user) => selected.has(user.id)).length;
  const allVisibleSelected = filtered.length > 0 && selectedVisible === filtered.length;
  const email = status?.email;
  const rewardMeta = PROMO_REWARD_TYPES.find((item) => item.value === promoType) ?? PROMO_REWARD_TYPES[0];
  const rawReward = Math.round(Number(rewardAmount) * (rewardMeta.input === 'money' ? 100 : 1));
  const rewardValid =
    !includeReward ||
    rewardMeta.input === 'none' ||
    (Number.isFinite(rawReward) && rawReward >= rewardMeta.min && rawReward <= rewardMeta.max);
  const rewardCents = !includeReward ? 0 : rewardMeta.input === 'none' ? 100 : rawReward;
  const autoSubject =
    includeReward && rewardValid
      ? promoEmailSubject({ type: promoType, amountCents: rewardCents })
      : message.trim()
        ? promoEmailSubject({ type: promoType, fallback: message })
        : '';
  const generatedSubject = subjectTouched ? subject.trim() : autoSubject;

  // Keep the title field in sync with the reward and message so the email
  // subject is always the fresh generated title unless the owner typed one.
  useEffect(() => {
    if (!subjectTouched) setSubject(autoSubject);
  }, [autoSubject, subjectTouched]);
  const messageLength = message.trim().length;
  const canCompose = messageLength >= 1 && generatedSubject.length >= 2 && rewardValid;
  const recipientCount = audience === 'selected' ? selected.size : (status?.optedIn ?? 0);
  const canSend = Boolean(email?.configured) && canCompose && recipientCount > 0 && !busy;
  const testEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(testEmail.trim());
  const composeHint =
    messageLength === 0
      ? 'Add a message to continue.'
      : generatedSubject.length < 2 && !includeReward
        ? 'Add a subject or attach a reward.'
        : !rewardValid
          ? rewardMeta.input === 'xp'
            ? 'Enter between 100 and 500,000 XP.'
            : 'Enter a reward between $1.00 and $10,000.00.'
          : generatedSubject.length < 2
            ? 'Add a subject to continue.'
            : null;

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAllVisible() {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        for (const user of filtered) next.delete(user.id);
      } else {
        for (const user of filtered) next.add(user.id);
      }
      return next;
    });
  }

  async function send(kind: 'test' | 'send') {
    setBusy(kind);
    setResult(null);
    setError(null);
    try {
      const body =
        kind === 'test'
          ? {
              subject,
              message,
              includeReward,
              promoType,
              rewardCents: includeReward ? rewardCents : undefined,
              testEmail,
            }
          : {
              subject,
              message,
              includeReward,
              promoType,
              rewardCents: includeReward ? rewardCents : undefined,
              ...(audience === 'selected' ? { accountIds: Array.from(selected) } : {}),
            };
      const response = await fetch('/api/admin/email', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message = data?.error ?? 'Could not send the email.';
        setError(message);
        toast(message, 'error', kind === 'test' ? 'Test email failed' : 'Promo emails failed');
        return;
      }
      if (kind === 'test') {
        const text = `Test email sent to ${data.recipient}.${data.rewardLink ? ` Reward link: ${data.rewardLink}` : ''}`;
        setResult(text);
        toast(`Test email sent to ${data.recipient}.`, 'success', 'Test email');
      } else {
        const target = data.target === 'selected' ? 'selected user' : 'opted-in user';
        let text = `Sent ${data.sent} ${target}${data.sent === 1 ? '' : 's'}${data.failed ? `, ${data.failed} failed` : ''}.${data.limited ? ` ${data.limited}` : ''}${data.errors?.length ? ` First error: ${data.errors[0]}` : ''}`;
        if (data.rewardLink && data.sent > 0) {
          text = `${text} Reward link: ${data.rewardLink}`;
        }
        setResult(text);
        if (data.failed > 0) {
          toast(text, 'error', 'Some emails failed');
        } else if (data.sent > 0) {
          toast(text, 'success', 'Promo email sent');
        } else {
          toast(data.message ?? 'No recipients matched.', 'info', 'Promo email');
        }
        if (data.sent > 0 && audience === 'selected') setSelected(new Set());
      }
    } catch {
      const message = 'Network error — the email was not sent.';
      setError(message);
      toast(message, 'error', 'Promo email');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="card overflow-hidden animate-fade-up">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] bg-gradient-to-r from-mint-400/[0.07] via-transparent to-plum-500/[0.06] px-4 py-4">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-mint-400/20 bg-mint-400/10 text-mint-300">
              <Mail className="h-5 w-5" />
            </span>
            <div>
              <p className="flex items-center gap-2 text-sm font-semibold text-white">
                Promo email studio <Sparkles className="h-3.5 w-3.5 text-gold" />
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                Pick exact users or send to everyone who opted in. Brevo free plan allows {status?.dailyLimit ?? 300}{' '}
                emails/day.
              </p>
            </div>
          </div>
          <span
            className={`pill ${
              email?.configured
                ? 'border-mint-400/25 bg-mint-400/10 text-mint-300'
                : 'border-gold/25 bg-gold/10 text-gold'
            }`}
          >
            {email
              ? email.configured
                ? `Brevo · ${email.fromEmail}`
                : `Setup needed · ${email.missing.join(', ')}`
              : 'Checking…'}
          </span>
        </div>

        {loadError && (
          <p className="mx-4 mt-4 flex items-start gap-2 rounded-xl border border-coral/25 bg-coral/[0.07] px-3 py-2 text-[11px] text-coral">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {loadError}
          </p>
        )}
        {email && !email.configured && (
          <div className="mx-4 mt-4 rounded-2xl border border-gold/25 bg-gold/[0.06] px-3.5 py-3 text-[11px] leading-relaxed text-gold">
            <p className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-3.5 w-3.5" /> Email sending needs server keys
            </p>
            <p className="mt-1">
              Add <span className="font-mono text-gold/90">{email.missing.join(' & ')}</span> to your environment, then
              restart or redeploy. Get the API key at{' '}
              <a href={email.docsUrl} target="_blank" rel="noreferrer" className="underline">
                {email.docsUrl}
              </a>
              .
            </p>
          </div>
        )}

        <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
          {/* Recipient picker */}
          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-3">
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/[0.07] bg-ink-950/50 p-1" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={audience === 'selected'}
                onClick={() => setAudience('selected')}
                className={`flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-2 text-[11.5px] font-semibold transition ${
                  audience === 'selected' ? 'bg-white/[0.1] text-white shadow-sm' : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                <Users className="h-3.5 w-3.5" /> Selected users
                {selected.size > 0 && (
                  <span className="rounded-full bg-mint-400/15 px-1.5 text-[9px] text-mint-300">{selected.size}</span>
                )}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={audience === 'opted-in'}
                onClick={() => setAudience('opted-in')}
                className={`flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-2 text-[11.5px] font-semibold transition ${
                  audience === 'opted-in' ? 'bg-white/[0.1] text-white shadow-sm' : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                Opted-in ({status?.optedIn ?? 0})
              </button>
            </div>

            <div className="mt-3">
              <p className="text-[11px] font-semibold text-slate-300">
                {audience === 'selected' ? 'Choose recipients' : 'Opted-in audience'}
              </p>
              <p className="mt-0.5 text-[10px] leading-relaxed text-slate-500">
                {audience === 'selected'
                  ? 'Search by username or email. Selected users get the email even if promo emails are off.'
                  : 'Only active users with Promotional emails enabled in Settings → Notifications receive this.'}
              </p>
            </div>

            {audience === 'selected' ? (
              <>
                <div className="relative mt-3">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                  <input
                    className="input !pl-9 text-xs"
                    placeholder="Search users…"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </div>

                {selectedUsers.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {selectedUsers.slice(0, 24).map((user) => (
                      <span
                        key={user.id}
                        className="inline-flex max-w-full items-center gap-1 rounded-full border border-mint-400/20 bg-mint-400/[0.08] py-1 pl-2.5 pr-1 text-[10px] font-medium text-mint-200"
                      >
                        <span className="truncate">@{user.username}</span>
                        <button
                          type="button"
                          onClick={() => toggle(user.id)}
                          aria-label={`Remove ${user.username}`}
                          className="grid h-4 w-4 place-items-center rounded-full text-mint-300/70 hover:bg-mint-400/20 hover:text-white"
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                      </span>
                    ))}
                    {selectedUsers.length > 24 && (
                      <span className="text-[10px] text-slate-500">+{selectedUsers.length - 24} more</span>
                    )}
                  </div>
                )}

                <div className="mt-2.5 flex items-center justify-between gap-2 text-[10px]">
                  <button
                    type="button"
                    onClick={toggleAllVisible}
                    disabled={!filtered.length}
                    className="font-medium text-mint-300 hover:text-mint-200 disabled:text-slate-600"
                  >
                    {allVisibleSelected ? 'Clear shown' : `Select all shown (${filtered.length})`}
                  </button>
                  {selected.size > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelected(new Set())}
                      className="text-slate-500 hover:text-slate-300"
                    >
                      Clear selection
                    </button>
                  )}
                </div>

                <div className="mt-2 max-h-72 space-y-1 overflow-y-auto pr-0.5">
                  {status === null ? (
                    <div className="flex items-center gap-2 px-2 py-6 text-xs text-slate-500">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading users…
                    </div>
                  ) : filtered.length === 0 ? (
                    <p className="px-2 py-6 text-center text-[11px] text-slate-500">No matching active users.</p>
                  ) : (
                    filtered.map((user) => {
                      const checked = selected.has(user.id);
                      return (
                        <button
                          key={user.id}
                          type="button"
                          onClick={() => toggle(user.id)}
                          className={`flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition ${
                            checked
                              ? 'border-mint-400/25 bg-mint-400/[0.08]'
                              : 'border-transparent hover:border-white/[0.08] hover:bg-white/[0.03]'
                          }`}
                        >
                          <span
                            className={`grid h-4 w-4 shrink-0 place-items-center rounded-[5px] border transition ${
                              checked ? 'border-mint-400 bg-mint-400 text-ink-950' : 'border-white/20 bg-transparent'
                            }`}
                          >
                            {checked && <Check className="h-3 w-3" strokeWidth={3} />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1.5">
                              <span className="truncate text-[11.5px] font-medium text-slate-100">@{user.username}</span>
                              {user.promoEmails && (
                                <span className="rounded-full border border-mint-400/20 bg-mint-400/[0.08] px-1.5 py-px text-[8.5px] font-semibold uppercase tracking-wide text-mint-300">
                                  opted in
                                </span>
                              )}
                            </span>
                            <span className="mt-0.5 block truncate text-[10px] text-slate-500">{user.email}</span>
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </>
            ) : (
              <div className="mt-3 rounded-2xl border border-white/[0.06] bg-ink-950/40 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="num text-2xl font-semibold text-white">{status?.optedIn ?? '—'}</p>
                    <p className="text-[10px] text-slate-500">opted-in active users</p>
                  </div>
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-plum-500/10 text-plum-200">
                    <Mail className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 text-[10px] leading-relaxed text-slate-500">
                  Out of {status?.activeUsers ?? '—'} active users. Users opt in from Settings → Notifications. Sending to
                  everyone is capped at 300 emails per campaign on the Brevo free plan.
                </p>
              </div>
            )}
          </div>

          {/* Composer */}
          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold text-slate-300">Compose message</p>
              <button
                type="button"
                onClick={() => setShowPreview((value) => !value)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-medium text-slate-400 transition hover:bg-white/[0.05] hover:text-white"
              >
                <Eye className="h-3 w-3" /> {showPreview ? 'Hide preview' : 'Preview'}
                <ChevronDown className={`h-3 w-3 transition ${showPreview ? 'rotate-180' : ''}`} />
              </button>
            </div>

            <div className="mt-2 space-y-2">
              <div className="relative">
                <input
                  className="input pr-16 text-xs"
                  placeholder="Email title (auto-generated)"
                  maxLength={120}
                  value={subject}
                  onChange={(event) => {
                    setSubjectTouched(true);
                    setSubject(event.target.value);
                  }}
                />
                {subjectTouched && autoSubject && subject !== autoSubject && (
                  <button
                    type="button"
                    onClick={() => {
                      setSubjectTouched(false);
                      setSubject(autoSubject);
                    }}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-[10px] font-semibold text-mint-300 transition hover:bg-mint-400/10"
                  >
                    Auto title
                  </button>
                )}
              </div>
              <textarea
                className="input min-h-[128px] resize-y text-xs leading-relaxed"
                placeholder="Write a friendly message. Blank lines become paragraphs."
                maxLength={5000}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
              />
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[9.5px] text-slate-600">Insert variable:</span>
                {['{{username}}', '{{balance}}', '{{site_name}}'].map((token) => (
                  <button
                    key={token}
                    type="button"
                    onClick={() => setMessage((prev) => `${prev}${prev && !/\s$/.test(prev) ? ' ' : ''}${token}`)}
                    className="preset-chip font-mono !text-[10px] text-emerald-300"
                    title="Resolved per recipient on send"
                  >
                    {token}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between gap-2 text-[9.5px] text-slate-600">
                <span>Blank lines create separate paragraphs.</span>
                <span>{messageLength}/5000</span>
              </div>
              {generatedSubject && generatedSubject !== subject && (
                <p className="rounded-lg border border-gold/20 bg-gold/[0.06] px-2.5 py-2 text-[10px] leading-relaxed text-gold">
                  Auto subject: <span className="font-semibold">{generatedSubject}</span>
                </p>
              )}
            </div>

            <div className="mt-3 rounded-2xl border border-white/[0.07] bg-ink-950/40 p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-2.5">
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl ${includeReward ? 'bg-gold/15 text-gold' : 'bg-white/[0.04] text-slate-500'}`}>
                    <Gift className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-slate-200">Attach a claimable reward</p>
                    <p className="mt-0.5 text-[10px] leading-relaxed text-slate-500">
                      Add a bonus credit the recipient claims once from the email button.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={includeReward}
                  aria-label="Attach a claimable reward"
                  onClick={() => setIncludeReward((value) => !value)}
                  className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full border transition ${
                    includeReward ? 'border-gold/40 bg-gold/25' : 'border-white/10 bg-white/[0.06]'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-4.5 w-4.5 rounded-full bg-white shadow transition ${
                      includeReward ? 'left-[1.45rem]' : 'left-0.5'
                    }`}
                    style={{ width: 18, height: 18 }}
                  />
                </button>
              </div>

              {includeReward && (
                <div className="mt-3 space-y-2 animate-tab-in">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <select
                      className="input text-xs"
                      value={promoType}
                      onChange={(event) => {
                        setPromoType(event.target.value as PromoRewardType);
                        setRewardAmount('');
                      }}
                      aria-label="Reward type"
                    >
                      {PROMO_REWARD_TYPES.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                    {rewardMeta.input === 'none' ? (
                      <div className="flex min-h-[2.7rem] items-center rounded-xl border border-gold/20 bg-gold/[0.05] px-3 text-[10.5px] leading-snug text-gold/90">
                        No amount needed — the pass waives the cashout minimum for 7 days.
                      </div>
                    ) : (
                      <div className="relative">
                        {rewardMeta.input === 'money' && (
                          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[11px] text-slate-500">$</span>
                        )}
                        <input
                          className={`input text-xs ${rewardMeta.input === 'money' ? '!pl-7' : '!pr-9'}`}
                          inputMode={rewardMeta.input === 'money' ? 'decimal' : 'numeric'}
                          placeholder={rewardMeta.placeholder}
                          value={rewardAmount}
                          onChange={(event) =>
                            setRewardAmount(
                              event.target.value.replace(rewardMeta.input === 'money' ? /[^0-9.]/g : /[^0-9]/g, ''),
                            )
                          }
                          aria-label={rewardMeta.amountLabel}
                        />
                        {rewardMeta.input === 'xp' && (
                          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-semibold text-slate-500">
                            XP
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                  <p className="text-[10px] leading-relaxed text-slate-500">{rewardMeta.hint}</p>
                  <p className="flex items-center gap-1.5 text-[10px] text-slate-600">
                    <Coins className="h-3 w-3 text-gold" />
                    One claim per account. The claim link expires in 14 days for real sends.
                  </p>
                </div>
              )}
            </div>

            {showPreview && (
              <div className="mt-3 overflow-hidden rounded-2xl border border-white/[0.08] bg-ink-950/70 animate-tab-in">
                <div className="border-b border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[9.5px] text-slate-500">
                  From <span className="text-slate-300">{email?.fromName || email?.fromEmail || '—'}</span> ·{' '}
                  {email?.fromEmail || 'not configured'} · Subject{' '}
                  <span className="text-slate-300">{generatedSubject || '—'}</span>
                </div>
                <div className="p-3">
                  <p className="text-[11px] text-slate-400">Hi @username,</p>
                  <div className="mt-2 space-y-2">
                    {message
                      .split(/\n{2,}|\r?\n/)
                      .map((line) => line.trim())
                      .filter(Boolean)
                      .map((line, index) => (
                        <p key={index} className="text-[11px] leading-relaxed text-slate-200">
                          {line}
                        </p>
                      ))}
                  </div>
                  {includeReward && rewardValid && (
                    <div className="mt-3 rounded-xl border border-gold/25 bg-gold/[0.08] p-3">
                      <p className="text-[9px] font-bold uppercase tracking-[0.13em] text-gold">
                        {promoRewardLabel(promoType)}
                      </p>
                      <p className="num mt-1 break-words text-2xl font-semibold text-white">
                        {promoRewardDisplay(promoType, rewardCents)}
                      </p>
                      <p className="mt-1 text-[10px] leading-relaxed text-slate-500">
                        {promoRewardDetail(promoType)} Claim link is created when you send.
                      </p>
                    </div>
                  )}
                  <span
                    className={`mt-3 inline-flex rounded-xl px-3 py-1.5 text-[10px] font-bold ${
                      includeReward && rewardValid ? 'bg-gold text-ink-950' : 'bg-mint-400 text-ink-950'
                    }`}
                  >
                    {includeReward && rewardValid
                      ? promoRewardCta(promoType, rewardCents)
                      : 'Open Cashcade'}
                  </span>
                </div>
              </div>
            )}

            <div className="mt-3 rounded-xl border border-white/[0.06] bg-ink-950/40 p-2.5">
              <label className="label" htmlFor="promo-test-email">
                Send a test first (optional)
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  id="promo-test-email"
                  className="input text-xs"
                  placeholder="you@example.com"
                  type="email"
                  value={testEmail}
                  onChange={(event) => setTestEmail(event.target.value)}
                />
                <button
                  type="button"
                  onClick={() => void send('test')}
                  disabled={Boolean(busy) || !email?.configured || !testEmailValid || !canCompose}
                  className="btn-ghost btn-sm shrink-0"
                >
                  {busy === 'test' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  Test
                </button>
              </div>
              {testEmail.trim().length > 0 && !testEmailValid && (
                <p className="mt-1.5 text-[10px] text-gold/90">Enter a valid test email address.</p>
              )}
            </div>

            <button
              type="button"
              onClick={() => void send('send')}
              disabled={!canSend}
              className="btn-primary mt-3 w-full py-2.5 text-xs"
            >
              {busy === 'send' ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Sending emails…
                </>
              ) : (
                <>
                  <Mail className="h-4 w-4" />
                  {audience === 'selected'
                    ? `Send to ${selected.size || 0} selected user${selected.size === 1 ? '' : 's'}`
                    : `Send to ${status?.optedIn ?? 0} opted-in users`}
                </>
              )}
            </button>
            {composeHint && <p className="mt-1.5 text-center text-[10px] text-gold/90">{composeHint}</p>}
            {!composeHint && audience === 'selected' && selected.size === 0 && (
              <p className="mt-1.5 text-center text-[10px] text-slate-600">Select at least one user to send.</p>
            )}
            {!composeHint && email && !email.configured && (
              <p className="mt-1.5 text-center text-[10px] text-gold/90">Email keys are missing on the server.</p>
            )}

            {result && (
              <p className="mt-2.5 flex items-start gap-1.5 rounded-xl border border-mint-400/20 bg-mint-400/[0.06] px-3 py-2 text-[11px] leading-relaxed text-mint-200 animate-pop-in">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {result}
              </p>
            )}
            {error && (
              <p role="alert" className="mt-2.5 rounded-xl border border-coral/25 bg-coral/[0.07] px-3 py-2 text-[11px] leading-relaxed text-coral animate-pop-in">
                {error}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
