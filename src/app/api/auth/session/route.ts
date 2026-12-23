import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getAdminAuth } from '@/lib/firebase-admin';

const SESSION_COOKIE_NAME = 'zoona_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 14; // 14 days (Firebase Admin max)
const SESSION_EXPIRES_IN_MS = SESSION_MAX_AGE_SECONDS * 1000;

function getCookieOptions(maxAge = SESSION_MAX_AGE_SECONDS) {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge,
  };
}

export async function POST(req: Request) {
  const adminAuth = getAdminAuth();
  if (!adminAuth) {
    return NextResponse.json({ ok: false }, { status: 503 });
  }

  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!idToken) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  try {
    await adminAuth.verifyIdToken(idToken);
    const sessionCookie = await adminAuth.createSessionCookie(idToken, {
      expiresIn: SESSION_EXPIRES_IN_MS,
    });

    const res = NextResponse.json({ ok: true });
    res.cookies.set({
      ...getCookieOptions(),
      value: sessionCookie,
    });
    return res;
  } catch {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
}

export async function GET() {
  const adminAuth = getAdminAuth();
  if (!adminAuth) {
    return NextResponse.json({ ok: false });
  }

  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionCookie) {
    return NextResponse.json({ ok: false });
  }

  try {
    const decoded = await adminAuth.verifySessionCookie(sessionCookie, true);
    const customToken = await adminAuth.createCustomToken(decoded.uid);
    return NextResponse.json({ ok: true, customToken });
  } catch {
    const res = NextResponse.json({ ok: false });
    res.cookies.set({
      ...getCookieOptions(0),
      value: '',
    });
    return res;
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set({
    ...getCookieOptions(0),
    value: '',
  });
  return res;
}
