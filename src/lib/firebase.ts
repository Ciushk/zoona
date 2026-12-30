import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  FacebookAuthProvider,
  getAuth,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  OAuthProvider,
  type Auth,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';

// Note: authDomain should be "<projectId>.firebaseapp.com" (which serves /__/auth/handler and /__/firebase/init.json).
// Add zoona.ro and your App Hosting domain in Firebase Console -> Authentication -> Settings -> Authorized domains.
const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain:
    process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ||
    (projectId ? `${projectId}.firebaseapp.com` : undefined),
  projectId,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

if (isFirebaseConfigured) {
  app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  if (typeof window !== 'undefined') {
    try {
      auth = initializeAuth(app, {
        persistence: [indexedDBLocalPersistence, browserLocalPersistence],
        popupRedirectResolver: browserPopupRedirectResolver,
      });
    } catch {
      // Already initialized (e.g. during HMR)
      auth = getAuth(app);
    }
  } else {
    auth = getAuth(app);
  }
  if (auth) {
    auth.languageCode = 'ro';
  }
  const databaseId = process.env.NEXT_PUBLIC_FIREBASE_DATABASE_ID || 'default';
  if (typeof window !== 'undefined') {
    try {
      db = initializeFirestore(
        app,
        { experimentalAutoDetectLongPolling: true },
        databaseId
      );
    } catch {
      db = getFirestore(app, databaseId);
    }
  } else {
    db = getFirestore(app, databaseId);
  }
}

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const facebookProvider = new FacebookAuthProvider();
facebookProvider.addScope('email');

export const yahooProvider = new OAuthProvider('yahoo.com');
yahooProvider.addScope('email');
yahooProvider.addScope('profile');

export { app as firebaseApp, auth, db };

export function mapFirestoreError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';

  switch (code) {
    case 'permission-denied':
      return 'Nu ai permisiunea necesară pentru această operațiune în baza de date.';
    case 'unauthenticated':
      return 'Sesiunea a expirat. Te rugăm să te autentifici din nou.';
    case 'unavailable':
    case 'deadline-exceeded':
      return 'Baza de date este temporar indisponibilă. Verifică conexiunea și încearcă din nou.';
    case 'not-found':
      return 'Înregistrarea solicitată nu a fost găsită.';
    default:
      return 'A apărut o eroare la salvarea datelor. Încearcă din nou.';
  }
}

export function mapFirebaseAuthError(
  error: unknown,
  provider?: 'email' | 'google' | 'facebook' | 'yahoo'
): string {
  const message =
    typeof error === 'object' && error !== null && 'message' in error
      ? String((error as { message?: unknown }).message || '')
      : typeof error === 'string'
        ? error
        : '';
  if (/missing initial state/i.test(message)) {
    console.error('[Firebase Auth Error]', 'missing initial state', provider ?? 'unknown', error);
    return 'Autentificarea cu Yahoo nu a reușit. Încearcă din nou sau folosește altă metodă.';
  }
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-credential':
      if (provider === 'facebook') {
        return 'Nu am putut finaliza autentificarea cu Facebook. Încearcă din nou sau folosește altă metodă.';
      }
      if (provider === 'google') {
        return 'Nu am putut finaliza autentificarea cu Google. Încearcă din nou sau folosește altă metodă.';
      }
      if (provider === 'yahoo') {
        return 'Nu am putut finaliza autentificarea cu Yahoo. Încearcă din nou sau folosește altă metodă.';
      }
      return 'Emailul sau parola este incorectă.';
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Emailul sau parola este incorectă.';
    case 'auth/email-already-in-use':
      return 'Există deja un cont cu această adresă de email.';
    case 'auth/weak-password':
      return 'Parola trebuie să aibă cel puțin 6 caractere.';
    case 'auth/invalid-email':
      return 'Adresa de email nu este validă.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Autentificarea a fost anulată.';
    case 'auth/popup-blocked':
      return 'Browserul a blocat fereastra de autentificare. Permite pop-up-urile și încearcă din nou.';
    case 'auth/account-exists-with-different-credential': {
      if (provider === 'facebook') {
        const customData =
          typeof error === 'object' && error !== null && 'customData' in error
            ? (error as { customData?: { email?: unknown } }).customData
            : undefined;
        const email =
          typeof customData?.email === 'string' && customData.email.trim()
            ? customData.email.trim()
            : '';
        return email
          ? `Există deja un cont Zoona cu adresa ${email}. Conectează-te cu Google sau cu emailul și parola folosite inițial pentru această adresă.`
          : 'Există deja un cont Zoona cu adresa de email a contului tău Facebook. Conectează-te cu Google sau cu emailul și parola folosite inițial pentru această adresă.';
      }
      return 'Există deja un cont cu acest email folosind altă metodă de autentificare. Conectează-te cu metoda folosită inițial pentru acest email.';
    }
    case 'auth/unauthorized-domain':
    case 'auth/operation-not-allowed':
      console.error('[Firebase Auth Error]', code, provider ?? 'unknown', error);
      return 'Această metodă de autentificare este temporar indisponibilă. Încearcă altă variantă.';
    case 'auth/network-request-failed':
      return 'Eroare de rețea la conectare. Verifică conexiunea la internet și încearcă din nou.';
    case 'auth/too-many-requests':
      return 'Prea multe încercări. Te rugăm să încerci din nou peste câteva minute.';
    default:
      if (code) {
        console.error('[Firebase Auth Error]', code, provider ?? 'unknown', error);
      }
      return 'Nu am putut finaliza autentificarea. Încearcă din nou.';
  }
}
