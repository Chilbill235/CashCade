import type { Metadata } from 'next';
import { ErrorScreen } from '@/components/errors/error-screen';

export const metadata: Metadata = { title: '504 · Gateway timeout', robots: { index: false, follow: false } };

export default function GatewayTimeoutPage() {
  return (
    <ErrorScreen
      code="504"
      tone="sky"
      title="The request took too long"
      description="A slow provider did not answer in time. Refresh to check the latest state before sending the action again."
      primary={{ href: '/dashboard', label: 'Back to dashboard' }}
      secondary={{ href: '/', label: 'Home' }}
    />
  );
}
