import { handler, ok, readJson, assertSameOrigin } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { ensurePrefsRow, ensurePrefsSchema, getPrefs } from '@/lib/notify';
import { prefsSchema, profileSchema } from '@/lib/validation';
import { query } from '@/lib/db';
import { publish } from '@/lib/realtime';
import { pushConfigured } from '@/lib/push';

export const dynamic = 'force-dynamic';

const column: Record<string, string> = {
  loginAlerts: 'login_alerts',
  cashoutUpdates: 'cashout_updates',
  offerUpdates: 'offer_updates',
  bonusAlerts: 'bonus_alerts',
  marketing: 'marketing',
  pushEnabled: 'push_enabled',
  loginApprovalEnabled: 'login_approval_enabled',
  sponsoredAds: 'sponsored_ads',
  quietHoursEnabled: 'quiet_hours_enabled',
  quietHoursStart: 'quiet_hours_start',
  quietHoursEnd: 'quiet_hours_end',
  timezone: 'timezone',
  weeklyGoalCents: 'weekly_goal_cents',
};

export async function GET() {
  return handler(async () => {
    const account = await requireAccount();
    const prefs = await getPrefs(account.id);
    return ok({
      prefs: {
        loginAlerts: prefs.login_alerts,
        cashoutUpdates: prefs.cashout_updates,
        offerUpdates: prefs.offer_updates,
        bonusAlerts: prefs.bonus_alerts,
        marketing: prefs.marketing,
        pushEnabled: prefs.push_enabled,
        loginApprovalEnabled: prefs.login_approval_enabled,
        sponsoredAds: prefs.sponsored_ads,
        quietHoursEnabled: prefs.quiet_hours_enabled,
        quietHoursStart: prefs.quiet_hours_start,
        quietHoursEnd: prefs.quiet_hours_end,
        timezone: prefs.timezone,
        weeklyGoalCents: Number(prefs.weekly_goal_cents ?? 0),
      },
      pushConfigured: pushConfigured(),
      account: { username: account.username, email: account.email, country: account.country },
    });
  });
}

export async function PATCH(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    const body = prefsSchema.parse(await readJson(req));

    // An UPDATE against a missing row changes nothing but still returns 200,
    // which made "sponsored ads off" look saved and then immediately false.
    // Make sure the row exists before touching it.
    await ensurePrefsRow(account.id);

    const write = async () => {
      for (const [key, value] of Object.entries(body)) {
        const target = column[key];
        if (!target) continue;
        if (typeof value !== 'boolean' && typeof value !== 'number' && typeof value !== 'string') continue;
        await query(
          `update notification_prefs set ${target} = $2, updated_at = now() where account_id = $1`,
          [account.id, value],
        );
      }
    };

    try {
      await write();
    } catch (error: any) {
      // A database that predates a preference column rejects the whole update.
      // Heal it once, then retry so the switch actually sticks instead of
      // reverting on the next read.
      if (error?.code !== '42703') throw error;
      await ensurePrefsSchema();
      await write();
    }

    await publish(account.id, 'prefs_updated', { changed: Object.keys(body) });
    // Return the persisted values so the client never has to guess whether the
    // optimistic switch survived.
    const saved = await getPrefs(account.id);
    return ok({
      ok: true,
      prefs: {
        sponsoredAds: saved.sponsored_ads !== false,
        pushEnabled: saved.push_enabled,
        loginApprovalEnabled: saved.login_approval_enabled,
        quietHoursEnabled: saved.quiet_hours_enabled,
        quietHoursStart: saved.quiet_hours_start,
        quietHoursEnd: saved.quiet_hours_end,
        timezone: saved.timezone,
        weeklyGoalCents: Number(saved.weekly_goal_cents ?? 0),
      },
    });
  });
}

export async function PUT(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    const body = profileSchema.parse(await readJson(req));
    if (body.username && body.username.toLowerCase() !== account.username.toLowerCase()) {
      const taken = await query(`select 1 from accounts where lower(username) = lower($1) limit 1`, [body.username]);
      if (taken.length) {
        return ok({ error: 'That username is already taken.' }, { status: 409 });
      }
      await query(`update accounts set username = $2, updated_at = now() where id = $1`, [account.id, body.username]);
    }
    if (typeof body.country === 'string') {
      await query(`update accounts set country = $2, updated_at = now() where id = $1`, [
        account.id,
        body.country.slice(0, 60) || null,
      ]);
    }
    await publish(account.id, 'profile_updated', {});
    return ok({ ok: true });
  });
}
