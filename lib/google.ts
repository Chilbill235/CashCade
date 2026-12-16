import { HttpError } from './api';

/**
 * Google OpenID Connect (authorization-code) with the userinfo endpoint.
 * Enabled only when both credentials are present, so the UI can hide the
 * button instead of bouncing users to a broken redirect.
 */
export const GOOGLE_STATE_COOKIE = 'cashcade_google_state';
export const GOOGLE_NEXT_COOKIE = 'cashcade_google_next';
/**
 * The browser's device id, handed over before the Google redirect so the
 * callback can tell a known browser from a new one (and gate it accordingly).
 */
export const GOOGLE_DEVICE_COOKIE = 'cashcade_google_device';
/** Short-lived signed challenge after Google proves the email but 2FA is on. */
export const GOOGLE_2FA_COOKIE = 'cashcade_google_2fa';

export function googleConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function appBaseUrl() {
  return (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
}

/**
 * Where the Google OAuth round trip happens. Defaults to APP_URL; set AUTH_URL
 * when sign-in lives on its own host (e.g. https://auth.cashcade.gg) while the
 * dashboard stays on the main domain. The redirect URI in Google Cloud must
 * match this exactly.
 */
export function authBaseUrl() {
  return (process.env.AUTH_URL || appBaseUrl()).replace(/\/$/, '');
}

export function googleRedirectUri() {
  return `${authBaseUrl()}/api/auth/google/callback`;
}

export function googleAuthUrl(state: string) {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? '',
    redirect_uri: googleRedirectUri(),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeGoogleCode(code: string) {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID ?? '',
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? '',
      redirect_uri: googleRedirectUri(),
      grant_type: 'authorization_code',
    }),
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new HttpError(502, 'Google sign-in could not be completed. Please try again.', 'google_token_failed');
  }
  return (await response.json()) as { access_token?: string; id_token?: string };
}

export type GoogleProfile = {
  sub: string;
  email: string;
  email_verified: boolean;
  name?: string | null;
  picture?: string | null;
};

export async function fetchGoogleProfile(accessToken: string): Promise<GoogleProfile> {
  const response = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { authorization: `Bearer ${accessToken}` },
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new HttpError(502, 'Google did not return your profile. Please try again.', 'google_profile_failed');
  }
  const profile = (await response.json()) as GoogleProfile;
  if (!profile?.sub || !profile?.email) {
    throw new HttpError(502, 'Google did not share an email address for this account.', 'google_profile_incomplete');
  }
  return profile;
}
