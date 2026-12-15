import type { Metadata } from 'next';
import { ErrorScreen } from '@/components/errors/error-screen';

export const metadata: Metadata = { title: '405 · Method not allowed', robots: { index: false, follow: false } };

export default function MethodNotAllowedPage() {
  return (
    <ErrorScreen
      code="405"
      tone="plum"
      title="That request method is not allowed"
      description="The page or API exists, but this route does not accept that action. Use the form or button in the app, or call the documented API method."
      primary={{ href: '/dashboard', label: 'Back to dashboard' }}
      secondary={{ href: '/', label: 'Home' }}
    />
  );
}
