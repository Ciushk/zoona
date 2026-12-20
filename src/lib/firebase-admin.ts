import { cert, getApps, initializeApp, applicationDefault, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

function getOrInitAdminApp(): App | null {
  const existing = getApps();
  if (existing.length > 0) {
    return existing[0];
  }

  const projectId =
    process.env.FIREBASE_PROJECT_ID ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    'zoona-bf1c2';

  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (serviceAccountJson) {
    try {
      const parsed = JSON.parse(serviceAccountJson);
      return initializeApp({
        credential: cert(parsed),
        projectId,
      });
    } catch (err) {
      console.error('Invalid FIREBASE_SERVICE_ACCOUNT_KEY JSON:', err);
      return null;
    }
  }

  try {
    return initializeApp({
      credential: applicationDefault(),
      projectId,
    });
  } catch (err) {
    console.error('Firebase Admin init failed:', err);
    return null;
  }
}

export function getAdminAuth(): Auth | null {
  const app = getOrInitAdminApp();
  return app ? getAuth(app) : null;
}

export function getAdminDb(): Firestore | null {
  const app = getOrInitAdminApp();
  if (!app) return null;
  const databaseId = process.env.NEXT_PUBLIC_FIREBASE_DATABASE_ID || 'default';
  return getFirestore(app, databaseId);
}
