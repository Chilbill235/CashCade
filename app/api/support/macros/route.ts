import { z } from 'zod';
import { assertSameOrigin, handler, ok, readJson } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { getMacros, mapSupportMacro, requireStaffRole } from '@/lib/support';
import { query } from '@/lib/db';
import { ensureSupportSchema } from '@/lib/support';
import { normalizeShortcut } from '@/lib/support-format';

export const dynamic = 'force-dynamic';

const createSchema = z.object({
  shortcut: z.string().trim().min(1).max(40),
  title: z.string().trim().min(2).max(80),
  category: z.string().trim().max(40).optional(),
  bodyTemplate: z.string().trim().min(4).max(2000),
  setStatus: z.enum(['open', 'in_progress', 'waiting_user', 'resolved', 'closed']).nullable().optional(),
});

export async function GET() {
  return handler(async () => {
    const account = await requireAccount();
    requireStaffRole(account);
    return ok({ macros: await getMacros() });
  });
}

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    requireStaffRole(account);
    await ensureSupportSchema();
    const body = createSchema.parse(await readJson(req));
    const shortcut = normalizeShortcut(body.shortcut);
    const existing = await query(`select id from support_macros where shortcut = $1`, [shortcut]);
    if (existing.length) {
      return ok({ error: `Shortcut ${shortcut} already exists.` }, { status: 409 });
    }
    const rows = await query<any>(
      `insert into support_macros (shortcut, title, category, body_template, set_status, created_by)
       values ($1, $2, $3, $4, $5, $6)
       returning id, shortcut, title, category, body_template, set_status, updated_at`,
      [shortcut, body.title, body.category?.trim() || 'General', body.bodyTemplate, body.setStatus ?? null, account.id],
    );
    return ok({ macro: mapSupportMacro(rows[0]) }, { status: 201 });
  });
}
