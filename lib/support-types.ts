import type { WithdrawalView } from './view-types';

export type SupportRole = 'user' | 'mod' | 'owner' | 'admin' | 'system';
export type TicketStatus = 'open' | 'in_progress' | 'waiting_user' | 'resolved' | 'closed';
export type TicketPriority = 'low' | 'normal' | 'high' | 'urgent';
export type MessageType = 'text' | 'internal_note' | 'system_event' | 'context_card';
export type TypingMode = 'reply' | 'internal_note';

export type SupportAttachment = {
  kind?: 'withdrawal' | 'offer' | string;
  id?: string;
  amountCents?: number;
  ticker?: string;
  network?: string;
  status?: string;
  title?: string;
  subtitle?: string;
  url?: string;
  [key: string]: unknown;
};

export type SupportMessage = {
  id: string;
  ticketId: string;
  senderId: string | null;
  senderName: string;
  senderRole: SupportRole | string;
  messageType: MessageType;
  body: string;
  attachments: SupportAttachment[];
  meta?: Record<string, unknown>;
  clientNonce: string | null;
  readAt: string | null;
  createdAt: string;
  /** Client-only optimistic state. */
  optimistic?: 'sending' | 'failed';
};

export type SupportPresence = {
  ticketId: string;
  userId: string;
  userName: string;
  userRole: string;
  isTyping: boolean;
  typingMode: TypingMode;
  lastSeenAt: string;
};

export type SupportTicketSummary = {
  id: string;
  ticketNumber: string;
  subject: string;
  category: string;
  status: TicketStatus;
  priority: TicketPriority;
  userId: string;
  username: string;
  avatarSeed: string;
  userRole: string;
  assignedAgentId: string | null;
  assignedAgentName: string | null;
  assignedAgentRole: string | null;
  linkedWithdrawalId: string | null;
  linkedOfferId: string | null;
  tags: string[];
  firstResponseAt: string | null;
  resolvedAt: string | null;
  lastMessageAt: string;
  lastMessagePreview: string | null;
  unreadByStaff: number;
  unreadByUser: number;
  csatScore: number | null;
  csatComment: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SupportTicketDetail = SupportTicketSummary & {
  messages: SupportMessage[];
  presence: SupportPresence[];
  telemetry?: CustomerTelemetry | null;
  customer?: TicketCustomer | null;
};

export type TicketCustomer = {
  id: string;
  username: string;
  avatarSeed: string;
  role: string;
  status: string;
  createdAt: string;
  lastLoginAt: string | null;
  balanceCents: number;
  lifetimeEarnedCents: number;
  totalCashedOutCents: number;
};

export type CustomerWithdrawal = WithdrawalView;

export type CustomerOffer = {
  id: string;
  offerId: string;
  status: string;
  payoutCents: number;
  startedAt: string;
  completedAt: string | null;
};

export type CustomerTelemetry = {
  customer: TicketCustomer;
  withdrawals: CustomerWithdrawal[];
  offers: CustomerOffer[];
  previousTickets: Array<{ id: string; ticketNumber: string; subject: string; status: string; createdAt: string }>;
};

export type SupportMacro = {
  id: string;
  shortcut: string;
  title: string;
  category: string;
  bodyTemplate: string;
  setStatus: TicketStatus | null;
  updatedAt: string;
};

export type SupportFaq = { q: string; a: string };

export type SupportCategory = { id: string; label: string };

export type SupportConfig = {
  siteName: string;
  categories: SupportCategory[];
  faqs: SupportFaq[];
  /** Dynamic payout facts read from the app's cashout rule and currency list. */
  facts: {
    firstCashoutCents: number;
    laterPercent: number;
    laterFloorCents: number;
    demoEngine: boolean;
    currencies: Array<{ code: string; ticker: string; network: string; feeCents: number; arrivalMinutes: number }>;
  };
};

export type SupportQueueCounts = {
  open: number;
  myChats: number;
  unassigned: number;
  urgent: number;
  resolved: number;
  unread: number;
};

export type StaffAgentOption = { id: string; username: string; role: string };

export type SupportBootstrap = {
  account: {
    id: string;
    username: string;
    role: string;
    avatarSeed: string;
    isStaff: boolean;
    roleLabel: string;
  };
  config: SupportConfig;
  /** Present for staff (owner / admin / mod). */
  staff?: {
    counts: SupportQueueCounts;
    macros: SupportMacro[];
    agents: StaffAgentOption[];
  };
  /** Present for regular users. */
  user?: {
    tickets: SupportTicketSummary[];
    withdrawals: CustomerWithdrawal[];
    offers: CustomerOffer[];
  };
  onlineAgents: number;
};

export type SupportAnalytics = {
  open: number;
  unassigned: number;
  urgent: number;
  resolvedToday: number;
  volume24h: number;
  medianFirstResponseMinutes: number | null;
  medianResolutionMinutes: number | null;
  avgCsat: number | null;
  csatCount: number;
  byCategory: Array<{ category: string; count: number }>;
};

export type SupportStreamEvent =
  | { type: 'ticket_updated'; ticket: SupportTicketSummary }
  | { type: 'new_message'; ticketId: string; message: SupportMessage }
  | { type: 'presence_updated'; ticketId: string | null; presence: SupportPresence[] }
  | { type: 'read_receipt'; ticketId: string; readerId: string; messageIds: string[] }
  | { type: 'heartbeat'; at: string };
