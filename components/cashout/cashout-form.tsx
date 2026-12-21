'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  Crown,
  Loader2,
  Lock,
} from '@/components/icons';
import { useLive } from '@/components/live-provider';
import { CryptoIcon } from '@/components/crypto-icon';
import { CopyField } from '@/components/ui';
import { centsToUsdString, formatCents } from '@/lib/format';
import type { WithdrawalView } from '@/lib/view-types';
import { ActivityAndLimitsBento } from './activity-and-limits-bento';
import { AmountSelector } from './amount-selector';
import { CashoutHeader } from './cashout-header';
import { CompactNetworkPicker } from './compact-network-picker';
import { DestinationAddressInput } from './destination-address-input';
import { DestinationPreview } from './destination-preview';
import { StickyPayoutSummary } from './sticky-payout-summary';
import {
  checkAddress,
  smartNetworkSuggestion,
  type Currency,
  type Meta,
  type SavedAddress,
} from './types';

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
  const [error, setError] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [saveAddress, setSaveAddress] = useState(true);
  const [addressLabel, setAddressLabel] = useState('');
  const formStepRef = useRef<HTMLDivElement | null>(null);
  const confirmRef = useRef<HTMLButtonElement | null>(null);
  // One draft address per network, so switching back and forth never leaks the
  // previous network's address into the input.
  const addressDrafts = useRef<Record<string, string>>({});

  // Keep the primary action in view when entering review.
  useEffect(() => {
    if (step !== 'review') return;
    const frame = requestAnimationFrame(() =>
      confirmRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
    );
    return () => cancelAnimationFrame(frame);
  }, [step]);

  const loadMeta = useCallback(async () => {
    setLoadError(false);
    try {
      const response = await fetch('/api/cashout', { cache: 'no-store' });
      if (!response.ok) throw new Error(`cashout meta ${response.status}`);
      const data = (await response.json()) as Meta;
      setMeta(data);
      if (data?.providers && data.providers.payoutAuth === false) {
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

  // Latest payouts with explorer links for the Recent activity strip.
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
  const suggestion = smartNetworkSuggestion(currency, meta?.currencies ?? [], address);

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

  const disabledReason = accountFrozen
    ? 'Withdrawals are paused while your account is frozen.'
    : !providerReady
      ? 'Payouts are paused right now.'
      : !currency
        ? 'Choose a network to continue.'
        : !destinationReady
          ? `Enter a valid ${currency.network} wallet address to continue.`
          : belowMin
            ? ownerBypass
              ? 'The smallest withdrawal is $0.01.'
              : `Minimum for this payout is ${formatCents(effectiveMin)}.`
            : overBalance
              ? 'Lower the amount to your available balance.'
              : amountBelowFee
                ? `Amount must be more than the ${formatCents(feeCents)} network fee.`
                : null;

  /**
   * An address is chain-specific, so a currency switch clears the field unless
   * this exact network has its own saved address or an earlier draft. When a
   * smart suggestion moves the address to its matching network, the address is
   * kept on purpose.
   */
  function selectCurrency(nextCode: string, keepAddress?: string) {
    if (nextCode === currencyCode && keepAddress === undefined) return;
    addressDrafts.current[currencyCode] = address;
    setCurrencyCode(nextCode);
    if (keepAddress !== undefined) {
      addressDrafts.current[nextCode] = keepAddress;
      setAddress(keepAddress);
      setAddressLabel('');
      return;
    }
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

  function applySuggestion() {
    if (!suggestion) return;
    selectCurrency(suggestion.code, address.trim());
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
    setIdempotencyKey(crypto.randomUUID());
    setStep('review');
  }

  function backToForm() {
    if (step === 'sending' || step === 'done') return;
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
        toast(
          data.warning,
          'error',
          'Payout refunded',
          undefined,
          data.withdrawal?.id ? `withdrawal-refunded:${data.withdrawal.id}` : undefined,
          false,
          'error',
        );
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
          false,
          'cashout',
        );
      } else {
        toast(
          `${formatCents(amountCents)} is on the way`,
          'success',
          'Withdrawal created',
          undefined,
          `withdrawal-submitted:${data.withdrawal.id}`,
          false,
          'cashout',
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
        className="grid grid-cols-1 gap-5 lg:grid-cols-12"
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
            <div className="h-32 animate-pulse rounded-2xl bg-white/[0.03]" />
            <div className="h-24 animate-pulse rounded-2xl bg-white/[0.03]" />
            <div className="h-14 animate-pulse rounded-2xl bg-white/[0.03]" />
            <div className="h-28 animate-pulse rounded-2xl bg-white/[0.03]" />
          </div>
        </div>
        <div className="space-y-4">
          <div className="hidden h-72 animate-pulse rounded-[20px] border border-white/[0.06] bg-white/[0.03] lg:block" />
          <div className="h-40 animate-pulse rounded-[20px] border border-white/[0.06] bg-white/[0.03]" />
        </div>
        <span className="sr-only">Loading payout rails…</span>
      </div>
    );
  }

  const reviewWarning =
    checkAddress(currency, address.trim()).state === 'warning'
      ? checkAddress(currency, address.trim()).message
      : null;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <div data-tour="cashout-form" className="card min-w-0 animate-fade-up overflow-hidden rounded-2xl lg:col-span-7">
        <CashoutHeader step={step} meta={meta} payoutAuthOk={payoutAuthOk} />

        {accountFrozen && (
          <div
            role="status"
            className="space-y-1 border-b border-sky-400/20 bg-sky-400/[0.07] px-4 py-3 text-[11px] leading-relaxed text-sky-200 sm:px-5"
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
              className="press inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-1 text-sm font-medium text-slate-300 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b] disabled:opacity-40"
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
                  <p className="num mt-0.5 text-2xl font-bold leading-tight tabular-nums text-mint-300">
                    {formatCents(receiveCents)}
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-300">
                    {currency && <CryptoIcon src={currency.iconPath} ticker={currency.ticker} network={null} badge={false} alt={`${currency.name} logo`} size={20} />}
                    {currency?.ticker} on {currency?.network}
                  </p>
                </div>
                <div className="shrink-0 rounded-xl border border-white/[0.08] bg-[#141821] px-4 py-2.5 text-right">
                  <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-slate-400">You send</p>
                  <p className="num mt-0.5 text-base font-semibold leading-none tabular-nums text-white">
                    {formatCents(amountCents)}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 px-4 py-3.5 text-xs tabular-nums">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-400">Network fee</span>
                  <span className="num font-medium text-slate-200">{formatCents(feeCents)}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-400">Arrival</span>
                  <span className="num font-medium text-slate-200">~{currency?.arrivalMinutes ?? 5} min</span>
                </div>
                <div className="pt-1">
                  <span className="text-slate-500">Destination</span>
                  <div className="mt-1.5">
                    <CopyField value={address.trim()} wrap ariaLabel="Copy destination address" />
                  </div>
                  {reviewWarning && (
                    <p className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-gold">
                      <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                      {reviewWarning}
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
                className="btn-primary h-12 min-h-[44px] flex-1 rounded-xl py-3 font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b] disabled:cursor-not-allowed disabled:opacity-50"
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
                className="btn-ghost h-10 min-h-10 justify-center rounded-xl px-4 text-sm sm:w-auto"
              >
                Cancel
              </button>
            </div>
            <p className="mt-3 text-center text-[11px] text-slate-500">
              Idempotency key attached — refreshing will never double-send this payout.
            </p>
          </div>
        ) : (
          <div ref={formStepRef} className="scroll-mt-24 space-y-6 p-4 sm:p-5">
            <AmountSelector
              amount={amount}
              onAmountChange={setAmount}
              balance={balance}
              effectiveMin={effectiveMin}
              ownerBypass={ownerBypass}
              belowMin={belowMin}
              overBalance={overBalance}
              amountBelowFee={amountBelowFee}
              feeCents={feeCents}
            />

            <CompactNetworkPicker
              currencies={meta.currencies}
              selectedCode={currencyCode}
              onSelect={(code) => selectCurrency(code)}
              cheapestCode={cheapestCode}
              fastestCode={fastestCode}
            />

            <DestinationAddressInput
              currency={currency}
              value={address}
              onChange={updateAddress}
              onPaste={() => void pasteAddress()}
              savedAddresses={currencyAddresses}
              onSelectSaved={updateAddress}
              saveAddress={saveAddress}
              onToggleSave={setSaveAddress}
              addressLabel={addressLabel}
              onAddressLabelChange={setAddressLabel}
              suggestion={suggestion}
              onUseSuggestion={applySuggestion}
            />

            {/* Mobile only: destination preview, breakdown and primary CTA sit inline
                in the flow instead of a floating bottom stack. Desktop uses the sticky rail. */}
            <div className="space-y-4 lg:hidden">
              <DestinationPreview
                currency={currency}
                address={address}
                onClear={address ? () => updateAddress('') : undefined}
              />

              <div className="space-y-2.5 rounded-2xl border border-white/[0.08] bg-[#0e1117] p-4 text-xs tabular-nums sm:p-5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-400">You send</span>
                  <span className="num font-medium text-slate-200">{formatCents(amountCents)}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-400">Network fee</span>
                  <span className="num font-medium text-slate-200">
                    {feeCents > 0 ? formatCents(feeCents) : 'No fee'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-400">Arrival</span>
                  <span className="num font-medium text-slate-200">
                    ~{currency?.arrivalMinutes ?? 5} min
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-white/[0.08] pt-2.5">
                  <span className="text-sm font-semibold text-white">You receive</span>
                  <span className="num text-base font-bold tabular-nums text-mint-300">
                    {formatCents(receiveCents)}
                  </span>
                </div>
              </div>

              <div className="mb-6 space-y-2.5">
                <button
                  type="button"
                  onClick={beginReview}
                  disabled={!canReview}
                  className="btn-primary flex h-12 min-h-[48px] w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b] disabled:cursor-not-allowed disabled:opacity-50 sm:text-base"
                >
                  Review withdrawal
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </button>
                <p className="flex min-h-8 items-start justify-center gap-1.5 text-center text-[11px] leading-relaxed text-slate-400">
                  {disabledReason ? (
                    disabledReason
                  ) : destinationReady ? (
                    <>
                      <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint-300/80" />
                      Address locked in this summary.
                    </>
                  ) : (
                    'Add a destination to continue.'
                  )}
                </p>
              </div>
            </div>

            {error && (
              <p className="flex items-start gap-2 rounded-xl border border-coral/30 bg-coral/10 px-3 py-2.5 text-[11px] leading-relaxed text-coral">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {error}
              </p>
            )}

            <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
              <Lock className="h-3.5 w-3.5" />
              Crypto only · processed by {meta.providers.demoPayouts ? 'the demo engine' : 'NOWPayments'}
            </div>
          </div>
        )}
      </div>

      <div className="hidden min-w-0 space-y-4 lg:col-span-5 lg:block">
        {step === 'form' && (
          <StickyPayoutSummary
            currency={currency}
            amountCents={amountCents}
            receiveCents={receiveCents}
            feeCents={feeCents}
            address={address}
            destinationReady={destinationReady}
            canReview={canReview}
            disabledReason={disabledReason}
            onReview={beginReview}
            onClearAddress={() => updateAddress('')}
          />
        )}
      </div>

      {/* Full-width row below the form so the sticky summary never scrolls over
          the activity/limits cards behind it. */}
      <div className="min-w-0 lg:col-span-12">
        <ActivityAndLimitsBento
          meta={meta}
          ownerBypass={ownerBypass}
          balance={balance}
          effectiveMin={effectiveMin}
          progress={progress}
          recent={recent}
          totalCashedOutCents={snapshot.totalCashedOutCents}
          cashoutCount={snapshot.cashoutCount}
          payoutAuthOk={payoutAuthOk}
          payoutRateLimited={payoutRateLimited}
          payoutAuthError={payoutAuthError}
        />
      </div>
    </div>
  );
}
