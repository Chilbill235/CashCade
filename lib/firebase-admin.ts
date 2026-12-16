import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { HttpError } from './api';

type FirebaseServiceAccount = {
  projectId: string;
  clientEmail: string;
  privateKey: string;
};

function cleanPrivateKey(value: string): string {
  return value.replace(/\\n/g, '\n');
}

function parseServiceAccount(raw: string): FirebaseServiceAccount | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let text = trimmed;
  if (!trimmed.startsWith('{')) {
    try {
      text = Buffer.from(trimmed, 'base64').toString('utf8');
    } catch {
      return null;
    }
  }
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>;
    const projectId = typeof parsed.project_id === 'string' ? parsed.project_id.trim() : '';
    const clientEmail = typeof parsed.client_email === 'string' ? parsed.client_email.trim() : '';
    const privateKey =
      typeof parsed.private_key === 'string' ? cleanPrivateKey(parsed.private_key.trim()) : '';
    if (!projectId || !clientEmail || !privateKey) return null;
    return { projectId, clientEmail, privateKey };
  } catch {
    return null;
  }
}

function resolveServiceAccount(): FirebaseServiceAccount | null {
  const fromJson = parseServiceAccount(
    (process.env.FIREBASE_SERVICE_ACCOUNT_KEY || process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim(),
  );
  if (fromJson) return fromJson;

  const projectId = (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    ''
  ).trim();
  const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || '').trim();
  const privateKey = cleanPrivateKey((process.env.FIREBASE_PRIVATE_KEY || '').trim());
  if (projectId && clientEmail && privateKey) {
    return { projectId, clientEmail, privateKey };
  }
  return null;
}

export function firebaseAdminConfigured(): boolean {
  return Boolean(resolveServiceAccount() || process.env.GOOGLE_APPLICATION_CREDENTIALS);
}

/**
 * Server-only Firebase Admin Auth. Used to verify the Firebase Phone Auth
 * ID token before marking the account's phone number as verified.
 */
export function getFirebaseAdminAuth(): Auth {
  if (getApps().length) return getAuth();

  const account = resolveServiceAccount();
  try {
    if (account) {
      initializeApp({
        credential: cert({
          projectId: account.projectId,
          clientEmail: account.clientEmail,
          privateKey: account.privateKey,
        }),
        projectId: account.projectId,
      });
    } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      const projectId = (
        process.env.FIREBASE_PROJECT_ID ||
        process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
        ''
      ).trim();
      initializeApp({ projectId: projectId || undefined });
    } else {
      throw new HttpError(
        503,
        'Phone verification is not configured on this deployment.',
        'phone_auth_unconfigured',
      );
    }
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('[firebase-admin] initialization failed', error);
    throw new HttpError(
      503,
      'Phone verification is not configured correctly on this deployment.',
      'phone_auth_unconfigured',
    );
  }

  return getAuth();
}
