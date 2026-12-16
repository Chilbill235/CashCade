'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Loader2,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { RecaptchaVerifier, signInWithPhoneNumber, signOut, type ConfirmationResult } from 'firebase/auth';
import { useLive } from '@/components/live-provider';
import { firebaseClientConfigured, getFirebaseClientAuth } from '@/lib/firebase-client';
import {
  COUNTRIES,
  DEFAULT_COUNTRY,
  buildPhoneNumber,
  findCountry,
  formatPhoneDisplay,
  type CountryDial,
} from '@/lib/country-calling-codes';
import { getClientDevice } from '@/lib/device-client';

type Overview = {
  phoneNumber: string | null;
  phoneVerified: boolean;
  phoneVerifiedAt: string | null;
};

type Props = {
  overview: Overview | null;
  phoneCountry: CountryDial | null;
  accountCountry?: string | null;
  onRefresh: () => Promise<void> | void;
};

function flagEmoji(iso: string): string {
  if (!/^[A-Za-z]{2}$/.test(iso)) return '🌐';
  return String.fromCodePoint(...iso.toUpperCase().split('').map((char) => 0x1f1a5 + char.charCodeAt(0)));
}

function maskPhoneSimple(phone: string): string {
  const display = formatPhoneDisplay(phone);
  let seen = 0;
  const total = (display.match(/\d/g) ?? []).length;
  return display.replace(/\d/g, (digit) => {
    seen += 1;
    return seen > total - 4 ? digit : '•';
  });
}

function firebasePhoneMessage(error: unknown): string {
  const code = typeof (error as { code?: unknown })?.code === 'string' ? String((error as { code: string }).code) : '';
  switch (code) {
    case 'auth/invalid-phone-number':
    case 'auth/missing-phone-number':
      return 'Enter a valid mobile number with the correct country code.';
    case 'auth/too-many-requests':
      return 'Too many verification attempts. Wait a few minutes and try again.';
    case 'auth/quota-exceeded':
      return 'The daily SMS limit has been reached. Try again later.';
    case 'auth/captcha-check-failed':
    case 'auth/invalid-app-credential':
    case 'auth/missing-app-credential':
      return 'The verification check failed. Refresh the page and try again.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized for phone verification. Add it in the Firebase Authentication settings.';
    case 'auth/operation-not-allowed':
      return 'Phone verification is not enabled for this deployment.';
    case 'auth/invalid-api-key':
    case 'auth/api-key-not-valid.-please-pass-a-valid-api-key.':
      return 'Phone verification is not configured correctly on this deployment.';
    case 'auth/network-request-failed':
      return 'Network error. Check your connection and try again.';
    case 'auth/invalid-verification-code':
      return 'That code is not correct. Check the SMS and try again.';
    case 'auth/code-expired':
    case 'auth/session-expired':
      return 'That code expired. Send a new code and try again.';
    case 'auth/credential-already-in-use':
      return 'That phone number is already linked to another account.';
    default:
      return 'Phone verification failed. Please try again.';
  }
}

export function PhoneVerificationCard({ overview, phoneCountry, accountCountry, onRefresh }: Props) {
  const { toast } = useLive();
  const verified = Boolean(overview?.phoneVerified);
  const [country, setCountry] = useState<CountryDial>(() => phoneCountry ?? findCountry(accountCountry) ?? DEFAULT_COUNTRY);
  const [touched, setTouched] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const pickerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [local, setLocal] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [sentPhone, setSentPhone] = useState<string | null>(null);
  const [otp, setOtp] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const recaptchaRef = useRef<HTMLDivElement>(null);
  const verifierRef = useRef<RecaptchaVerifier | null>(null);
  const confirmationRef = useRef<ConfirmationResult | null>(null);

  function clearVerifier() {
    try {
      verifierRef.current?.clear();
    } catch {
      /* verifier already cleaned up */
    }
    verifierRef.current = null;
  }

  useEffect(() => {
    return () => {
      try {
        verifierRef.current?.clear();
      } catch {
        /* verifier already cleaned up */
      }
      verifierRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!touched && phoneCountry) setCountry(phoneCountry);
  }, [phoneCountry, touched]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  useEffect(() => {
    if (!pickerOpen) return;
    function onPointer(event: MouseEvent) {
      if (!pickerRef.current?.contains(event.target as Node)) setPickerOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setPickerOpen(false);
    }
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    const timer = window.setTimeout(() => searchRef.current?.focus(), 40);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
      window.clearTimeout(timer);
    };
  }, [pickerOpen]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase().replace(/^\+/, '');
    if (!needle) return COUNTRIES;
    return COUNTRIES.filter(
      (item) =>
        item.name.toLowerCase().includes(needle) ||
        item.iso.toLowerCase().includes(needle) ||
        item.dial.includes(needle),
    );
  }, [query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  function choose(next: CountryDial) {
    setCountry(next);
    setTouched(true);
    setPickerOpen(false);
    setQuery('');
  }

  function onSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((index) => Math.min(filtered.length - 1, index + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((index) => Math.max(0, index - 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const pick = filtered[activeIndex];
      if (pick) choose(pick);
    }
  }

  async function sendCode(resend = false) {
    const digits = local.replace(/\D/g, '');
    if (!resend && digits.length < 6) {
      toast('Enter your mobile number first.', 'error');
      return;
    }
    const target = resend && sentPhone ? sentPhone : buildPhoneNumber(local, country.dial);
    if (!target || target.length < 8) {
      toast('Enter a valid mobile number.', 'error');
      return;
    }
    if (!firebaseClientConfigured()) {
      toast('Phone verification is not configured on this deployment.', 'error');
      return;
    }
    setBusy('send');
    try {
      const auth = getFirebaseClientAuth();
      if (!auth) {
        toast('Phone verification is not configured on this deployment.', 'error');
        return;
      }
      clearVerifier();
      const container = recaptchaRef.current;
      if (!container) {
        toast('Could not start phone verification. Refresh the page and try again.', 'error');
        return;
      }
      container.innerHTML = '';
      const verifier = new RecaptchaVerifier(auth, container, { size: 'invisible' });
      verifierRef.current = verifier;
      const confirmation = await signInWithPhoneNumber(auth, target, verifier);
      confirmationRef.current = confirmation;
      setSentPhone(target);
      setOtp('');
      setCooldown(30);
      toast('6-digit code sent via SMS.', 'success');
    } catch (error) {
      clearVerifier();
      confirmationRef.current = null;
      toast(firebasePhoneMessage(error), 'error');
    } finally {
      setBusy(null);
    }
  }

  async function verifyCode() {
    const clean = otp.replace(/\D/g, '');
    if (clean.length !== 6) {
      toast('Enter the 6-digit code from the SMS.', 'error');
      return;
    }
    const confirmation = confirmationRef.current;
    if (!confirmation) {
      toast('Request a new 6-digit code first.', 'error');
      return;
    }
    const target = sentPhone ?? buildPhoneNumber(local, country.dial);
    setBusy('verify');
    try {
      const credential = await confirmation.confirm(clean);
      const idToken = await credential.user.getIdToken(true);
      const auth = getFirebaseClientAuth();
      if (auth) void signOut(auth).catch(() => undefined);
      const response = await fetch('/api/security/phone/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ phone: target, idToken, device: getClientDevice() }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(typeof data?.error === 'string' ? data.error : 'Phone verification could not be confirmed.', 'error');
        return;
      }
      confirmationRef.current = null;
      clearVerifier();
      setOtp('');
      setSentPhone(null);
      setLocal('');
      setTouched(false);
      setCooldown(0);
      toast('Phone number verified.', 'success');
      await onRefresh();
    } catch (error) {
      toast(firebasePhoneMessage(error), 'error');
    } finally {
      setBusy(null);
    }
  }

  async function removePhone() {
    setBusy('remove');
    try {
      const response = await fetch('/api/security/phone', { method: 'DELETE' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(data?.error ?? 'Could not remove the phone number.', 'error');
        return;
      }
      setSentPhone(null);
      setLocal('');
      setOtp('');
      toast('Phone number removed.', 'info');
      await onRefresh();
    } catch {
      toast('Network error. Please try again.', 'error');
    } finally {
      setBusy(null);
    }
  }

  const verifiedDate = overview?.phoneVerifiedAt
    ? new Date(overview.phoneVerifiedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : null;

  return (
    <div id="security-phone" className="scroll-mt-24 rounded-2xl border border-white/[0.08] bg-[#0E1117] p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-300">
            <Smartphone className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold tracking-tight text-white">Phone number</h2>
            <p className="mt-0.5 text-[11px] text-slate-400">SMS verification with a one-time code</p>
          </div>
        </div>
        {verified ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2.5 py-1 text-[10px] font-bold text-emerald-300">
            <ShieldCheck className="h-3 w-3" /> Verified
          </span>
        ) : (
          <span className="shrink-0 rounded-full border border-amber-500/30 bg-amber-500/12 px-2.5 py-1 text-[10px] font-bold text-amber-300">
            Not verified
          </span>
        )}
      </div>

      {verified && overview?.phoneNumber ? (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.05] p-3.5">
            <div className="min-w-0">
              <p className="num text-sm font-bold tabular-nums text-white">{maskPhoneSimple(overview.phoneNumber)}</p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {verifiedDate ? `Verified ${verifiedDate}` : 'Verified'} · Used for security alerts and account recovery
              </p>
            </div>
            <button
              type="button"
              onClick={() => void removePhone()}
              disabled={busy !== null}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/[0.06] px-3 text-[11px] font-semibold text-rose-300 transition hover:bg-rose-500/12 disabled:opacity-50"
            >
              {busy === 'remove' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
              Remove number
            </button>
          </div>
          <p className="text-[11px] leading-relaxed text-slate-500">
            Your phone is verified. We only use it for security alerts and account recovery.
          </p>
        </div>
      ) : (
        <>
          <p className="mt-3 text-xs leading-relaxed text-slate-400 sm:text-[12.5px]">
            Add a mobile number for security alerts and account recovery. We text you a 6-digit code.
          </p>

          <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
            <div className="relative sm:w-44" ref={pickerRef}>
              <button
                type="button"
                role="combobox"
                aria-expanded={pickerOpen}
                aria-haspopup="listbox"
                aria-label="Country calling code"
                onClick={() => setPickerOpen((value) => !value)}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#090B10] px-3 text-left text-xs font-semibold text-white transition hover:border-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span aria-hidden="true">{flagEmoji(country.iso)}</span>
                  <span className="num tabular-nums">+{country.dial}</span>
                  <span className="text-slate-400">{country.iso}</span>
                </span>
                <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-slate-500 transition ${pickerOpen ? 'rotate-180' : ''}`} />
              </button>

              {pickerOpen && (
                <div className="absolute left-0 top-[calc(100%+0.375rem)] z-50 w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-white/12 bg-[#0E1117] shadow-2xl">
                  <div className="sticky top-0 border-b border-white/[0.07] bg-[#0E1117] p-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                      <input
                        ref={searchRef}
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        onKeyDown={onSearchKeyDown}
                        placeholder="Search country or +code..."
                        className="h-10 w-full rounded-lg border border-white/[0.08] bg-[#090B10] pl-8 pr-2.5 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500/40 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="max-h-60 overflow-y-auto overflow-x-hidden" role="listbox">
                    {filtered.length === 0 ? (
                      <p className="px-3 py-6 text-center text-[11px] text-slate-500">No country matches that search.</p>
                    ) : (
                      filtered.map((item, index) => (
                        <button
                          key={`${item.iso}-${item.dial}`}
                          type="button"
                          role="option"
                          aria-selected={item.iso === country.iso}
                          onMouseEnter={() => setActiveIndex(index)}
                          onClick={() => choose(item)}
                          className={`flex min-h-[40px] w-full items-center justify-between gap-2 px-3 text-left text-xs transition ${
                            index === activeIndex
                              ? 'bg-emerald-500/10 text-white'
                              : item.iso === country.iso
                                ? 'text-emerald-300'
                                : 'text-slate-300 hover:bg-white/[0.04]'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span aria-hidden="true">{flagEmoji(item.iso)}</span>
                            <span className="truncate">{item.name}</span>
                          </span>
                          <span className="num shrink-0 tabular-nums text-slate-400">+{item.dial}</span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <input
              id="phone-number"
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              value={local}
              onChange={(event) => setLocal(event.target.value.replace(/[^\d\s-]/g, '').slice(0, 20))}
              placeholder="Type your number only"
              aria-label="Mobile number"
              className="h-11 min-w-0 flex-1 rounded-xl border border-white/10 bg-[#090B10] px-3.5 text-sm tabular-nums text-white placeholder:text-slate-500 focus:border-emerald-500/50 focus:outline-none"
            />

            <button
              type="button"
              onClick={() => void sendCode(false)}
              disabled={busy !== null || cooldown > 0}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 px-5 text-xs font-extrabold text-[#04130D] transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 disabled:opacity-50 sm:text-sm"
            >
              {busy === 'send' ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageSquare className="h-4 w-4" />}
              Send code
            </button>
          </div>

          <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
            {flagEmoji(country.iso)} {country.name} (+{country.dial}) is filled from your sign-up country. Type your
            number only.
          </p>

          {sentPhone && (
            <div className="mt-4 space-y-3 rounded-xl border border-emerald-500/25 bg-[#090B10] p-3.5">
              <p className="text-[11px] text-slate-400">
                6-digit code sent via SMS to <span className="num font-semibold text-emerald-300">{formatPhoneDisplay(sentPhone)}</span>
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={otp}
                  onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  aria-label="6-digit SMS code"
                  className="h-11 min-w-0 flex-1 rounded-xl border border-white/10 bg-[#0E1117] px-3.5 text-center font-mono text-lg tabular-nums tracking-[0.35em] text-white focus:border-emerald-500/50 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void verifyCode()}
                  disabled={busy !== null || otp.length !== 6}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 px-4 text-xs font-extrabold text-[#04130D] transition hover:brightness-110 disabled:opacity-50"
                >
                  {busy === 'verify' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-4 w-4" />}
                  Verify Phone
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void sendCode(true)}
                  disabled={busy !== null || cooldown > 0}
                  className="inline-flex min-h-[36px] items-center gap-1.5 text-[11px] font-semibold text-emerald-300 transition hover:text-emerald-200 disabled:cursor-default disabled:text-slate-500"
                >
                  <RefreshCw className={`h-3 w-3 ${busy === 'send' ? 'animate-spin' : ''}`} />
                  {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    confirmationRef.current = null;
                    clearVerifier();
                    setSentPhone(null);
                    setOtp('');
                    setCooldown(0);
                  }}
                  className="text-[11px] font-medium text-slate-400 transition hover:text-white"
                >
                  Use a different number
                </button>
              </div>
            </div>
          )}
        </>
      )}
      <div id="firebase-recaptcha-container" ref={recaptchaRef} aria-hidden="true" />
    </div>
  );
}
