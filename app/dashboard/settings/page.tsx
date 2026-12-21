'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  BellRing,
  Check,
  ChevronRight,
  Copy,
  Loader2,
  Mail,
  Save,
  ShieldCheck,
  Smartphone,
  User,
  type IconComponent,
} from '@/components/icons';
import { useLive } from '@/components/live-provider';
import { Badge, CopyField, PageHeader, Segmented } from '@/components/ui';
import { PushToggle } from '@/components/push-toggle';
import { DesktopSettingsPanel } from '@/components/desktop/desktop-settings-panel';
import { AppearanceSettings } from '@/components/appearance-settings';
import { formatCents } from '@/lib/format';
import { isSoundMuted, setSoundMuted } from '@/lib/sound';
import { TIERS } from '@/lib/levels';

type Tab = 'profile' | 'notifications';

type Prefs = {
  loginAlerts: boolean;
  cashoutUpdates: boolean;
  offerUpdates: boolean;
  bonusAlerts: boolean;
  marketing: boolean;
  promoEmails: boolean;
  pushEnabled: boolean;
  loginApprovalEnabled: boolean;
  sponsoredAds: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: number;
  quietHoursEnd: number;
  timezone: string;
  weeklyGoalCents: number;
};

const AVATAR_COLOURS: Array<{ id: string; label: string; className: string }> = [
  { id: 'mint', label: 'Mint', className: 'from-mint-400 to-emerald-500' },
  { id: 'plum', label: 'Plum', className: 'from-plum-400 to-violet-600' },
  { id: 'gold', label: 'Gold', className: 'from-amber-300 to-orange-500' },
  { id: 'sky', label: 'Sky', className: 'from-sky-400 to-blue-600' },
  { id: 'coral', label: 'Coral', className: 'from-rose-400 to-coral' },
  { id: 'slate', label: 'Slate', className: 'from-slate-400 to-slate-600' },
];

type EmailConfig = {
  configured: boolean;
  provider: string;
  fromEmail: string;
  fromName: string;
  missing: string[];
  dailyLimit: number;
  docsUrl: string;
};

type SecurityOverview = {
  totpEnabled: boolean;
  telegramVerified?: boolean;
  telegramUsername?: string | null;
  phoneVerified?: boolean;
  phoneNumber?: string | null;
};

const TABS: Array<{ id: Tab; label: string; icon: IconComponent }> = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'notifications', label: 'Notifications', icon: BellRing },
];

function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-white/[0.055] py-3 last:border-0">
      <div className="min-w-0">
        <p className="text-[12.5px] font-medium text-white">{label}</p>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className="switch-track mt-0.5 shrink-0"
      >
        <span className="switch-knob" />
      </button>
    </div>
  );
}

export default function SettingsPage() {
  const { snapshot, refresh, refreshAds, toast } = useLive();
  const [tab, setTab] = useState<Tab>('profile');
  const [origin, setOrigin] = useState('');
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [account, setAccount] = useState({
    username: snapshot.account.username,
    country: snapshot.account.country ?? '',
    avatarSeed: snapshot.account.avatarSeed || 'mint',
  });
  const [goalInput, setGoalInput] = useState('');
  const [savingGoal, setSavingGoal] = useState(false);
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [emailConfig, setEmailConfig] = useState<EmailConfig | null>(null);
  const [timezone, setTimezone] = useState('UTC');
  const [soundsOn, setSoundsOn] = useState(true);
  const [overview, setOverview] = useState<SecurityOverview | null>(null);
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  // Per-key request sequencing: a toggle that is still saving must never be
  // overwritten by an older response or by the SSE refresh echo, otherwise a
  // fast on→off flip appeared to jump back on its own.
  const prefSeq = useRef(0);
  const prefLatest = useRef(new Map<string, number>());
  const prefInFlight = useRef(new Set<string>());

  useEffect(() => {
    setOrigin(window.location.origin);
    setSoundsOn(!isSoundMuted());
  }, []);

  function selectTab(next: Tab) {
    setTab(next);
    const url = new URL(window.location.href);
    if (next === 'profile') url.searchParams.delete('tab');
    else url.searchParams.set('tab', next);
    window.history.pushState(null, '', `${url.pathname}${url.search}${url.hash}`);
  }

  useEffect(() => {
    const applyFromUrl = () => {
      const url = new URL(window.location.href);
      const requested = url.searchParams.get('tab') as Tab | null;
      const valid = Boolean(requested && TABS.some((item) => item.id === requested));
      setTab(valid && requested ? requested : 'profile');
      if (requested && !valid) {
        url.searchParams.delete('tab');
        window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
      }
    };
    applyFromUrl();
    window.addEventListener('popstate', applyFromUrl);
    return () => window.removeEventListener('popstate', applyFromUrl);
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/prefs', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setPrefs(data.prefs);
        setPrefsLoaded(true);
        setEmailConfig(data.email ?? null);
        setTimezone(data.prefs.timezone ?? 'UTC');
        setGoalInput(((Number(data.prefs.weeklyGoalCents ?? 0) || 0) / 100).toFixed(2).replace(/\.00$/, '') || '');
        setAccount({
          username: data.account.username,
          country: data.account.country ?? '',
          avatarSeed: data.account.avatarSeed || snapshot.account.avatarSeed || 'mint',
        });
      })
      .catch(() => undefined);
    fetch('/api/security', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setOverview(data.security ?? null);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const reload = () => {
      fetch('/api/prefs', { cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => {
          if (!data?.prefs) return;
          setPrefs((prev) => {
            if (!prev) return data.prefs;
            const merged: Prefs = { ...prev };
            for (const [key, value] of Object.entries(data.prefs as Partial<Prefs>)) {
              // Leave a key alone while this tab has a newer write in flight.
              if (prefInFlight.current.has(key)) continue;
              (merged as Record<string, unknown>)[key] = value;
            }
            return merged;
          });
        })
        .catch(() => undefined);
    };
    window.addEventListener('cashcade:prefs-changed', reload);
    return () => window.removeEventListener('cashcade:prefs-changed', reload);
  }, []);

  async function updatePref(key: keyof Prefs, value: boolean | number | string) {
    if (!prefs) return;
    const keyName = String(key);
    const previous = prefs[key];
    const seq = ++prefSeq.current;
    prefLatest.current.set(keyName, seq);
    prefInFlight.current.add(keyName);
    setPrefs((current) => (current ? { ...current, [key]: value } : current));
    let response: Response | null = null;
    try {
      response = await fetch('/api/prefs', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ [key]: value }),
      });
    } catch {
      response = null;
    }
    const latest = prefLatest.current.get(keyName) === seq;
    if (latest) prefInFlight.current.delete(keyName);
    if (!response?.ok) {
      if (latest) {
        setPrefs((current) => (current ? { ...current, [key]: previous } : current));
        const data = await response?.json().catch(() => null);
        toast(data?.error ?? 'Could not save that preference. Check your connection and try again.', 'error');
      }
      return;
    }
    const saved = await response.json().catch(() => null);
    if (latest && saved?.prefs && saved.prefs[key] !== undefined) {
      const savedValue = saved.prefs[key];
      setPrefs((current) => (current ? { ...current, [key]: savedValue } : current));
    }
    await refresh();
    if (key === 'sponsoredAds') void refreshAds();
  }

  async function saveProfile() {
    setSaving(true);
    try {
      const response = await fetch('/api/prefs', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(account),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(data?.error ?? 'Could not save your profile.', 'error');
        return;
      }
      if (data?.account) {
        setAccount({
          username: data.account.username ?? account.username,
          country: data.account.country ?? '',
          avatarSeed: data.account.avatarSeed ?? account.avatarSeed,
        });
      }
      toast('Profile updated.', 'success');
      await refresh();
    } finally {
      setSaving(false);
    }
  }

  async function saveGoal() {
    if (!prefs) return;
    const parsed = Number.parseFloat(goalInput);
    const cents = Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 100) : 0;
    setSavingGoal(true);
    try {
      await updatePref('weeklyGoalCents', cents);
      setGoalInput(cents ? (cents / 100).toFixed(2).replace(/\.00$/, '') : '');
      toast(cents ? 'Weekly goal saved.' : 'Weekly goal cleared.', 'success');
    } finally {
      setSavingGoal(false);
    }
  }

  const referralUrl = origin ? `${origin}/join/${snapshot.account.referralCode}` : '';

  // Live security badges for the summary card — never hardcoded.
  const twoFa = Boolean(overview?.totpEnabled);
  const telegram = Boolean(overview?.telegramVerified ?? overview?.phoneVerified);
  const approval = prefsLoaded ? Boolean(prefs?.loginApprovalEnabled) : false;
  const activeLayers = [twoFa, telegram, approval].filter(Boolean).length;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 overflow-x-clip sm:space-y-5">
      <PageHeader
        eyebrow="Account"
        title="Settings"
        subtitle={`Member since ${new Date(snapshot.account.memberSince).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })} · ${formatCents(snapshot.lifetimeEarnedCents)} earned`}
      />

      {/* Compact Account Security Summary Card linking to the Security Center */}
      <Link
        href="/dashboard/security"
        className="group flex flex-col gap-3 rounded-2xl border border-emerald-500/20 bg-gradient-to-r from-[#0B1714] via-[#0E121A] to-[#0B0E14] p-4 transition hover:border-emerald-400/45 sm:flex-row sm:items-center sm:justify-between sm:p-5"
      >
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-300">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-white">Account security</p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {activeLayers}/3 protection layers active · Manage Two-Step Sign-In, Authenticator 2FA, Telegram Verification
              &amp; Password in Security Center
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                  twoFa
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border-white/[0.08] bg-white/[0.03] text-slate-400'
                }`}
              >
                2FA · {twoFa ? 'On' : 'Off'}
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                  telegram
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border-white/[0.08] bg-white/[0.03] text-slate-400'
                }`}
              >
                Telegram · {telegram ? 'Verified' : 'Not linked'}
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                  approval
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border-white/[0.08] bg-white/[0.03] text-slate-400'
                }`}
              >
                New-Device Approval · {approval ? 'On' : 'Off'}
              </span>
            </div>
          </div>
        </div>
        <span className="inline-flex min-h-[40px] w-full shrink-0 items-center justify-center gap-1 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 text-xs font-semibold text-emerald-300 transition group-hover:bg-emerald-500/15 sm:w-auto">
          Manage Security &amp; Two-Step Sign-In
          <ChevronRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
        </span>
      </Link>

      <div className="flex sm:block">
        <Segmented
          ariaLabel="Settings sections"
          value={tab}
          onChange={selectTab}
          items={TABS.map((item) => ({
            id: item.id,
            label: item.label,
            icon: <item.icon className="h-3.5 w-3.5" />,
          }))}
          className="sm:w-fit"
        />
      </div>

      {tab === 'profile' && (
        <div className="grid animate-tab-in grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <div className="card p-4 sm:p-5">
            <p className="card-title">Public profile</p>
            <p className="card-sub">Your username appears on your dashboard and referral links.</p>

            <div className="mt-4 space-y-4">
              <div>
                <label className="label" htmlFor="username">
                  Username
                </label>
                <input
                  id="username"
                  className="input mt-1.5"
                  value={account.username}
                  onChange={(event) => setAccount((prev) => ({ ...prev, username: event.target.value }))}
                  maxLength={24}
                />
              </div>
              <div>
                <label className="label">Email</label>
                <input className="input mt-1.5 opacity-60" value={snapshot.account.email} readOnly />
              </div>
              <div>
                <label className="label" htmlFor="country">
                  Country
                </label>
                <input
                  id="country"
                  className="input mt-1.5"
                  value={account.country}
                  onChange={(event) => setAccount((prev) => ({ ...prev, country: event.target.value }))}
                  maxLength={60}
                  placeholder="US"
                />
              </div>
              <div>
                <span className="label">Profile colour</span>
                <p className="mt-1 text-[11px] text-slate-500">Used for your avatar in staff support tools and the leaderboard.</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {AVATAR_COLOURS.map((colour) => {
                    const selected = account.avatarSeed === colour.id;
                    return (
                      <button
                        key={colour.id}
                        type="button"
                        onClick={() => setAccount((prev) => ({ ...prev, avatarSeed: colour.id }))}
                        aria-pressed={selected}
                        aria-label={`${colour.label} profile colour`}
                        title={colour.label}
                        className={`relative grid h-11 w-11 place-items-center rounded-full bg-gradient-to-br ${colour.className} text-xs font-bold text-ink-950 ring-offset-2 ring-offset-[#0B0E14] transition ${
                          selected ? 'ring-2 ring-white' : 'opacity-75 hover:opacity-100'
                        }`}
                      >
                        {selected ? <Check className="h-4 w-4" /> : account.username.slice(0, 1).toUpperCase()}
                      </button>
                    );
                  })}
                </div>
              </div>
              <button type="button" onClick={() => void saveProfile()} disabled={saving} className="btn-primary btn-sm">
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                Save changes
              </button>
            </div>
          </div>

          <div className="space-y-4">
            <div className="card p-4 sm:p-5">
              <p className="label">Referral link</p>
              <div className="mt-2">
                <CopyField value={referralUrl} hint={`Code ${snapshot.account.referralCode}`} />
              </div>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(referralUrl).catch(() => undefined);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                  toast('Referral link copied.', 'info');
                }}
                className="btn-ghost btn-sm mt-3"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-mint-300" /> : <Copy className="h-3.5 w-3.5" />}
                Copy invite
              </button>
            </div>

            <div className="card p-4 sm:p-5">
              <p className="label">Get the app</p>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
                Install Cashcade on your phone, or use the Windows desktop app. Push buttons work on both.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href="/install" className="btn-primary btn-sm">
                  <Smartphone className="h-3.5 w-3.5" /> Install on phone
                </Link>
                <a href="/download" className="btn-ghost btn-sm">
                  <BellRing className="h-3.5 w-3.5" /> Desktop &amp; PWA
                </a>
              </div>
            </div>

            <AppearanceSettings />

            <div className="card p-4 sm:p-5">
              <p className="label">Weekly earnings goal</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                Set a personal target in USD. Progress shows on your dashboard; enter 0 to clear it.
              </p>
              <div className="mt-2.5 flex items-center gap-2">
                <span className="text-xs text-slate-500">$</span>
                <input
                  value={goalInput}
                  onChange={(event) => setGoalInput(event.target.value.replace(/[^0-9.]/g, ''))}
                  inputMode="decimal"
                  placeholder="50"
                  aria-label="Weekly earnings goal in USD"
                  className="input min-h-[42px] min-w-0 flex-1 tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => void saveGoal()}
                  disabled={savingGoal || !prefs}
                  className="btn-primary btn-sm min-h-[42px] shrink-0"
                >
                  {savingGoal ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  Save
                </button>
              </div>
            </div>

            <div className="card p-4 sm:p-5">
              <p className="label">Tier</p>
              <p className="num mt-2 text-xl font-semibold text-white">
                Lv {snapshot.level.level} · {snapshot.level.title}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">{snapshot.level.perk}</p>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-plum-500 to-mint-400"
                  style={{ width: `${snapshot.level.progress}%` }}
                />
              </div>
              <p className="mt-2 text-[10px] text-slate-600">{TIERS.map((tier) => tier.title).join(' → ')}</p>
            </div>
          </div>
        </div>
      )}

      {tab === 'notifications' && (
        <div className="grid animate-tab-in grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <div className="card p-4 sm:p-5">
            <p className="text-sm font-semibold text-white">Notification preferences</p>
            <p className="mt-1 text-[11px] text-slate-500">Controls both the in-app center and web push.</p>

            {!prefs ? (
              <div className="mt-6 flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading preferences…
              </div>
            ) : (
              <div className="mt-3">
                <Toggle
                  checked={prefs.loginAlerts}
                  onChange={(value) => void updatePref('loginAlerts', value)}
                  label="Login alerts"
                  description="New device and new IP sign-ins, including session revoke links."
                />
                <Toggle
                  checked={prefs.cashoutUpdates}
                  onChange={(value) => void updatePref('cashoutUpdates', value)}
                  label="Cashout updates"
                  description="Queued, processing, broadcast, confirmed and refund events."
                />
                <Toggle
                  checked={prefs.offerUpdates}
                  onChange={(value) => void updatePref('offerUpdates', value)}
                  label="Offer approvals"
                  description="Credits, rejections and app level tracking events."
                />
                <Toggle
                  checked={prefs.bonusAlerts}
                  onChange={(value) => void updatePref('bonusAlerts', value)}
                  label="Bonuses & referrals"
                  description="Streak milestones and referral rewards."
                />
                <Toggle
                  checked={prefs.marketing}
                  onChange={(value) => void updatePref('marketing', value)}
                  label="In-app promotions"
                  description="New offer launches and seasonal multipliers inside the app."
                />
                <Toggle
                  checked={prefs.promoEmails}
                  onChange={(value) => void updatePref('promoEmails', value)}
                  label="Promotional emails"
                  description={`Send offers, bonuses and site news to ${snapshot.account.email}. You can opt out at any time; account, payout and security emails are separate.`}
                />
                <Toggle
                  checked={prefs.pushEnabled}
                  onChange={(value) => void updatePref('pushEnabled', value)}
                  label="Browser push"
                  description="Master switch for delivering notifications to subscribed devices — including when the site is closed."
                />
                <Toggle
                  checked={prefs.sponsoredAds}
                  onChange={(value) => void updatePref('sponsoredAds', value)}
                  label="Sponsored breaks"
                  description="Occasional sponsored breaks and on-page ad scripts. Switch it off to browse with no break cards and no third-party ads — the sponsored daily reward is disabled too."
                />
                <Toggle
                  checked={soundsOn}
                  onChange={(value) => {
                    setSoundMuted(!value);
                    setSoundsOn(value);
                  }}
                  label="Notification sounds"
                  description="Short cues for offer credits, payout updates, security prompts and staff alerts. Silent when the tab is in the background."
                />
                <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2.5">
                  <p className="text-[11px] leading-relaxed text-slate-500">
                    Two-step sign-in, authenticator 2FA, phone verification and password live in the{' '}
                    <Link href="/dashboard/security" className="font-medium text-mint-300 hover:underline">
                      Security Center
                    </Link>
                    .
                  </p>
                </div>

                <div className="mt-4 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-medium text-white">Quiet hours</p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                        Pause non-urgent push in your local time. Payout failures and new-device logins still break
                        through.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={prefs.quietHoursEnabled}
                      aria-label="Quiet hours"
                      onClick={() => void updatePref('quietHoursEnabled', !prefs.quietHoursEnabled)}
                      className="switch-track mt-0.5 shrink-0"
                    >
                      <span className="switch-knob" />
                    </button>
                  </div>

                  {prefs.quietHoursEnabled && (
                    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                      <label className="text-[10px] text-slate-500">
                        From
                        <select
                          value={prefs.quietHoursStart}
                          onChange={(event) => void updatePref('quietHoursStart', Number(event.target.value))}
                          className="input mt-1 py-1.5 text-xs"
                        >
                          {Array.from({ length: 24 }).map((_, hour) => (
                            <option key={hour} value={hour}>
                              {String(hour).padStart(2, '0')}:00
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-[10px] text-slate-500">
                        Until
                        <select
                          value={prefs.quietHoursEnd}
                          onChange={(event) => void updatePref('quietHoursEnd', Number(event.target.value))}
                          className="input mt-1 py-1.5 text-xs"
                        >
                          {Array.from({ length: 24 }).map((_, hour) => (
                            <option key={hour} value={hour}>
                              {String(hour).padStart(2, '0')}:00
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="col-span-2 text-[10px] text-slate-500 sm:col-span-1">
                        Timezone
                        <input
                          value={timezone}
                          onChange={(event) => setTimezone(event.target.value)}
                          onBlur={() => void updatePref('timezone', timezone.trim() || 'UTC')}
                          className="input mt-1 py-1.5 text-xs"
                          placeholder="Europe/London"
                        />
                      </label>
                    </div>
                  )}
                  {prefs.quietHoursEnabled && (
                    <button
                      type="button"
                      onClick={() => {
                        const detected = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
                        setTimezone(detected);
                        void updatePref('timezone', detected);
                        toast(`Timezone set to ${detected}.`, 'success');
                      }}
                      className="mt-2 text-[10px] text-mint-300 hover:underline"
                    >
                      Detect from this device
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="card p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-mint-400/10 text-mint-300">
                    <Mail className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-white">Promo emails</p>
                    <p className="text-[11px] text-slate-500">{snapshot.account.email}</p>
                  </div>
                </div>
                <Badge tone={emailConfig?.configured ? 'mint' : 'gold'}>
                  {emailConfig?.configured ? 'Email ready' : 'Setup needed'}
                </Badge>
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                {emailConfig?.configured
                  ? `Promo emails are sent from ${emailConfig.fromEmail} (daily limit: ${emailConfig.dailyLimit} emails).`
                  : 'Email delivery is not connected yet. Your preference is saved and will apply once email is enabled.'}
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <span className="pill border-mint-400/20 bg-mint-400/[0.07] text-mint-300">
                  {prefs?.promoEmails ? 'Promo emails on' : 'Promo emails off'}
                </span>
                {!prefs && <span className="pill border-white/10 bg-white/[0.04] text-slate-400">Loading…</span>}
              </div>
            </div>
            <PushToggle configured={snapshot.providers.push} />
            <DesktopSettingsPanel />
            <div className="card p-4 sm:p-5">
              <p className="text-sm font-semibold text-white">Device subscriptions</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                Push subscriptions are stored per device. Disabling on this browser leaves other devices intact.
              </p>
              <Badge tone="slate" className="mt-3">
                <Smartphone className="h-3 w-3" />
                {prefs?.pushEnabled ? 'push master on' : 'push master off'}
              </Badge>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
