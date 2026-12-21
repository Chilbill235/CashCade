# Cashcade

A production-shaped paid-offer wall: surveys, app trials, game levels and daily micro-tasks that credit a real ledger, with crypto-only cashouts through **NOWPayments**, live on-chain tracking, and web push notifications.

Built as a single Next.js 15 (App Router) app on **Neon Postgres** — deploys to Vercel with no extra infrastructure.

---

## What is in the box

**Accounts & security**
- Email + password accounts with bcrypt (cost 11) and opaque 256-bit session tokens hashed at rest
- DB-backed sessions: device label, IP, last-seen, revocation, "sign out everywhere"
- Login alerts on new device/IP (in-app + web push), audit log for sensitive actions
- httpOnly / sameSite / secure cookies, same-origin CSRF checks, edge middleware route guard
- DB-backed rate limiting on signup, login, password change, cashouts and completions

**Offers & rewards**
- 17 offers: 12 interactive task offers, 4 real App Store install offers (Tinder, Frenzy, Trump Accounts, Claude) and a tracked YouTube watch offer, across 6 categories
- Server-side verification: quiz answer keys never leave the server, elapsed-time checks, per-offer/per-day credit limits
- App Store offers use a tracked `/go/app/<token>` redirect and a server-timed return window; the watch offer uses `/watch/<token>` and the YouTube IFrame API
- Append-only ledger with running balance, XP, 7 tiers, streaks with 3/7/14/30-day bonuses, referrals
- S2S partner postbacks with HMAC-SHA256 signatures and idempotent transaction ids

**Cashouts (crypto only)**
- NOWPayments Payout API integration (`/v1/payout`, `POST /api/nowpayments/ipn` callbacks)
- First cashout minimum **$10.00**; after the first payout the minimum becomes **5% of lifetime earnings**, floored at **$5.00**
- Per-currency address validation, network labels, idempotency keys, refunds on payout failure
- Payout IPN callbacks (`batch_withdrawal_id` → status + tx hash) move the open tracker live, with a 5s poll and a reconciliation cron as fallbacks
- Per-withdrawal URL with status timeline, tx hash, explorer link and event log
- Demo payout engine simulates queued → processing → broadcast → confirmed when keys are absent, so the whole lifecycle is testable immediately

**Realtime & notifications**
- Durable event bus in Postgres tailed by a Server-Sent Events endpoint (`/api/events`)
- Balance, ledger, notifications and payout status update live in every open tab; 30s polling fallback
- In-app notification center with unread counts, types, priorities and deep links
- Web Push with VAPID: `public/sw.js` handles push, notification click routing and subscription refresh
- Notification preferences per category, master push switch, per-device subscriptions

**Engagement & quality of life**
- Daily check-in ladder (7 days, $0.05 → $0.25) with streak awareness
- Weekly missions with claimable bonuses, resetting Monday 00:00 UTC
- 10 permanent achievement badges with one-time unlock notifications
- Weekly + all-time leaderboard with masked usernames and your rank
- Saved offers (bookmarks) with a dedicated filter
- Saved payout addresses with labels, default autofill and network fee/arrival estimates
- Signed public payout receipts (`/receipt/<token>`) safe to share as proof
- CSV exports for ledger and withdrawals, plus full-account JSON export
- Live activity stream page and a security audit log page
- Support center: FAQ + tickets stored in Postgres
- Command palette (`⌘K` / `Ctrl+K`) for navigation, offers and actions
- Grouped sidebar, mobile "More" sheet, PWA shortcuts, offline shell

**App tracking**
- Tracked short links (`/r/:code`) logging clicks, device, referrer and the referring account
- 1×1 open pixel (`/api/track/open`) and SDK-style events (`POST /api/track/app`: install / open / level_complete / uninstall / purchase)
- Event timeline with dedupe, plus live notifications on installs and level completions

**Real App Store installs & PWA tracking**
- Four real App Store listings are offers: Tinder, Frenzy, Trump Accounts and Claude
- `POST /api/offers/:slug/start` issues a per-account install session and a Cashcade `/go/app/<token>` URL; that redirect records the click before leaving for `apps.apple.com`
- Payout is evidence-gated: a signed report from the app (or its attribution partner) posting `install` + `open` always verifies. When no app SDK / partner postback is configured (or `APP_INSTALL_RETURN_VERIFICATION=on`), the tracked store click plus the user's confirmed return after the 30s settle window are recorded as return-verified evidence (`source = 'store'`). A click or timer alone never pays, and re-verifying a session cannot double-pay
- Installed PWA is detected from `display-mode: standalone` / `navigator.standalone` and `appinstalled`. Installs and opens are stored per device (`pwa_devices`); the first install pays a one-time **$0.50** bonus, even if the user installed before signing in
- Signed partner postbacks (`GET/POST /api/postback/app`) confirm an install automatically the moment the app brand or its MMP reports it. Apple exposes no install receipts to websites, so with a partner connected the offer waits for that report; without one, return verification (`/go/app` click → settled return → manual confirm) keeps App Store offers completable instead of stuck on "waiting for events"

**Tracked video offer**
- The site picks a random video and opens its own `/watch/<token>` page (YouTube IFrame API)
- Watched seconds only grow on forward playback while the tab is visible; position jumps, seeks, pauses and backgrounding add nothing
- Elapsed time comes from Postgres, never the browser clock, and completion auto-credits on the server when both clocks reach the required 30s
- One credit per day per account

---

## Quick start

```bash
cd cashcade
npm install
cp .env.example .env      # fill in DATABASE_URL + SESSION_SECRET
npm run db:push           # create tables in Neon
npm run db:seed           # optional demo account + tracked links
npm run dev
```

Open http://localhost:3000.

If you ran the seed you can sign in immediately:

| Email | Password |
| --- | --- |
| `demo@cashcade.gg` | `cashcade123` |

The demo account starts with a `$27.80` balance, `$33.65` lifetime earnings, a completed `$5.85` withdrawal and a 4-day streak.

### 1. Neon

Create a project at [neon.tech](https://neon.tech), copy the **pooled** connection string into `DATABASE_URL`, then:

```bash
npm run db:push
```

`db/schema.sql` is idempotent — re-running is safe. The app uses `@neondatabase/serverless` over WebSockets so it supports real transactions (`FOR UPDATE`, atomic credit + ledger + notification).

### 2. Session secret

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Put it in `SESSION_SECRET`. The same secret derives tracking/unsubscribe signatures, so changing it invalidates them.

### 3. NOWPayments (live crypto payouts)

1. Create a NOWPayments account → **Settings → Payments → API keys** → `NOWPAYMENTS_API_KEY`
2. **Settings → Payouts** → enable payouts, then set `NOWPAYMENTS_EMAIL` + `NOWPAYMENTS_PASSWORD`. The app mints and
   refreshes the required payout JWT with `POST /v1/auth` instead of sending an empty Bearer header.
3. **Account settings → Two-step authentication** → copy the TOTP secret (not a one-time code) →
   `NOWPAYMENTS_2FA_SECRET`. Payouts are verified automatically after the batch is created.
4. **Settings → IPN** → set the secret → `NOWPAYMENTS_IPN_SECRET`
5. In the NOWPayments dashboard, set the IPN callback URL to `https://your-domain.com/api/nowpayments/ipn`

`NOWPAYMENTS_PAYOUT_TOKEN` is optional: paste a short-lived dashboard payout JWT to skip `/v1/auth` until it expires.
A legacy email-verification token is not accepted by the JWT-authenticated payout endpoint. Never paste an empty quoted
value — blank values are treated as missing.

Set `CASHOUT_DEMO_MODE="false"` when the keys are live. If the API key is missing, the app automatically uses the demo
engine and labels it in the UI. If the API key exists but JWT credentials are incomplete, live payouts are marked
offline and requests are refunded safely instead of failing with an empty Authorization header.

### 4. Web Push (VAPID)

```bash
npm run vapid
```

Copy the three printed values into `.env` (and into Vercel). Push is optional: the UI degrades gracefully and tells you it is not configured.

---

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | Neon **pooled** Postgres connection string (host contains `-pooler`) |
| `DB_POOL_MAX` | no | Connections per instance, default `8` |
| `APP_URL` | yes | Public origin, used for absolute tracking/payout URLs |
| `SESSION_SECRET` | yes | Session hashing + HMAC signing (16+ chars) |
| `POSTBACK_SECRET` | yes | HMAC secret shared with offer partners |
| `APP_POSTBACK_SECRET` | for auto app installs | HMAC secret for partner-confirmed App Store installs |
| `APP_INSTALL_RETURN_VERIFICATION` | no | `on`/`off` — verify App Store installs from the tracked click + confirmed return visit. Defaults to on when no app SDK/postback secret is configured |
| `CRON_SECRET` | for scheduled jobs | Bearer token for `/api/cron/push` and `/api/cron/payouts` (Vercel Cron) |
| `NOWPAYMENTS_API_KEY` | for live payouts | NOWPayments API key |
| `NOWPAYMENTS_EMAIL` | for live payouts | NOWPayments account email for `POST /v1/auth` |
| `NOWPAYMENTS_PASSWORD` | for live payouts | NOWPayments account password for `POST /v1/auth` |
| `NOWPAYMENTS_2FA_SECRET` | recommended | Base32 TOTP secret for automatic payout verification |
| `NOWPAYMENTS_PAYOUT_TOKEN` | optional | Existing payout JWT (not a legacy email-verification token) |
| `NOWPAYMENTS_IPN_SECRET` | for live payouts | Verifies IPN callbacks |
| `NOWPAYMENTS_API_BASE` | no | Defaults to `https://api.nowpayments.io/v1` |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | for push | VAPID public key |
| `VAPID_PRIVATE_KEY` | for push | VAPID private key |
| `VAPID_SUBJECT` | for push | `mailto:` contact |
| `CASHOUT_DEMO_MODE` | no | `true` forces the simulated payout engine |
| `GOOGLE_CLIENT_ID` | for Google sign-in | OAuth 2.0 Web client id |
| `GOOGLE_CLIENT_SECRET` | for Google sign-in | OAuth 2.0 Web client secret |
| `APNS_KEY_ID` | for native iOS push | Apple Developer APNs key id |
| `APNS_TEAM_ID` | for native iOS push | Apple Developer team id |
| `APNS_BUNDLE_ID` | for native iOS push | App bundle id, default `app.cashcade.mobile` |
| `APNS_PRIVATE_KEY` | for native iOS push | APNs `.p8` key contents |
| `APNS_ENVIRONMENT` | no | `production` (default) or `sandbox` |
| `BREVO_API_KEY` | for email | Brevo API key (sender, welcome, reset, 2FA and payout emails) |
| `BREVO_FROM_EMAIL` | for email | Verified sender address in Brevo |
| `BREVO_FROM_NAME` | no | Sender name, default `Cashcade` |
| `BREVO_REPLY_TO` | no | Reply-to address |

---

## Deploy to Vercel

1. Push the folder to a Git repo and import it in Vercel (framework auto-detected as Next.js).
2. Add every variable above in **Project → Settings → Environment Variables**.
3. Deploy. The SSE route declares `maxDuration = 55`, which fits Hobby limits; clients reconnect automatically.
4. Set `APP_URL` to the production URL (no trailing slash) and add the IPN URL in NOWPayments.
5. Run `npm run db:push` (locally, pointed at the production Neon branch) if you have not already.

`vercel.json` schedules two **daily** crons, which is what the Vercel Hobby plan allows:
`/api/cron/push` at 18:00 UTC and `/api/cron/payouts` at 03:30 UTC. Vercel sends `CRON_SECRET`
automatically. Reconcile more often by running `/api/cron/payouts?key=$CRON_SECRET` from an external
scheduler, or by changing the schedule on Vercel Pro. The IPN callback and the tracker's 5s poll remain
the primary update paths, so the cron is only a safety net for missed callbacks.

---

## Cashout rules

```
first payout   ->  minimum $10.00
later payouts  ->  max($5.00, 5% of lifetime earnings)
```

Implemented in `lib/wallet.ts#computeCashoutRule` and enforced server-side inside a `FOR UPDATE` transaction in `lib/withdrawals.ts`, so a crafted client cannot bypass it. Payout failures automatically refund the balance, ledger entry and cashout counter.

## API map

| Endpoint | Description |
| --- | --- |
| `POST /api/auth/signup` `login` `logout` | Account + session lifecycle |
| `GET/DELETE /api/auth/sessions` | List / revoke devices |
| `POST /api/auth/password` | Rotate password (revokes sessions) |
| `GET /api/auth/google` → `callback` | Google OAuth sign-in / sign-up |
| `GET /api/admin/summary` | Owner console data (owner/mod only) |
| `POST /api/admin/actions` | Ban, freeze, adjust balance, roles, IP bans |
| `GET /api/wallet?ledger=1` | Snapshot + ledger |
| `GET /api/offers`, `GET /api/offers/:slug` | Catalog, answers stripped |
| `POST /api/offers/:slug/start` `complete` | Verified task flow |
| `GET/POST /api/cashout` | Rules + create withdrawal |
| `GET /api/withdrawals`, `GET /api/withdrawals/:id` | Payout list + live tracker |
| `GET/PATCH/DELETE /api/notifications` | Centre, mark read, clear all |
| `GET/PATCH /api/prefs`, `PUT /api/prefs` | Preferences + profile |
| `GET/POST/DELETE /api/push/subscribe` | Device subscriptions |
| `POST /api/push/test` | Test delivery |
| `GET/POST/DELETE /api/push/native` | Native iOS APNs token registration for the Capacitor app |
| `POST /api/offers/:slug/qualify` | Pre-qualification screener for every offer type |
| `GET /api/events` | SSE stream |
| `GET /api/track/open` | 1×1 pixel |
| `GET/POST /api/track/app` | Campaign links + app events |
| `GET /api/apps/overview` | PWA devices, tracked offers, app events |
| `POST /api/apps/pwa` | Install/open reporting + install bonus |
| `GET /api/apps/:slug/session` | Install session status + server-issued countdown |
| `POST /api/apps/:slug/verify` | Verify a tracked App Store install (signed report, or the confirmed return visit when return verification is on) |
| `GET/POST /api/postback/app` | Signed partner install confirmation |
| `GET /go/app/:token` | Tracked App Store redirect (logs click, 302) |
| `POST /api/watch/:token` | Video heartbeat + automatic credit |
| `GET/POST /api/admin/alerts` | Owner alert feed + mark read |
| `GET/POST/PUT /api/postback` | Signed partner credits + URL signer |
| `POST /api/nowpayments/ipn` | Payout callbacks (signed, idempotent) |
| `GET /api/cron/payouts` | Reconcile unsettled payouts (cron, `CRON_SECRET`) |
| `GET /r/:code` | Tracked click redirect |
| `GET /api/health` | DB + provider status |

## Owner console, moderation and fraud controls

The owner console lives at `/dashboard/admin` and is gated by `accounts.role` (`owner` or `mod`).
Set the first owner once the account exists:

```sql
update accounts set role = 'owner' where lower(email) = 'owner@example.com';
```

Owners see an **Owner** group at the top of the sidebar, a crown button in the top bar and an
`Owner console` entry in the account menu. The console has six tabs:

- **Overview** — accounts, paid today, float, bans, signups, queued payouts, shared-network alerts and the owner alert feed.
- **Alerts** — owner-only feed of signups, cashout requests, failed payouts, shared-network flags, moderator actions, PWA installs and verified app installs. Unread counts appear in the sidebar and header, and every alert is also pushed to owner devices when push is enabled.
- **Users** — search by email/username/id, ban, freeze, unban, adjust balance (positive or negative,
  always ledgered and notified), change role (owner only) and revoke all sessions.
- **Fraud reports** — networks that touched offers with more than one account in 30 days, built from
  `offer_events` (account, offer, IP, user agent, timestamp on every start/submit/rejection).
- **IP bans** — permanent or time-boxed blocks. Enforced on sign-in, signup, offers and cashouts.
- **Mod log** — every moderation action plus recent audit signals.

Account status: `banned` redirects the dashboard to `/suspended` and returns `403 account_banned`
from every API; `frozen` keeps read access but returns `403 account_frozen` for offers, daily rewards,
mission claims and cashouts, with a banner in the shell. Every offer submission also records the IP;
two or more accounts completing the same offer from one network raises `risk_score` and surfaces in
the fraud reports instead of auto-banning.

### Google sign-in

Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, then add `<APP_URL>/api/auth/google/callback` as an
authorised redirect URI in Google Cloud Console. The flow verifies the OAuth `state` cookie, requires a
verified Google email, links an existing account by email (or creates one with a derived username) and
issues the normal database session. Without credentials the button is hidden and the route redirects to
`/login?error=google_unavailable`.

## Partner postback contract

```
sig = HMAC_SHA256(POSTBACK_SECRET, `${offer}:${user}:${txid}:${payout}`)
GET /api/postback?offer=daily-pulse&user=<ref_code|username|uuid>&txid=t_123&payout=&sig=<sig>
```

`payout` is optional and in cents (capped at $1,000). Credits are unique per `(offer, txid)`; replays are rejected. The in-app **Partners** page signs test URLs for you.

### App install postback contract

```
sig = HMAC_SHA256(APP_POSTBACK_SECRET, `${token}:${event}:${txid}`)
GET /api/postback/app?token=<install token>&event=install&txid=t_123&sig=<sig>
```

`token` is the per-account token from the `/go/app/<token>` link the user clicked; `event` is `install` (or `open` / `approved`); `txid` is the partner's idempotency id. The response includes `credited`, `payoutCents` and `balanceCents`; replays return `duplicate` and never double-pay. The token is never exposed in a public API response other than to the account that created it.

## Project layout

```
app/
  (auth)/            login + signup
  dashboard/         overview, offers, rewards, cashout, withdrawals, apps, partners, notifications, settings
  api/               auth, wallet, offers, cashout, withdrawals, notifications, push, events, tracking, postback, IPN
  r/[code]/          tracked short links
  download/          tracked install landing page
components/          live provider, shell, forms, task runner, charts, UI primitives
lib/                 db, auth, wallet, withdrawals, nowpayments, offers, push, notify, realtime, validation
db/schema.sql        full Neon schema
scripts/             db:push, db:seed, vapid
public/sw.js         push service worker
```

## Neon services: what to enable

Only **Postgres** is required. In the project's *Services* list leave Object storage, Functions, AI gateway,
Realtime and Better Auth switched off — the app neither reads nor configures them.

### Why not Neon Managed Better Auth

Neon's *Better Auth* (a.k.a. Neon Auth) is a managed Better Auth instance in the `neon_auth` schema. It is a good
fit for greenfield apps, but Cashcade's auth is deliberately coupled to the money model: `accounts` rows own balances,
lifetime earnings, sessions, withdrawals, ledger entries, streaks and achievements, and `middleware.ts` guards the
dashboard with a hashed session cookie. Swapping in an external identity service would mean mirroring every user into
`accounts`, rewriting `requireAccount()`, and migrating live sessions — with no user-facing benefit for an
e-mail + password product.

So: keep the toggle **off**. If you later want social sign-in (Google/GitHub/Apple), the cheapest path is to add it as
an *additional* OAuth handshake that links to an existing `accounts` row by verified e-mail, not to replace the auth
layer.

If you do enable it anyway, these are the settings and env vars it needs:

| Neon Console (Better Auth page) | Value |
| --- | --- |
| Enable Auth | On, on the `main` branch |
| Auth URL | Copy from **Settings → Better Auth → Project Info** |
| Trusted domains | Your production domain + `http://localhost:3000` |
| Application name | `Cashcade` |
| Email provider | Custom SMTP for production (shared `auth@mail.myneon.app` is dev-only and rate-limited) |
| OAuth providers | Your own Google/GitHub client IDs — shared Google creds are development-only |
| User verification | Code or link; links require a custom email provider |

```bash
npm install @neon/auth@latest
# .env
NEON_AUTH_BASE_URL="ep-xxxx.neonauth.<region>.aws.neon.tech/neondb/auth"
NEON_AUTH_COOKIE_SECRET="$(openssl rand -base64 32)"   # 32+ chars
```

The Next.js server SDK is wired as `createNeonAuth({ baseUrl, cookies: { secret } })` and mounted with
`export const { GET, POST, PUT, PATCH, DELETE } = auth.handler()` in a route handler. Note the service is still in
**Beta** and its session cookie is separate from `cashcade_session`, so nothing else in this codebase would pick it up
automatically.

## Live NOWPayments payouts

Payout auth changed: `POST /v1/payout` now expects `Authorization: Bearer <jwt>` alongside `x-api-key`. The app mints
that JWT with `POST /v1/auth` from account credentials (`NOWPAYMENTS_EMAIL` + `NOWPAYMENTS_PASSWORD`), caches it until
~30s before expiry, and falls back to `NOWPAYMENTS_PAYOUT_TOKEN` when you paste a valid dashboard payout JWT (sent as
Bearer).

`POST /v1/payout` returns a batch in `creating`. The app then calls `POST /v1/payout/{batchId}/verify` with the TOTP
from `NOWPAYMENTS_2FA_SECRET` (or the `verification_code` supplied by the dashboard). If the batch exists but
verification cannot complete, the withdrawal stays **queued**, the owner gets a critical alert, and no refund is issued;
refunds only happen when no payout batch was created.

Check the wiring without moving funds:

```bash
npm run payout:check -- <address> <currency>   # e.g. ... -- bc1q... btc
```

That validates the API key, lists funded currencies (names only), validates the destination address, and — when
credentials are present — confirms a JWT can be minted. It creates no payout.

To go live, the NOWPayments account must also allow the request:

- **Payout IP allowlist** must contain this machine (locally) and the Vercel egress IPs (production).
- **Wallet allowlist** must contain the destination address (on by default).
- **2FA** is required per payout by default; approve it in the dashboard, or automate with a TOTP secret.
- **Custody balance** must cover the amount *plus* the network fee for that chain.

Once those are set and `paymentsConfigured()` is true, demo payouts switch off automatically and a cashout creates a
real NOWPayments payout; failures refund the balance and are surfaced on the withdrawal page.

### Payout IPN → tracker

NOWPayments posts a payout status change to `APP_URL/api/nowpayments/ipn` as a **single withdrawal object**:

```json
{
  "id": "<withdrawal id>",
  "batch_withdrawal_id": "<payout batch id>",
  "status": "FINISHED",
  "hash": "<tx hash>",
  "error": null,
  "currency": "sol",
  "amount": "0.05",
  "unique_external_id": "<withdrawal uuid>"
}
```

- `batch_withdrawal_id` is what `POST /v1/payout` returned and is stored as `nowpayments_payout_id`; `id` is stored as
  `nowpayments_withdrawal_id`. Callbacks are matched on either field as well as on our own withdrawal uuid, so an IPN
  that beats our post-create update is still applied (unmatched callbacks answer `404` so NOWPayments retries).
- `x-nowpayments-sig` is verified as HMAC-SHA512 over the recursively key-sorted body (the official SDK method), and the
  comparison is timing-safe.
- Each callback updates the withdrawal row, appends a `withdrawal_events` entry with source `ipn`, sends the completion /
  broadcast notification, and publishes a `withdrawal_updated` event. The open tracker consumes that event over SSE, so
  the status, tx hash and explorer link change without a refresh.
- Callbacks are idempotent and never move a finished payout backwards: a replayed `WAITING` is ignored, while a late tx
  hash is still captured. A `COMPLETED` payout is never refunded by a late failure callback.
- Fallbacks: the tracker polls `/api/withdrawals/:id` every 5 seconds, which re-reads `GET /v1/payout/:id` (array,
  `withdrawals[]` and single-object responses are all supported), and `/api/cron/payouts` re-checks every unsettled
  payout daily in case the callback never arrives (Vercel Hobby only permits daily crons; run it from an external
  scheduler if you need it more often).

Verify the whole path without moving funds:

```bash
npm run dev -- -p 3100     # any running instance
npm run ipn:check -- http://localhost:3100
```

The check signs a real-shaped payout IPN, posts it, and asserts the tracker shows `completed` with the tx hash and
explorer link, that a stale callback cannot roll it back, and that bad signatures are rejected. It creates and deletes
its own throwaway account.

## Background push (closed browser / closed app)

Web Push is delivered by the browser's push service (FCM, Mozilla autopush, APNs), not by an open tab. That means notifications arrive when the site is closed — and on iOS, when the installed Home Screen app is closed — as long as the device is online.

- **Android / desktop**: works in Chrome, Edge, Firefox and Brave after enabling push.
- **iOS/iPadOS**: requires Safari 16.4+ and the PWA installed via **Share → Add to Home Screen**. Apple does not deliver web push to a normal tab; `/install` and the in-app install gate walk through it.
- **Scheduled pushes**: `vercel.json` runs `/api/cron/push` daily at 18:00 UTC to send streak reminders and unread digests. Set `CRON_SECRET`; Vercel sends it as a Bearer token automatically.
- **Reliability**: delivery attempts (including one retry on 429/5xx) are logged to `push_deliveries`, expired subscriptions are pruned, and the diagnostics panel shows delivered/failed counts per account.

## Performance notes

- The dashboard layout's wallet snapshot is **one SQL statement** (account + stats + notifications + 14-day series as
  correlated subqueries) and runs in a single round trip. It used to issue 11 statements, which queued into three
  waves on a small pool because Neon is ~50ms away per round trip.
- `DATABASE_URL` should use the Neon **pooled** endpoint (`-pooler` in the host); `DB_POOL_MAX` (default 8) sizes the
  per-instance pool.
- Space Grotesk is self-hosted through `next/font`, so there is no blocking `fonts.googleapis.com` request or extra
  preconnect on first paint.
- The live stream is the primary update path: while the SSE connection is open the client does not also poll
  `/api/wallet`. Offer catalog and notification lists reload only when their data changes, not on every tick.
- Provider calls are time-boxed (12s for payouts, 5s for status lookups) so a slow NOWPayments response cannot hold a
  page render open.

## Notes & limitations

- All money is handled in integer cents (`bigint` in Postgres, cast to `float8` on read) — no float math on balances.
- The offer catalog is config, not a live network integration; the postback endpoint is the seam where real CPA networks plug in.
- Demo payout mode is auto-enabled when NOWPayments keys are missing, and every such withdrawal is labelled `demo` in the UI.
- Email delivery uses **Brevo** (`BREVO_API_KEY`): welcome email on signup, password reset, 2FA codes, new-device alerts, payout and promo emails. Without a key, email is skipped and the action still succeeds.
- Offers with `qualify` questions run a server-enforced pre-qualification screener. Answer keys never go to the browser, and a screened-out profile cannot retry that offer for 24 hours.
- iPhone: install as a PWA via Safari **Add to Home Screen**, or build a native IPA with Capacitor (native APNs push included). See `IOS-APP.md`.
- Windows: download the installer or portable `.exe` from `/install` (Desktop tab) or `/download`. The files are hosted as assets on the latest GitHub release, because they are too large for git. Build outputs (`dist-electron/` and `public/downloads/`) are git-ignored. See `WINDOWS-APP.md`.
- Every offer type (survey, game, video, app install) can carry a `qualify` screener. The shared client gate posts to `/api/offers/:slug/qualify`; the server records `qualified` for 30 minutes and a mismatch blocks the offer for 24 hours.
- Payout status is driven by NOWPayments IPN callbacks, with a 5s tracker poll and a daily reconciliation cron as fallbacks. If the IPN URL is not publicly reachable, only the fallbacks run — set `APP_URL` to the public origin before going live.
