'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ExternalLink, Loader2, ShieldX, Trash2, X } from '@/components/icons';

function ArrowRightGlyph() {
  return <span aria-hidden="true">→</span>;
}
import { useLive } from '@/components/live-provider';
import { formatDateTime } from '@/lib/format';
import { LiveTime } from '@/components/ui/live-time';
import type { NotificationView } from '@/lib/types';

/**
 * Press-and-hold support for touch screens: holding a notification opens its
 * actions. Right-click does the same with a mouse. A completed long-press
 * swallows the follow-up click so the row does not navigate as well.
 */
export function useLongPress(onLongPress: () => void, delay = 450) {
  const timer = useRef<number | null>(null);
  const fired = useRef(false);
  const origin = useRef<{ x: number; y: number } | null>(null);

  const clear = useCallback(() => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    origin.current = null;
  }, []);

  useEffect(() => clear, [clear]);

  return {
    onPointerDown(event: React.PointerEvent) {
      // Mouse users get the right-click menu instead.
      if (event.pointerType === 'mouse') return;
      clear();
      fired.current = false;
      origin.current = { x: event.clientX, y: event.clientY };
      timer.current = window.setTimeout(() => {
        timer.current = null;
        fired.current = true;
        onLongPress();
      }, delay);
    },
    onPointerMove(event: React.PointerEvent) {
      if (!origin.current) return;
      // Sliding a finger is a scroll, not a long press.
      if (Math.abs(event.clientX - origin.current.x) > 10 || Math.abs(event.clientY - origin.current.y) > 10) {
        clear();
      }
    },
    onPointerUp: clear,
    onPointerCancel: clear,
    onPointerLeave: clear,
    onContextMenu(event: React.MouseEvent) {
      event.preventDefault();
      onLongPress();
    },
    onClickCapture(event: React.MouseEvent) {
      if (!fired.current) return;
      fired.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}

async function callApi(url: string, init: RequestInit, fallback: string) {
  const response = await fetch(url, init);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error ?? fallback);
  return data;
}

/**
 * Bottom sheet on phones, centred dialog on desktop. It is also the fallback
 * for platforms whose OS notifications ignore action buttons (iOS), so every
 * notification keeps a working approve / mark-read / delete path in-app.
 */
export function NotificationSheet({
  notification,
  onClose,
  onChanged,
}: {
  notification: NotificationView;
  onClose: () => void;
  onChanged?: () => void;
}) {
  const { refresh, toast } = useLive();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function run(id: string, task: () => Promise<void>) {
    setBusy(id);
    setError(null);
    try {
      await task();
      await refresh();
      onChanged?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(null);
    }
  }

  const markRead = () =>
    run('read', async () => {
      await callApi(
        '/api/notifications',
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ ids: [notification.id] }),
        },
        'Could not mark it read.',
      );
      toast('Marked as read.', 'success');
    });

  const remove = () =>
    run('delete', async () => {
      await callApi(
        '/api/notifications',
        {
          method: 'DELETE',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ ids: [notification.id] }),
        },
        'Could not delete that notification.',
      );
      toast('Notification deleted.', 'info');
    });

  const decide = (decision: 'approve' | 'deny') =>
    run(decision, async () => {
      await callApi(
        '/api/auth/approvals',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ id: notification.approvalId, decision }),
        },
        'This sign-in request can no longer be confirmed.',
      );
      toast(
        decision === 'approve' ? 'Sign-in approved on this device.' : 'Sign-in denied.',
        decision === 'approve' ? 'success' : 'info',
      );
      window.dispatchEvent(new CustomEvent('cashcade:approval'));
    });

  const rowClass =
    'flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 text-xs font-medium text-slate-200 transition hover:border-white/20 hover:bg-white/[0.06] disabled:opacity-50';
  const primaryLabel =
    notification.type === 'cashout'
      ? 'Track payout'
      : notification.type === 'offer'
        ? 'View credit'
        : notification.type === 'login'
          ? 'Review session'
          : 'Open notification';

  // Portalled to the body so the header's stacking context and the bell
  // popover's clipped scroll area cannot trap or clip the sheet.
  return createPortal(
    <div
      data-notification-sheet=""
      className="fixed inset-0 z-[var(--z-modal)]"
      role="dialog"
      aria-modal="true"
      aria-label={`Actions for ${notification.title}`}
    >
      <button type="button" className="absolute inset-0 bg-ink-950/75 backdrop-blur-sm" onClick={onClose} aria-label="Close actions" />
      <div className="absolute inset-x-0 bottom-0 max-h-[85dvh] animate-sheet-up overflow-y-auto overscroll-contain rounded-t-3xl border-t border-white/10 bg-ink-900 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:inset-x-auto sm:left-1/2 sm:top-1/2 sm:max-h-[min(85dvh,34rem)] sm:w-[23rem] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:border sm:pb-4">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/15 sm:hidden" />

        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white">{notification.title}</p>
            <p className="mt-1 line-clamp-3 text-[11px] leading-relaxed text-slate-400">{notification.body}</p>
            <p className="mt-1 text-[10px] text-slate-600">
              {formatDateTime(notification.createdAt)} · <LiveTime iso={notification.createdAt} />
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-slate-500 transition hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Already decided (the resolve marks the inbox copy read) — do not
            offer a second Approve on a used request. */}
        {notification.approvalId && !notification.readAt && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void decide('approve')}
              disabled={busy !== null}
              className="btn-primary btn-sm justify-center"
            >
              {busy === 'approve' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
              Approve
            </button>
            <button
              type="button"
              onClick={() => void decide('deny')}
              disabled={busy !== null}
              className="btn-ghost btn-sm justify-center border-coral/30 text-coral"
            >
              {busy === 'deny' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldX className="h-3.5 w-3.5" />}
              Deny
            </button>
          </div>
        )}

        <div className="mt-3 space-y-1.5">
          {/* The two action buttons mirrored from the OS notification. iPhone
              Safari ignores notification actions, so tapping the push opens
              this sheet with the same primary action + "Got it". */}
          {notification.url && !notification.readAt ? (
            <div className="grid grid-cols-2 gap-2">
              <Link
                href={notification.url}
                onClick={() => {
                  fetch('/api/notifications', {
                    method: 'PATCH',
                    headers: { 'content-type': 'application/json' },
                    body: JSON.stringify({ ids: [notification.id] }),
                  })
                    .catch(() => undefined)
                    .finally(() => {
                      onClose();
                      void refresh();
                    });
                }}
                className="btn-primary btn-sm min-h-11 justify-center"
              >
                {primaryLabel}
                <ArrowRightGlyph />
              </Link>
              <button
                type="button"
                onClick={() => void markRead()}
                disabled={busy !== null}
                className="btn-ghost btn-sm min-h-11 justify-center"
              >
                {busy === 'read' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5 text-mint-300" />}
                Got it
              </button>
            </div>
          ) : notification.url ? (
            <Link href={notification.url} onClick={onClose} className={rowClass}>
              <ExternalLink className="h-3.5 w-3.5 text-mint-300" />
              {primaryLabel}
            </Link>
          ) : null}
          {!notification.readAt && !notification.url && (
            <button type="button" onClick={() => void markRead()} disabled={busy !== null} className={rowClass}>
              {busy === 'read' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5 text-slate-400" />}
              Got it · Mark as read
            </button>
          )}
          <button
            type="button"
            onClick={() => void remove()}
            disabled={busy !== null}
            className={`${rowClass} border-coral/25 text-coral hover:border-coral/40 hover:bg-coral/10`}
          >
            {busy === 'delete' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
            Delete notification
          </button>
        </div>

        {error && <p className="mt-2 rounded-lg border border-coral/25 bg-coral/10 px-2.5 py-2 text-[11px] text-coral">{error}</p>}

        <p className="mt-3 text-center text-[10px] leading-relaxed text-slate-600">
          Tip: on a phone, press and hold any notification to open these actions.
        </p>
      </div>
    </div>,
    document.body,
  );
}
