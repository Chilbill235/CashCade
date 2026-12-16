import type { SupportRole, TicketPriority, TicketStatus, TypingMode } from './support-types';

export function isSupportStaffRole(role: string | null | undefined): boolean {
  return role === 'owner' || role === 'admin' || role === 'mod';
}

export function isOwnerOrAdminRole(role: string | null | undefined): boolean {
  return role === 'owner' || role === 'admin';
}

export function supportRoleLabel(role: string | null | undefined): string {
  switch (role) {
    case 'owner':
      return 'Owner';
    case 'admin':
      return 'Admin';
    case 'mod':
      return 'Mod';
    case 'system':
      return 'System';
    default:
      return 'User';
  }
}

export const STATUS_LABEL: Record<string, string> = {
  open: 'Open',
  in_progress: 'In Progress',
  waiting_user: 'Waiting on User',
  resolved: 'Resolved',
  closed: 'Closed',
};

export const STATUS_TONE: Record<string, string> = {
  open: 'border-amber-400/25 bg-amber-400/10 text-amber-300',
  in_progress: 'border-mint-400/25 bg-mint-400/10 text-mint-300',
  waiting_user: 'border-sky-400/25 bg-sky-400/10 text-sky-300',
  resolved: 'border-mint-400/25 bg-mint-400/[0.07] text-mint-200',
  closed: 'border-white/10 bg-white/[0.04] text-slate-400',
};

export const PRIORITY_LABEL: Record<string, string> = {
  low: 'Low',
  normal: 'Normal',
  high: 'High',
  urgent: 'Urgent',
};

export const PRIORITY_TONE: Record<string, string> = {
  low: 'border-white/10 bg-white/[0.03] text-slate-400',
  normal: 'border-white/10 bg-white/[0.04] text-slate-300',
  high: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  urgent: 'border-rose-400/35 bg-rose-500/10 text-rose-300',
};

export const PRIORITY_BAR: Record<string, string> = {
  urgent: 'bg-rose-500',
  high: 'bg-amber-400',
  normal: 'bg-transparent',
  low: 'bg-transparent',
};

export const CATEGORY_LABEL: Record<string, string> = {
  payout: 'Payout',
  offer_dispute: 'Offer',
  offer: 'Offer',
  account_security: 'Security',
  account: 'Security',
  bug_report: 'Bug',
  bug: 'Bug',
  general: 'General',
  other: 'Other',
};

export function categoryLabel(category: string): string {
  return CATEGORY_LABEL[category] ?? category.replace(/_/g, ' ');
}

export const CATEGORY_TONE: Record<string, string> = {
  payout: 'border-sky-400/20 bg-sky-400/[0.07] text-sky-300',
  offer_dispute: 'border-plum-500/25 bg-plum-500/10 text-plum-300',
  offer: 'border-plum-500/25 bg-plum-500/10 text-plum-300',
  account_security: 'border-gold/25 bg-gold/10 text-gold',
  account: 'border-gold/25 bg-gold/10 text-gold',
  bug_report: 'border-amber-400/20 bg-amber-400/[0.07] text-amber-300',
  bug: 'border-amber-400/20 bg-amber-400/[0.07] text-amber-300',
  general: 'border-white/10 bg-white/[0.04] text-slate-300',
  other: 'border-white/10 bg-white/[0.04] text-slate-300',
};

/** Dynamic template variables for canned staff macros. */
export type MacroVars = {
  'user.name': string;
  'user.balance': string;
  'ticket.number': string;
  'agent.name': string;
  'agent.role': string;
  'withdrawal.amount': string;
  'withdrawal.network': string;
  'withdrawal.status': string;
  'site.name': string;
};

export function resolveMacro(template: string, vars: Partial<MacroVars>): string {
  const fallback: Record<string, string> = {
    'user.name': 'there',
    'user.balance': 'your current balance',
    'ticket.number': '—',
    'agent.name': 'Support',
    'agent.role': 'Team',
    'withdrawal.amount': 'the linked withdrawal',
    'withdrawal.network': 'your selected network',
    'withdrawal.status': 'current status',
    'site.name': 'Support',
  };
  return template.replace(/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g, (_, key: string) => {
    const value = (vars as Record<string, string | undefined>)[key];
    return value && value.trim() ? value : (fallback[key] ?? `{{${key}}}`);
  });
}

/** Short relative label for queue timestamps ("1m", "14m", "2h", "3d"). */
export function shortAgo(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return '—';
  const diff = Math.max(0, now - new Date(iso).getTime());
  const minute = 60_000;
  if (diff < minute) return 'now';
  const minutes = Math.floor(diff / minute);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  return `${days}d`;
}

/** Minutes since a timestamp, or null when missing. */
export function minutesSince(iso: string | null | undefined, now = Date.now()): number | null {
  if (!iso) return null;
  const value = new Date(iso).getTime();
  if (!Number.isFinite(value)) return null;
  return Math.max(0, Math.floor((now - value) / 60_000));
}

export function slaTone(minutes: number | null): 'ok' | 'warn' | 'bad' {
  if (minutes == null) return 'ok';
  if (minutes >= 60) return 'bad';
  if (minutes >= 15) return 'warn';
  return 'ok';
}

export function formatDurationMinutes(minutes: number | null | undefined): string {
  if (minutes == null || !Number.isFinite(minutes)) return '—';
  if (minutes < 1) return '<1m';
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  if (hours < 24) return rest ? `${hours}h ${rest}m` : `${hours}h`;
  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h`;
}

export function isStaffRole(value: string): value is Exclude<SupportRole, 'user' | 'system'> {
  return isSupportStaffRole(value);
}

export function normalizeStatus(value: unknown): TicketStatus {
  const raw = typeof value === 'string' ? value : 'open';
  if (raw === 'review') return 'in_progress';
  return (['open', 'in_progress', 'waiting_user', 'resolved', 'closed'].includes(raw) ? raw : 'open') as TicketStatus;
}

export function normalizePriority(value: unknown): TicketPriority {
  const raw = typeof value === 'string' ? value : 'normal';
  return (['low', 'normal', 'high', 'urgent'].includes(raw) ? raw : 'normal') as TicketPriority;
}

export function normalizeTypingMode(value: unknown): TypingMode {
  return value === 'internal_note' ? 'internal_note' : 'reply';
}

export function isTerminalStatus(status: string): boolean {
  return status === 'resolved' || status === 'closed';
}

export function normalizeShortcut(value: string): string {
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9/-]/g, '');
  const withSlash = cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
  return withSlash.slice(0, 40);
}
