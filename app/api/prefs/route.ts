import { handler, ok, readJson, assertSameOrigin } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { ensurePrefsRow, ensurePrefsSchema, getPrefs, type Prefs } from '@/lib/notify';
import { prefsSchema, profileSchema } from '@/lib/validation';
import { query } from '@/lib/db';
import { publish } from '@/lib/realtime';
import { pushConfigured } from '@/lib/push';
import { emailConfigStatus } from '@/lib/email';

export const dynamic = 'force-dynamic';

const column: Record<string, string> = {
  loginAlerts: 'login_alerts',
  cashoutUpdates: 'cashout_updates',
  offerUpdates: 'offer_updates',
  bonusAlerts: 'bonus_alerts',
  marketing: 'marketing',
  promoEmails: 'promo_emails',
  pushEnabled: 'push_enabled',
  loginApprovalEnabled: 'login_approval_enabled',
  sponsoredAds: 'sponsored_ads',
  quietHoursEnabled: 'quiet_hours_enabled',
  quietHoursStart: 'quiet_hours_start',
  quietHoursEnd: 'quiet_hours_end',
  timezone: 'timezone',
  weeklyGoalCents: 'weekly_goal_cents',
};

function prefsResponse(prefs: Prefs) {
  return {
    loginAlerts: prefs.login_alerts,
    cashoutUpdates: prefs.cashout_updates,
    offerUpdates: prefs.offer_updates,
    bonusAlerts: prefs.bonus_alerts,
    marketing: prefs.marketing,
    promoEmails: prefs.promo_emails,
    pushEnabled: prefs.push_enabled,
    loginApprovalEnabled: prefs.login_approval_enabled,
    sponsoredAds: prefs.sponsored_ads,
    quietHoursEnabled: prefs.quiet_hours_enabled,
    quietHoursStart: prefs.quiet_hours_start,
    quietHoursEnd: prefs.quiet_hours_end,
    timezone: prefs.timezone,
    weeklyGoalCents: Number(prefs.weekly_goal_cents ?? 0),
  };
}

export async function GET() {
  return handler(async () => {
    const account = await requireAccount();
    const prefs = await getPrefs(account.id);
    return ok({
      prefs: prefsResponse(prefs),
      pushConfigured: pushConfigured(),
      email: emailConfigStatus(),
      account: {
        username: account.username,
        email: account.email,
        country: account.country,
        avatarSeed: account.avatar_seed,
      },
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
    return ok({ ok: true, prefs: prefsResponse(saved) });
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
    if (typeof body.avatarSeed === 'string') {
      await query(`update accounts set avatar_seed = $2, updated_at = now() where id = $1`, [
        account.id,
        body.avatarSeed,
      ]);
    }
    await publish(account.id, 'profile_updated', {});
    const saved = await query<{ username: string; country: string | null; avatar_seed: string }>(
      `select username, country, avatar_seed from accounts where id = $1`,
      [account.id],
    );
    return ok({
      ok: true,
      account: {
        username: saved[0]?.username ?? account.username,
        country: saved[0]?.country ?? null,
        avatarSeed: saved[0]?.avatar_seed ?? account.avatar_seed,
      },
    });
  });
}
