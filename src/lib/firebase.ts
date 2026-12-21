import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  FacebookAuthProvider,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  type Auth,
} from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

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
  auth = getAuth(app);
  if (typeof window !== 'undefined') {
    setPersistence(auth, browserLocalPersistence).catch(() => {});
  }
  db = getFirestore(app, process.env.NEXT_PUBLIC_FIREBASE_DATABASE_ID || 'default');
}

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const facebookProvider = new FacebookAuthProvider();
facebookProvider.addScope('email');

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

export function mapFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-credential':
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
    case 'auth/account-exists-with-different-credential':
      return 'Există deja un cont cu acest email folosind altă metodă de autentificare.';
    case 'auth/unauthorized-domain':
      return 'Acest domeniu nu este autorizat în Firebase Console → Authentication → Settings → Authorized domains.';
    case 'auth/network-request-failed':
      return 'Eroare de rețea la conectarea cu Firebase. Verifică conexiunea și încearcă din nou.';
    case 'auth/operation-not-allowed':
      return 'Această metodă de autentificare nu este activată în Firebase Console → Authentication → Sign-in method.';
    case 'auth/too-many-requests':
      return 'Prea multe încercări. Te rugăm să încerci din nou peste câteva minute.';
    default:
      return code
        ? `Nu am putut finaliza autentificarea (${code}). Încearcă din nou.`
        : 'Nu am putut finaliza autentificarea. Încearcă din nou.';
  }
}
