# Install Cashcade on an iPhone

There are two ways to put Cashcade on a real iPhone. Pick one.

## Option 1: PWA (no Mac needed)

The site is already a full PWA. This works today.

1. Open the live site in **Safari** on the iPhone. Do not use Chrome.
2. Tap **Share**.
3. Tap **Add to Home Screen**, then **Add**.
4. Open Cashcade from the Home Screen. Sign in.
5. Go to **Settings** (or `/install`) and turn on **Push notifications**.
6. Allow notifications when iOS asks.

Notes:

- iOS 16.4 or newer delivers web push to Home Screen apps. A normal Safari tab gets no push.
- Hold a push notification to see actions such as **Open**, **Dismiss**, and payout actions. The service worker (`public/sw.js`) already registers these actions.
- Actions open the right page in the app. Approve and dismiss actions call the existing API.

## Option 2: Native IPA (needs a Mac with Xcode)

Windows cannot sign an iOS app. Use a Mac (or a cloud Mac such as MacinCloud) with Xcode 15 or newer and an Apple ID added to Xcode.

The app is server-rendered, so the native shell loads the live site. This keeps every page, API route and update in one place.

### Steps

```bash
npm install
export CAPACITOR_SERVER_URL="https://your-production-domain.com"
npx cap add ios
npm run ios:sync
npm run ios:open
```

In Xcode:

1. Select the **App** target, then **Signing & Capabilities**.
2. Pick your **Team** (your Apple ID).
3. Change the **Bundle Identifier** if `app.cashcade.mobile` is taken, and update `appId` in `capacitor.config.ts`.
4. Connect the iPhone with a USB cable. Trust the computer on the phone.
5. Pick the iPhone as the run target and press **Run**.

### Build an IPA file

1. In Xcode choose **Product → Archive**.
2. In Organizer, choose **Distribute App**.
3. Choose **Ad Hoc** for your own registered devices, or **Development** for a quick install.
4. Export the `.ipa` file.
5. Install it on the iPhone with Apple Configurator, or drag it into Devices and Simulators in Xcode.

For a personal device you can also use a free Apple ID. The app stops working after 7 days, then run it from Xcode again. A paid Apple Developer account gives 1-year builds and TestFlight.

### Native iOS push (APNs) with action buttons

The app already includes the native push bridge (`components/native-push-bridge.tsx`).
It registers the APNs token with `/api/push/native` and runs the actions.

1. In Xcode, select **App → Signing & Capabilities → + Capability → Push Notifications**.
2. Add **Background Modes** and tick **Remote notifications**.
3. In Apple Developer → **Keys**, create a key with **Apple Push Notifications service (APNs)**. Download the `.p8` file once.
4. Set these server values (Vercel env or `.env`):

```bash
APNS_KEY_ID=ABC123DEFG
APNS_TEAM_ID=DEF1234567
APNS_BUNDLE_ID=app.cashcade.mobile   # must match capacitor.config.ts appId
APNS_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"
APNS_ENVIRONMENT=production          # or sandbox for Xcode debug builds
```

5. In `ios/App/App/AppDelegate.swift`, add the notification categories and the delegate methods:

```swift
import UserNotifications

// In application(_:didFinishLaunchingWithOptions:) add:
let open = UNNotificationAction(identifier: "open", title: "Open", options: [.foreground])
let markRead = UNNotificationAction(identifier: "mark_read", title: "Got it", options: [])
let approve = UNNotificationAction(identifier: "approve", title: "Approve", options: [.foreground])
let deny = UNNotificationAction(identifier: "deny", title: "Deny", options: [.destructive, .foreground])
let categories: Set<UNNotificationCategory> = [
  UNNotificationCategory(identifier: "CASH_APPROVAL", actions: [approve, deny], intentIdentifiers: []),
  UNNotificationCategory(identifier: "CASH_OFFER", actions: [open, markRead], intentIdentifiers: []),
  UNNotificationCategory(identifier: "CASH_CASHOUT", actions: [open, markRead], intentIdentifiers: []),
  UNNotificationCategory(identifier: "CASH_LOGIN", actions: [open, markRead], intentIdentifiers: []),
  UNNotificationCategory(identifier: "CASH_BONUS", actions: [open, markRead], intentIdentifiers: []),
  UNNotificationCategory(identifier: "CASH_SYSTEM", actions: [open, markRead], intentIdentifiers: []),
  UNNotificationCategory(identifier: "CASH_MARKETING", actions: [open, markRead], intentIdentifiers: [])
]
UNUserNotificationCenter.current().setNotificationCategories(categories)
UNUserNotificationCenter.current().delegate = self

// Add this extension in the same file:
extension AppDelegate: UNUserNotificationCenterDelegate {
  func userNotificationCenter(_ center: UNUserNotificationCenter,
                              willPresent notification: UNNotification,
                              withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
    completionHandler([.banner, .sound, .badge])
  }
}
```

6. Run `npm run ios:sync`, open Xcode, and run on the iPhone. Accept the notification prompt.
7. Go to **Settings → Notifications → Send test**. Hold the notification to see the buttons.

Notes:

- An Xcode debug build uses the APNs **sandbox**. Set `APNS_ENVIRONMENT=sandbox` until you export a release or Ad Hoc build.
- Without APNs keys, the native app still receives pushes through the installed PWA Web Push path, and the site keeps working everywhere else.
- `lib/native-push.ts` sends each push with the matching category. `lib/push.ts` delivers to both APNs tokens and web push subscriptions.

### App Store note

Apple may reject a shell that only loads a website under guideline 4.2. For a personal install this is fine. For the App Store, add native value (for example native push, haptics or an offline shell) or ship as a PWA.
