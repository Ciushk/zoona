import { createHash } from 'crypto';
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

  let body: { endpoint?: string; subId?: string };
  try {
    body = (await req.json()) as { endpoint?: string; subId?: string };
  } catch {
    return NextResponse.json({ error: 'Payload invalid.' }, { status: 400 });
  }

  const subId =
    typeof body.subId === 'string' && body.subId.trim()
      ? body.subId.trim()
      : typeof body.endpoint === 'string' && body.endpoint.trim()
      ? createHash('sha256').update(body.endpoint.trim()).digest('hex').slice(0, 24)
      : '';

  if (!subId) {
    return NextResponse.json({ error: 'Lipsește endpoint sau subId.' }, { status: 400 });
  }

  await adminDb
    .collection('users')
    .doc(uid)
    .collection('pushSubscriptions')
    .doc(subId)
    .delete();

  return NextResponse.json({ ok: true, deletedId: subId });
}
