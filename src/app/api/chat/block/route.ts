import { FieldValue } from 'firebase-admin/firestore';
import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

export async function POST(req: Request) {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!idToken) {
    return NextResponse.json({ error: 'Autentificare necesară.' }, { status: 401 });
  }

  const adminAuth = getAdminAuth();
  const adminDb = getAdminDb();
  if (!adminAuth || !adminDb) {
    return NextResponse.json({ error: 'Firebase Admin indisponibil.' }, { status: 500 });
  }

  let uid: string;
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    uid = decoded.uid;
  } catch {
    return NextResponse.json({ error: 'Sesiune invalidă.' }, { status: 401 });
  }

  let body: { targetUserId?: string; unblock?: boolean };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Payload invalid.' }, { status: 400 });
  }

  const targetUserId =
    typeof body.targetUserId === 'string' ? body.targetUserId.trim() : '';
  const unblock = body.unblock === true;

  if (!targetUserId || targetUserId === uid) {
    return NextResponse.json({ error: 'Utilizator invalid.' }, { status: 400 });
  }

  const userRef = adminDb.collection('users').doc(uid);
  await userRef.set(
    {
      blockedUsers: unblock
        ? FieldValue.arrayRemove(targetUserId)
        : FieldValue.arrayUnion(targetUserId),
    },
    { merge: true }
  );

  const updatedSnap = await userRef.get();
  const blockedUsers = Array.isArray(updatedSnap.data()?.blockedUsers)
    ? (updatedSnap.data()?.blockedUsers as string[])
    : [];

  return NextResponse.json({
    ok: true,
    blocked: !unblock,
    blockedUsers,
    message: unblock
      ? 'Utilizatorul a fost deblocat.'
      : 'Utilizatorul a fost blocat și nu îți mai poate trimite mesaje.',
  });
}
