# Cashcade iOS app (IPA) — build from Windows

The iOS app is a thin Capacitor shell that loads the deployed Cashcade site.
Nothing in the app needs Mac-only code until Xcode signs the build, so an IPA
can be produced from a Windows PC through a free GitHub Actions macOS runner.

## What you need

- This repository on GitHub (or upload it to a repo).
- A free GitHub account (the macOS runner is included in the free tier for
  public repos; private repos use a few included minutes).
- An Apple ID for installing on an iPhone. No paid developer account is needed
  if you sideload with **Sideloadly** or **AltStore** (free Apple ID signing
  expires after 7 days). For TestFlight / App Store you need the paid Apple
  Developer Program and a Mac or cloud Mac (Codemagic, Xcode Cloud, MacinCloud).

## Step 1 — Push the site URL

The shell loads `CAPACITOR_SERVER_URL` (default `https://cash-cade.vercel.app`).
If your production domain is different, add a repository variable named
`CAPACITOR_SERVER_URL` with your URL (**Settings → Secrets and variables →
Actions → Variables**).

## Step 2 — Run the iOS build workflow

1. Open **Actions → iOS IPA → Run workflow** (or push a tag like `v1.2.0`).
2. Wait about 6–10 minutes. The workflow:
   - runs `npx cap add ios` (creates `ios/`) and `npx cap sync ios`,
   - builds the app for `iphoneos` with code signing disabled,
   - zips `Payload/App.app` into `Cashcade-unsigned.ipa`,
   - uploads it as the **Cashcade-unsigned-ipa** artifact.
3. Download and unzip the artifact to get `Cashcade-unsigned.ipa`.

The workflow lives at `.github/workflows/ios.yml`.

## Step 3 — Install on the iPhone (from Windows)

1. Install **Sideloadly** from https://sideloadly.io on Windows and iTunes
   (or the Apple Devices app) for the iPhone driver.
2. Connect the iPhone with a cable, trust the PC, and open Sideloadly.
3. Drop `Cashcade-unsigned.ipa` into Sideloadly, enter your Apple ID, press
   **Start**. Sideloadly signs the IPA on Windows and installs it.
4. On the iPhone, trust the developer certificate in **Settings → General →
   VPN & Device Management** (first install only).
5. Open **Cashcade** from the home screen and sign in.

Re-run Sideloadly every 7 days with a fresh build when the free certificate
expires, or use a paid Apple Developer account for 1-year profiles.

## Optional — signed IPA / TestFlight

- **Codemagic / Xcode Cloud / Mac**: connect the repo, set the signing team and
  upload the App Store Connect API key. The Capacitor project in `ios/App` is a
  normal Xcode project (workspace `ios/App/App.xcworkspace`).
- **Running locally on a Mac:**
  ```bash
  npm install
  npx cap add ios
  CAPACITOR_SERVER_URL=https://cash-cade.vercel.app npx cap sync ios
  npx cap open ios
  ```
  Then Product → Archive → Distribute App.

## Native push (APNs)

Native iOS push is optional; the web build uses Web Push when the site is added
to the Home Screen (iOS 16.4+). To send native pushes from the shell:

1. Create an APNs Auth Key (.p8) in the Apple Developer portal and note the Key
   ID and Team ID.
2. Set server env vars used by `/api/push/native`: `APNS_KEY_ID`,
   `APNS_TEAM_ID`, `APNS_BUNDLE_ID` (`app.cashcade.mobile`), `APNS_PRIVATE_KEY`
   (the .p8 contents), `APNS_PRODUCTION=true` for TestFlight/App Store.
3. In Xcode (or the cloud Mac) enable **Push Notifications** and **Background
   Modes → Remote notifications** for the App target, then rebuild.

The in-app **Settings → Notifications → Native app push (iOS)** list shows
devices once they register.

## Quick check before a release

- The website builds and is reachable at `CAPACITOR_SERVER_URL` over HTTPS.
- `npx tsc --noEmit` passes.
- The workflow's `Cashcade-unsigned.ipa` artifact exists and is > 5 MB.
- If the app opens to a blank screen, check that the production URL loads in
  Safari and that `CAPACITOR_SERVER_URL` has no trailing slash errors.
