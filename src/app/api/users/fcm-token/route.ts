import { FieldValue } from 'firebase-admin/firestore';
import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

const VALID_PLATFORMS = new Set(['android', 'ios', 'web']);

export async function POST(req: Request) {
  const adminAuth = getAdminAuth();
  const adminDb = getAdminDb();
  if (!adminAuth || !adminDb) {
    return NextResponse.json({ error: 'Serviciu server indisponibil.' }, { status: 500 });
  }

  const authHeader = req.headers.get('authorization') || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!bearerToken) {
    return NextResponse.json({ error: 'Autentificare necesară.' }, { status: 401 });
  }

  let uid = '';
  try {
    const decoded = await adminAuth.verifyIdToken(bearerToken);
    uid = decoded.uid;
  } catch {
    return NextResponse.json({ error: 'Token invalid.' }, { status: 401 });
  }

  let body: { token?: unknown; platform?: unknown };
  try {
    body = (await req.json()) as { token?: unknown; platform?: unknown };
  } catch {
    return NextResponse.json({ error: 'Payload JSON invalid.' }, { status: 400 });
  }

  const fcmToken = typeof body.token === 'string' ? body.token.trim() : '';
  const platform = typeof body.platform === 'string' ? body.platform.trim().toLowerCase() : 'android';

  if (!fcmToken || fcmToken.length < 16 || fcmToken.length > 4096) {
    return NextResponse.json({ error: 'Token FCM invalid.' }, { status: 400 });
  }

  if (!VALID_PLATFORMS.has(platform)) {
    return NextResponse.json({ error: 'Platformă invalidă.' }, { status: 400 });
  }

  try {
    await adminDb
      .collection('users')
      .doc(uid)
      .set(
        {
          fcmTokens: FieldValue.arrayUnion(fcmToken),
          lastNativePlatform: platform,
          fcmTokenUpdatedAt: new Date().toISOString(),
        },
        { merge: true }
      );

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[users/fcm-token] error:', err);
    return NextResponse.json({ error: 'Nu am putut salva token-ul FCM.' }, { status: 500 });
  }
}
