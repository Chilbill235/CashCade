import { handler, ok, readJson, assertSameOrigin, clientIp, userAgent, HttpError } from '@/lib/api';
import { requireAccount, SESSION_COOKIE, logAudit } from '@/lib/auth';
import { one, query } from '@/lib/db';
import { sha256 } from '@/lib/crypto';
import { cookies } from 'next/headers';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

export async function GET() {
  return handler(async () => {
    const account = await requireAccount();
    const store = await cookies();
    const token = store.get(SESSION_COOKIE)?.value;
    const currentHash = token ? sha256(token) : '';
    const rows = await query<any>(
      `select id, device_label, ip, user_agent, created_at, last_seen_at, expires_at, token_hash
         from sessions
        where account_id = $1 and revoked_at is null and expires_at > now()
        order by last_seen_at desc
        limit 25`,
      [account.id],
    );
    return ok({
      sessions: rows.map((row) => ({
        id: row.id,
        current: row.token_hash === currentHash,
        label: row.device_label ?? 'Unknown device',
        ip: row.ip ?? 'unknown',
        createdAt: new Date(row.created_at).toISOString(),
        lastSeenAt: new Date(row.last_seen_at).toISOString(),
        expiresAt: new Date(row.expires_at).toISOString(),
      })),
    });
  });
}

const revokeSchema = z.object({ sessionId: z.string().uuid().optional(), all: z.boolean().optional() });

export async function DELETE(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    const body = revokeSchema.parse(await readJson(req).catch(() => ({})));
    const store = await cookies();
    const token = store.get(SESSION_COOKIE)?.value;
    const currentHash = token ? sha256(token) : '';

    if (body.all) {
      await query(
        `update sessions set revoked_at = now()
          where account_id = $1 and revoked_at is null and token_hash <> $2`,
        [account.id, currentHash],
      );
    } else if (body.sessionId) {
      const target = await one<{ token_hash: string }>(
        `select token_hash from sessions where id = $1 and account_id = $2`,
        [body.sessionId, account.id],
      );
      if (!target) throw new HttpError(404, 'Session not found.', 'not_found');
      if (target.token_hash === currentHash) {
        throw new HttpError(400, 'Use logout to end your current session.', 'current_session');
      }
      await query(`update sessions set revoked_at = now() where id = $1`, [body.sessionId]);
    } else {
      throw new HttpError(400, 'Provide a sessionId or all.', 'bad_request');
    }

    await logAudit(account.id, 'sessions_revoked', {
      ip: clientIp(req),
      userAgent: userAgent(req),
      ...body,
    });
    return ok({ ok: true });
  });
}
