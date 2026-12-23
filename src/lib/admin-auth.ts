import { getAdminAuth, getAdminDb } from './firebase-admin';

export interface AdminVerificationResult {
  isAdmin: boolean;
  uid?: string;
  email?: string;
  status: 200 | 401 | 403 | 500;
  error?: string;
}

const DEFAULT_ADMIN_EMAILS = ['eu.andrei89@gmail.com'];

export function getConfiguredAdminEmails(): string[] {
  const raw = process.env.ADMIN_EMAILS || '';
  const envEmails = raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return Array.from(new Set([...DEFAULT_ADMIN_EMAILS, ...envEmails]));
}

export async function verifyAdminRequest(req: Request): Promise<AdminVerificationResult> {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!idToken) {
    return { isAdmin: false, status: 401, error: 'Autentificare necesară.' };
  }

  const adminAuth = getAdminAuth();
  const adminDb = getAdminDb();
  if (!adminAuth || !adminDb) {
    return { isAdmin: false, status: 500, error: 'Firebase Admin indisponibil.' };
  }

  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    const uid = decoded.uid;
    const email = (decoded.email || '').trim().toLowerCase();

    const adminEmails = getConfiguredAdminEmails();
    const userRef = adminDb.collection('users').doc(uid);
    const userSnap = await userRef.get();

    if (email && adminEmails.includes(email)) {
      if (!userSnap.exists || userSnap.data()?.role !== 'admin') {
        await userRef.set({ role: 'admin' }, { merge: true }).catch(() => {});
      }
      return { isAdmin: true, uid, email, status: 200 };
    }

    if (userSnap.exists && userSnap.data()?.role === 'admin') {
      return { isAdmin: true, uid, email, status: 200 };
    }

    return {
      isAdmin: false,
      uid,
      email,
      status: 403,
      error: 'Acces interzis. Nu ai drepturi de administrator.',
    };
  } catch {
    return { isAdmin: false, status: 401, error: 'Sesiune invalidă sau expirată.' };
  }
}
