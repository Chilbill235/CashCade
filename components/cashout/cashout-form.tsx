'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Check,
  CheckCircle2,
  ChevronLeft,
  Coins,
  Crown,
  ExternalLink,
  Loader2,
  Lock,
  Radio,
  ShieldCheck,
  Sparkles,
  Wallet,
  Zap,
} from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { CryptoIcon } from '@/components/crypto-icon';
import { Badge, CopyField, Progress, StatusPill } from '@/components/ui';
import { currencyIconPath } from '@/lib/currencies';
import { centsToUsdString, formatCents } from '@/lib/format';
import type { WithdrawalView } from '@/lib/view-types';

type Currency = {
  code: string;
  ticker: string;
  name: string;
  network: string;
  icon: string;
  iconPath: string;
  brand: string;
  addressHint: string;
  minCents: number;
  feeCents: number;
  arrivalMinutes: number;
};

type Meta = {
  rule: {
    minCents: number;
    firstCashout: boolean;
    ownerBypass: boolean;
    percent: number;
    percentMinCents: number;
    label: string;
    detail: string;
  };
  balanceCents: number;
  cashoutCount: number;
  lifetimeEarnedCents: number;
  providers: {
    nowpayments: boolean;
    demoPayouts: boolean;
    push: boolean;
    database: boolean;
    payoutAuth?: boolean;
    payoutAuthError?: string | null;
    payoutAuthCode?: string | null;
  };
  currencies: Currency[];
};

/** Keep one decimal point and at most two decimal places while typing. */
function sanitizeAmount(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  const [whole, ...rest] = cleaned.split('.');
  if (!rest.length) return whole;
  return `${whole}.${rest.join('').slice(0, 2)}`;
}

/** A light format check. It warns, but never blocks a valid address. */
function addressFormatWarning(currency: Currency | undefined, value: string): string | null {
  if (!currency || !value) return null;
  const code = currency.code.toLowerCase();
  if ((code.includes('trc20') || code === 'trx') && !/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(value)) {
    return 'TRON addresses usually start with T and have 34 characters.';
  }
  if ((code.includes('erc20') || code === 'eth' || code.includes('bsc') || code === 'bnb') && !/^0x[a-fA-F0-9]{40}$/.test(value)) {
    return 'Ethereum-style addresses start with 0x and have 42 characters.';
  }
  if (code === 'btc' && !/^(bc1[a-z0-9]{25,62}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/.test(value)) {
    return 'Bitcoin addresses start with bc1, 1 or 3.';
  }
  if (code === 'ltc' && !/^(ltc1[a-z0-9]{25,62}|[LM3][a-km-zA-HJ-NP-Z1-9]{26,33})$/.test(value)) {
    return 'Litecoin addresses start with ltc1, L, M or 3.';
  }
  if (code === 'sol' && !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value)) {
    return 'Solana addresses use 32 to 44 base58 characters.';
  }
  if (code === 'doge' && !/^D[5-9A-HJ-NP-U][1-9A-HJ-NP-Za-km-z]{32}$/.test(value)) {
    return 'Dogecoin addresses start with D and have 34 characters.';
  }
  return null;
}

/**
 * The destination is the one field a user must re-check before sending money.
 * It stays visible in the form, in the desktop summary and in the mobile action
 * bar, so it is never hidden below the fold or behind the review step.
 */
function DestinationPreview({
  currency,
  address,
  compact = false,
}: {
  currency?: Currency;
  address: string;
  compact?: boolean;
}) {
  const value = address.trim();
  const ready = value.length >= 20;
  const warning = ready ? addressFormatWarning(currency, value) : null;
  return (
    <div
      className={`rounded-2xl border ${
        ready ? 'border-mint-400/25 bg-mint-400/[0.055]' : 'border-white/[0.08] bg-white/[0.02]'
      } ${compact ? 'p-3' : 'p-3.5'}`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="label">Destination preview</p>
        <span
          className={`pill ${
            ready
              ? 'border-mint-400/30 bg-mint-400/10 text-mint-300'
              : 'border-white/10 bg-white/[0.04] text-slate-500'
          }`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${ready ? 'bg-mint-400' : 'bg-slate-600'}`} />
          {ready ? 'ready' : 'waiting'}
        </span>
      </div>
      <div className="mt-2 flex items-center gap-2">
        {currency ? (
          <span
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full"
            style={{ background: `${currency.brand}1f` }}
          >
            <CryptoIcon src={currency.iconPath} alt={`${currency.name} logo`} size={24} />
          </span>
        ) : (
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/[0.05] text-slate-500">
            <Wallet className="h-4 w-4" />
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-white">
            {currency ? `${currency.ticker} · ${currency.network}` : 'Choose a network'}
          </p>
          <p className="truncate text-[11px] text-slate-500">
            {currency ? `${currency.name} · ~${currency.arrivalMinutes} min` : 'Your payout destination appears here'}
          </p>
        </div>
      </div>
      <div className="mt-2">
        {value ? (
          <CopyField value={value} wrap />
        ) : (
          <p className="rounded-xl border border-dashed border-white/10 bg-ink-950/30 px-3 py-2.5 text-[11.5px] leading-relaxed text-slate-500">
            Paste your wallet address above. The full address stays visible here while you withdraw.
          </p>
        )}
      </div>
      {warning && (
        <p className="mt-2 flex items-start gap-1.5 rounded-lg border border-gold/25 bg-gold/[0.07] px-2 py-1.5 text-[11px] leading-relaxed text-gold">
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
          {warning}
        </p>
      )}
      <p className={`mt-2 text-[11px] leading-relaxed ${ready ? 'text-mint-300/70' : 'text-slate-500'}`}>
        {ready
          ? 'This exact address receives the payout. Check the network before you confirm.'
          : 'The preview updates as you type or pick a saved address.'}
      </p>
    </div>
  );
}

export function CashoutForm() {
  const router = useRouter();
  const { snapshot, refresh, toast } = useLive();
  // Freezes arrive live, so the form disables itself in place instead of
  // letting a frozen account fill in a withdrawal the server will reject.
  const accountFrozen = snapshot.account.status === 'frozen';
  const [meta, setMeta] = useState<Meta | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [currencyCode, setCurrencyCode] = useState('usdttrc20');
  const [amount, setAmount] = useState('');
  const [address, setAddress] = useState('');
  const [step, setStep] = useState<'form' | 'review' | 'sending' | 'done'>('form');
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [recent, setRecent] = useState<WithdrawalView[]>([]);
  const [destinationOpen, setDestinationOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [savedAddresses, setSavedAddresses] = useState<
    Array<{ id: string; currency: string; address: string; label: string | null; isDefault: boolean }>
  >([]);
  const [saveAddress, setSaveAddress] = useState(true);
  const [addressLabel, setAddressLabel] = useState('');
  const formStepRef = useRef<HTMLDivElement | null>(null);
  const confirmRef = useRef<HTMLButtonElement | null>(null);
  const formCtaRef = useRef<HTMLButtonElement | null>(null);
  // The mobile sticky bar is a shortcut only. It hides while the real button
  // is on screen and stays hidden once the user scrolls past it, so it never
  // floats over the bottom cards or repeats the amount card.
  const [showMobileBar, setShowMobileBar] = useState(false);
  // One draft address per network, so switching back and forth never leaks the
  // previous network's address into the input.
  const addressDrafts = useRef<Record<string, string>>({});

  // Keep the primary action in view when entering review. Submitting no longer
  // swaps the whole panel, so the page cannot jump to the bottom.
  useEffect(() => {
    if (step !== 'review') return;
    const frame = requestAnimationFrame(() =>
      confirmRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
    );
    return () => cancelAnimationFrame(frame);
  }, [step]);

  useEffect(() => {
    if (step !== 'form' && step !== 'review') {
      setShowMobileBar(false);
      return;
    }
    const target = step === 'form' ? formCtaRef.current : confirmRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setShowMobileBar(!entry.isIntersecting && entry.boundingClientRect.top > 0);
      },
      { rootMargin: '0px 0px -88px 0px', threshold: 0 },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [step, meta]);

  const loadMeta = useCallback(async () => {
    setLoadError(false);
    try {
      const response = await fetch('/api/cashout', { cache: 'no-store' });
      if (!response.ok) throw new Error(`cashout meta ${response.status}`);
      const data = (await response.json()) as Meta;
      setMeta(data);
      if (data?.providers && data.providers.payoutAuth === false) {
        // Surface the server's provider verdict in the browser console too, so
        // a paused cashout page states the real HTTP answer and code.
        console.warn(
          `[cashout] payout auth unavailable (${data.providers.payoutAuthCode ?? 'unknown'}): ${data.providers.payoutAuthError ?? 'no detail'}`,
        );
      }
      if (data?.rule) {
        if (data.rule.ownerBypass) {
          setAmount(data.balanceCents > 0 ? centsToUsdString(data.balanceCents) : '');
        } else if (data.balanceCents >= data.rule.minCents) {
          setAmount(centsToUsdString(data.rule.minCents));
        } else {
          setAmount('');
        }
      }
    } catch {
      setLoadError(true);
    }
  }, []);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  const currency = useMemo(
    () => meta?.currencies.find((item) => item.code === currencyCode),
    [meta, currencyCode],
  );
  const cheapestCode = useMemo(() => {
    const list = meta?.currencies ?? [];
    return list.length ? list.reduce((best, item) => (item.feeCents < best.feeCents ? item : best)).code : null;
  }, [meta]);
  const fastestCode = useMemo(() => {
    const list = meta?.currencies ?? [];
    return list.length
      ? list.reduce((best, item) => (item.arrivalMinutes < best.arrivalMinutes ? item : best)).code
      : null;
  }, [meta]);

  useEffect(() => {
    let active = true;
    fetch('/api/address-book', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : { addresses: [] }))
      .then((data) => {
        if (active) setSavedAddresses(data.addresses ?? []);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  // Latest payouts with their explorer links, so the page can show recent
  // on-chain transactions without a second trip to the history page.
  useEffect(() => {
    let active = true;
    fetch('/api/withdrawals', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : { withdrawals: [] }))
      .then((data) => {
        if (active) setRecent(((data.withdrawals ?? []) as WithdrawalView[]).slice(0, 4));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  // A saved default for the selected network should be ready to use without an
  // extra tap — but it must never overwrite text the user already typed.
  useEffect(() => {
    if (!savedAddresses.length) return;
    setAddress((current) => {
      if (current.trim()) return current;
      const preferred =
        savedAddresses.find((item) => item.currency === currencyCode && item.isDefault) ??
        savedAddresses.find((item) => item.currency === currencyCode);
      return preferred ? preferred.address : current;
    });
  }, [savedAddresses, currencyCode]);

  const balance = snapshot.balanceCents;
  const amountCents = Math.round((Number.parseFloat(amount) || 0) * 100);
  const effectiveMin = Math.max(1, meta?.rule.minCents ?? 1_000);
  const ownerBypass = Boolean(meta?.rule.ownerBypass);
  const belowMin = amountCents > 0 && amountCents < effectiveMin;
  const overBalance = amountCents > balance;
  const addressLooksShort = address.trim().length < 20;
  const destinationReady = !addressLooksShort;
  const feeCents = currency?.feeCents ?? 0;
  const receiveCents = Math.max(0, amountCents - feeCents);
  const amountBelowFee = amountCents > 0 && feeCents > 0 && amountCents <= feeCents;
  const currencyAddresses = savedAddresses.filter((item) => item.currency === currencyCode);
  const payoutAuthOk = meta ? meta.providers.demoPayouts || meta.providers.payoutAuth !== false : true;
  const payoutAuthError = meta?.providers.payoutAuthError ?? null;
  const payoutRateLimited = meta?.providers.payoutAuthCode === 'payout_auth_rate_limited';

  // A throttle is a timer, not a permanent state: re-read the provider verdict
  // when the window expires instead of leaving a stale "paused" banner until
  // the next manual reload.
  useEffect(() => {
    if (!payoutRateLimited) return;
    const timer = setTimeout(() => void loadMeta(), 65_000);
    return () => clearTimeout(timer);
  }, [payoutRateLimited, loadMeta]);
  const providerReady = Boolean(
    meta && (meta.providers.demoPayouts || (meta.providers.nowpayments && payoutAuthOk)),
  );
  const canReview =
    !accountFrozen &&
    providerReady &&
    Boolean(currency) &&
    amountCents >= effectiveMin &&
    !overBalance &&
    !amountBelowFee &&
    !addressLooksShort;
  const progress = ownerBypass
    ? balance > 0
      ? 100
      : 0
    : Math.min(100, Math.round((balance / Math.max(1, effectiveMin)) * 100));

  const presets = useMemo(() => {
    const raw = ownerBypass
      ? [
          { label: '25%', value: Math.floor(balance / 4) },
          { label: '50%', value: Math.floor(balance / 2) },
          { label: 'Full balance', value: balance },
        ]
      : [
          { label: formatCents(effectiveMin), value: effectiveMin },
          { label: formatCents(effectiveMin * 2), value: effectiveMin * 2 },
          { label: 'Full balance', value: balance },
        ];
    const seen = new Set<number>();
    return raw.filter((preset) => {
      if (preset.value <= 0 || preset.value > balance || seen.has(preset.value)) return false;
      seen.add(preset.value);
      return true;
    });
  }, [balance, effectiveMin, ownerBypass]);

  /**
   * An address is chain-specific, so a currency switch must clear the field
   * unless this exact network has its own saved address or an earlier draft.
   * Carrying the old text over silently offered to send BTC to a TRON address.
   */
  function selectCurrency(nextCode: string) {
    if (nextCode === currencyCode) return;
    addressDrafts.current[currencyCode] = address;
    setCurrencyCode(nextCode);
    const saved =
      savedAddresses.find((item) => item.currency === nextCode && item.isDefault) ??
      savedAddresses.find((item) => item.currency === nextCode);
    setAddress(addressDrafts.current[nextCode] ?? saved?.address ?? '');
    setAddressLabel('');
  }

  function updateAddress(value: string) {
    setAddress(value);
    addressDrafts.current[currencyCode] = value;
  }

  /** One tap pastes a wallet address on mobile, where retyping is brutal. */
  async function pasteAddress() {
    try {
      const text = await navigator.clipboard.readText();
      if (text?.trim()) updateAddress(text.trim());
    } catch {
      /* clipboard blocked — the field stays editable */
    }
  }

  function beginReview() {
    if (!canReview || step === 'sending' || step === 'done') return;
    setError(null);
    setDestinationOpen(false);
    setIdempotencyKey(crypto.randomUUID());
    setStep('review');
  }

  function backToForm() {
    if (step === 'sending' || step === 'done') return;
    setDestinationOpen(false);
    setStep('form');
    requestAnimationFrame(() =>
      formStepRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    );
  }

  async function confirm() {
    if (!currency || !providerReady || accountFrozen || step === 'sending' || step === 'done') return;
    setStep('sending');
    setError(null);
    try {
      const response = await fetch('/api/cashout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          amountCents,
          currency: currency.code,
          address: address.trim(),
          idempotencyKey: idempotencyKey || crypto.randomUUID(),
          saveAddress,
          addressLabel: addressLabel.trim() || undefined,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.error ?? 'Cashout failed. Please try again.');
        backToForm();
        return;
      }
      await refresh();
      if (data.warning) {
        toast(data.warning, 'error', 'Payout refunded', undefined, data.withdrawal?.id ? `withdrawal-refunded:${data.withdrawal.id}` : undefined);
        setError(data.warning);
        backToForm();
        return;
      }
      if (data.pendingVerification) {
        toast(
          `${formatCents(amountCents)} is queued while the provider verifies the batch. Your balance is not refunded.`,
          'info',
          'Withdrawal created · verification pending',
          undefined,
          `withdrawal-submitted:${data.withdrawal.id}`,
        );
      } else {
        toast(
          `${formatCents(amountCents)} is on the way`,
          'success',
          'Withdrawal created',
          undefined,
          `withdrawal-submitted:${data.withdrawal.id}`,
        );
      }
      // Show a short success state, then open the payout tracker. The tracker
      // route is prefetched so the redirect feels instant on a phone.
      const withdrawalId = data.withdrawal?.id as string | undefined;
      if (withdrawalId) {
        setCreatedId(withdrawalId);
        setStep('done');
        router.prefetch(`/dashboard/withdrawals/${withdrawalId}`);
        window.setTimeout(() => {
          router.push(`/dashboard/withdrawals/${withdrawalId}`);
        }, 750);
        return;
      }
      router.push('/dashboard/withdrawals');
    } catch {
      setStep('review');
      setError('Network error while requesting the payout.');
    }
  }

  if (!meta) {
    if (loadError) {
      return (
        <div className="card flex flex-col items-start gap-3 p-5 sm:p-6">
          <span className="grid h-10 w-10 place-items-center rounded-2xl border border-coral/25 bg-coral/[0.08] text-coral">
            <AlertTriangle className="h-5 w-5" />
          </span>
          <p className="text-sm font-semibold text-white">Could not load payout rails</p>
          <p className="text-xs leading-relaxed text-slate-500">
            The cashout rules did not arrive. Check your connection and try again — no funds have moved.
          </p>
          <button type="button" onClick={() => void loadMeta()} className="btn-primary btn-sm">
            Retry
          </button>
        </div>
      );
    }
    return (
      <div
        role="status"
        aria-live="polite"
        className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]"
      >
        <div className="card min-w-0 overflow-hidden">
          <div className="flex items-center gap-3 border-b border-white/[0.06] px-4 py-3.5 sm:px-5 sm:py-4">
            <div className="h-9 w-9 animate-pulse rounded-xl bg-white/[0.06]" />
            <div className="flex-1 space-y-1.5">
              <div className="h-3.5 w-28 animate-pulse rounded bg-white/[0.06]" />
              <div className="h-2.5 w-40 max-w-full animate-pulse rounded bg-white/[0.04]" />
            </div>
          </div>
          <div className="space-y-4 p-4 sm:space-y-5 sm:p-5">
            <div className="h-24 animate-pulse rounded-2xl bg-white/[0.03]" />
            <div className="h-32 animate-pulse rounded-2xl bg-white/[0.03]" />
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {[0, 1, 2, 3, 4, 5].map((key) => (
                <div key={key} className="h-[4.5rem] animate-pulse rounded-2xl bg-white/[0.03]" />
              ))}
            </div>
            <div className="h-12 animate-pulse rounded-xl bg-white/[0.03]" />
            <div className="h-28 animate-pulse rounded-2xl bg-white/[0.03]" />
          </div>
        </div>
        <div className="space-y-4">
          <div className="hidden h-56 animate-pulse rounded-[20px] border border-white/[0.06] bg-white/[0.03] lg:block" />
          <div className="h-40 animate-pulse rounded-[20px] border border-white/[0.06] bg-white/[0.03]" />
          <div className="h-36 animate-pulse rounded-[20px] border border-white/[0.06] bg-white/[0.03]" />
        </div>
        <span className="sr-only">Loading payout rails…</span>
      </div>
    );
  }

  return (
    <div className="grid gap-5 grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <div data-tour="cashout-form" className="card min-w-0 animate-fade-up overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-mint-400/10 text-mint-300">
              <Banknote className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">
                {step === 'done'
                  ? 'Payout created'
                  : step === 'review' || step === 'sending'
                    ? 'Review & send'
                    : 'Send crypto'}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {meta.providers.demoPayouts
                  ? 'Demo payout engine · full lifecycle simulated'
                  : meta.providers.nowpayments && payoutAuthOk
                    ? 'Live NOWPayments payout batch'
                    : meta.providers.nowpayments
                      ? 'Payout authentication failed · nothing can be sent'
                      : 'Payout provider auth is not configured'}
              </p>
            </div>
          </div>
          <Badge
            tone={
              meta.providers.demoPayouts ? 'gold' : meta.providers.nowpayments && payoutAuthOk ? 'mint' : 'coral'
            }
          >
            <Radio className="h-3 w-3" />
            {meta.providers.demoPayouts ? 'demo' : meta.providers.nowpayments && payoutAuthOk ? 'live' : 'paused'}
          </Badge>
        </div>

        {accountFrozen && (
          <div
            role="status"
            className="space-y-1 border-b border-sky-400/20 bg-sky-400/[0.07] px-5 py-3 text-[11px] leading-relaxed text-sky-200"
          >
            <p className="font-semibold">Withdrawals paused — account frozen</p>
            <p className="text-sky-200/80">
              {snapshot.account.statusReason ||
                'Cashouts are paused while we review your account. The banner clears automatically when the freeze lifts.'}
            </p>
            <Link
              href="/suspended?state=frozen"
              className="inline-flex items-center gap-1 font-semibold text-mint-300 underline-offset-2 hover:underline"
            >
              View status and appeal
            </Link>
          </div>
        )}

        {step === 'done' ? (
          <div className="animate-fade-up p-6 text-center sm:p-10" aria-live="polite">
            <span className="mx-auto grid h-16 w-16 animate-pop-in place-items-center rounded-full border border-mint-400/40 bg-mint-400/15 text-mint-300 shadow-[0_0_44px_-10px_rgba(78,242,192,0.7)]">
              <CheckCircle2 className="h-8 w-8" />
            </span>
            <h3 className="h-display mt-4 text-xl font-semibold text-white">Payout created</h3>
            <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-slate-400">
              {formatCents(receiveCents)} in {currency?.ticker} on {currency?.network} is queued. Your tracker shows the
              status, tx hash and explorer link.
            </p>
            <div className="mx-auto mt-5 flex w-full max-w-xs items-center justify-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2.5 text-xs text-slate-300">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-mint-300" />
              Opening your payout tracker…
            </div>
            {createdId && (
              <Link href={`/dashboard/withdrawals/${createdId}`} className="btn-ghost btn-sm mx-auto mt-3 flex w-fit">
                Open tracker now <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        ) : step === 'review' || step === 'sending' ? (
          <div className="animate-fade-up p-4 sm:p-5" aria-busy={step === 'sending'}>
            <button
              type="button"
              onClick={backToForm}
              disabled={step === 'sending'}
              className="press inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs text-slate-400 transition hover:text-white disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Edit details
            </button>

            <h3 className="h-display mt-3 text-lg font-semibold">Confirm withdrawal</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Crypto withdrawals are final. Double-check the network and address — sending to the wrong chain cannot
              be reversed.
            </p>

            <div className="mt-4 overflow-hidden rounded-2xl border border-mint-400/20 bg-ink-950/40">
              <div className="flex items-start justify-between gap-3 border-b border-white/[0.06] bg-mint-400/[0.05] px-4 py-4">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-mint-300/80">You receive</p>
                  <p className="num mt-0.5 text-2xl font-semibold leading-tight text-mint-300">{formatCents(receiveCents)}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-400">
                    {currency && <CryptoIcon src={currency.iconPath} alt={`${currency.name} logo`} size={16} />}
                    {currency?.ticker} on {currency?.network}
                  </p>
                </div>
                <div className="shrink-0 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-right">
                  <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-slate-500">You send</p>
                  <p className="num mt-0.5 text-base font-semibold leading-none text-white">{formatCents(amountCents)}</p>
                </div>
              </div>

              <div className="space-y-2.5 px-4 py-3.5 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">Network fee</span>
                  <span className="font-medium text-slate-300">{formatCents(feeCents)}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">Arrival</span>
                  <span className="font-medium text-slate-300">~{currency?.arrivalMinutes ?? 5} min</span>
                </div>
                <div className="pt-1">
                  <span className="text-slate-500">Destination</span>
                  <div className="mt-1.5">
                    <CopyField value={address.trim()} wrap />
                  </div>
                  {addressFormatWarning(currency, address.trim()) && (
                    <p className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-gold">
                      <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                      {addressFormatWarning(currency, address.trim())}
                    </p>
                  )}
                </div>
                {ownerBypass && (
                  <div className="flex items-center gap-1.5 pt-1 text-gold">
                    <Crown className="h-3 w-3" /> Owner account · minimum waived
                  </div>
                )}
              </div>
            </div>

            {error && (
              <p className="mt-3 rounded-xl border border-coral/30 bg-coral/10 px-3 py-2 text-[11px] text-coral">
                {error}
              </p>
            )}

            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              <button
                ref={confirmRef}
                type="button"
                onClick={confirm}
                disabled={!providerReady || accountFrozen || step === 'sending'}
                className="btn-primary flex-1 py-3 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {step === 'sending' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                {step === 'sending'
                  ? 'Submitting safely…'
                  : accountFrozen
                    ? 'Account frozen'
                    : providerReady
                      ? `Confirm & send ${formatCents(amountCents)}`
                      : 'Payouts paused'}
              </button>
              <button
                type="button"
                onClick={backToForm}
                disabled={step === 'sending'}
                className="btn-ghost justify-center sm:w-auto"
              >
                Cancel
              </button>
            </div>
            <p className="mt-3 text-center text-[11px] text-slate-500">
              Idempotency key attached — refreshing will never double-send this payout.
            </p>
          </div>
        ) : (
          <div ref={formStepRef} className="scroll-mt-24 space-y-4 p-4 sm:space-y-5 sm:p-5">
            {/* Mobile summary: keeps balance, minimum and progress visible at
                the top of the form instead of below the fold in the sidebar. */}
            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-3.5 lg:hidden">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-slate-500">Available</p>
                  <p className="num mt-1 text-2xl font-semibold leading-none text-white">{formatCents(balance)}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-slate-500">
                    {ownerBypass ? 'Minimum' : meta.rule.firstCashout ? 'First payout' : '5% minimum'}
                  </p>
                  <p className={`num mt-1 text-sm font-semibold ${ownerBypass ? 'text-gold' : 'text-slate-300'}`}>
                    {ownerBypass ? 'none' : formatCents(effectiveMin)}
                  </p>
                </div>
              </div>
              <Progress value={progress} className="mt-3" />
              <p
                className={`mt-2.5 flex items-start gap-1.5 text-[11px] leading-relaxed ${
                  ownerBypass ? 'text-gold/90' : 'text-slate-500'
                }`}
              >
                {ownerBypass && <Crown className="mt-0.5 h-3 w-3 shrink-0" />}
                {ownerBypass
                  ? 'Owner account · withdraw any amount, any time.'
                  : balance >= effectiveMin
                    ? 'You are over the minimum — the full balance is withdrawable.'
                    : `${formatCents(Math.max(0, effectiveMin - balance))} more to unlock this payout.`}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="grid h-6 w-6 place-items-center rounded-lg border border-mint-400/25 bg-mint-400/10 text-[11px] font-bold text-mint-300">
                1
              </span>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-300">Amount</p>
              <span className="ml-auto text-[11px] text-slate-500">
                {ownerBypass ? 'any amount' : `min ${formatCents(effectiveMin)}`}
              </span>
            </div>

            <div className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-br from-white/[0.055] to-white/[0.01] p-4 transition focus-within:border-mint-400/35">
              <div className="pointer-events-none absolute -right-10 -top-14 h-40 w-40 rounded-full bg-mint-400/[0.08] blur-3xl" />
              <div className="relative">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                  <label className="label" htmlFor="amount">
                    Amount (USD)
                  </label>
                  <span className="text-[11px] text-slate-500">
                    available <span className="num text-slate-300">{formatCents(balance)}</span>
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <span className="num text-2xl font-medium text-slate-500">$</span>
                  <input
                    id="amount"
                    inputMode="decimal"
                    autoComplete="off"
                    enterKeyHint="done"
                    value={amount}
                    onChange={(event) => setAmount(sanitizeAmount(event.target.value))}
                    className="num w-full min-w-0 bg-transparent py-1 text-4xl font-semibold text-white outline-none placeholder:text-slate-700 sm:text-5xl"
                    placeholder="0.00"
                    aria-describedby="amount-hint"
                  />
                  <button
                    type="button"
                    onClick={() => setAmount(balance > 0 ? centsToUsdString(balance) : '')}
                    className="press min-h-10 shrink-0 rounded-xl border border-mint-400/25 bg-mint-400/10 px-3 text-[11px] font-bold uppercase tracking-wide text-mint-300 transition hover:bg-mint-400/20"
                  >
                    Max
                  </button>
                </div>

                <div className="mt-2 flex flex-wrap gap-2">
                  {presets.map((preset) => (
                    <button
                      key={`${preset.label}-${preset.value}`}
                      type="button"
                      onClick={() => setAmount(centsToUsdString(preset.value))}
                      className="press min-h-10 flex-1 basis-20 rounded-xl border border-white/10 bg-white/[0.025] px-3 text-xs font-medium text-slate-300 transition hover:border-mint-400/40 hover:text-mint-300 sm:flex-none sm:basis-auto"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px]">
                  <span id="amount-hint" className="text-slate-500">
                    {ownerBypass ? 'min $0.01' : `min ${formatCents(effectiveMin)}`}
                  </span>
                  {belowMin && (
                    <span className="text-gold">
                      {ownerBypass
                        ? 'Smallest withdrawal is $0.01.'
                        : `Minimum is ${formatCents(effectiveMin)}.`}
                    </span>
                  )}
                  {overBalance && <span className="text-coral">More than your available balance.</span>}
                  {amountBelowFee && (
                    <span className="text-coral">
                      Must be more than the {formatCents(feeCents)} network fee.
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span className="grid h-6 w-6 place-items-center rounded-lg border border-mint-400/25 bg-mint-400/10 text-[11px] font-bold text-mint-300">
                    2
                  </span>
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-300">Network</p>
                </span>
                <span className="text-[11px] text-slate-500">{meta.currencies.length} networks</span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {meta.currencies.map((item) => {
                  const active = item.code === currencyCode;
                  const cheapest = item.code === cheapestCode;
                  const fastest = item.code === fastestCode;
                  return (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => selectCurrency(item.code)}
                      style={
                        active
                          ? { borderColor: `${item.brand}66`, backgroundColor: `${item.brand}12` }
                          : undefined
                      }
                      className={`press relative flex w-full flex-col gap-2 rounded-2xl border p-2.5 text-left transition sm:p-3 ${
                        active
                          ? 'shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]'
                          : 'border-white/[0.08] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.035]'
                      }`}
                      aria-pressed={active}
                      aria-label={`${item.name} on ${item.network}, fee ${formatCents(item.feeCents)}, about ${item.arrivalMinutes} minutes`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="grid h-8 w-8 shrink-0 place-items-center rounded-full sm:h-9 sm:w-9"
                          style={{ background: `${item.brand}1f` }}
                        >
                          <CryptoIcon src={item.iconPath} alt={`${item.name} logo`} size={24} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1">
                            <span className="text-[13px] font-semibold text-white">{item.ticker}</span>
                            {active && <Check className="h-3.5 w-3.5 shrink-0 text-mint-300" />}
                          </span>
                          <span className="block truncate text-[11px] text-slate-500">{item.name}</span>
                        </span>
                      </span>
                      <span className="flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1">
                        <span className="inline-flex items-center gap-1">
                          <span
                            className="rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide"
                            style={{ background: `${item.brand}1f`, color: item.brand }}
                          >
                            {item.network}
                          </span>
                          {cheapest && (
                            <span className="rounded-md bg-mint-400/10 px-1.5 py-0.5 text-[10px] font-semibold text-mint-300">
                              low fee
                            </span>
                          )}
                          {fastest && !cheapest && (
                            <span className="rounded-md bg-sky-400/10 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                              fast
                            </span>
                          )}
                        </span>
                        <span
                          className={`shrink-0 text-[10.5px] tabular-nums ${
                            cheapest ? 'text-mint-300/90' : 'text-slate-500'
                          }`}
                        >
                          ~{formatCents(item.feeCents)} · {item.arrivalMinutes}m
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-300"
                  htmlFor="address"
                >
                  <span className="grid h-6 w-6 place-items-center rounded-lg border border-mint-400/25 bg-mint-400/10 text-[11px] font-bold text-mint-300">
                    3
                  </span>
                  {currency?.ticker} address
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void pasteAddress()}
                    className="press min-h-9 rounded-lg border border-mint-400/25 bg-mint-400/[0.08] px-3 text-[11px] font-semibold text-mint-300 transition hover:bg-mint-400/15"
                  >
                    Paste
                  </button>
                  {address.trim() && (
                    <button
                      type="button"
                      onClick={() => updateAddress('')}
                      className="press min-h-9 rounded-lg border border-white/10 px-3 text-[11px] font-semibold text-slate-400 transition hover:border-coral/40 hover:text-coral"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
              <div className="mt-2 flex items-center gap-2 rounded-xl border border-white/[0.09] bg-ink-950/50 px-3 py-0.5 transition focus-within:border-mint-400/50 focus-within:ring-2 focus-within:ring-mint-400/10">
                {currency && <CryptoIcon src={currency.iconPath} alt="" size={20} />}
                <input
                  id="address"
                  value={address}
                  onChange={(event) => updateAddress(event.target.value.trim())}
                  placeholder={
                    currencyAddresses.length ? `Your ${currency?.network} wallet address` : `Add a ${currency?.network} address`
                  }
                  className="w-full min-w-0 bg-transparent py-2.5 font-mono text-base text-white outline-none placeholder:text-slate-600 sm:text-[13px]"
                  spellCheck={false}
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  enterKeyHint="done"
                  aria-describedby="address-hint"
                />
              </div>
              <p id="address-hint" className="mt-1.5 text-[11px] leading-relaxed text-slate-500">{currency?.addressHint}</p>

              {currencyAddresses.length > 0 && (
                <div className="mt-2.5 space-y-1.5">
                  <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-slate-500">
                    Saved {currency?.ticker} addresses
                  </p>
                  {currencyAddresses.slice(0, 3).map((saved) => {
                    const selected = address.trim() === saved.address;
                    return (
                      <button
                        key={saved.id}
                        type="button"
                        onClick={() => updateAddress(saved.address)}
                        aria-pressed={selected}
                        className={`press flex min-h-[3rem] w-full items-center gap-2 rounded-xl border px-3 py-2 text-left transition ${
                          selected
                            ? 'border-mint-400/40 bg-mint-400/[0.08]'
                            : 'border-white/[0.08] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.035]'
                        }`}
                      >
                        <span
                          className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${
                            selected ? 'bg-mint-400/20 text-mint-300' : 'bg-white/[0.06] text-slate-400'
                          }`}
                        >
                          {selected ? <Check className="h-3 w-3" /> : <Wallet className="h-3 w-3" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-medium text-slate-200">
                              {saved.label ?? 'Saved address'}
                            </span>
                            {saved.isDefault && (
                              <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-gold">
                                default
                              </span>
                            )}
                          </span>
                          <span className="block truncate font-mono text-[11px] text-slate-500">
                            {saved.address.slice(0, 10)}…{saved.address.slice(-6)}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                  {!currencyAddresses.some((saved) => saved.address === address.trim()) && (
                    <p className="text-[11px] text-slate-500">
                      New address · it is only used for {currency?.ticker} on {currency?.network}.
                    </p>
                  )}
                </div>
              )}

              <label className="mt-2 flex min-h-10 cursor-pointer items-center gap-2.5 text-xs text-slate-400">
                <input
                  type="checkbox"
                  checked={saveAddress}
                  onChange={(event) => setSaveAddress(event.target.checked)}
                  className="h-4 w-4 rounded border-white/20 bg-ink-900 accent-mint-400"
                />
                Save this address for next time
              </label>
              {saveAddress && (
                <input
                  value={addressLabel}
                  onChange={(event) => setAddressLabel(event.target.value)}
                  placeholder="Label (optional, e.g. Binance)"
                  maxLength={40}
                  className="input mt-2"
                />
              )}

              <div className="mt-3 lg:hidden">
                <DestinationPreview currency={currency} address={address} />
              </div>
            </div>

            {error && (
              <p className="flex items-start gap-2 rounded-xl border border-coral/30 bg-coral/10 px-3 py-2.5 text-[11px] leading-relaxed text-coral">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {error}
              </p>
            )}

            {/* Mobile summary + CTA. On desktop the same numbers live once in the
                Payout summary card on the right, so this block is hidden there. */}
            <div className="space-y-4 lg:hidden">
            <div className="relative overflow-hidden rounded-2xl border border-mint-400/25 bg-gradient-to-br from-mint-400/[0.12] via-mint-400/[0.05] to-transparent p-4">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-mint-400/15 blur-2xl"
              />
              <div className="relative flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-mint-300/80">You receive</p>
                  <p className="num mt-1 text-[2rem] font-semibold leading-none text-mint-300">
                    {formatCents(receiveCents)}
                  </p>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                    {currency ? `${currency.ticker} on ${currency.network}` : 'Choose a network'}
                    {' · '}arrives in ~{currency?.arrivalMinutes ?? 5} min
                  </p>
                </div>
                <div className="shrink-0 rounded-xl border border-white/[0.07] bg-white/[0.035] px-3 py-2 text-right">
                  <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-slate-500">You send</p>
                  <p className="num mt-1 text-base font-semibold leading-none text-white">{formatCents(amountCents)}</p>
                </div>
              </div>
              <div className="relative mt-3.5 space-y-1.5 border-t border-white/[0.07] pt-3 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">Network</span>
                  <span className="flex items-center gap-1.5 font-medium text-slate-200">
                    {currency && <CryptoIcon src={currency.iconPath} alt="" size={14} />}
                    {currency ? `${currency.ticker} · ${currency.network}` : '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">Network fee</span>
                  <span className="font-medium text-slate-200">{formatCents(feeCents)}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">Arrival</span>
                  <span className="font-medium text-slate-200">~{currency?.arrivalMinutes ?? 5} min</span>
                </div>
              </div>
            </div>

            <button
              ref={formCtaRef}
              type="button"
              onClick={beginReview}
              disabled={!canReview}
              className="btn-primary w-full py-3 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Review withdrawal
              <ArrowRight className="h-4 w-4" />
            </button>

            <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5" />
              Crypto only · processed by {meta.providers.demoPayouts ? 'the demo engine' : 'NOWPayments'}
            </div>
            </div>
          </div>
        )}
      </div>

      <div className="min-w-0 animate-fade-up space-y-4">
        {/* Desktop summary sits in normal flow above the other cards. It used
            to be sticky and taller than the viewport, which made the next cards
            scroll underneath it and look overlapped. */}
        {step === 'form' && (
        <div className="card hidden overflow-hidden p-5 lg:block">
          <div className="flex items-center justify-between gap-2">
            <p className="label">Payout summary</p>
            <Badge tone={destinationReady ? 'mint' : 'slate'}>
              {destinationReady ? 'ready' : 'draft'}
            </Badge>
          </div>
          <div className="mt-4 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-mint-300/80">You receive</p>
              <p className="num mt-1 text-[2rem] font-semibold leading-none text-mint-300">{formatCents(receiveCents)}</p>
              <p className="mt-1.5 text-[11px] text-slate-500">
                {currency ? `${currency.ticker} on ${currency.network}` : 'Choose a network'}
              </p>
            </div>
            <div className="shrink-0 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-right">
              <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-slate-500">You send</p>
              <p className="num mt-1 text-base font-semibold leading-none text-white">{formatCents(amountCents)}</p>
            </div>
          </div>
          <div className="mt-4">
            <DestinationPreview currency={currency} address={address} compact />
          </div>
          <div className="mt-4 space-y-2 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-3 text-xs">
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500">Network fee</span>
              <span className="font-medium text-slate-200">{formatCents(feeCents)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500">Arrival</span>
              <span className="font-medium text-slate-200">~{currency?.arrivalMinutes ?? 5} min</span>
            </div>
          </div>
          <button
            type="button"
            onClick={beginReview}
            disabled={!canReview}
            className="btn-primary mt-4 w-full py-2.5 text-xs disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ArrowRight className="h-3.5 w-3.5" />
            Review withdrawal
          </button>
          <p className="mt-2.5 text-center text-[11px] text-slate-500">
            {destinationReady ? 'Address locked in the summary above.' : 'Add a destination to continue.'}
          </p>
        </div>
        )}

        <div className="card hidden p-5 lg:block">
          <div className="flex items-center justify-between">
            <p className="label">Cashout readiness</p>
            <Badge tone={ownerBypass || balance >= effectiveMin ? 'mint' : 'slate'}>
              {ownerBypass ? 'unlimited' : balance >= effectiveMin ? 'ready' : 'not yet'}
            </Badge>
          </div>
          <p className="num mt-2 text-2xl font-semibold text-white">{formatCents(balance)}</p>
          {ownerBypass ? (
            <p className="mt-1 text-[11px] text-gold">No minimum · withdraw any amount, any time</p>
          ) : (
            <p className="mt-1 text-[11px] text-slate-500">
              {meta.rule.firstCashout
                ? `First cashout unlocks at ${formatCents(meta.rule.minCents)}`
                : `Minimum ${formatCents(meta.rule.minCents)} · 5% of ${formatCents(meta.lifetimeEarnedCents)} lifetime`}
            </p>
          )}
          <Progress value={progress} className="mt-3" />
          <p className="mt-2 text-[11px] leading-relaxed text-slate-600">{meta.rule.detail}</p>
        </div>

        <div className="card p-4 sm:p-5">
          <p className="label">Payout engine</p>
          <div className="mt-3 space-y-2">
            {[
              [
                'Provider',
                meta.providers.demoPayouts
                  ? 'Demo engine'
                  : meta.providers.nowpayments
                    ? payoutAuthOk
                      ? 'NOWPayments (live)'
                      : payoutRateLimited
                        ? 'NOWPayments (rate limited)'
                        : 'NOWPayments (auth failed)'
                    : 'NOWPayments (auth missing)',
              ],
              ['Method', 'Crypto only'],
              ['Minimum', ownerBypass ? 'None (owner)' : meta.rule.firstCashout ? '$10.00 first payout' : '$5.00 / 5% rule'],
              ['Tracking', 'Tx hash + explorer'],
            ].map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-xs odd:bg-white/[0.025]">
                <span className="text-slate-500">{label}</span>
                <span className="text-right font-medium text-slate-200">{value}</span>
              </div>
            ))}
          </div>
          {meta.providers.demoPayouts && (
            <p className="mt-3 rounded-xl border border-gold/25 bg-gold/[0.07] px-3 py-2.5 text-[10px] leading-relaxed text-gold">
              Demo mode is active because NOWPayments keys are missing or CASHOUT_DEMO_MODE=true. Payouts progress
              through queued → processing → broadcast → confirmed on a timer so you can explore tracking end to end.
            </p>
          )}
          {!meta.providers.demoPayouts && !meta.providers.nowpayments && (
            <p className="mt-3 rounded-xl border border-coral/25 bg-coral/[0.07] px-3 py-2.5 text-[10px] leading-relaxed text-coral">
              Live payouts are paused because the provider credentials are incomplete. Requests are refunded safely; an
              admin needs to finish the NOWPayments JWT setup.
            </p>
          )}
          {!meta.providers.demoPayouts && meta.providers.nowpayments && !payoutAuthOk && (
            <p className="mt-3 rounded-xl border border-coral/25 bg-coral/[0.07] px-3 py-2.5 text-[10px] leading-relaxed text-coral">
              {payoutRateLimited
                ? 'Live payouts are paused while NOWPayments rate-limits the payout auth check (five failed logins per minute). The credentials were not rejected — wait a minute, then retry the auth check in the owner console.'
                : 'Live payouts are paused: NOWPayments rejected the payout credentials, so no withdrawal can be created. Use the dashboard login email + password for NOWPAYMENTS_EMAIL / NOWPAYMENTS_PASSWORD — an API key cannot mint a payout JWT.'}{' '}
              {payoutAuthError ? <span className="text-coral/70">({payoutAuthError.slice(0, 180)})</span> : null}
            </p>
          )}
        </div>

        <div className="card p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-plum-500/15 text-plum-300">
              <Wallet className="h-3.5 w-3.5" />
            </span>
            <p className="text-sm font-semibold text-white">Need a wallet?</p>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            USDT on TRON is the cheapest network for small payouts. Always verify the network matches before
            confirming — cross-chain sends are unrecoverable.
          </p>
          <Link
            href="/dashboard/withdrawals"
            className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-mint-300 hover:underline"
          >
            Track existing payouts <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="card p-4 sm:p-5">
          <p className="label">Lifetime totals</p>
          <div className="mt-2 flex items-end justify-between">
            <div>
              <p className="num text-lg font-semibold text-white">{formatCents(meta.lifetimeEarnedCents)}</p>
              <p className="text-[11px] text-slate-500">earned</p>
            </div>
            <div className="text-right">
              <p className="num text-lg font-semibold text-mint-300">{formatCents(snapshot.totalCashedOutCents)}</p>
              <p className="text-[11px] text-slate-500">cashed out</p>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-500">
            <Coins className="h-3.5 w-3.5 shrink-0" />
            {snapshot.cashoutCount} completed withdrawal request{snapshot.cashoutCount === 1 ? '' : 's'}
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500">
            <Zap className="h-3.5 w-3.5 shrink-0" />
            Crypto payouts settle on-chain, usually in minutes.
          </div>
        </div>

        {recent.length > 0 && (
          <div className="card animate-fade-up overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3.5 sm:px-5">
              <p className="label">Recent payouts</p>
              <Link
                href="/dashboard/withdrawals"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-mint-300 hover:underline"
              >
                View all <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            <div className="divide-y divide-white/[0.05]">
              {recent.map((item) => (
                <div key={item.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white/[0.04]">
                    {currencyIconPath(item.currency) ? (
                      <CryptoIcon
                        src={currencyIconPath(item.currency)!}
                        alt={`${item.ticker} logo`}
                        size={20}
                      />
                    ) : (
                      <Wallet className="h-3.5 w-3.5 text-slate-400" />
                    )}
                  </span>
                  <Link href={`/dashboard/withdrawals/${item.id}`} className="group min-w-0 flex-1">
                    <p className="num text-sm font-semibold text-white transition group-hover:text-mint-300">
                      {formatCents(item.amountCents)}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {item.ticker} · {item.network} · #{item.shortId}
                    </p>
                  </Link>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <StatusPill status={item.status} />
                    {item.explorerUrl && (
                      <a
                        href={item.explorerUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-[10.5px] text-mint-300/80 transition hover:text-mint-300"
                        title="Open transaction on the block explorer"
                      >
                        {item.txHash ? `${item.txHash.slice(0, 8)}…` : 'tx'}
                        <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <p className="flex items-center justify-center gap-1.5 px-2 text-center text-[11px] leading-relaxed text-slate-500">
          <Sparkles className="h-3.5 w-3.5 shrink-0" /> Payouts are irreversible · always double-check the network
        </p>
      </div>

      {/* Mobile-only sticky shortcut: shows the destination and the primary
          action only while the real button is off screen. It never repeats the
          "You receive" card, which already lives in the form. */}
      {showMobileBar && (step === 'form' || step === 'review') && (
        <div className="mobile-action-bar pointer-events-none fixed inset-x-3 z-30 flex flex-col gap-2 lg:hidden">
          {destinationOpen && step === 'form' && (
            <div
              id="mobile-destination-preview"
              className="pointer-events-auto max-h-[42dvh] animate-fade-up overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-[#0a0d17] p-2 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.96)]"
            >
              <DestinationPreview currency={currency} address={address} compact />
            </div>
          )}
          <div className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-white/10 bg-[#0a0d17] px-3 py-2.5 shadow-[0_20px_50px_-22px_rgba(0,0,0,0.95)]">
            {step === 'form' ? (
              <button
                type="button"
                onClick={() => setDestinationOpen((value) => !value)}
                aria-expanded={destinationOpen}
                aria-controls="mobile-destination-preview"
                className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
              >
                <span
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/[0.05]"
                  style={currency ? { background: `${currency.brand}1f` } : undefined}
                >
                  {currency ? (
                    <CryptoIcon src={currency.iconPath} alt="" size={20} />
                  ) : (
                    <Wallet className="h-4 w-4 text-slate-500" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold text-white">
                    {currency ? `${currency.ticker} on ${currency.network}` : 'Choose a network'}
                  </span>
                  <span className="mt-0.5 block truncate font-mono text-[10.5px] text-slate-400">
                    {address.trim()
                      ? `${address.trim().slice(0, 6)}…${address.trim().slice(-4)}`
                      : 'Add a wallet address'}
                  </span>
                </span>
                <span className="shrink-0 text-[10.5px] font-semibold text-mint-300/85">
                  {destinationOpen ? 'Hide' : 'Details'}
                </span>
              </button>
            ) : (
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <span
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/[0.05]"
                  style={currency ? { background: `${currency.brand}1f` } : undefined}
                >
                  {currency ? (
                    <CryptoIcon src={currency.iconPath} alt="" size={20} />
                  ) : (
                    <Wallet className="h-4 w-4 text-slate-500" />
                  )}
                </span>
                <p className="min-w-0 flex-1 truncate text-xs font-semibold text-white">
                  {currency ? `${currency.ticker} on ${currency.network}` : 'Choose a network'}
                </p>
              </div>
            )}
            <button
              type="button"
              onClick={step === 'review' ? confirm : beginReview}
              disabled={step === 'review' ? !providerReady || accountFrozen : !canReview}
              className="btn-primary ml-auto shrink-0 px-4 py-2.5 text-xs disabled:opacity-50"
            >
              {step === 'review' ? <Lock className="h-3.5 w-3.5" /> : <ArrowRight className="h-3.5 w-3.5" />}
              {step === 'review' ? 'Confirm' : 'Review'}
            </button>
          </div>
        </div>
      )}

      {/* Clears the sticky bar plus the mobile tab bar. */}
      <div className="h-20 lg:hidden" aria-hidden="true" />
    </div>
  );
}
