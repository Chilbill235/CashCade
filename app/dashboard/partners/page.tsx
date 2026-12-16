'use client';

import { useEffect, useState } from 'react';
import { Braces, Check, Copy, ExternalLink, KeyRound, Loader2, Radio, ShieldCheck, Webhook } from '@/components/icons';
import { useLive } from '@/components/live-provider';
import { Badge, CopyField, PageHeader } from '@/components/ui';
import { OFFER_OPTIONS } from '@/lib/offer-ui';

export default function PartnersPage() {
  const { snapshot, toast } = useLive();
  const [form, setForm] = useState<{ offer: string; user: string; txid: string; payout: string }>({
    offer: OFFER_OPTIONS[0]?.slug ?? 'daily-pulse',
    user: snapshot.account.referralCode,
    // Generated after mount so the server HTML and the first client render match.
    txid: '',
    payout: '',
  });

  useEffect(() => {
    setForm((prev) =>
      prev.txid ? prev : { ...prev, txid: `txn_${Math.random().toString(36).slice(2, 10)}` },
    );
  }, []);
  const [result, setResult] = useState<{
    url: string;
    signature: string;
    device?: { label?: string | null; ip?: string | null };
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  async function generate() {
    setBusy(true);
    try {
      const txid = form.txid.trim() || `txn_${Math.random().toString(36).slice(2, 10)}`;
      if (txid !== form.txid) setForm((prev) => ({ ...prev, txid }));
      const response = await fetch('/api/postback', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...form, txid }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(data?.error ?? 'Could not sign that postback.', 'error');
        return;
      }
      setResult(data);
    } finally {
      setBusy(false);
    }
  }

  const exampleCurl = `curl -X POST https://your-app.vercel.app/api/postback \\
  -H "content-type: application/json" \\
  -d '{"offer":"${form.offer}","user":"${form.user}","txid":"${form.txid}","payout":"${form.payout}","sig":"<hmac>"}'`;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Integrations"
        title="Partners & tracking"
        icon={<Webhook className="h-5 w-5" />}
        subtitle="Every credit in Cashcade can also arrive from a server-to-server postback. Signatures are HMAC-SHA256 and credits are idempotent per transaction id."
      />

      <div className="grid gap-4 grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <div className="card p-5">
            <div className="flex items-center gap-2">
              <Webhook className="h-4 w-4 text-mint-300" />
              <p className="text-sm font-semibold text-white">Sign a test postback</p>
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              Generates the exact signed URL a partner would call. The link is bound to your account and only credits
              it — freezing the account makes every outstanding link fail. Only fire it once per txid.
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="offer">
                  Offer slug
                </label>
                <select
                  id="offer"
                  value={form.offer}
                  onChange={(event) => setForm((prev) => ({ ...prev, offer: event.target.value }))}
                  className="input mt-1.5 text-xs"
                >
                  {OFFER_OPTIONS.map((offer) => (
                    <option key={offer.slug} value={offer.slug}>
                      {offer.slug}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="user">
                  User (id, username or ref code)
                </label>
                <input
                  id="user"
                  value={form.user}
                  onChange={(event) => setForm((prev) => ({ ...prev, user: event.target.value }))}
                  className="input mt-1.5 text-xs"
                />
              </div>
              <div>
                <label className="label" htmlFor="txid">
                  Transaction id
                </label>
                <input
                  id="txid"
                  value={form.txid}
                  onChange={(event) => setForm((prev) => ({ ...prev, txid: event.target.value }))}
                  className="input mt-1.5 font-mono text-xs"
                />
              </div>
              <div>
                <label className="label" htmlFor="payout">
                  Payout override (cents)
                </label>
                <input
                  id="payout"
                  value={form.payout}
                  onChange={(event) => setForm((prev) => ({ ...prev, payout: event.target.value.replace(/[^0-9]/g, '') }))}
                  placeholder="leave blank for offer payout"
                  className="input mt-1.5 font-mono text-xs"
                />
              </div>
            </div>

            <button type="button" onClick={generate} disabled={busy} className="btn-primary btn-sm mt-4">
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
              Generate signed URL
            </button>

            {result && (
              <div className="mt-4 space-y-3">
                <CopyField label="Signed postback URL" value={result.url} />
                <CopyField
                  label="Signature"
                  value={result.signature}
                  hint="hmac_sha256(POSTBACK_SECRET, offer:user:txid:payout:signer)"
                />
                <p className="text-[10px] text-slate-600">
                  Signed on {result.device?.label ?? 'this device'} · {result.device?.ip ?? 'unknown ip'}. Every credit
                  response also returns the device that completed it.
                </p>
                <div className="flex gap-2">
                  <a href={result.url} target="_blank" rel="noreferrer" className="btn-ghost btn-sm">
                    Fire test credit
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(result.url).catch(() => undefined);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    }}
                    className="btn-ghost btn-sm"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-mint-300" /> : <Copy className="h-3.5 w-3.5" />}
                    Copy
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="card p-5">
            <div className="flex items-center gap-2">
              <Braces className="h-4 w-4 text-plum-300" />
              <p className="text-sm font-semibold text-white">Example call</p>
            </div>
            <pre className="mt-3 overflow-x-auto rounded-xl border border-white/[0.07] bg-ink-950/70 p-3 font-mono text-[10px] leading-relaxed text-slate-400">
              {exampleCurl}
            </pre>
            <p className="mt-2 text-[10px] text-slate-600">
              POSTBACK_SECRET is server-only. Query params (<code>GET</code>) and JSON/form bodies are both accepted.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="card p-5">
            <p className="text-sm font-semibold text-white">Endpoints</p>
            <div className="mt-3 space-y-2.5">
              {[
                ['POST /api/postback', 'Signed offer credit', 'mint'],
                ['GET /api/postback', 'Query-string credit', 'mint'],
                ['POST /api/track/app', 'Signed native build events (token)', 'plum'],
                ['GET /api/track/app', 'Developer links + live event log', 'plum'],
                ['GET /api/track/open', '1×1 open pixel', 'blue'],
                ['POST /api/sdk/app', 'HMAC-signed SDK events', 'plum'],
                ['POST /api/postback/app', 'App Store install postback', 'violet'],
                ['GET /l/:code', 'Tracked click → /download (legacy /r/:code works)', 'gold'],
                ['GET /join/:code', 'Tracked referral invite → /signup', 'gold'],
                ['POST /api/webhooks', 'Signed partner and moderation webhooks', 'violet'],
                ['POST /api/nowpayments/ipn', 'Payout status callbacks', 'violet'],
              ].map(([endpoint, description, tone]) => (
                <div key={endpoint} className="flex items-start justify-between gap-3 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-[10px] text-slate-300">{endpoint}</p>
                    <p className="text-[10px] text-slate-600">{description}</p>
                  </div>
                  <Badge tone={tone}>{endpoint.split(' ')[0]}</Badge>
                </div>
              ))}
            </div>
          </div>

          <div className="card p-5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-mint-300" />
              <p className="text-sm font-semibold text-white">Idempotency & fraud</p>
            </div>
            <ul className="mt-3 space-y-2 text-[11px] text-slate-500">
              {[
                'Unique (offer_id, external_txn_id) index blocks replay attacks',
                'A replayed or already-credited offer answers "You already completed this offer."',
                'Browser-signed links are bound to the signing account and stop working when it is frozen',
                'Payout overrides capped at $1,000 per postback',
                'Rejected signatures are written to the audit log',
                'Payout requests accept an idempotency key from the client',
                'Daily offers are limited to one credit per UTC day',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-3 w-3 shrink-0 text-mint-400/70" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="card p-5">
            <div className="flex items-center gap-2">
              <Radio className="h-4 w-4 text-gold" />
              <p className="text-sm font-semibold text-white">Delivery guarantees</p>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
              Credits land inside a Postgres transaction: balance, ledger, XP and notification commit atomically. The SSE
              stream then pushes the change to every open dashboard tab within ~2 seconds.
            </p>
            <div className="mt-3 flex gap-2">
              <Badge tone="mint">atomic</Badge>
              <Badge tone="plum">idempotent</Badge>
              <Badge tone="gold">audited</Badge>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
