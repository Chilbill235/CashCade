import { handleTrackedLink } from '@/lib/tracked-links';

export const dynamic = 'force-dynamic';

/** Legacy tracked link: /r/<code> (same behaviour as /l/<code>). */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return handleTrackedLink(req, code);
}
