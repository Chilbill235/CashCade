import type { Metadata } from 'next';
import { ErrorScreen } from '@/components/errors/error-screen';

export const metadata: Metadata = { title: '400 · Bad request', robots: { index: false, follow: false } };

export default function BadRequestPage() {
  return (
    <ErrorScreen
      code="400"
      tone="gold"
      title="That request was not valid"
      description="Some required information was missing or in the wrong format. Check the link or form values and try again."
      primary={{ href: '/dashboard', label: 'Back to dashboard' }}
      secondary={{ href: '/', label: 'Home' }}
    />
  );
}
