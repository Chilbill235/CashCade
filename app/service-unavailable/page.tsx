import type { Metadata } from 'next';
import { ErrorScreen } from '@/components/errors/error-screen';

export const metadata: Metadata = { title: '503 · Service unavailable', robots: { index: false, follow: false } };

export default function ServiceUnavailablePage() {
  return (
    <ErrorScreen
      code="503"
      tone="sky"
      title="Cashcade is briefly unavailable"
      description="The site may be under maintenance or a required service is offline. Your account data is safe. Try again shortly."
      primary={{ href: '/maintenance', label: 'Check maintenance' }}
      secondary={{ href: '/', label: 'Home' }}
    />
  );
}
