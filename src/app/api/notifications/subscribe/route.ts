import { createHash } from 'crypto';
import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

interface SubscribeBody {
  subscription?: {
    endpoint?: string;
    keys?: {
      p256dh?: string;
      auth?: string;
    };
  };
  deviceLabel?: string;
}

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

  let body: SubscribeBody;
  try {
    body = (await req.json()) as SubscribeBody;
  } catch {
    return NextResponse.json({ error: 'Payload invalid.' }, { status: 400 });
  }

  const endpoint = body.subscription?.endpoint?.trim() || '';
  const p256dh = body.subscription?.keys?.p256dh?.trim() || '';
  const authKey = body.subscription?.keys?.auth?.trim() || '';

  if (!endpoint || !p256dh || !authKey) {
    return NextResponse.json(
      { error: 'Subscripție Web Push incompletă.' },
      { status: 400 }
    );
  }

  const subId = createHash('sha256').update(endpoint).digest('hex').slice(0, 24);
  const nowIso = new Date().toISOString();
  const userAgent = req.headers.get('user-agent') || '';
  const deviceLabel = (body.deviceLabel || 'Dispozitiv Zoona').trim().slice(0, 80);

  await adminDb
    .collection('users')
    .doc(uid)
    .collection('pushSubscriptions')
    .doc(subId)
    .set(
      {
        id: subId,
        endpoint,
        keys: { p256dh, auth: authKey },
        deviceLabel,
        userAgent,
        createdAt: nowIso,
        lastUsedAt: nowIso,
      },
      { merge: true }
    );

  return NextResponse.json({ ok: true, id: subId });
}
