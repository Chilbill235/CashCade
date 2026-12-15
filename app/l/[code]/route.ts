import { handleTrackedLink } from '@/lib/tracked-links';

export const dynamic = 'force-dynamic';

/** Canonical tracked link: /l/<code>. */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return handleTrackedLink(req, code);
}
