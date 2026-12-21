import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Native iOS shell for Cashcade.
 *
 * The Next.js app is server-rendered, so the native shell loads the deployed
 * site directly. Set CAPACITOR_SERVER_URL to your production URL before you
 * sync. See IOS-APP.md for the full Xcode / IPA steps.
 */
const serverUrl = process.env.CAPACITOR_SERVER_URL || 'https://cash-cade.vercel.app';

const config: CapacitorConfig = {
  appId: 'app.cashcade.mobile',
  appName: 'Cashcade',
  webDir: 'public',
  server: {
    url: serverUrl,
    cleartext: false,
    androidScheme: 'https',
  },
  ios: {
    contentInset: 'automatic',
    allowsLinkPreview: false,
  },
  plugins: {
    PushNotifications: {
      // In the foreground the app shows its own in-app toast. No native banner
      // is drawn, so an open app never gets both a banner and a toast.
      presentationOptions: [],
    },
  },
};

export default config;
