'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  BellRing,
  Check,
  ChevronDown,
  Copy,
  Download,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  Monitor,
  Phone,
  QrCode,
  RefreshCw,
  Save,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  User,
  type IconComponent,
} from '@/components/icons';
import { useLive } from '@/components/live-provider';
import { ApprovalActions } from '@/components/auth/approval-actions';
import { Badge, CopyField, PageHeader, Segmented } from '@/components/ui';
import { PushToggle } from '@/components/push-toggle';
import { formatCents, formatDateTime } from '@/lib/format';
import { isSoundMuted, setSoundMuted } from '@/lib/sound';
import { getClientDevice } from '@/lib/device-client';
import { LiveTime } from '@/components/ui/live-time';
import { TIERS } from '@/lib/levels';
import {
  COUNTRIES,
  DEFAULT_COUNTRY,
  buildPhoneNumber,
  findCountry,
  findCountryByIso,
  formatPhoneDisplay,
  matchDialCountry,
  splitPhoneNumber,
  type CountryDial,
} from '@/lib/country-calling-codes';

type Tab = 'profile' | 'notifications' | 'security' | 'sessions';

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
};

type Session = {
  id: string;
  current: boolean;
  label: string;
  ip: string;
  deviceId?: string | null;
  fingerprint?: string | null;
  platform?: string | null;
  timezone?: string | null;
  language?: string | null;
  screen?: string | null;
  country?: string | null;
  vpn?: boolean;
  userAgent?: string | null;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
};

type PendingApproval = {
  id: string;
  label: string;
  ip: string | null;
  createdAt: string;
  expiresAt: string;
};

type SecurityOverview = {
  totpEnabled: boolean;
  totpPending: boolean;
  totpConfirmedAt: string | null;
  backupCodesRemaining: number;
  phoneNumber: string | null;
  phoneVerified: boolean;
  phoneVerifiedAt: string | null;
};

type EmailConfig = {
  configured: boolean;
  provider: string;
  fromEmail: string;
  fromName: string;
  missing: string[];
  dailyLimit: number;
  docsUrl: string;
};

type SmsConfig = {
  provider: string;
  configured: boolean;
  mode: string;
  limited: boolean;
  from: string | null;
  note: string;
};

type PhoneCountry = CountryDial & {
  source?: 'account' | 'ip' | 'default' | 'manual';
};

const TABS: Array<{ id: Tab; label: string; icon: IconComponent }> = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'notifications', label: 'Notifications', icon: BellRing },
  { id: 'security', label: 'Security', icon: ShieldCheck },
  { id: 'sessions', label: 'Sessions', icon: Monitor },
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
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full border transition-all duration-200 ${
          checked
            ? 'border-mint-400/40 bg-mint-400/90 shadow-[0_0_18px_-6px_rgba(78,242,192,0.75)]'
            : 'border-white/10 bg-white/[0.09]'
        }`}
      >
        <span
                        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.4)] transition-all duration-200 ${
            checked ? 'left-[1.35rem] bg-white' : 'left-0.5 bg-slate-300'
          }`}
        />
      </button>
    </div>
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const { snapshot, refresh, refreshAds, toast } = useLive();
  const [tab, setTab] = useState<Tab>('profile');
  const [totpManageOpen, setTotpManageOpen] = useState(false);
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [account, setAccount] = useState({ username: snapshot.account.username, country: snapshot.account.country ?? '' });
  const [timezone, setTimezone] = useState('UTC');
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [approvals, setApprovals] = useState<PendingApproval[]>([]);
  const [pushDevices, setPushDevices] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [passwords, setPasswords] = useState({ current: '', next: '', confirm: '' });
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [soundsOn, setSoundsOn] = useState(true);
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState('');
  const [emailConfig, setEmailConfig] = useState<EmailConfig | null>(null);
  const [securityOverview, setSecurityOverview] = useState<SecurityOverview | null>(null);
  const [smsConfig, setSmsConfig] = useState<SmsConfig | null>(null);
  const [totpSetup, setTotpSetup] = useState<{ secret: string; otpauthUri: string; qrDataUrl: string } | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [totpBusy, setTotpBusy] = useState<string | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [disableCode, setDisableCode] = useState('');
  const savedPhoneCountry = findCountry(snapshot.account.country) ?? DEFAULT_COUNTRY;
  const [phoneCountry, setPhoneCountry] = useState<PhoneCountry>({
    ...savedPhoneCountry,
    source: findCountry(snapshot.account.country) ? 'account' : 'default',
  });
  const phoneCountryTouchedRef = useRef(false);
  const [phoneInput, setPhoneInput] = useState('');
  const [phoneDigits, setPhoneDigits] = useState<string[]>(['', '', '', '', '', '']);
  const phoneDigitRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [phoneCooldown, setPhoneCooldown] = useState(0);
  const [phoneBusy, setPhoneBusy] = useState<string | null>(null);
  const [phoneSent, setPhoneSent] = useState<{ phone: string; message?: string; mode?: string; provider?: string } | null>(null);
  const phoneCode = phoneDigits.join('');
  const fullPhone = buildPhoneNumber(phoneInput, phoneCountry.dial);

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

  // Read the tab from the URL on first load and keep browser back/forward in
  // sync. Previously clicking a tab never wrote ?tab=… back to the address bar,
  // so reloads and shared links snapped back to Profile.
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
        setEmailConfig(data.email ?? null);
        setTimezone(data.prefs.timezone ?? 'UTC');
        setAccount({ username: data.account.username, country: data.account.country ?? '' });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  // The owner console or another tab can flip these switches. Adopt what the
  // server stored instead of keeping a stale toggle on screen until a reload.
  useEffect(() => {
    const reload = () => {
      fetch('/api/prefs', { cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => {
          if (data?.prefs) setPrefs((prev) => (prev ? { ...prev, ...data.prefs } : prev));
        })
        .catch(() => undefined);
    };
    window.addEventListener('cashcade:prefs-changed', reload);
    return () => window.removeEventListener('cashcade:prefs-changed', reload);
  }, []);

  async function refreshSecurity() {
    const response = await fetch('/api/security', { cache: 'no-store' }).catch(() => null);
    if (!response?.ok) return;
    const data = await response.json().catch(() => null);
    if (data) {
      setSecurityOverview(data.security ?? null);
      setSmsConfig(data.sms ?? null);
      if (data.phoneCountry && !phoneCountryTouchedRef.current) {
        setPhoneCountry(data.phoneCountry);
      }
    }
  }

  async function startTotpSetup() {
    setTotpBusy('setup');
    try {
      const response = await fetch('/api/security/totp/setup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ device: getClientDevice() }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(data?.error ?? 'Could not start authenticator setup.', 'error');
        return;
      }
      setTotpSetup(data);
      setTotpCode('');
      setBackupCodes([]);
      await refreshSecurity();
    } finally {
      setTotpBusy(null);
    }
  }

  async function confirmTotp() {
    if (!/^\d{6}$/.test(totpCode.trim())) {
      toast('Enter the 6-digit code from your authenticator app.', 'error');
      return;
    }
    setTotpBusy('verify');
    try {
      const response = await fetch('/api/security/totp/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code: totpCode.trim(), device: getClientDevice() }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(data?.error ?? 'That code was not accepted.', 'error');
        return;
      }
      setBackupCodes(data.backupCodes ?? []);
      setTotpSetup(null);
      setTotpCode('');
      setTotpManageOpen(true);
      toast('Authenticator 2FA is on. Save your backup codes now.', 'success', '2FA enabled');
      await refreshSecurity();
    } finally {
      setTotpBusy(null);
    }
  }

  async function disableTotp() {
    if (!disableCode.trim()) {
      toast('Enter a current authenticator code or backup code first.', 'error');
      return;
    }
    setTotpBusy('disable');
    try {
      const response = await fetch('/api/security/totp/disable', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code: disableCode.trim(), device: getClientDevice() }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(data?.error ?? 'Could not disable 2FA.', 'error');
        return;
      }
      setDisableCode('');
      setBackupCodes([]);
      setTotpManageOpen(false);
      toast('Authenticator 2FA turned off.', 'success');
      await refreshSecurity();
    } finally {
      setTotpBusy(null);
    }
  }

  async function regenerateBackupCodes() {
    if (!/^\d{6}$/.test(disableCode.trim())) {
      toast('Enter a current 6-digit authenticator code to generate new backup codes.', 'error');
      return;
    }
    setTotpBusy('backup');
    try {
      const response = await fetch('/api/security/totp/backup-codes', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code: disableCode.trim(), device: getClientDevice() }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(data?.error ?? 'Could not generate backup codes.', 'error');
        return;
      }
      setBackupCodes(data.backupCodes ?? []);
      setDisableCode('');
      setTotpManageOpen(true);
      toast('New backup codes generated. Old codes no longer work.', 'success');
      await refreshSecurity();
    } finally {
      setTotpBusy(null);
    }
  }

  function downloadBackupCodes() {
    if (!backupCodes.length) return;
    const lines = [
      'Cashcade 2FA backup codes',
      `Account: ${snapshot.account.email}`,
      `Generated: ${new Date().toISOString()}`,
      '',
      ...backupCodes,
      '',
      'Each code works once. Keep this file private and offline.',
    ];
    const blob = new Blob([lines.join('\r\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'cashcade-backup-codes.txt';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast('Backup codes downloaded. Store the file somewhere safe.', 'success', 'Saved');
  }

  function acknowledgeBackupCodes() {
    setBackupCodes([]);
    setTotpManageOpen(false);
    toast('Backup codes hidden. Generate new codes anytime with a current authenticator code.', 'success', 'Saved');
    void refreshSecurity();
  }

  function choosePhoneCountry(iso: string) {
    const next = findCountryByIso(iso);
    if (!next) return;
    phoneCountryTouchedRef.current = true;
    setPhoneCountry({ ...next, source: 'manual' });
  }

  function changePhoneInput(raw: string) {
    const compact = raw.trim();
    if (compact.startsWith('+') || compact.startsWith('00')) {
      const digits = (compact.startsWith('00') ? compact.slice(2) : compact.slice(1)).replace(/\D/g, '');
      if (digits.length >= 7) {
        const matched = matchDialCountry(digits, phoneCountry) ?? splitPhoneNumber(`+${digits}`)?.country ?? null;
        if (matched) {
          phoneCountryTouchedRef.current = true;
          setPhoneCountry({ ...matched, source: 'manual' });
          setPhoneInput(digits.slice(matched.dial.length).replace(/^0+/, '').slice(0, 15));
          return;
        }
      }
    }
    setPhoneInput(raw.replace(/[^0-9]/g, '').slice(0, 15));
  }

  function setPhoneDigit(index: number, raw: string) {
    const clean = raw.replace(/[^0-9]/g, '');
    if (!clean) {
      setPhoneDigits((prev) => prev.map((value, i) => (i === index ? '' : value)));
      return;
    }
    setPhoneDigits((prev) => {
      const next = [...prev];
      for (let offset = 0; offset < clean.length && index + offset < 6; offset += 1) {
        next[index + offset] = clean[offset];
      }
      return next;
    });
    phoneDigitRefs.current[Math.min(5, index + clean.length)]?.focus();
  }

  function onPhoneDigitKeyDown(index: number, event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Backspace' && !phoneDigits[index] && index > 0) {
      phoneDigitRefs.current[index - 1]?.focus();
    } else if (event.key === 'ArrowLeft' && index > 0) {
      phoneDigitRefs.current[index - 1]?.focus();
    } else if (event.key === 'ArrowRight' && index < 5) {
      phoneDigitRefs.current[index + 1]?.focus();
    }
  }

  function onPhoneCodePaste(event: React.ClipboardEvent<HTMLDivElement>) {
    const text = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!text) return;
    event.preventDefault();
    const next = ['', '', '', '', '', ''];
    text.split('').forEach((digit, index) => {
      next[index] = digit;
    });
    setPhoneDigits(next);
    phoneDigitRefs.current[Math.min(5, text.length - 1)]?.focus();
  }

  useEffect(() => {
    if (phoneCooldown <= 0) return;
    const timer = window.setTimeout(() => setPhoneCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [phoneCooldown]);

  useEffect(() => {
    if (!phoneSent) return;
    const timer = window.setTimeout(() => phoneDigitRefs.current[0]?.focus(), 80);
    return () => window.clearTimeout(timer);
  }, [phoneSent]);

  async function sendPhoneCode() {
    const target = phoneSent?.phone ?? fullPhone;
    if (!target) {
      toast('Enter your mobile number without the country code.', 'error');
      return;
    }
    setPhoneBusy('send');
    try {
      const response = await fetch('/api/security/phone/send', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ phone: target, device: getClientDevice() }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(data?.error ?? 'Could not send the SMS code.', 'error');
        return;
      }
      setPhoneSent({
        phone: data.phone ?? target,
        message: data.message,
        mode: data.mode,
        provider: data.provider,
      });
      setPhoneDigits(['', '', '', '', '', '']);
      setPhoneCooldown(30);
      toast(data.message ?? 'Verification code sent.', 'success', 'SMS sent');
    } finally {
      setPhoneBusy(null);
    }
  }

  async function verifyPhoneCode() {
    if (!/^\d{6}$/.test(phoneCode)) {
      toast('Enter the 6-digit code from the SMS.', 'error');
      return;
    }
    setPhoneBusy('verify');
    try {
      const target = phoneSent?.phone ?? fullPhone;
      if (!target) return;
      const response = await fetch('/api/security/phone/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ phone: target, code: phoneCode, device: getClientDevice() }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(data?.error ?? 'Could not verify that code.', 'error');
        return;
      }
      setPhoneInput('');
      setPhoneDigits(['', '', '', '', '', '']);
      setPhoneSent(null);
      setPhoneCooldown(0);
      toast('Phone number verified and linked to your account.', 'success', 'Phone verified');
      await refreshSecurity();
    } finally {
      setPhoneBusy(null);
    }
  }

  async function removePhone() {
    setPhoneBusy('remove');
    try {
      const response = await fetch('/api/security/phone', { method: 'DELETE' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(data?.error ?? 'Could not remove the phone number.', 'error');
        return;
      }
      setPhoneInput('');
      setPhoneSent(null);
      toast('Phone number removed.', 'success');
      await refreshSecurity();
    } finally {
      setPhoneBusy(null);
    }
  }

  useEffect(() => {
    if (tab !== 'security') return;
    void refreshSecurity();
  }, [tab]);

  useEffect(() => {
    // The security tab shows the same device list as the sessions tab.
    if (tab !== 'sessions' && tab !== 'security') return;
    let active = true;
    setSessions(null);
    fetch('/api/auth/sessions', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : { sessions: [] }))
      .then((data) => {
        if (active) setSessions(data.sessions ?? []);
      })
      .catch(() => {
        if (active) setSessions([]);
      });
    return () => {
      active = false;
    };
  }, [tab]);

  async function updatePref(key: keyof Prefs, value: boolean | number | string) {
    if (!prefs) return;
    setPrefs({ ...prefs, [key]: value });
    const response = await fetch('/api/prefs', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ [key]: value }),
    }).catch(() => null);
    if (!response?.ok) {
      setPrefs(prefs);
      const data = await response?.json().catch(() => null);
      toast(data?.error ?? 'Could not save that preference.', 'error');
      return;
    }
    // Adopt whatever the server persisted. If a column was missing the write is
    // now healed, and the switch shows the stored value instead of drifting.
    const saved = await response.json().catch(() => null);
    if (saved?.prefs) setPrefs((prev) => (prev ? { ...prev, ...saved.prefs } : prev));
    await refresh();
    // The sponsored-break switch drives live ad surfaces; pull the resolved
    // state so they change on this tab instantly instead of on the next event.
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
      toast('Profile updated.', 'success');
      await refresh();
    } finally {
      setSaving(false);
    }
  }

  async function changePassword(event: React.FormEvent) {
    event.preventDefault();
    // A Google-created account has no password to confirm yet, so the first one
    // is set without a current-password field (same route, same DB write).
    const firstPassword = !snapshot.account.passwordSet;
    if (passwords.next.length < 8) {
      toast('New password must be at least 8 characters.', 'error');
      return;
    }
    if (passwords.next !== passwords.confirm) {
      toast('New passwords do not match.', 'error');
      return;
    }
    setPasswordBusy(true);
    try {
      const response = await fetch('/api/auth/password', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ...(firstPassword
            ? { nextPassword: passwords.next }
            : { currentPassword: passwords.current, nextPassword: passwords.next }),
          device: getClientDevice(),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(data?.error ?? 'Could not change your password.', 'error');
        return;
      }
      setPasswords({ current: '', next: '', confirm: '' });
      if (firstPassword) {
        // First password does not revoke sessions, so stay signed in here.
        toast('Password saved — you can sign in with your email now.', 'success', 'Account secured');
        await refresh();
        return;
      }
      toast('Password changed. Sign in again with the new one.', 'success');
      setTimeout(() => {
        router.push('/login');
        router.refresh();
      }, 900);
    } finally {
      setPasswordBusy(false);
    }
  }

  async function revoke(sessionId: string) {
    const response = await fetch('/api/auth/sessions', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      toast(data?.error ?? 'Could not revoke that session.', 'error');
      return;
    }
    setSessions((prev) => prev?.filter((session) => session.id !== sessionId) ?? null);
    toast('Session revoked.', 'success');
  }

  async function revokeOthers() {
    await fetch('/api/auth/sessions', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ all: true }),
    });
    setSessions((prev) => prev?.filter((session) => session.current) ?? null);
    toast('All other sessions signed out.', 'success');
  }

  // Two-step sign-in needs the pending requests and the count of push-capable
  // devices: approval can only be granted from a device that is already signed
  // in *and* can receive the prompt.
  useEffect(() => {
    if (tab !== 'security') return;
    let active = true;

    async function load() {
      const [approvalRes, pushRes] = await Promise.all([
        fetch('/api/auth/approvals', { cache: 'no-store' }).catch(() => null),
        fetch('/api/push/subscribe', { cache: 'no-store' }).catch(() => null),
      ]);
      if (!active) return;
      if (approvalRes?.ok) {
        const data = await approvalRes.json().catch(() => null);
        if (active && data) setApprovals(data.approvals ?? []);
      }
      if (pushRes?.ok) {
        const data = await pushRes.json().catch(() => null);
        if (active && data) setPushDevices(Number(data.subscriptions ?? 0));
      }
    }

    void load();
    const timer = setInterval(() => void load(), 20_000);
    const onApproval = () => void load();
    window.addEventListener('cashcade:approval', onApproval);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('cashcade:approval', onApproval);
    };
  }, [tab]);

  const referralUrl = origin ? `${origin}/join/${snapshot.account.referralCode}` : '';

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 sm:space-y-5">
      <PageHeader
        eyebrow="Account"
        title="Settings"
        subtitle={`Member since ${new Date(snapshot.account.memberSince).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })} · ${formatCents(snapshot.lifetimeEarnedCents)} earned`}
      />

      {/* One swipeable row on phones instead of tabs wrapping onto a second
          line with a lone tab under them. */}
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
              <button type="button" onClick={saveProfile} disabled={saving} className="btn-primary btn-sm">
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                Save changes
              </button>
            </div>
          </div>

          <div className="space-y-4">
            <div className="card p-4 sm:p-5">
              <p className="label">Referral link</p>
              <div className="mt-2">
                <CopyField value={referralUrl} hint={`Code ${snapshot.account.referralCode} · $0.50 per active invite`} />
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
              <p className="label">Tier</p>
              <p className="num mt-2 text-xl font-semibold text-white">
                Lv {snapshot.level.level} · {snapshot.level.title}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">{snapshot.level.perk}</p>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
                <div className="h-full rounded-full bg-gradient-to-r from-plum-500 to-mint-400" style={{ width: `${snapshot.level.progress}%` }} />
              </div>
              <p className="mt-2 text-[10px] text-slate-600">
                {TIERS.map((tier) => tier.title).join(' → ')}
              </p>
            </div>
          </div>
        </div>
      )}

      {tab === 'notifications' && (
        <div className="grid animate-tab-in grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <div className="card p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-white">Notification preferences</p>
                <p className="mt-1 text-[11px] text-slate-500">Controls both the in-app center and web push.</p>
              </div>
            </div>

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
                  description="New offer launches and seasonal multipliers inside Cashcade."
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
                  description="Short cues for offer credits, payout updates, security prompts and owner alerts. Silent when the tab is in the background."
                />
                <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2.5">
                  <p className="text-[11px] leading-relaxed text-slate-500">
                    Two-step sign-in lives in{' '}
                    <button type="button" onClick={() => selectTab('security')} className="font-medium text-mint-300 hover:underline">
                      Security
                    </button>
                    , next to your password and devices.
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
                      onClick={() => void updatePref('quietHoursEnabled', !prefs.quietHoursEnabled)}
                      className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full border transition-all duration-200 ${prefs.quietHoursEnabled ? 'border-mint-400/40 bg-mint-400/90' : 'border-white/10 bg-white/[0.09]'}`}
                    >
                      <span className={`absolute top-0.5 h-5 w-5 rounded-full transition-all duration-200 ${prefs.quietHoursEnabled ? 'left-[1.35rem] bg-white' : 'left-0.5 bg-slate-300'}`} />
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
                            <option key={hour} value={hour}>{String(hour).padStart(2, '0')}:00</option>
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
                            <option key={hour} value={hour}>{String(hour).padStart(2, '0')}:00</option>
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
                  {emailConfig?.configured ? 'Brevo ready' : 'Setup needed'}
                </Badge>
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                {emailConfig?.configured
                  ? `Promo emails are sent through Brevo from ${emailConfig.fromEmail} (free plan: ${emailConfig.dailyLimit} emails per day).`
                  : 'The site owner has not added a Brevo API key yet. Your preference is saved and will apply when email is connected.'}
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <span className="pill border-mint-400/20 bg-mint-400/[0.07] text-mint-300">
                  {prefs?.promoEmails ? 'Promo emails on' : 'Promo emails off'}
                </span>
                {!prefs && <span className="pill border-white/10 bg-white/[0.04] text-slate-400">Loading…</span>}
              </div>
            </div>
            <PushToggle configured={snapshot.providers.push} />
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

      {tab === 'security' && (
        <div className="animate-tab-in space-y-4">
        <div className="card p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gold/10 text-gold">
                <ShieldCheck className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-[13.5px] font-semibold text-white">Two-step sign-in</p>
                <p className="mt-1 max-w-2xl text-[11.5px] leading-relaxed text-slate-400">
                  A sign-in from a new browser on your home network stays locked until you approve it on a device that is
                  already signed in. Sign-ins from anywhere else get the usual new-device alert, so you never lock yourself out.
                </p>
              </div>
            </div>
            <Badge tone={prefs?.loginApprovalEnabled ? 'mint' : 'slate'}>
              {prefs?.loginApprovalEnabled ? 'on' : 'off'}
            </Badge>
          </div>

          {!prefs ? (
            <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading…
            </div>
          ) : (
            <>
              <div className="mt-4">
                <Toggle
                  checked={prefs.loginApprovalEnabled}
                  onChange={(value) => void updatePref('loginApprovalEnabled', value)}
                  label="Ask before a new device signs in"
                  description="Approve or deny from the push notification, the notification center, or this page. Push is instant; an open dashboard on a signed-in device is enough too."
                />
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="soft-panel px-2 py-2.5">
                  <p className="num text-base font-semibold leading-none text-white">{sessions?.length ?? '—'}</p>
                  <p className="mt-1.5 text-[10px] leading-tight text-slate-500">signed-in devices</p>
                </div>
                <div className="soft-panel px-2 py-2.5">
                  <p className="num text-base font-semibold leading-none text-white">{pushDevices ?? '—'}</p>
                  <p className="mt-1.5 text-[10px] leading-tight text-slate-500">push devices</p>
                </div>
                <div className="soft-panel px-2 py-2.5">
                  <p className="num text-base font-semibold leading-none text-white">{approvals.length}</p>
                  <p className="mt-1.5 text-[10px] leading-tight text-slate-500">waiting now</p>
                </div>
              </div>

              {prefs.loginApprovalEnabled && (!prefs.pushEnabled || pushDevices === 0) && (
                <p className="mt-3 flex items-start gap-2 rounded-xl border border-gold/25 bg-gold/[0.07] px-3 py-2.5 text-[11px] leading-relaxed text-gold">
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {!prefs.pushEnabled
                    ? 'Browser push is switched off. Approvals still work while another device has Cashcade open, but nobody can approve a sign-in if every device is closed.'
                    : 'No push device is registered yet. Approval prompts only reach a device with Cashcade open — enable browser push on the device you trust so the prompt also arrives when it is closed.'}
                </p>
              )}

              {approvals.length > 0 && (
                <div className="mt-3 space-y-2">
                  <p className="label">Waiting for your approval</p>
                  {approvals.map((approval) => (
                    <div key={approval.id} className="rounded-xl border border-gold/25 bg-gold/[0.05] p-3">
                      <div className="flex items-center gap-2">
                        <Smartphone className="h-3.5 w-3.5 shrink-0 text-gold" />
                        <p className="min-w-0 flex-1 truncate text-[11px] font-medium text-white">{approval.label}</p>
                        <span className="shrink-0 text-[10px] text-slate-500">
                          expires <LiveTime iso={approval.expiresAt} />
                        </span>
                      </div>
                      <p className="mt-0.5 text-[10px] text-slate-600">
                        {approval.ip ?? 'unknown ip'} · <LiveTime iso={approval.createdAt} />
                      </p>
                      <div className="mt-2">
                        <ApprovalActions
                          approvalId={approval.id}
                          compact
                          onResolved={() => setApprovals((prev) => prev.filter((item) => item.id !== approval.id))}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          <Link
            href="/dashboard/security"
            className="mt-3 inline-flex items-center gap-1 text-[11px] text-mint-300/80 hover:text-mint-300"
          >
            Full security history →
          </Link>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="card flex h-full min-w-0 items-center gap-3 p-4">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-mint-400/10 text-mint-300">
              <Mail className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="label">Email &amp; password</p>
              <p className="mt-1 truncate text-[12.5px] font-semibold text-white">{snapshot.account.email}</p>
              <p className="mt-0.5 truncate text-[11px] text-slate-500">
                {snapshot.account.passwordSet ? 'Password sign-in enabled' : 'Google sign-in only'}
              </p>
            </div>
          </div>
          <div className="card flex h-full min-w-0 items-center gap-3 p-4">
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${securityOverview?.totpEnabled ? 'bg-mint-400/10 text-mint-300' : 'bg-white/[0.04] text-slate-500'}`}>
              <ShieldCheck className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="label">Authenticator app</p>
              <p className="mt-1 text-[12.5px] font-semibold text-white">{securityOverview?.totpEnabled ? 'Protected' : 'Not set up'}</p>
              <p className="mt-0.5 truncate text-[11px] text-slate-500">
                {securityOverview?.totpEnabled ? `${securityOverview.backupCodesRemaining} backup codes left` : 'Add a 6-digit code at sign-in'}
              </p>
            </div>
          </div>
          <div className="card flex h-full min-w-0 items-center gap-3 p-4">
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${securityOverview?.phoneVerified ? 'bg-sky-400/10 text-sky-300' : 'bg-white/[0.04] text-slate-500'}`}>
              <Phone className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="label">Phone number</p>
              <p className="mt-1 truncate text-[12.5px] font-semibold text-white">
                {securityOverview?.phoneVerified ? securityOverview.phoneNumber : 'Not verified'}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-slate-500">
                {securityOverview?.phoneVerified ? 'Security alerts and recovery' : 'Verify with an SMS code'}
              </p>
            </div>
          </div>
        </div>

        <div className="grid items-stretch gap-4 lg:grid-cols-2">
          <div className="card flex flex-col overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/[0.055] px-4 py-3 sm:px-5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-mint-400/10 text-mint-300">
                  <QrCode className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[13.5px] font-semibold text-white">Authenticator app</p>
                  <p className="text-[10.5px] leading-snug text-slate-500">Google Authenticator, Authy, 1Password, Bitwarden</p>
                </div>
              </div>
              <div className="ml-auto flex shrink-0 items-center gap-2">
                <Badge tone={securityOverview?.totpEnabled ? 'mint' : securityOverview?.totpPending ? 'gold' : 'slate'}>
                  {securityOverview?.totpEnabled ? 'on' : securityOverview?.totpPending ? 'pending' : 'off'}
                </Badge>
                {securityOverview?.totpEnabled && (
                  <button
                    type="button"
                    onClick={() => setTotpManageOpen((open) => !open)}
                    aria-expanded={totpManageOpen}
                    aria-controls="totp-manage-panel"
                    className="btn-ghost btn-sm min-h-8 gap-1.5 rounded-lg px-2.5 py-1.5"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    {totpManageOpen ? 'Hide' : 'Manage'}
                    <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${totpManageOpen ? 'rotate-180' : ''}`} />
                  </button>
                )}
              </div>
            </div>
            <div className="flex flex-1 flex-col p-4 sm:p-5">
              {!securityOverview ? (
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading…
                </div>
              ) : securityOverview.totpEnabled ? (
                <div className="space-y-3">
                  <p className="text-[12px] leading-relaxed text-slate-400">
                    2FA is active. Each sign-in asks for a 6-digit code from your authenticator app or a single-use backup code.
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="soft-panel px-3 py-2.5">
                      <p className="label">Enabled</p>
                      <p className="mt-1 truncate text-[11.5px] font-medium text-slate-200">
                        {securityOverview.totpConfirmedAt ? formatDateTime(securityOverview.totpConfirmedAt) : 'Active'}
                      </p>
                    </div>
                    <div className="soft-panel px-3 py-2.5">
                      <p className="label">Backup codes</p>
                      <p className="num mt-0.5 text-lg font-semibold leading-tight text-white">{securityOverview.backupCodesRemaining}</p>
                    </div>
                  </div>
                  {totpManageOpen ? (
                    <div id="totp-manage-panel" className="animate-tab-in space-y-3 rounded-2xl border border-white/[0.07] bg-white/[0.022] p-3.5">
                      <div>
                        <label className="label" htmlFor="totp-disable-code">
                          Current authenticator code
                        </label>
                        <input
                          id="totp-disable-code"
                          className="input mt-1.5 font-mono tracking-[0.16em]"
                          placeholder="123456 or backup code"
                          autoComplete="one-time-code"
                          value={disableCode}
                          onChange={(event) => setDisableCode(event.target.value)}
                        />
                        <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
                          Use a current code to regenerate backup codes, or a current/backup code to turn 2FA off.
                        </p>
                      </div>
                      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                        <button
                          type="button"
                          onClick={() => void regenerateBackupCodes()}
                          disabled={Boolean(totpBusy)}
                          className="btn-ghost btn-sm flex-1 justify-center sm:flex-none"
                        >
                          {totpBusy === 'backup' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                          New backup codes
                        </button>
                        <button
                          type="button"
                          onClick={() => void disableTotp()}
                          disabled={Boolean(totpBusy)}
                          className="btn-ghost btn-sm flex-1 justify-center border-coral/30 text-coral hover:border-coral/50 hover:bg-coral/[0.08] sm:flex-none"
                        >
                          {totpBusy === 'disable' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldAlert className="h-3.5 w-3.5" />}
                          Disable 2FA
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="rounded-2xl border border-white/[0.05] bg-white/[0.015] px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-500">
                      Need new backup codes or want to turn 2FA off? Use <span className="font-semibold text-slate-300">Manage</span> in the header.
                    </p>
                  )}
                </div>
              ) : totpSetup ? (
                <div className="space-y-3">
                  <div className="flex flex-col items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4 sm:flex-row sm:items-start">
                    <img
                      src={totpSetup.qrDataUrl}
                      alt="Authenticator QR code"
                      className="h-40 w-40 shrink-0 rounded-2xl border border-white/10 bg-white p-2"
                    />
                    <div className="min-w-0 flex-1 space-y-2">
                      <p className="text-xs font-semibold text-white">Scan this QR code</p>
                      <p className="text-[11px] leading-relaxed text-slate-500">
                        Open your authenticator app and scan the code. Then enter the 6-digit code it shows.
                      </p>
                      <CopyField label="Manual setup key" value={totpSetup.secret} hint="Use this if the camera cannot scan the QR code." />
                    </div>
                  </div>
                  <div>
                    <label className="label" htmlFor="totp-enable-code">
                      6-digit code from the app
                    </label>
                    <div className="mt-1.5 flex gap-2">
                      <input
                        id="totp-enable-code"
                        className="input font-mono tracking-[0.2em]"
                        placeholder="000000"
                        inputMode="numeric"
                        maxLength={6}
                        autoComplete="one-time-code"
                        value={totpCode}
                        onChange={(event) => setTotpCode(event.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                      />
                      <button
                        type="button"
                        onClick={() => void confirmTotp()}
                        disabled={Boolean(totpBusy) || totpCode.length !== 6}
                        className="btn-primary btn-sm shrink-0"
                      >
                        {totpBusy === 'verify' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                        Enable 2FA
                      </button>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setTotpSetup(null);
                      setTotpCode('');
                      void refreshSecurity();
                    }}
                    className="text-[11px] text-slate-500 hover:text-slate-300"
                  >
                    Cancel setup
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-[11px] leading-relaxed text-slate-400">
                    Add an authenticator app code as a second factor at sign-in. Your password alone will not be enough.
                  </p>
                  <button type="button" onClick={() => void startTotpSetup()} disabled={Boolean(totpBusy)} className="btn-primary btn-sm">
                    {totpBusy === 'setup' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <QrCode className="h-3.5 w-3.5" />}
                    Set up authenticator
                  </button>
                </div>
              )}

              {backupCodes.length > 0 && (
                <div
                  className="mt-4 rounded-2xl border border-gold/30 bg-gold/[0.07] p-3.5 animate-pop-in"
                  aria-live="polite"
                >
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-gold">
                    <KeyRound className="h-3.5 w-3.5" /> Save these backup codes now
                  </p>
                  <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
                    Each code works once if you lose your authenticator app. They stay on this screen until you confirm
                    you saved them. You can also download or copy them.
                  </p>
                  <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                    {backupCodes.map((code) => (
                      <code
                        key={code}
                        className="rounded-lg border border-white/[0.08] bg-ink-950/60 px-2 py-1.5 text-center font-mono text-[11px] text-slate-200 select-all"
                      >
                        {code}
                      </code>
                    ))}
                  </div>
                  <div className="mt-2.5">
                    <CopyField value={backupCodes.join(' ')} hint="Copies all backup codes." />
                  </div>
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={downloadBackupCodes}
                      className="btn-ghost btn-sm flex-1 justify-center"
                    >
                      <Download className="h-3.5 w-3.5" /> Download .txt
                    </button>
                    <button
                      type="button"
                      onClick={acknowledgeBackupCodes}
                      className="btn-primary btn-sm flex-1 justify-center"
                    >
                      <Check className="h-3.5 w-3.5" /> I saved these codes
                    </button>
                  </div>
                  <p className="mt-1.5 text-center text-[9.5px] text-slate-500">
                    Clicking &ldquo;I saved these codes&rdquo; hides them from this screen. They are never shown again.
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="card flex flex-col overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/[0.055] px-4 py-3 sm:px-5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sky-400/10 text-sky-300">
                  <Phone className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[13.5px] font-semibold text-white">Phone number</p>
                  <p className="text-[10.5px] leading-snug text-slate-500">SMS verification with a one-time code</p>
                </div>
              </div>
              <Badge tone={securityOverview?.phoneVerified ? 'mint' : 'slate'} className="ml-auto shrink-0">
                {securityOverview?.phoneVerified ? 'verified' : 'not verified'}
              </Badge>
            </div>
            <div className="flex flex-1 flex-col p-4 sm:p-5">
              {securityOverview?.phoneVerified ? (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-mint-400/20 bg-mint-400/[0.05] p-3.5">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-mint-300/80">Verified number</p>
                    <p className="num mt-1 text-lg font-semibold text-white">
                      {formatPhoneDisplay(securityOverview.phoneNumber ?? '')}
                    </p>
                    <p className="mt-1 text-[10px] text-slate-500">
                      Verified {securityOverview.phoneVerifiedAt ? formatDateTime(securityOverview.phoneVerifiedAt) : 'recently'}. Used for
                      security alerts and account recovery.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void removePhone()}
                    disabled={Boolean(phoneBusy)}
                    className="btn-ghost btn-sm border-coral/30 text-coral"
                  >
                    {phoneBusy === 'remove' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                    Remove number
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-[11px] leading-relaxed text-slate-400">
                    Add a mobile number for security alerts and account recovery. We text you a 6-digit code.
                  </p>

                  {phoneSent ? (
                    <div className="rounded-2xl border border-mint-400/20 bg-mint-400/[0.04] p-3.5">
                      <p className="text-xs font-semibold text-white">
                        Enter the 6-digit code sent to{' '}
                        <span className="num text-mint-200">{formatPhoneDisplay(phoneSent.phone)}</span>
                      </p>
                      {phoneSent.message && (
                        <p className="mt-1 text-[10px] leading-relaxed text-slate-500">{phoneSent.message}</p>
                      )}
                      <div className="mt-3 flex justify-between gap-1.5 sm:gap-2" onPaste={onPhoneCodePaste}>
                        {phoneDigits.map((digit, index) => (
                          <input
                            key={index}
                            ref={(node) => {
                              phoneDigitRefs.current[index] = node;
                            }}
                            value={digit}
                            onChange={(event) => setPhoneDigit(index, event.target.value)}
                            onKeyDown={(event) => onPhoneDigitKeyDown(index, event)}
                            inputMode="numeric"
                            pattern="[0-9]*"
                            autoComplete={index === 0 ? 'one-time-code' : 'off'}
                            maxLength={1}
                            aria-label={`Code digit ${index + 1} of 6`}
                            className={`h-11 w-full min-w-0 rounded-xl border bg-[#080b13] text-center font-mono text-lg font-semibold text-white outline-none transition sm:h-12 sm:text-xl ${
                              digit
                                ? 'border-mint-400/45 shadow-[0_0_0_3px_rgba(78,242,192,0.06)]'
                                : 'border-white/[0.09]'
                            } focus:border-mint-400/70 focus:ring-2 focus:ring-mint-400/15`}
                          />
                        ))}
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void verifyPhoneCode()}
                          disabled={Boolean(phoneBusy) || phoneCode.length !== 6}
                          className="btn-primary btn-sm flex-1 justify-center"
                        >
                          {phoneBusy === 'verify' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                          Verify number
                        </button>
                        <button
                          type="button"
                          onClick={() => void sendPhoneCode()}
                          disabled={Boolean(phoneBusy) || phoneCooldown > 0}
                          className="btn-ghost btn-sm border-white/10"
                        >
                          <RefreshCw className={`h-3.5 w-3.5 ${phoneBusy === 'send' ? 'animate-spin' : ''}`} />
                          {phoneCooldown > 0 ? `Resend in ${phoneCooldown}s` : 'Resend code'}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setPhoneSent(null);
                          setPhoneDigits(['', '', '', '', '', '']);
                          setPhoneCooldown(0);
                        }}
                        disabled={Boolean(phoneBusy)}
                        className="mt-2.5 text-[10px] font-medium text-slate-500 hover:text-slate-300"
                      >
                        Use a different number
                      </button>
                    </div>
                  ) : (
                    <div>
                      <label className="label" htmlFor="phone-number">
                        Mobile number
                      </label>
                      <div className="mt-1.5 flex items-stretch gap-2">
                        <label className="relative flex shrink-0 items-center gap-1 rounded-xl border border-white/[0.09] bg-white/[0.03] pl-3 pr-2 transition focus-within:border-mint-400/60">
                          <span className="num pointer-events-none text-[13px] font-semibold text-mint-300">
                            +{phoneCountry.dial}
                          </span>
                          <ChevronDown className="pointer-events-none h-3.5 w-3.5 text-slate-500" />
                          <select
                            aria-label="Country calling code"
                            value={phoneCountry.iso}
                            onChange={(event) => choosePhoneCountry(event.target.value)}
                            disabled={Boolean(phoneBusy)}
                            className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0"
                          >
                            {COUNTRIES.map((country) => (
                              <option key={country.iso} value={country.iso}>
                                +{country.dial} {country.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <input
                          id="phone-number"
                          type="tel"
                          inputMode="tel"
                          className="input min-w-0 flex-1 font-mono"
                          placeholder="Mobile number"
                          autoComplete="tel-national"
                          value={phoneInput}
                          onChange={(event) => changePhoneInput(event.target.value)}
                          disabled={Boolean(phoneBusy)}
                        />
                      </div>
                      <p className="mt-1.5 text-[10px] leading-relaxed text-slate-600">
                        +{phoneCountry.dial} {phoneCountry.name} is filled from{' '}
                        {phoneCountry.source === 'account'
                          ? 'your sign-up country'
                          : phoneCountry.source === 'ip'
                            ? 'your current location'
                            : phoneCountry.source === 'manual'
                              ? 'your selection'
                              : 'the default'}
                        . Type your number only.
                      </p>
                      <button
                        type="button"
                        onClick={() => void sendPhoneCode()}
                        disabled={Boolean(phoneBusy) || !fullPhone}
                        className="btn-primary btn-sm mt-2.5 w-full justify-center sm:w-auto"
                      >
                        {phoneBusy === 'send' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Phone className="h-3.5 w-3.5" />}
                        Send code
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="mt-auto pt-4">
                <div className="rounded-2xl border border-white/[0.06] bg-white/[0.022] px-3.5 py-3">
                  <p className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-300">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        !smsConfig
                          ? 'bg-slate-600'
                          : !smsConfig.configured
                            ? 'bg-coral'
                            : smsConfig.mode === 'free-test'
                              ? 'bg-gold'
                              : 'bg-mint-400'
                      }`}
                    />
                    SMS delivery
                    <span className="pill border-white/10 bg-white/[0.04] text-[9.5px] font-medium normal-case tracking-normal text-slate-400">
                      {smsConfig
                        ? smsConfig.mode === 'verify'
                          ? 'Twilio Verify'
                          : smsConfig.mode === 'free-test'
                            ? 'Free test mode'
                            : smsConfig.provider === 'textbee'
                              ? 'TextBee free tier'
                              : smsConfig.provider === 'twilio'
                                ? 'Twilio live'
                                : smsConfig.provider === 'vonage'
                                  ? 'Vonage live'
                                  : 'SMS ready'
                        : 'checking…'}
                    </span>
                  </p>
                  <p className="mt-1.5 text-[10.5px] leading-relaxed text-slate-500">
                    {smsConfig?.note ?? 'The server chooses the configured SMS provider automatically.'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div className="card p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-mint-300" />
              <p className="text-[13.5px] font-semibold text-white">
                {snapshot.account.passwordSet ? 'Change password' : 'Create a password'}
              </p>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              {snapshot.account.passwordSet
                ? 'Changing your password revokes every active session, including this one.'
                : 'You signed up with Google, so there is no password yet. Add one to sign in with your email too — Google sign-in keeps working.'}
            </p>

            <form onSubmit={changePassword} className="mt-4 space-y-3">
              {snapshot.account.passwordSet && (
                <div>
                  <label className="label" htmlFor="current">
                    Current password
                  </label>
                  <input
                    id="current"
                    type="password"
                    className="input mt-1.5"
                    value={passwords.current}
                    onChange={(event) => setPasswords((prev) => ({ ...prev, current: event.target.value }))}
                    autoComplete="current-password"
                    required
                  />
                </div>
              )}
              <div>
                <label className="label" htmlFor="next">
                  New password
                </label>
                <input
                  id="next"
                  type="password"
                  className="input mt-1.5"
                  value={passwords.next}
                  onChange={(event) => setPasswords((prev) => ({ ...prev, next: event.target.value }))}
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </div>
              <div>
                <label className="label" htmlFor="confirm">
                  Confirm new password
                </label>
                <input
                  id="confirm"
                  type="password"
                  className="input mt-1.5"
                  value={passwords.confirm}
                  onChange={(event) => setPasswords((prev) => ({ ...prev, confirm: event.target.value }))}
                  autoComplete="new-password"
                  required
                />
              </div>
              <button type="submit" disabled={passwordBusy} className="btn-primary btn-sm">
                {passwordBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                {snapshot.account.passwordSet ? 'Update password' : 'Save password'}
              </button>
            </form>
          </div>

          <div className="space-y-4">
            <div className="card p-4 sm:p-5">
              <p className="text-[13.5px] font-semibold text-white">Session security</p>
              <ul className="mt-3 space-y-2 text-[11.5px] text-slate-500">
                {[
                  'Opaque 256-bit session tokens, hashed at rest',
                  'httpOnly + sameSite cookies, secure in production',
                  '30-day expiry with sliding last-seen tracking',
                  'Every login is logged with device, IP and audit trail',
                  'Password change revokes all sessions instantly',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3 w-3 shrink-0 text-mint-400/70" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <button type="button" onClick={revokeOthers} className="btn-ghost w-full justify-start py-3 text-xs">
              <LogOut className="h-4 w-4" />
              Sign out of all other devices
            </button>
          </div>
        </div>
        </div>
      )}

      {tab === 'sessions' && (
        <div className="card animate-tab-in overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.055] px-4 py-3.5 sm:px-5">
            <div>
              <p className="text-[13.5px] font-semibold text-white">Active sessions</p>
              <p className="text-[11px] text-slate-500">Revoke anything you do not recognise.</p>
            </div>
            <button type="button" onClick={revokeOthers} className="btn-ghost btn-sm">
              Sign out others
            </button>
          </div>

          {sessions === null ? (
            <div className="flex items-center gap-2 px-5 py-10 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading sessions…
            </div>
          ) : sessions.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">No active sessions found.</p>
          ) : (
            <div className="divide-y divide-white/[0.05]">
              {sessions.map((session) => (
                <div key={session.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/[0.04] text-slate-300">
                    <Monitor className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs font-medium text-white">{session.label}</p>
                      {session.current && <Badge tone="mint">this device</Badge>}
                    </div>
                    <p className="mt-0.5 break-all text-[10px] text-slate-600">
                      {session.ip}
                      {session.platform ? ` · ${session.platform}` : ''}
                      {session.timezone ? ` · ${session.timezone}` : ''}
                      {session.deviceId ? ` · ID ${session.deviceId.slice(0, 8)}…` : ''}
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-600">
                      last active <LiveTime iso={session.lastSeenAt} /> · created {formatDateTime(session.createdAt)}
                      {session.fingerprint ? ` · fp ${session.fingerprint.slice(0, 10)}…` : ''}
                    </p>
                  </div>
                  {!session.current && (
                    <button type="button" onClick={() => void revoke(session.id)} className="btn-ghost btn-sm text-coral">
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
