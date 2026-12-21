'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bell,
  Check,
  ChevronRight,
  Loader2,
  ShieldAlert,
  ShieldX,
  Smartphone,
  X,
} from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { LiveTime } from '@/components/ui/live-time';
import {
  buildNotificationActions,
  CATEGORY_LABEL,
  CATEGORY_TILE,
  notificationCategory,
  actionClass,
} from '@/lib/notification-ui';

type PendingApproval = {
  id: string;
  label: string;
  ip: string | null;
  createdAt: string;
  expiresAt: string;
};

type SheetState =
  | {
      mode: 'approval';
      approvalId: string;
      fallbackTitle?: string;
      fallbackBody?: string;
      url?: string;
    }
  | {
      mode: 'notification';
      title: string;
      body?: string;
      kind?: string;
      type?: string;
      url?: string;
      notificationId?: string | null;
    }
  | null;

async function callApi(url: string, init: RequestInit, fallback: string) {
  const response = await fetch(url, init);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error ?? fallback);
  return data;
}

export function GlobalNotificationActionSheet() {
  const { refresh, toast } = useLive();
  const [mounted, setMounted] = useState(false);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [approval, setApproval] = useState<PendingApproval | null>(null);
  const [approvalLoaded, setApprovalLoaded] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [settled, setSettled] = useState<'approved' | 'denied' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const clearQuery = useCallback(() => {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('notifModal') || url.searchParams.has('requestId')) {
        url.searchParams.delete('notifModal');
        url.searchParams.delete('requestId');
        url.searchParams.delete('kind');
        window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const close = useCallback(() => {
    setSheet(null);
    setError(null);
    setBusy(null);
    setSettled(null);
    clearQuery();
  }, [clearQuery]);

  const openFromUrl = useCallback(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const modal = params.get('notifModal');
      if (!modal) return;
      const requestId = params.get('requestId');
      if (modal === 'security_approval' && requestId) {
        setSettled(null);
        setApproval(null);
        setApprovalLoaded(false);
        setSheet({ mode: 'approval', approvalId: requestId });
        return;
      }
      setSheet({
        mode: 'notification',
        title: params.get('title') || 'Notification',
        body: params.get('body') || undefined,
        kind: modal,
        type: modal,
        url: params.get('url') || undefined,
        notificationId: requestId,
      });
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    setMounted(true);
    openFromUrl();
    window.addEventListener('popstate', openFromUrl);
    window.addEventListener('cashcade:notif-modal', openFromUrl);
    return () => {
      window.removeEventListener('popstate', openFromUrl);
      window.removeEventListener('cashcade:notif-modal', openFromUrl);
    };
  }, [openFromUrl]);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type !== 'SW_OPEN_ACTION_SHEET') return;
      const payload = event.data.payload ?? {};
      if (payload.approvalId) {
        setSettled(null);
        setApproval(null);
        setApprovalLoaded(false);
        setSheet({
          mode: 'approval',
          approvalId: String(payload.approvalId),
          fallbackTitle: typeof payload.title === 'string' ? payload.title : undefined,
          url: typeof payload.url === 'string' ? payload.url : undefined,
        });
        return;
      }
      if (payload.url || payload.title) {
        setSheet({
          mode: 'notification',
          title: typeof payload.title === 'string' ? payload.title : 'Notification',
          body: typeof payload.body === 'string' ? payload.body : undefined,
          kind: typeof payload.kind === 'string' ? payload.kind : undefined,
          type: typeof payload.kind === 'string' ? payload.kind : undefined,
          url: typeof payload.url === 'string' ? payload.url : undefined,
          notificationId: typeof payload.notificationId === 'string' ? payload.notificationId : null,
        });
      }
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, []);

  useEffect(() => {
    if (!sheet) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') close();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [sheet, close]);

  // Fetch the pending approval details for the deep-linked request.
  useEffect(() => {
    if (!sheet || sheet.mode !== 'approval') return;
    let active = true;
    setApprovalLoaded(false);
    setApproval(null);
    fetch('/api/auth/approvals', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : { approvals: [] }))
      .then((data) => {
        if (!active) return;
        const match = (data.approvals ?? []).find((item: PendingApproval) => item.id === sheet.approvalId) ?? null;
        setApproval(match);
        setApprovalLoaded(true);
      })
      .catch(() => {
        if (active) setApprovalLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [sheet]);

  useEffect(() => {
    if (!sheet || sheet.mode !== 'approval') return;
    const onResolved = (event: Event) => {
      const detail = (event as CustomEvent<{ id?: string | null; status?: string }>).detail;
      if (!detail?.id || detail.id !== sheet.approvalId) return;
      if (!settled) {
        setApproval(null);
        toast('This sign-in request was already decided on another device.', 'info');
        close();
      }
    };
    window.addEventListener('cashcade:approval-resolved', onResolved);
    return () => window.removeEventListener('cashcade:approval-resolved', onResolved);
  }, [sheet, settled, toast, close]);

  async function decide(decision: 'approve' | 'deny') {
    if (!sheet || sheet.mode !== 'approval') return;
    setBusy(decision);
    setError(null);
    try {
      const data = await callApi(
        '/api/auth/approvals',
        {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ id: sheet.approvalId, decision }),
        },
        'This sign-in request can no longer be confirmed.',
      );
      const status = data.status === 'denied' ? 'denied' : 'approved';
      setSettled(status);
      toast(
        status === 'approved'
          ? 'Sign-in approved. The other device is unlocking now.'
          : 'Sign-in denied. The other device stays signed out.',
        status === 'approved' ? 'success' : 'info',
      );
      window.dispatchEvent(
        new CustomEvent('cashcade:approval-resolved', { detail: { id: sheet.approvalId, status } }),
      );
      void refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(null);
    }
  }

  async function markRead(notificationId: string) {
    try {
      await callApi(
        '/api/notifications',
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ ids: [notificationId] }),
        },
        'Could not mark it read.',
      );
      void refresh();
    } catch {
      /* non-blocking */
    }
  }

  const notificationActions = useMemo(() => {
    if (!sheet || sheet.mode !== 'notification') return [];
    return buildNotificationActions({
      type: sheet.type,
      kind: sheet.kind,
      title: sheet.title,
      url: sheet.url,
    });
  }, [sheet]);

  if (!mounted || !sheet) return null;

  const category = sheet.mode === 'notification'
    ? notificationCategory({ type: sheet.type, kind: sheet.kind, title: sheet.title, url: sheet.url })
    : 'security';
  const tile = CATEGORY_TILE[category];

  return createPortal(
    <div
      className="fixed inset-0 z-[var(--z-modal)] flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={sheet.mode === 'approval' ? 'Approve sign-in' : sheet.title}
    >
      <button
        type="button"
        aria-label="Close dialog"
        onClick={close}
        className="absolute inset-0 bg-black/75 backdrop-blur-sm"
      />
      <div className="notification-scroll relative w-full max-h-[92dvh] animate-sheet-up overflow-y-auto overscroll-contain rounded-t-[28px] border-t border-white/[0.12] bg-gradient-to-b from-[#0c1018] to-[#080b12] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-[0_-30px_90px_-20px_rgba(0,0,0,1)] sm:max-w-[27rem] sm:animate-pop-in sm:rounded-[26px] sm:border sm:border-white/[0.11] sm:p-5 sm:pb-5 sm:shadow-[0_32px_90px_-20px_rgba(0,0,0,1)]">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/15 sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl border ${tile}`}>
              {sheet.mode === 'approval' ? <ShieldAlert className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                {sheet.mode === 'approval' ? 'SECURITY APPROVAL' : CATEGORY_LABEL[category]}
              </p>
              <h2 className="mt-0.5 text-base font-bold tracking-tight text-white">
                {sheet.mode === 'approval'
                  ? settled
                    ? settled === 'approved'
                      ? 'Sign-in approved'
                      : 'Sign-in denied'
                    : 'Approve this sign-in?'
                  : sheet.title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-white/[0.07] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {sheet.mode === 'approval' ? (
          <div className="mt-4 space-y-4">
            {settled ? (
              <div
                role="status"
                className={`rounded-2xl border px-4 py-5 text-center ${
                  settled === 'approved'
                    ? 'border-emerald-500/30 bg-emerald-500/[0.08]'
                    : 'border-rose-500/30 bg-rose-500/[0.08]'
                }`}
              >
                <span
                  className={`mx-auto grid h-12 w-12 place-items-center rounded-full ${
                    settled === 'approved' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'
                  }`}
                >
                  {settled === 'approved' ? <Check className="h-6 w-6" /> : <ShieldX className="h-6 w-6" />}
                </span>
                <p className={`mt-3 text-sm font-bold ${settled === 'approved' ? 'text-emerald-300' : 'text-rose-300'}`}>
                  {settled === 'approved' ? '✓ Approved' : '✕ Denied'}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  {settled === 'approved'
                    ? 'The other device is unlocking now and will finish signing in on its own.'
                    : 'The other device stays signed out. Nothing was shared with it.'}
                </p>
              </div>
            ) : !approvalLoaded ? (
              <div className="flex items-center justify-center gap-2 rounded-2xl border border-white/[0.07] bg-white/[0.02] py-8 text-xs text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading sign-in request…
              </div>
            ) : approval ? (
              <>
                <div className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.07] p-4">
                  <div className="flex items-start gap-3">
                    <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-white">{approval.label}</p>
                      <p className="mt-1 break-words text-[11px] leading-relaxed text-slate-400">
                        {approval.ip ? `IP ${approval.ip}` : 'IP not recorded'} · <LiveTime iso={approval.createdAt} /> ·
                        expires <LiveTime iso={approval.expiresAt} />
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 text-[11px] leading-relaxed text-amber-200/80">
                    Only approve if this was you signing in on the other device. Denying blocks that browser.
                  </p>
                </div>

                {error && <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">{error}</p>}

                <div className="grid gap-2.5">
                  <button
                    type="button"
                    onClick={() => void decide('approve')}
                    disabled={busy !== null}
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-400 px-4 text-sm font-extrabold text-[#04130D] transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 active:scale-[0.99] disabled:opacity-60"
                  >
                    {busy === 'approve' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                    ✓ Approve Sign-In
                  </button>
                  <button
                    type="button"
                    onClick={() => void decide('deny')}
                    disabled={busy !== null}
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/[0.08] px-4 text-sm font-semibold text-rose-300 transition hover:bg-rose-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60 active:scale-[0.99] disabled:opacity-60"
                  >
                    {busy === 'deny' ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldX className="h-4 w-4" />}
                    ✕ Deny &amp; Block
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4 text-xs leading-relaxed text-slate-400">
                  This sign-in request is no longer waiting for approval. It may have expired, or it was already decided
                  on another device.
                </div>
                <button
                  type="button"
                  onClick={close}
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-sm font-semibold text-white"
                >
                  Close
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {sheet.body && <p className="break-words text-[13px] leading-relaxed text-slate-300">{sheet.body}</p>}
            {notificationActions.length > 0 && (
              <div className="grid gap-2">
                {notificationActions.map((action) =>
                  action.href ? (
                    <Link
                      key={action.key}
                      href={action.href}
                      onClick={() => {
                        if (action.intent === 'mark_read' && sheet.notificationId) void markRead(sheet.notificationId);
                        close();
                      }}
                      className={`inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border px-4 text-[12.5px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 ${actionClass(action.tone)}`}
                    >
                      {action.label}
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Link>
                  ) : (
                    <button
                      key={action.key}
                      type="button"
                      onClick={() => {
                        if (action.intent === 'mark_read' && sheet.notificationId) void markRead(sheet.notificationId);
                        close();
                      }}
                      className={`inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border px-4 text-[12.5px] font-semibold transition ${actionClass(action.tone)}`}
                    >
                      {action.label}
                    </button>
                  ),
                )}
              </div>
            )}
            <Link
              href="/dashboard/notifications"
              onClick={close}
              className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.07] bg-white/[0.02] text-[12px] font-semibold text-slate-300 transition hover:border-white/20 hover:text-white"
            >
              Open notification center <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
