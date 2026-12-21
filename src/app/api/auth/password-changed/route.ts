import { NextResponse } from 'next/server';
import { sendPasswordChangedEmail } from '@/lib/email';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

const DEDUPE_MS = 30 * 1000;
const recentConfirmationMap = new Map<string, number>();

export async function POST(req: Request) {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!idToken) {
    return NextResponse.json({ error: 'Autentificare necesară.' }, { status: 401 });
  }

  const adminAuth = getAdminAuth();
  if (!adminAuth) {
    return NextResponse.json({ error: 'Firebase Admin indisponibil.' }, { status: 500 });
  }

  let uid: string;
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    uid = decoded.uid;
  } catch {
    return NextResponse.json({ error: 'Sesiune invalidă.' }, { status: 401 });
  }

  let mode: 'direct' | 'check_reset' = 'direct';
  try {
    const body = (await req.json()) as { mode?: string };
    if (body.mode === 'check_reset') {
      mode = 'check_reset';
    }
  } catch {
    // default to 'direct'
  }

  const now = Date.now();
  const lastSent = recentConfirmationMap.get(uid) || 0;
  if (now - lastSent < DEDUPE_MS) {
    return NextResponse.json({ ok: true, skipped: true });
  }

  try {
    const userRecord = await adminAuth.getUser(uid);
    const email = (userRecord.email || '').trim();
    if (!email) {
      return NextResponse.json({ ok: true, skipped: true });
    }

    const adminDb = getAdminDb();

    if (mode === 'check_reset') {
      if (!adminDb) {
        return NextResponse.json({ ok: true, skipped: true });
      }
      const eventRef = adminDb.collection('auth_events').doc(uid);
      const eventSnap = await eventRef.get().catch(() => null);
      const requestedAtStr = eventSnap?.exists
        ? (eventSnap.data()?.passwordResetRequestedAt as string | undefined)
        : undefined;
      if (!requestedAtStr) {
        return NextResponse.json({ ok: true, skipped: true });
      }

      const requestedAtMs = new Date(requestedAtStr).getTime();
      const tokensValidAfterMs = userRecord.tokensValidAfterTime
        ? new Date(userRecord.tokensValidAfterTime).getTime()
        : 0;
      const withinWindow = now - requestedAtMs < 24 * 60 * 60 * 1000;

      if (!withinWindow || tokensValidAfterMs <= requestedAtMs) {
        if (!withinWindow) {
          await eventRef.delete().catch(() => {});
        }
        return NextResponse.json({ ok: true, skipped: true });
      }

      await eventRef.delete().catch(() => {});
    }

    let userName = userRecord.displayName || '';
    if (!userName && adminDb) {
      const profileSnap = await adminDb.collection('users').doc(uid).get().catch(() => null);
      if (profileSnap?.exists) {
        const profileName = profileSnap.data()?.name;
        if (typeof profileName === 'string') {
          userName = profileName;
        }
      }
    }

    const emailRes = await sendPasswordChangedEmail({
      to: email,
      userName,
      changedAt: new Date(now),
    });

    recentConfirmationMap.set(uid, now);
    if (recentConfirmationMap.size > 2000) {
      for (const [k, ts] of recentConfirmationMap.entries()) {
        if (now - ts > DEDUPE_MS * 2) recentConfirmationMap.delete(k);
      }
    }

    return NextResponse.json({
      ok: true,
      sent: emailRes.sent,
      skipped: emailRes.skipped,
    });
  } catch (err) {
    console.warn('[Auth PasswordChanged] Error:', err);
    return NextResponse.json(
      { error: 'Nu am putut trimite confirmarea modificării parolei.' },
      { status: 500 }
    );
  }
}
