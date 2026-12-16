'use client';

import { useCallback, useEffect, useState } from 'react';
import { Copy, Loader2, Mail, RotateCcw, Users } from '@/components/icons';
import { AdminEmailPanel } from './admin-email-panel';
import { RelativeTime } from './admin-ui';
import { formatCents } from '@/lib/format';

type CampaignRow = {
  code: string;
  promoType: string;
  amountCents: number;
  subject: string;
  message: string;
  maxClaims: number | null;
  claimsCount: number;
  expiresAt: string | null;
  active: boolean;
  createdAt: string;
};

type EmailSnapshot = {
  optedIn: number;
  activeUsers: number;
  totalUsers: number;
  segments?: { all: number; positiveBalance: number; readyCashout: number; optedIn: number };
  campaigns?: CampaignRow[];
};

export function AdminPromoEmailsTab() {
  const [snapshot, setSnapshot] = useState<EmailSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [prefill, setPrefill] = useState<{ subject: string; message: string }>({ subject: '', message: '' });
  const [editorKey, setEditorKey] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/admin/email', { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.error ?? 'Could not load promo campaign history.');
        return;
      }
      setSnapshot(data as EmailSnapshot);
    } catch {
      setError('Network error while loading promo campaign history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function duplicate(campaign: CampaignRow) {
    setPrefill({ subject: campaign.subject, message: campaign.message });
    setEditorKey((value) => value + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const campaigns = snapshot?.campaigns ?? [];

  return (
    <div className="space-y-4">
      {snapshot && (
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {[
            { label: 'All active users', value: snapshot.segments?.all ?? snapshot.activeUsers, icon: Users, tone: 'text-white' },
            { label: 'Balance above $0', value: snapshot.segments?.positiveBalance ?? 0, icon: Users, tone: 'text-emerald-300' },
            { label: 'Ready for cashout', value: snapshot.segments?.readyCashout ?? 0, icon: Users, tone: 'text-sky-300' },
            { label: 'Promo opted in', value: snapshot.segments?.optedIn ?? snapshot.optedIn, icon: Mail, tone: 'text-violet-300' },
          ].map((item) => (
            <div key={item.label} className="rounded-2xl border border-white/[0.07] bg-[#0E1117] p-3.5">
              <span className="flex items-center justify-between gap-2">
                <span className="label">{item.label}</span>
                <item.icon className="h-4 w-4 text-slate-500" />
              </span>
              <span className={`num mt-2 block text-2xl font-semibold tabular-nums ${item.tone}`}>{item.value}</span>
            </div>
          ))}
        </div>
      )}

      <AdminEmailPanel key={editorKey} initialSubject={prefill.subject} initialMessage={prefill.message} />

      <section className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0E1117]">
        <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.07] px-3.5 py-3">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-violet-500/10 text-violet-300">
            <Mail className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white">Campaign history</p>
            <p className="text-[10px] text-slate-500">Promo reward campaigns written to the database.</p>
          </div>
          <button type="button" onClick={() => void load()} className="btn-ghost btn-sm ml-auto min-h-[40px] text-[11px]">
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
            Reload
          </button>
        </div>
        {error && (
          <p role="alert" className="m-3 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-2.5 text-[11px] text-rose-300">
            {error}
          </p>
        )}
        {loading && campaigns.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading campaigns…
          </div>
        ) : campaigns.length === 0 ? (
          <p className="px-4 py-10 text-center text-xs text-slate-500">
            No campaign history yet. Campaigns appear here once you send a promo email with a claimable reward.
          </p>
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {campaigns.map((campaign) => {
              const expired = campaign.expiresAt ? Date.parse(campaign.expiresAt) <= Date.now() : false;
              return (
                <article key={campaign.code} className="flex flex-wrap items-center gap-3 px-3.5 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-semibold text-white">{campaign.subject || '(no subject)'}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                      <span className="pill border-violet-500/30 bg-violet-500/10 !px-1.5 !py-0.5 !text-[9px] text-violet-300">
                        {campaign.promoType.replace(/_/g, ' ')}
                      </span>
                      <span className="admin-chip !text-[10px] tabular-nums text-emerald-300">
                        {formatCents(campaign.amountCents)}
                      </span>
                      <span className="admin-chip !text-[10px] tabular-nums text-slate-400">
                        {campaign.claimsCount} / {campaign.maxClaims ?? '∞'} claimed
                      </span>
                      <span className={`pill !px-1.5 !py-0.5 !text-[9px] ${campaign.active && !expired ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-white/10 bg-white/[0.04] text-slate-400'}`}>
                        {expired ? 'expired' : campaign.active ? 'active' : 'inactive'}
                      </span>
                      <RelativeTime iso={campaign.createdAt} className="text-slate-500" />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => duplicate(campaign)}
                    className="admin-action admin-action-mint min-h-[40px]"
                  >
                    <Copy className="h-3.5 w-3.5" /> Duplicate into editor
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
