import type { Metadata } from 'next';
import { ErrorScreen } from '@/components/errors/error-screen';

export const metadata: Metadata = { title: '502 · Bad gateway', robots: { index: false, follow: false } };

export default function BadGatewayPage() {
  return (
    <ErrorScreen
      code="502"
      tone="sky"
      title="A service returned an invalid response"
      description="An upstream provider or payout service did not answer correctly. Nothing was charged twice; retry in a moment."
      primary={{ href: '/dashboard', label: 'Back to dashboard' }}
      secondary={{ href: '/', label: 'Home' }}
    />
  );
}
