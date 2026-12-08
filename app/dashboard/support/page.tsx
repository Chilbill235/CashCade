'use client';

import { useEffect, useState } from 'react';
import { ChevronDown, Clock, Headphones, LifeBuoy, Loader2, Send, ShieldCheck } from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { Badge, Empty } from '@/components/ui';
import { formatDateTime, relativeTime } from '@/lib/format';

type Ticket = {
  id: string;
  subject: string;
  message: string;
  category: string;
  status: string;
  createdAt: string;
  updatedAt: string;
};

const FAQ = [
  {
    q: 'When does my first crypto cashout unlock?',
    a: 'At $10.00. After your first completed payout the minimum becomes 5% of lifetime earnings with a $5.00 floor, so larger accounts can withdraw more often.',
  },
  {
    q: 'Why is my payout still “processing”?',
    a: 'Payouts move through queued → processing → broadcast → confirmed. On-chain confirmation depends on the network; USDT TRC20 usually lands in minutes, Bitcoin can take up to 30.',
  },
  {
    q: 'Do push notifications work when the app is closed?',
    a: 'Yes, on Chrome, Edge, Firefox and installed iOS 16.4+ Home Screen apps. On iOS, Safari must install the site to the Home Screen first — Apple does not deliver web push to a regular tab.',
  },
  {
    q: 'Why was an offer submission rejected?',
    a: 'The verification engine checks quiz answers, elapsed time and duplicate credits. Rushing a task or missing a question fails the check; simply retry and read each step.',
  },
  {
    q: 'Can I use the same offer twice?',
    a: 'Regular offers credit once per account. Daily offers (sponsored reel, pulse poll) reset at 00:00 UTC.',
  },
  {
    q: 'How do partner postbacks work?',
    a: 'Partners sign HMAC-SHA256 payloads and call /api/postback with an offer, user and unique transaction id. Duplicate ids are rejected, so replays cannot credit twice.',
  },
];

const STATUS_TONE: Record<string, string> = { open: 'gold', review: 'blue', resolved: 'mint', closed: 'slate' };

export default function SupportPage() {
  const { snapshot, toast } = useLive();
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [form, setForm] = useState({ subject: '', message: '', category: 'payout' });
  const [sending, setSending] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  async function load() {
    const response = await fetch('/api/support', { cache: 'no-store' });
    if (response.ok) {
      const data = await response.json();
      setTickets(data.tickets ?? []);
    } else {
      setTickets([]);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSending(true);
    try {
      const response = await fetch('/api/support', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(data?.error ?? 'Could not send that ticket.', 'error');
        return;
      }
      toast(`Ticket #${data.ticket} received.`, 'success', 'Support');
      setForm({ subject: '', message: '', category: form.category });
      await load();
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="h-display text-2xl font-semibold sm:text-3xl">Support</h1>
          <p className="mt-1 text-sm text-slate-500">
            Payout questions, rejected offers or account issues — open a ticket and it lands in the queue with your
            account context.
          </p>
        </div>
        <Badge tone="mint">
          <ShieldCheck className="h-3 w-3" />
          {snapshot.account.username}
        </Badge>
      </div>

      <div className="grid gap-4 grid-cols-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <div className="card p-5">
            <div className="flex items-center gap-2">
              <LifeBuoy className="h-4 w-4 text-mint-300" />
              <p className="text-sm font-semibold text-white">Frequently asked</p>
            </div>
            <div className="mt-3 divide-y divide-white/[0.05]">
              {FAQ.map((item, index) => (
                <div key={item.q}>
                  <button
                    type="button"
                    onClick={() => setOpenFaq(openFaq === index ? null : index)}
                    className="flex w-full items-center gap-3 py-3 text-left"
                    aria-expanded={openFaq === index}
                  >
                    <span className="flex-1 text-xs font-medium text-slate-200">{item.q}</span>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-slate-500 transition ${openFaq === index ? 'rotate-180' : ''}`} />
                  </button>
                  {openFaq === index && <p className="pb-3 text-[11px] leading-relaxed text-slate-500">{item.a}</p>}
                </div>
              ))}
            </div>
          </div>

          <div className="card p-5">
            <p className="text-sm font-semibold text-white">Your tickets</p>
            {tickets === null ? (
              <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading…
              </div>
            ) : tickets.length === 0 ? (
              <div className="mt-3">
                <Empty title="No tickets yet" body="Everything resolved by reading the FAQ above? Nice." />
              </div>
            ) : (
              <div className="mt-3 space-y-2">
                {tickets.map((ticket) => (
                  <div key={ticket.id} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[11px] font-medium text-white">{ticket.subject}</p>
                      <Badge tone={STATUS_TONE[ticket.status] ?? 'slate'}>{ticket.status}</Badge>
                      <span className="ml-auto font-mono text-[9px] text-slate-600">#{ticket.id.slice(0, 8)}</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-slate-500">{ticket.message}</p>
                    <p className="mt-1 text-[9px] text-slate-600">
                      {ticket.category} · opened {relativeTime(ticket.createdAt)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <form onSubmit={submit} className="card p-5">
            <div className="flex items-center gap-2">
              <Headphones className="h-4 w-4 text-plum-300" />
              <p className="text-sm font-semibold text-white">Open a ticket</p>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="label" htmlFor="subject">Subject</label>
                <input
                  id="subject"
                  className="input mt-1.5"
                  value={form.subject}
                  onChange={(event) => setForm((prev) => ({ ...prev, subject: event.target.value }))}
                  placeholder="Payout stuck in processing"
                  minLength={4}
                  maxLength={120}
                  required
                />
              </div>
              <div>
                <label className="label" htmlFor="category">Category</label>
                <select
                  id="category"
                  className="input mt-1.5 text-xs"
                  value={form.category}
                  onChange={(event) => setForm((prev) => ({ ...prev, category: event.target.value }))}
                >
                  <option value="payout">Payout</option>
                  <option value="offer">Offer / task</option>
                  <option value="account">Account & security</option>
                  <option value="bug">Bug report</option>
                  <option value="other">Something else</option>
                </select>
              </div>
              <div>
                <label className="label" htmlFor="message">Details</label>
                <textarea
                  id="message"
                  className="input mt-1.5 min-h-28 text-xs"
                  value={form.message}
                  onChange={(event) => setForm((prev) => ({ ...prev, message: event.target.value }))}
                  placeholder="Include the withdrawal id, offer name and what happened…"
                  minLength={20}
                  maxLength={4000}
                  required
                />
              </div>
              <button type="submit" disabled={sending} className="btn-primary w-full py-2.5">
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Send ticket
              </button>
            </div>
          </form>

          <div className="card p-5">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-gold" />
              <p className="text-sm font-semibold text-white">Response times</p>
            </div>
            <div className="mt-3 space-y-2 text-[11px]">
              {[
                ['Payout issues', 'under 4 hours'],
                ['Offer disputes', 'under 12 hours'],
                ['Account & security', 'under 2 hours'],
              ].map(([label, value]) => (
                <div key={label} className="flex items-center justify-between">
                  <span className="text-slate-500">{label}</span>
                  <span className="text-slate-300">{value}</span>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[10px] leading-relaxed text-slate-600">
              This demo stores tickets in Neon. Wire an email or helpdesk provider to notify the team.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
