export type NotificationCategory = 'security' | 'payout' | 'offer' | 'support' | 'staff' | 'quest' | 'general';

export type NotificationAction = {
  key: string;
  label: string;
  href?: string;
  intent?: 'approve' | 'deny' | 'mark_read';
  tone: 'primary' | 'secondary' | 'danger' | 'ghost';
};

export const CATEGORY_LABEL: Record<NotificationCategory, string> = {
  security: 'SECURITY',
  payout: 'PAYOUT',
  offer: 'OFFER',
  support: 'SUPPORT',
  staff: 'STAFF',
  quest: 'REWARD',
  general: 'UPDATE',
};

/** Color classes for category artwork tiles (static strings for Tailwind). */
export const CATEGORY_TILE: Record<NotificationCategory, string> = {
  security: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  payout: 'border-teal-500/30 bg-teal-500/10 text-teal-300',
  offer: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
  support: 'border-violet-500/30 bg-violet-500/10 text-violet-300',
  staff: 'border-yellow-500/30 bg-yellow-500/10 text-yellow-300',
  quest: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
  general: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
};

export function notificationCategory(input: {
  type?: string | null;
  kind?: string | null;
  title?: string | null;
  url?: string | null;
  approvalId?: string | null;
}): NotificationCategory {
  if (input.approvalId) return 'security';
  const haystack = `${input.type ?? ''} ${input.kind ?? ''} ${input.title ?? ''} ${input.url ?? ''}`.toLowerCase();
  if (/approval|login|security|password|2fa|totp|session/.test(haystack)) return 'security';
  if (/cashout|payout|withdraw|receipt/.test(haystack)) return 'payout';
  if (/support|ticket|reply|message/.test(haystack)) return 'support';
  if (/staff|owner|admin|fraud|queue/.test(haystack)) return 'staff';
  if (/offer|credit|postback/.test(haystack)) return 'offer';
  if (/bonus|quest|reward|streak|referral/.test(haystack)) return 'quest';
  return 'general';
}

export function buildNotificationActions(input: {
  type?: string | null;
  kind?: string | null;
  title?: string | null;
  url?: string | null;
  approvalId?: string | null;
  readAt?: string | null;
}): NotificationAction[] {
  if (input.approvalId) {
    if (input.readAt) return [];
    return [
      { key: 'approve', label: '✓ Approve', intent: 'approve', tone: 'primary' },
      { key: 'deny', label: '✕ Deny', intent: 'deny', tone: 'danger' },
    ];
  }
  const category = notificationCategory(input);
  const url = input.url || undefined;
  switch (category) {
    case 'security':
      return [
        { key: 'sessions', label: 'Review Sessions', href: '/dashboard/security#active-sessions', tone: 'secondary' },
        { key: 'secure', label: 'Secure Account', href: '/dashboard/security', tone: 'danger' },
      ];
    case 'payout':
      return [{ key: 'receipt', label: 'View Receipt', href: url || '/dashboard/withdrawals', tone: 'primary' }];
    case 'offer':
      return [
        { key: 'cashout', label: 'Cash Out', href: '/dashboard/cashout', tone: 'primary' },
        { key: 'activity', label: 'View Activity', href: '/dashboard/activity', tone: 'ghost' },
      ];
    case 'support':
      return [{ key: 'reply', label: 'Reply Now', href: url || '/dashboard/support', tone: 'primary' }];
    case 'staff':
      return [
        { key: 'inspect', label: 'Inspect Now', href: url || '/dashboard/admin', tone: 'primary' },
        ...(input.readAt ? [] : [{ key: 'ack', label: 'Acknowledge', intent: 'mark_read' as const, tone: 'ghost' as const }]),
      ];
    case 'quest':
      return [{ key: 'rewards', label: 'View Rewards', href: url || '/dashboard/rewards', tone: 'primary' }];
    default:
      return [{ key: 'open', label: 'View Details', href: url || '/dashboard/notifications', tone: 'secondary' }];
  }
}

export function actionClass(tone: NotificationAction['tone']): string {
  if (tone === 'primary') {
    return 'bg-gradient-to-r from-emerald-400 to-teal-400 text-[#04130D] hover:brightness-110 border-transparent';
  }
  if (tone === 'danger') {
    return 'border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/15';
  }
  if (tone === 'secondary') {
    return 'border-white/10 bg-white/[0.05] text-slate-200 hover:border-emerald-500/35 hover:text-emerald-300';
  }
  return 'border-white/[0.07] bg-transparent text-slate-400 hover:text-white';
}
