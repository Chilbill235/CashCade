import type { Metadata } from 'next';
import { ErrorScreen } from '@/components/errors/error-screen';

export const metadata: Metadata = { title: '403 · Forbidden', robots: { index: false, follow: false } };

export default function ForbiddenPage() {
  return (
    <ErrorScreen
      code="403"
      tone="coral"
      title="You do not have access"
      description="This page or action needs a higher account role, or your session no longer has permission to use it."
      hint="If you are a moderator or owner, sign in again. If you think this is a mistake, contact support."
      primary={{ href: '/dashboard', label: 'Back to dashboard' }}
      secondary={{ href: '/login', label: 'Sign in' }}
    />
  );
}
