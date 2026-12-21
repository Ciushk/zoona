import { getAdminAuth, getAdminDb } from './firebase-admin';

export interface AdminVerificationResult {
  isAdmin: boolean;
  uid?: string;
  email?: string;
  status: 200 | 401 | 403 | 500;
  error?: string;
}

export function getConfiguredAdminEmails(): string[] {
  const raw = process.env.ADMIN_EMAILS || '';
  return raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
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
    if (email && adminEmails.includes(email)) {
      return { isAdmin: true, uid, email, status: 200 };
    }

    const userSnap = await adminDb.collection('users').doc(uid).get();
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
