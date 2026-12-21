'use client';

import Link from 'next/link';
import { useState } from 'react';
import { MoreHorizontal } from '@/components/icons';
import {
  BadgeDollarSign,
  Bell,
  Crown,
  Flame,
  Headset,
  ShieldAlert,
  Wallet,
} from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { ApprovalActions } from '@/components/auth/approval-actions';
import { NotificationSheet, useLongPress } from '@/components/dashboard/notification-sheet';
import {
  actionClass,
  buildNotificationActions,
  CATEGORY_LABEL,
  CATEGORY_TILE,
  notificationCategory,
  type NotificationCategory,
} from '@/lib/notification-ui';
import { LiveTime } from '@/components/ui/live-time';
import { formatDateTime } from '@/lib/format';
import type { NotificationView } from '@/lib/types';

const CATEGORY_ICON: Record<NotificationCategory, typeof Bell> = {
  security: ShieldAlert,
  payout: Wallet,
  offer: BadgeDollarSign,
  support: Headset,
  staff: Crown,
  quest: Flame,
  general: Bell,
};

/**
 * One notification row shared by the bell popover (`compact`) and the
 * notification center. Everything after the icon lives in a single content
 * column, so title, body, live time and action buttons always line up on both
 * phones and desktop. Tapping opens it; the ••• button or a press-and-hold
 * opens its actions.
 */
export function NotificationRow({
  notification,
  compact = false,
  onOpen,
  onChanged,
}: {
  notification: NotificationView;
  compact?: boolean;
  onOpen?: () => void;
  onChanged?: () => void;
}) {
  const { refresh } = useLive();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [acting, setActing] = useState<string | null>(null);
  const longPress = useLongPress(() => setSheetOpen(true));
  const unread = !notification.readAt;
  const category = notificationCategory({
    type: notification.type,
    title: notification.title,
    url: notification.url,
    approvalId: notification.approvalId,
  });
  const CategoryIcon = CATEGORY_ICON[category];
  const actions = buildNotificationActions({
    type: notification.type,
    title: notification.title,
    url: notification.url,
    approvalId: notification.approvalId,
    readAt: notification.readAt,
  });

  async function acknowledge() {
    setActing('ack');
    try {
      await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ids: [notification.id] }),
      }).catch(() => undefined);
      await refresh();
      onChanged?.();
    } finally {
      setActing(null);
    }
  }

  // Opening a notification is an implicit read. Refresh here so the dot and
  // the bell badge clear immediately instead of on a later poll.
  function markRead() {
    if (!unread) return;
    fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({ ids: [notification.id] }),
    })
      .catch(() => undefined)
      .finally(() => {
        void refresh();
        onChanged?.();
      });
  }

  function handleOpen() {
    onOpen?.();
    markRead();
  }

  const textContent = (
    <>
      <span
        className={`grid shrink-0 place-items-center rounded-xl border shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] ${
          compact ? 'h-9 w-9' : 'h-10 w-10'
        } ${CATEGORY_TILE[category]}`}
      >
        <CategoryIcon className={compact ? 'h-[16px] w-[16px]' : 'h-[18px] w-[18px]'} />
      </span>
      <span className="block min-w-0 flex-1">
        <span className="flex items-start gap-2">
          <span
            className={`min-w-0 flex-1 break-words font-semibold leading-snug text-white ${
              compact ? 'text-[12.5px]' : 'text-[13.5px]'
            }`}
          >
            {notification.title}
          </span>
          {unread && (
            <span
              aria-label="Unread"
              className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]"
            />
          )}
        </span>
        <span
          className={`mt-0.5 block break-words text-slate-400 ${
            compact ? 'line-clamp-2 text-[11.5px] leading-relaxed' : 'text-[12.5px] leading-relaxed'
          }`}
        >
          {notification.body}
        </span>
        <span
          suppressHydrationWarning
          className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10.5px] tabular-nums text-slate-500"
          title={`Exact time: ${formatDateTime(notification.createdAt)}`}
        >
          <span className="rounded-md border border-white/[0.06] bg-white/[0.03] px-1.5 py-0.5 font-semibold uppercase tracking-[0.08em] text-slate-400">
            {CATEGORY_LABEL[category]}
          </span>
          <span className="font-medium text-slate-400">
            <LiveTime iso={notification.createdAt} />
          </span>
          {!compact && <span className="text-slate-600">· {formatDateTime(notification.createdAt)}</span>}
        </span>
      </span>
    </>
  );

  const actionsBlock =
    notification.approvalId && !notification.readAt ? (
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <ApprovalActions approvalId={notification.approvalId} compact onResolved={() => onChanged?.()} />
      </div>
    ) : !notification.approvalId && actions.length > 0 ? (
      <div
        className={`mt-3 grid gap-2 ${
          actions.length === 1 ? 'grid-cols-1' : compact ? 'grid-cols-2' : 'grid-cols-2 sm:flex sm:flex-wrap'
        }`}
      >
        {actions.map((action) =>
          action.href ? (
            <Link
              key={action.key}
              href={action.href}
              onClick={handleOpen}
              className={`inline-flex min-h-9 items-center justify-center rounded-lg border px-3 text-center text-[11.5px] font-semibold leading-tight transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 ${actionClass(
                action.tone,
              )}`}
            >
              {action.label}
            </Link>
          ) : (
            <button
              key={action.key}
              type="button"
              onClick={() => void acknowledge()}
              disabled={acting !== null}
              className={`inline-flex min-h-9 items-center justify-center rounded-lg border px-3 text-center text-[11.5px] font-semibold leading-tight transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 disabled:opacity-50 ${actionClass(
                action.tone,
              )}`}
            >
              {acting === 'ack' ? 'Saving…' : action.label}
            </button>
          ),
        )}
      </div>
    ) : null;

  // Action buttons line up under the text column, not under the icon.
  const actionsInset = compact ? 'pl-12' : 'pl-[4.5rem]';

  return (
    <>
      <div
        {...longPress}
        data-unread={unread ? 'true' : 'false'}
        className={`relative transition ${
          compact
            ? `rounded-2xl border px-3 py-3 ${
                unread
                  ? 'border-emerald-400/20 bg-gradient-to-br from-emerald-400/[0.10] via-emerald-400/[0.035] to-transparent shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]'
                  : 'border-white/[0.06] bg-white/[0.022] hover:border-white/[0.12] hover:bg-white/[0.04]'
              }`
            : unread
              ? 'bg-emerald-400/[0.045] shadow-[inset_2px_0_0_0_rgba(52,211,153,0.65)]'
              : 'hover:bg-white/[0.025]'
        } ${compact ? '' : 'px-4 py-4'}`}
      >
        <div className="flex items-start gap-3">
          {notification.url ? (
            <Link
              href={notification.url}
              onClick={handleOpen}
              className={`flex min-w-0 flex-1 items-start gap-3 rounded-xl transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 ${
                unread ? '' : 'opacity-80 hover:opacity-100'
              }`}
            >
              {textContent}
            </Link>
          ) : (
            // A notification without a deep link used to be a dead tap. It now
            // opens its own actions instead.
            <button
              type="button"
              onClick={() => {
                // Mark read in place, but do not fire `onOpen`: inside the bell
                // popover that closes the parent and would unmount this sheet.
                markRead();
                setSheetOpen(true);
              }}
              aria-label={`Open actions for ${notification.title}`}
              className={`flex min-w-0 flex-1 items-start gap-3 rounded-xl text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 ${
                unread ? '' : 'opacity-80 hover:opacity-100'
              }`}
            >
              {textContent}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (unread) markRead();
              setSheetOpen(true);
            }}
            aria-label={`Actions for ${notification.title}`}
            className="-mr-0.5 -mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl text-slate-500 transition hover:bg-white/[0.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </div>

        {actionsBlock && <div className={`${actionsInset} ${compact ? 'pr-0' : 'pr-4'}`}>{actionsBlock}</div>}
      </div>

      {sheetOpen && (
        <NotificationSheet notification={notification} onClose={() => setSheetOpen(false)} onChanged={onChanged} />
      )}
    </>
  );
}
