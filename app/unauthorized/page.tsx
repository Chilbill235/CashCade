import type { Metadata } from 'next';
import { ErrorScreen } from '@/components/errors/error-screen';

export const metadata: Metadata = { title: '401 · Sign in required', robots: { index: false, follow: false } };

export default function UnauthorizedPage() {
  return (
    <ErrorScreen
      code="401"
      tone="gold"
      title="Please sign in to continue"
      description="This page needs an active Cashcade session. Sign in and we will take you back to your dashboard."
      primary={{ href: '/login', label: 'Sign in' }}
      secondary={{ href: '/', label: 'Home' }}
    />
  );
}
