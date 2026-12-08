'use client';

import Link from 'next/link';
import { useState } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { ApprovalActions } from '@/components/auth/approval-actions';
import { NotificationSheet, useLongPress } from '@/components/dashboard/notification-sheet';
import { Badge } from '@/components/ui';
import { LiveTime } from '@/components/ui/live-time';
import type { NotificationView } from '@/lib/types';

const TYPE_STYLES: Record<string, string> = {
  login: 'bg-plum-500/15 text-plum-300',
  cashout: 'bg-mint-400/15 text-mint-300',
  offer: 'bg-sky-400/15 text-sky-300',
  bonus: 'bg-gold/15 text-gold',
  system: 'bg-white/[0.06] text-slate-300',
  marketing: 'bg-white/[0.06] text-slate-300',
};

/**
 * One notification row shared by the bell popover (`compact`) and the
 * notification center. Tapping opens it; the ••• button or a press-and-hold
 * opens its actions, which is the only reliable way to reach them on phones
 * whose OS notifications do not render action buttons.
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
  const [sheetOpen, setSheetOpen] = useState(false);
  const longPress = useLongPress(() => setSheetOpen(true));
  const unread = !notification.readAt;

  function handleOpen() {
    onOpen?.();
    if (!unread) return;
    // Opening a notification is an implicit read; the bell badge follows on the
    // next snapshot refresh, so it is not awaited.
    fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ids: [notification.id] }),
    }).catch(() => undefined);
  }

  const content = (
    <>
      <span
        className={`mt-0.5 grid shrink-0 place-items-center rounded-lg text-xs font-semibold ${
          compact ? 'h-7 w-7' : 'h-8 w-8'
        } ${TYPE_STYLES[notification.type] ?? TYPE_STYLES.system}`}
      >
        {notification.icon ?? notification.type.slice(0, 1).toUpperCase()}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className={`truncate font-medium text-white ${compact ? 'text-xs' : 'text-sm'}`}>{notification.title}</p>
          {unread && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-mint-400" />}
          {!compact && notification.priority === 'high' && <Badge tone="coral">priority</Badge>}
        </div>
        <p
          className={`mt-0.5 text-slate-400 ${
            compact ? 'line-clamp-2 text-[11px] leading-relaxed' : 'text-xs leading-relaxed'
          }`}
        >
          {notification.body}
        </p>
        <p className="mt-1 text-[10px] text-slate-600">
          <LiveTime iso={notification.createdAt} />
        </p>
      </div>
    </>
  );

  return (
    <>
      <div
        {...longPress}
        className={`flex items-start gap-2 px-4 transition hover:bg-white/[0.03] ${compact ? 'py-3' : 'py-4'} ${
          notification.readAt ? 'opacity-70' : ''
        }`}
      >
        {notification.url ? (
          <Link href={notification.url} onClick={handleOpen} className="flex min-w-0 flex-1 gap-3">
            {content}
          </Link>
        ) : (
          <div className="flex min-w-0 flex-1 gap-3">{content}</div>
        )}
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          aria-label={`Actions for ${notification.title}`}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-600 transition hover:bg-white/[0.06] hover:text-white"
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </div>

      {/* Sign-in approvals are actionable in place — the push button may not
          exist on this device (iOS renders no action buttons at all). */}
      {notification.approvalId && (
        <div className={`px-4 pb-3 ${compact ? 'pl-[3.5rem]' : 'pl-[3.75rem]'}`}>
          <ApprovalActions approvalId={notification.approvalId} compact onResolved={() => onChanged?.()} />
        </div>
      )}

      {sheetOpen && (
        <NotificationSheet notification={notification} onClose={() => setSheetOpen(false)} onChanged={onChanged} />
      )}
    </>
  );
}
