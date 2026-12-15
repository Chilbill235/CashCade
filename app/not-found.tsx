import type { Metadata } from 'next';
import { ErrorScreen } from '@/components/errors/error-screen';

export const metadata: Metadata = { title: '404 · Page not found' };

export default function NotFound() {
  return (
    <ErrorScreen
      code="404"
      tone="mint"
      title="That page cashed out"
      description="The link is expired or the page moved. Head back to the dashboard to find something that pays."
      primary={{ href: '/dashboard', label: 'Dashboard' }}
      secondary={{ href: '/', label: 'Home' }}
    />
  );
}
