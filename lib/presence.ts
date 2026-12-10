import { one, query } from './db';

export type PresenceInput = {
  accountId: string;
  tabId: string;
  visible: boolean;
  focused: boolean;
  path?: string | null;
};

/**
 * A tab counts as "on the page" when it is visible and has beaten within the
 * freshness window. Visibility is the same test the in-app toast and the
 * service worker use, so a notification is never both toasted and pushed. A
 * stale tab (crashed, laptop closed) must not silence push forever.
 */
export const PRESENCE_FRESH_SECONDS = 75;

export async function setPresence(input: PresenceInput): Promise<void> {
  await query(
    `insert into account_presence (account_id, tab_id, visible, focused, path, last_seen_at)
     values ($1, $2, $3, $4, $5, now())
     on conflict (account_id, tab_id) do update
       set visible = excluded.visible,
           focused = excluded.focused,
           path = excluded.path,
           last_seen_at = now()`,
    [input.accountId, input.tabId, input.visible, input.focused, input.path?.slice(0, 300) ?? null],
  );
}

export async function isAccountOnPage(accountId: string): Promise<boolean> {
  const row = await one<{ on_page: boolean }>(
    `select exists(
       select 1 from account_presence
        where account_id = $1
          and visible
          and last_seen_at > now() - ($2::int * interval '1 second')
     ) as on_page`,
    [accountId, PRESENCE_FRESH_SECONDS],
  );
  return Boolean(row?.on_page);
}
