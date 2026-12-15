import type { Metadata } from 'next';
import { ErrorScreen } from '@/components/errors/error-screen';

export const metadata: Metadata = { title: '429 · Too many requests', robots: { index: false, follow: false } };

export default function TooManyRequestsPage() {
  return (
    <ErrorScreen
      code="429"
      tone="gold"
      title="Slow down for a moment"
      description="Too many attempts arrived in a short time. Wait a minute, then try again. Repeated hits can extend the pause."
      primary={{ href: '/dashboard', label: 'Back to dashboard' }}
      secondary={{ href: '/', label: 'Home' }}
    />
  );
}
