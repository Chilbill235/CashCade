export const dynamic = 'force-dynamic';

// Alias for the sign-in approval decision endpoint. Both `/api/security/device-approval`
// and `/api/auth/approvals` resolve the same pending login approval.
export { POST } from '@/app/api/auth/approvals/route';
