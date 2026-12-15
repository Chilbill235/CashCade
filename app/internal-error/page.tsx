import type { Metadata } from 'next';
import { ErrorScreen } from '@/components/errors/error-screen';

export const metadata: Metadata = { title: '500 · Server error', robots: { index: false, follow: false } };

export default function InternalErrorPage() {
  return (
    <ErrorScreen
      code="500"
      tone="coral"
      title="Something failed on our side"
      description="Your account, balance and payouts are stored safely. Retry the page or return to the dashboard."
      primary={{ href: '/dashboard', label: 'Back to dashboard' }}
      secondary={{ href: '/', label: 'Home' }}
    />
  );
}
