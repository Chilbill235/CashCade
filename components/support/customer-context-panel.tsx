'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ExternalLink, Plus, Tag, X } from '@/components/icons';
import { CryptoIcon } from '@/components/crypto-icon';
import { currencyIconPath, statusMeta } from '@/lib/currencies';
import { formatCents, formatCryptoAmount, formatDate, formatDateTime } from '@/lib/format';
import { shortAgo, supportRoleLabel } from '@/lib/support-format';
import type { CustomerOffer, CustomerWithdrawal, SupportTicketSummary, TicketCustomer } from '@/lib/support-types';

export function Avatar({ name, seed, size = 36 }: { name: string; seed?: string; size?: number }) {
  const palette: Record<string, string> = {
    mint: 'from-mint-400/30 to-mint-500/10 text-mint-200 border-mint-400/30',
    plum: 'from-plum-500/30 to-plum-500/10 text-plum-200 border-plum-500/30',
    gold: 'from-gold/25 to-gold/5 text-gold border-gold/25',
    coral: 'from-coral/25 to-coral/5 text-coral border-coral/25',
  };
  const tone = palette[seed ?? 'mint'] ?? palette.mint;
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full border bg-gradient-to-br font-display font-semibold ${tone}`}
      style={{ width: size, height: size, fontSize: Math.max(10, size * 0.38) }}
      aria-hidden="true"
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function CustomerContextPanel({
  ticket,
  customer,
  withdrawals,
  offers,
  previousTickets,
  onOpenTicket,
  onSaveTags,
}: {
  ticket: SupportTicketSummary;
  customer: TicketCustomer | null;
  withdrawals: CustomerWithdrawal[];
  offers: CustomerOffer[];
  previousTickets: Array<{ id: string; ticketNumber: string; subject: string; status: string; createdAt: string }>;
  onOpenTicket: (id: string) => void;
  onSaveTags: (tags: string[]) => void | Promise<void>;
}) {
  const [tags, setTags] = useState<string[]>(ticket.tags ?? []);
  const [draft, setDraft] = useState('');

  function addTag() {
    const next = draft.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24);
    if (!next) return;
    const updated = [...new Set([...tags, next])].slice(0, 12);
    setTags(updated);
    setDraft('');
    void onSaveTags(updated);
  }

  function removeTag(tag: string) {
    const updated = tags.filter((item) => item !== tag);
    setTags(updated);
    void onSaveTags(updated);
  }

  const linkedWithdrawalId = ticket.linkedWithdrawalId;
  const linkedWithdrawal = withdrawals.find(
    (item) => item.id === linkedWithdrawalId || (linkedWithdrawalId && item.id.startsWith(linkedWithdrawalId)),
  );

  return (
    <div className="no-scrollbar flex h-full min-h-0 flex-col overflow-y-auto bg-[#0B0E14] p-3.5">
      <section className="rounded-2xl border border-white/[0.07] bg-[#0E1117] p-3.5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]">
        <div className="flex items-start gap-2.5">
          <Avatar name={customer?.username ?? ticket.username} seed={customer?.avatarSeed ?? ticket.avatarSeed} size={40} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{customer?.username ?? ticket.username}</p>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span
                className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                  customer?.role === 'owner'
                    ? 'border-gold/30 bg-gold/10 text-gold'
                    : customer?.role === 'admin'
                      ? 'border-violet-400/30 bg-violet-400/10 text-violet-300'
                      : customer?.role === 'mod'
                        ? 'border-emerald-400/25 bg-emerald-500/10 text-emerald-300'
                        : 'border-white/10 bg-white/[0.03] text-slate-400'
                }`}
              >
                {supportRoleLabel(customer?.role ?? ticket.userRole)}
              </span>
              {customer?.status && customer.status !== 'active' && (
                <span className="rounded-md border border-rose-400/30 bg-rose-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300">
                  {customer.status}
                </span>
              )}
            </div>
          </div>
        </div>
        <dl className="mt-3 space-y-1.5 text-[11px]">
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500">User ID</dt>
            <dd className="min-w-0 truncate font-mono text-slate-300" title={customer?.id ?? ticket.userId}>
              {customer?.id ?? ticket.userId}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500">Joined</dt>
            <dd className="tabular-nums text-slate-300">{customer ? formatDate(customer.createdAt) : '—'}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500">Last active</dt>
            <dd className="tabular-nums text-slate-300">
              {customer?.lastLoginAt ? `${formatDateTime(customer.lastLoginAt)} · ${shortAgo(customer.lastLoginAt)}` : '—'}
            </dd>
          </div>
        </dl>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {[
            ['Available', customer?.balanceCents ?? 0, 'text-mint-300'],
            ['Earned', customer?.lifetimeEarnedCents ?? 0, 'text-white'],
            ['Cashed Out', customer?.totalCashedOutCents ?? 0, 'text-slate-200'],
          ].map(([label, cents, tone]) => (
            <div key={label as string} className="rounded-xl border border-white/[0.06] bg-[#141821] px-2 py-2">
              <p className="text-[9.5px] uppercase tracking-[0.08em] text-slate-500">{label as string}</p>
              <p className={`num mt-1 whitespace-nowrap text-[11px] font-semibold tabular-nums ${tone as string}`}>
                {formatCents(Number(cents))}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-3 rounded-2xl border border-white/[0.07] bg-[#0E1117] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <p className="label">Recent withdrawals</p>
          <Link href="/dashboard/withdrawals" className="inline-flex min-h-8 items-center text-[10.5px] text-mint-300 hover:underline">
            All <ExternalLink className="ml-1 h-3 w-3" />
          </Link>
        </div>
        <div className="mt-2 space-y-2">
          {linkedWithdrawal && (
            <Link
              href={`/dashboard/withdrawals/${linkedWithdrawal.id}`}
              className="block rounded-xl border border-mint-400/30 bg-mint-400/[0.07] p-2.5 transition hover:bg-mint-400/[0.12]"
            >
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.1em] text-mint-300">
                <Tag className="h-3 w-3" /> Linked withdrawal
              </p>
              <WithdrawalLine item={linkedWithdrawal} />
            </Link>
          )}
          {withdrawals.length === 0 && !linkedWithdrawal && (
            <p className="text-[11px] text-slate-500">No withdrawals on this account yet.</p>
          )}
          {withdrawals
            .filter((item) => item.id !== linkedWithdrawal?.id)
            .slice(0, 3)
            .map((item) => (
              <Link
                key={item.id}
                href={`/dashboard/withdrawals/${item.id}`}
                className="block rounded-xl border border-white/[0.06] bg-[#141821] p-2.5 transition hover:border-white/15"
              >
                <WithdrawalLine item={item} />
              </Link>
            ))}
        </div>
      </section>

      <section className="mt-3 rounded-2xl border border-white/[0.07] bg-[#0E1117] p-3.5">
        <p className="label">Recent offer activity</p>
        <div className="mt-2 space-y-1.5">
          {offers.length === 0 ? (
            <p className="text-[11px] text-slate-500">No offer submissions yet.</p>
          ) : (
            offers.map((offer) => (
              <div key={offer.id} className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.05] bg-[#141821] px-2.5 py-2">
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-medium text-slate-200">{offer.offerId}</p>
                  <p className="text-[10px] text-slate-500">
                    {offer.status} · {formatDateTime(offer.completedAt ?? offer.startedAt)}
                  </p>
                </div>
                <span className="num shrink-0 text-[11px] font-semibold tabular-nums text-mint-300">
                  {formatCents(offer.payoutCents)}
                </span>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="mt-3 rounded-2xl border border-white/[0.07] bg-[#0E1117] p-3.5">
        <p className="label">Tags</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <span key={tag} className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[10.5px] text-slate-300">
              {tag}
              <button type="button" onClick={() => removeTag(tag)} aria-label={`Remove tag ${tag}`} className="text-slate-500 hover:text-rose-300">
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          {tags.length === 0 && <span className="text-[11px] text-slate-500">No tags yet.</span>}
        </div>
        <div className="mt-2 flex gap-1.5">
          <input
            className="input min-h-9 flex-1 py-1.5 text-[11px]"
            placeholder="+ Add tag"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                addTag();
              }
            }}
          />
          <button type="button" onClick={addTag} className="press grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-slate-300 hover:border-mint-400/30 hover:text-mint-300" aria-label="Add tag">
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>

      <section className="mt-3 rounded-2xl border border-white/[0.07] bg-[#0E1117] p-3.5">
        <p className="label">Previous tickets · {previousTickets.length}</p>
        <div className="mt-2 space-y-1.5">
          {previousTickets.length === 0 ? (
            <p className="text-[11px] text-slate-500">First conversation with this user.</p>
          ) : (
            previousTickets.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onOpenTicket(item.id)}
                className="flex w-full items-center justify-between gap-2 rounded-lg border border-white/[0.05] bg-[#141821] px-2.5 py-2 text-left transition hover:border-white/15"
              >
                <span className="min-w-0">
                  <span className="block truncate text-[11px] text-slate-200">{item.subject}</span>
                  <span className="num block font-mono text-[10px] text-slate-500">#{item.ticketNumber} · {shortAgo(item.createdAt)}</span>
                </span>
                <span className="shrink-0 text-[10px] text-slate-500">{item.status}</span>
              </button>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

function WithdrawalLine({ item }: { item: CustomerWithdrawal }) {
  const meta = statusMeta(item.status);
  const icon = currencyIconPath(item.currency);
  return (
    <div className="mt-1.5 flex items-center gap-2">
      {icon ? <CryptoIcon src={icon} ticker={item.ticker} network={item.network} alt={`${item.ticker} logo`} size={18} /> : null}
      <div className="min-w-0 flex-1">
        <p className="num truncate text-xs font-semibold tabular-nums text-white">
          {formatCents(item.amountCents)} <span className="font-normal text-slate-400">· {item.ticker} · {item.network}</span>
        </p>
        <p className="text-[10px] text-slate-500">
          {formatDateTime(item.createdAt)} · #{item.shortId}
          {item.cryptoAmount != null ? ` · ${formatCryptoAmount(item.cryptoAmount, item.ticker)}` : ''}
        </p>
      </div>
      <span
        className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
          meta.tone === 'mint'
            ? 'border-mint-400/25 bg-mint-400/10 text-mint-300'
            : meta.tone === 'red'
              ? 'border-rose-400/30 bg-rose-500/10 text-rose-300'
              : meta.tone === 'amber'
                ? 'border-amber-400/25 bg-amber-400/10 text-amber-300'
                : 'border-sky-400/25 bg-sky-400/10 text-sky-300'
        }`}
      >
        {meta.label}
      </span>
    </div>
  );
}
