import { randomBytes } from 'crypto';
import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

const HANDOFF_TTL_MS = 24 * 60 * 60 * 1000; // 24 ore (single-use)
const HANDOFF_COOKIE_NAME = 'zoona_pwa_handoff';

function getCookieValue(req: Request, name: string): string {
  const cookieHeader = req.headers.get('cookie') || '';
  for (const part of cookieHeader.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) {
      return decodeURIComponent(rest.join('=') || '').trim();
    }
  }
  return '';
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

  const token = randomBytes(24).toString('hex');
  const now = Date.now();
  await adminDb.collection('pwaHandoffTokens').doc(token).set({
    uid,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + HANDOFF_TTL_MS).toISOString(),
    used: false,
  });

  const res = NextResponse.json({ token });
  res.cookies.set(HANDOFF_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: Math.floor(HANDOFF_TTL_MS / 1000),
  });
  return res;
}

export async function DELETE(req: Request) {
  const existingToken = getCookieValue(req, HANDOFF_COOKIE_NAME);
  if (existingToken && /^[a-f0-9]{16,128}$/i.test(existingToken)) {
    const adminDb = getAdminDb();
    if (adminDb) {
      await adminDb
        .collection('pwaHandoffTokens')
        .doc(existingToken)
        .update({
          used: true,
          revokedAt: new Date().toISOString(),
        })
        .catch(() => {});
    }
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(HANDOFF_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return res;
}
