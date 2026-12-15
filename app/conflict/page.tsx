import type { Metadata } from 'next';
import { ErrorScreen } from '@/components/errors/error-screen';

export const metadata: Metadata = { title: '409 · Conflict', robots: { index: false, follow: false } };

export default function ConflictPage() {
  return (
    <ErrorScreen
      code="409"
      tone="gold"
      title="That action conflicts with current data"
      description="The item may already exist, already be used, or have changed in another tab. Refresh and check before trying again."
      primary={{ href: '/dashboard', label: 'Back to dashboard' }}
      secondary={{ href: '/', label: 'Home' }}
    />
  );
}
