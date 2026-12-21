import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

export async function POST(req: Request) {
  let body: { token?: unknown };
  try {
    body = (await req.json()) as { token?: unknown };
  } catch {
    return NextResponse.json({ error: 'Payload invalid.' }, { status: 400 });
  }

  const token = typeof body.token === 'string' ? body.token.trim() : '';
  if (!token || token.length < 16) {
    return NextResponse.json({ error: 'Token invalid.' }, { status: 400 });
  }

  const adminAuth = getAdminAuth();
  const adminDb = getAdminDb();
  if (!adminAuth || !adminDb) {
    return NextResponse.json({ error: 'Firebase Admin indisponibil.' }, { status: 500 });
  }

  const docRef = adminDb.collection('pwaHandoffTokens').doc(token);

  try {
    const uid = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(docRef);
      if (!snap.exists) return null;
      const data = snap.data() as {
        uid?: string;
        expiresAt?: string;
        used?: boolean;
      };
      if (data.used || !data.uid || !data.expiresAt) return null;
      if (new Date(data.expiresAt).getTime() <= Date.now()) return null;

      tx.update(docRef, {
        used: true,
        usedAt: new Date().toISOString(),
      });
      return data.uid;
    });

    if (!uid) {
      return NextResponse.json(
        { error: 'Token-ul de sesiune a expirat sau a fost deja folosit.' },
        { status: 400 }
      );
    }

    const customToken = await adminAuth.createCustomToken(uid);
    return NextResponse.json({ customToken });
  } catch (err) {
    console.error('PWA handoff exchange error:', err);
    return NextResponse.json(
      { error: 'Nu am putut inițializa sesiunea PWA.' },
      { status: 500 }
    );
  }
}
