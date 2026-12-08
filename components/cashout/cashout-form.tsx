'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Check,
  ChevronLeft,
  Coins,
  Loader2,
  Lock,
  Radio,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { Badge, CopyField, Progress } from '@/components/ui';
import { centsToUsdString, formatCents } from '@/lib/format';

type Currency = {
  code: string;
  ticker: string;
  name: string;
  network: string;
  icon: string;
  addressHint: string;
  minCents: number;
  feeCents: number;
  arrivalMinutes: number;
};

type Meta = {
  rule: {
    minCents: number;
    firstCashout: boolean;
    percent: number;
    percentMinCents: number;
    label: string;
    detail: string;
  };
  balanceCents: number;
  cashoutCount: number;
  lifetimeEarnedCents: number;
  providers: { nowpayments: boolean; demoPayouts: boolean; push: boolean; database: boolean };
  currencies: Currency[];
};

export function CashoutForm() {
  const router = useRouter();
  const { snapshot, refresh, toast } = useLive();
  const [meta, setMeta] = useState<Meta | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [currencyCode, setCurrencyCode] = useState('usdttrc20');
  const [amount, setAmount] = useState('');
  const [address, setAddress] = useState('');
  const [step, setStep] = useState<'form' | 'review' | 'sending'>('form');
  const [error, setError] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [savedAddresses, setSavedAddresses] = useState<Array<{ id: string; currency: string; address: string; label: string | null; isDefault: boolean }>>([]);
  const [saveAddress, setSaveAddress] = useState(true);
  const [addressLabel, setAddressLabel] = useState('');

  const loadMeta = useCallback(async () => {
    setLoadError(false);
    try {
      const response = await fetch('/api/cashout', { cache: 'no-store' });
      if (!response.ok) throw new Error(`cashout meta ${response.status}`);
      const data = (await response.json()) as Meta;
      setMeta(data);
      if (data?.rule) {
        const min = Math.max(1000, data.rule.minCents);
        setAmount((min / 100).toFixed(2));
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

  const balance = snapshot.balanceCents;
  const amountCents = Math.round((Number.parseFloat(amount) || 0) * 100);
  const effectiveMin = meta?.rule.minCents ?? 1000;
  const belowMin = amountCents < effectiveMin;
  const overBalance = amountCents > balance;
  const addressLooksShort = address.trim().length < 20;
  const feeCents = currency?.feeCents ?? 0;
  const receiveCents = Math.max(0, amountCents - feeCents);
  const currencyAddresses = savedAddresses.filter((item) => item.currency === currencyCode);
  const canReview = Boolean(currency) && amountCents > 0 && !belowMin && !overBalance && !addressLooksShort;
  const progress = Math.min(100, Math.round((balance / Math.max(1, effectiveMin)) * 100));

  function beginReview() {
    if (!canReview) return;
    setError(null);
    setIdempotencyKey(crypto.randomUUID());
    setStep('review');
  }

  async function confirm() {
    if (!currency) return;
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
        setStep('form');
        return;
      }
      await refresh();
      if (data.warning) {
        toast(data.warning, 'error', 'Payout refunded');
        setError(data.warning);
        setStep('form');
        return;
      }
      toast(`${formatCents(amountCents)} is on the way`, 'success', 'Withdrawal created');
      router.push(`/dashboard/withdrawals/${data.withdrawal.id}`);
    } catch {
      setError('Network error while requesting the payout.');
      setStep('form');
    }
  }

  if (!meta) {
    if (loadError) {
      return (
        <div className="card flex flex-col items-start gap-3 p-6">
          <p className="text-sm font-medium text-white">Could not load payout rails</p>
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
      <div role="status" className="flex items-center gap-2 py-16 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading payout rails…
      </div>
    );
  }

  return (
    <div className="grid gap-5 grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-mint-400/10 text-mint-300">
              <Banknote className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-white">Withdraw in crypto</p>
              <p className="text-[11px] text-slate-500">
                {meta.providers.demoPayouts ? 'Demo payout engine · full lifecycle simulated' : 'Live NOWPayments payout batch'}
              </p>
            </div>
          </div>
          <Badge tone={meta.providers.demoPayouts ? 'gold' : 'mint'}>
            <Radio className="h-3 w-3" />
            {meta.providers.demoPayouts ? 'demo' : 'live'}
          </Badge>
        </div>

        {step === 'review' ? (
          <div className="animate-fade-up p-5">
            <button
              type="button"
              onClick={() => setStep('form')}
              className="inline-flex items-center gap-1 text-[11px] text-slate-500 transition hover:text-white"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Edit details
            </button>

            <h3 className="h-display mt-3 text-lg font-semibold">Confirm withdrawal</h3>
            <p className="mt-1 text-xs text-slate-500">
              Crypto withdrawals are final. Double-check the network and address — sending to the wrong chain cannot be
              reversed.
            </p>

            <div className="mt-4 space-y-3">
              <div className="rounded-xl border border-white/[0.07] bg-ink-950/50 p-4">
                <p className="label">Amount</p>
                <p className="num mt-1 text-3xl font-semibold text-white">{formatCents(amountCents)}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {currency?.ticker} on {currency?.network} · plus any network fee deducted by the payout provider
                </p>
              </div>

              <div className="rounded-xl border border-white/[0.07] bg-ink-950/50 p-4">
                <p className="label">Destination</p>
                <p className="mt-1 break-all font-mono text-xs text-slate-300">{address.trim()}</p>
                <p className="mt-2 text-[11px] text-slate-600">
                  {currency?.ticker} · {currency?.network}
                </p>
              </div>
            </div>

            {error && (
              <p className="mt-3 rounded-xl border border-coral/30 bg-coral/10 px-3 py-2 text-[11px] text-coral">
                {error}
              </p>
            )}

            <div className="mt-5 flex gap-2">
              <button type="button" onClick={confirm} className="btn-primary flex-1 py-3">
                <Lock className="h-4 w-4" />
                Confirm & send {formatCents(amountCents)}
              </button>
              <button type="button" onClick={() => setStep('form')} className="btn-ghost">
                Cancel
              </button>
            </div>
            <p className="mt-3 text-center text-[10px] text-slate-600">
              Idempotency key attached — refreshing will never double-send this payout.
            </p>
          </div>
        ) : (
          <div className="space-y-5 p-5">
            <div>
              <div className="flex items-center justify-between">
                <label className="label" htmlFor="amount">
                  Amount (USD)
                </label>
                <span className="text-[11px] text-slate-500">
                  available {formatCents(balance)}
                </span>
              </div>
              <div className="relative mt-1.5">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-500">$</span>
                <input
                  id="amount"
                  inputMode="decimal"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value.replace(/[^0-9.]/g, ''))}
                  className="input pl-8 pr-16 text-lg font-semibold"
                  placeholder={centsToUsdString(effectiveMin)}
                />
                <button
                  type="button"
                  onClick={() => setAmount(centsToUsdString(balance))}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg bg-white/[0.06] px-2 py-1 text-[10px] font-semibold text-slate-300 transition hover:bg-white/10"
                >
                  MAX
                </button>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[effectiveMin, effectiveMin * 2, balance].map((value, index) => (
                  <button
                    key={`${value}-${index}`}
                    type="button"
                    onClick={() => setAmount(centsToUsdString(Math.max(effectiveMin, value)))}
                    className="rounded-lg border border-white/10 px-2.5 py-1 text-[10px] text-slate-400 transition hover:border-mint-400/40 hover:text-mint-300"
                  >
                    {index === 2 ? 'Full balance' : formatCents(Math.max(effectiveMin, value))}
                  </button>
                ))}
              </div>
              {belowMin && (
                <p className="mt-1.5 text-[11px] text-gold">
                  Minimum for this payout is {formatCents(effectiveMin)} ({currency?.ticker} {currency?.network}).
                </p>
              )}
              {overBalance && <p className="mt-1.5 text-[11px] text-coral">That is more than your available balance.</p>}
            </div>

            <div>
              <p className="label">Destination currency</p>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {meta.currencies.map((item) => {
                  const active = item.code === currencyCode;
                  return (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => {
                        setCurrencyCode(item.code);
                        const preferred = savedAddresses.find((saved) => saved.currency === item.code && saved.isDefault)
                          ?? savedAddresses.find((saved) => saved.currency === item.code);
                        if (preferred) setAddress(preferred.address);
                      }}
                      className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ${
                        active
                          ? 'border-mint-400/60 bg-mint-400/[0.08]'
                          : 'border-white/[0.08] bg-white/[0.02] hover:border-white/20'
                      }`}
                    >
                      <span
                        className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-xs ${
                          active ? 'bg-mint-400/20 text-mint-300' : 'bg-white/[0.05] text-slate-400'
                        }`}
                      >
                        {item.icon}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-xs font-semibold text-white">{item.ticker}</span>
                        <span className="block text-[10px] text-slate-500">{item.network}</span>
                      </span>
                      {active && <Check className="ml-auto h-3.5 w-3.5 text-mint-300" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="label" htmlFor="address">
                {currency?.ticker} address
              </label>
              <input
                id="address"
                value={address}
                onChange={(event) => setAddress(event.target.value.trim())}
                placeholder={`Your ${currency?.network} wallet address`}
                className="input mt-1.5 font-mono text-xs"
                spellCheck={false}
                autoComplete="off"
              />
              <p className="mt-1.5 text-[11px] text-slate-600">{currency?.addressHint}</p>

              {currencyAddresses.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {currencyAddresses.slice(0, 3).map((saved) => (
                    <button
                      key={saved.id}
                      type="button"
                      onClick={() => setAddress(saved.address)}
                      className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1 text-[10px] text-slate-400 transition hover:border-mint-400/40 hover:text-mint-300"
                    >
                      <span className="truncate">{saved.label ?? `${saved.address.slice(0, 6)}…${saved.address.slice(-4)}`}</span>
                      {saved.isDefault && <span className="text-gold">default</span>}
                    </button>
                  ))}
                </div>
              )}

              <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-[11px] text-slate-500">
                <input
                  type="checkbox"
                  checked={saveAddress}
                  onChange={(event) => setSaveAddress(event.target.checked)}
                  className="h-3.5 w-3.5 rounded border-white/20 bg-ink-900 accent-mint-400"
                />
                Save this address for next time
              </label>
              {saveAddress && (
                <input
                  value={addressLabel}
                  onChange={(event) => setAddressLabel(event.target.value)}
                  placeholder="Label (optional, e.g. Binance)"
                  maxLength={40}
                  className="input mt-2 text-xs"
                />
              )}
            </div>

            {error && (
              <p className="flex items-start gap-2 rounded-xl border border-coral/30 bg-coral/10 px-3 py-2.5 text-[11px] leading-relaxed text-coral">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {error}
              </p>
            )}

                          <div className="mt-4 space-y-2 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>Estimated network fee</span>
                  <span className="text-slate-300">{formatCents(feeCents)}</span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>Estimated arrival</span>
                  <span className="text-slate-300">~{currency?.arrivalMinutes ?? 5} min</span>
                </div>
                <div className="flex items-center justify-between border-t border-white/[0.06] pt-2 text-[11px]">
                  <span className="text-slate-400">You receive (approx.)</span>
                  <span className="num font-semibold text-mint-300">{formatCents(receiveCents)}</span>
                </div>
              </div>

              <button type="button" onClick={beginReview} disabled={!canReview} className="btn-primary w-full py-3">
              Review withdrawal
              <ArrowRight className="h-4 w-4" />
            </button>

            <div className="flex items-center justify-center gap-1.5 text-[10px] text-slate-600">
              <ShieldCheck className="h-3 w-3" />
              Crypto only · processed by {meta.providers.demoPayouts ? 'the demo engine' : 'NOWPayments'}
            </div>
          </div>
        )}
      </div>

      <div className="space-y-4">
        <div className="card p-5">
          <div className="flex items-center justify-between">
            <p className="label">Cashout readiness</p>
            <Badge tone={balance >= effectiveMin ? 'mint' : 'slate'}>
              {balance >= effectiveMin ? 'ready' : 'not yet'}
            </Badge>
          </div>
          <p className="num mt-2 text-2xl font-semibold text-white">{formatCents(balance)}</p>
          <p className="mt-1 text-[11px] text-slate-500">
            {meta.rule.firstCashout
              ? `First cashout unlocks at ${formatCents(meta.rule.minCents)}`
              : `Minimum ${formatCents(meta.rule.minCents)} · 5% of ${formatCents(meta.lifetimeEarnedCents)} lifetime`}
          </p>
          <Progress value={progress} className="mt-3" />
          <p className="mt-2 text-[11px] leading-relaxed text-slate-600">{meta.rule.detail}</p>
        </div>

        <div className="card p-5">
          <p className="label">Payout engine</p>
          <div className="mt-3 space-y-2.5">
            {[
              ['Provider', meta.providers.nowpayments ? 'NOWPayments (live)' : 'Demo engine'],
              ['Method', 'Crypto only'],
              ['First minimum', '$10.00'],
              ['Later minimum', '5% of lifetime (min $5)'],
              ['Tracking', 'Tx hash + explorer'],
            ].map(([label, value]) => (
              <div key={label} className="flex items-center justify-between text-[11px]">
                <span className="text-slate-500">{label}</span>
                <span className="font-medium text-slate-300">{value}</span>
              </div>
            ))}
          </div>
          {meta.providers.demoPayouts && (
            <p className="mt-3 rounded-xl border border-gold/25 bg-gold/[0.07] px-3 py-2.5 text-[10px] leading-relaxed text-gold">
              Demo mode is active because NOWPayments keys are missing or CASHOUT_DEMO_MODE=true. Payouts progress
              through queued → processing → broadcast → confirmed on a timer so you can explore tracking end to end.
            </p>
          )}
        </div>

        <div className="card p-5">
          <p className="label">Need a wallet?</p>
          <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
            USDT on TRON is the cheapest network for small payouts. Always verify the network matches before confirming —
            cross-chain sends are unrecoverable.
          </p>
          <div className="mt-3 flex items-center gap-2">
            <Wallet className="h-4 w-4 text-plum-300" />
            <Link href="/dashboard/withdrawals" className="text-[11px] text-mint-300 hover:underline">
              Track existing payouts
            </Link>
          </div>
        </div>

        <div className="card p-5">
          <p className="label">Lifetime</p>
          <div className="mt-2 flex items-end justify-between">
            <div>
              <p className="num text-lg font-semibold text-white">{formatCents(meta.lifetimeEarnedCents)}</p>
              <p className="text-[10px] text-slate-600">earned</p>
            </div>
            <div className="text-right">
              <p className="num text-lg font-semibold text-white">{formatCents(snapshot.totalCashedOutCents)}</p>
              <p className="text-[10px] text-slate-600">cashed out</p>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-1.5 text-[10px] text-slate-600">
            <Coins className="h-3 w-3" />
            {snapshot.cashoutCount} completed withdrawal request{snapshot.cashoutCount === 1 ? '' : 's'}
          </div>
        </div>

        {currency && address && address.length > 20 && (
          <div className="card p-5">
            <p className="label">Destination preview</p>
            <div className="mt-2">
              <CopyField value={address.trim()} hint={`${currency.ticker} · ${currency.network}`} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
