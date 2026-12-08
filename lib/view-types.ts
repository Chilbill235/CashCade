import type { CashoutRuleView, LevelInfo, NotificationView, WalletAccount, WalletSnapshot } from './types';

export type WithdrawalView = {
  id: string;
  shortId: string;
  amountCents: number;
  currency: string;
  ticker: string;
  network: string;
  address: string;
  status: string;
  txHash: string | null;
  explorerUrl: string | null;
  cryptoAmount: number | null;
  feeCents: number;
  demo: boolean;
  failureReason: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
};

export type WithdrawalEventView = {
  id: number;
  status: string;
  message: string;
  source: string;
  createdAt: string;
};

export type WithdrawalDetailView = WithdrawalView & {
  events: WithdrawalEventView[];
  nowpaymentsPayoutId: string | null;
  requestedIp: string | null;
  receiptUrl: string | null;
};

export type OfferProgressView = {
  offerId: string;
  status: string;
  startedAt: string;
  completedAt: string | null;
  payoutCents: number;
};

export type LiveContextValue = {
  snapshot: WalletSnapshot;
  balanceCents: number;
  tick: number;
  refresh: () => Promise<void>;
  toast: (message: string, tone?: 'success' | 'error' | 'info') => void;
  connected: boolean;
};

export type { CashoutRuleView, LevelInfo, NotificationView, WalletAccount, WalletSnapshot };
