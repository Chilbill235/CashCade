import { z } from 'zod';
import { assertSameOrigin, handler, ok, readJson } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { ensureSupportSchema, mapSupportMacro, requireStaffRole } from '@/lib/support';
import { one, query } from '@/lib/db';
import { normalizeShortcut } from '@/lib/support-format';

export const dynamic = 'force-dynamic';

const patchSchema = z.object({
  shortcut: z.string().trim().min(1).max(40).optional(),
  title: z.string().trim().min(2).max(80).optional(),
  category: z.string().trim().max(40).optional(),
  bodyTemplate: z.string().trim().min(4).max(2000).optional(),
  setStatus: z.enum(['open', 'in_progress', 'waiting_user', 'resolved', 'closed']).nullable().optional(),
});

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    requireStaffRole(account);
    await ensureSupportSchema();
    const { id } = await ctx.params;
    const current = await one<any>(`select * from support_macros where id = $1`, [id]);
    if (!current) return ok({ error: 'Macro not found.' }, { status: 404 });
    const body = patchSchema.parse(await readJson(req));
    const shortcut = body.shortcut !== undefined ? normalizeShortcut(body.shortcut) : current.shortcut;
    if (shortcut !== current.shortcut) {
      const clash = await query(`select id from support_macros where shortcut = $1 and id <> $2`, [shortcut, id]);
      if (clash.length) return ok({ error: `Shortcut ${shortcut} already exists.` }, { status: 409 });
    }
    const rows = await query<any>(
      `update support_macros
          set shortcut = $2, title = $3, category = $4, body_template = $5, set_status = $6, updated_at = now()
        where id = $1
        returning id, shortcut, title, category, body_template, set_status, updated_at`,
      [
        id,
        shortcut,
        body.title ?? current.title,
        body.category ?? current.category,
        body.bodyTemplate ?? current.body_template,
        body.setStatus !== undefined ? body.setStatus : current.set_status,
      ],
    );
    return ok({ macro: mapSupportMacro(rows[0]) });
  });
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    requireStaffRole(account);
    await ensureSupportSchema();
    const { id } = await ctx.params;
    await query(`delete from support_macros where id = $1`, [id]);
    return ok({ ok: true });
  });
}
