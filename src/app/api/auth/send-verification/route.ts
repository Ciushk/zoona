import { NextResponse } from 'next/server';
import { getAppUrl, sendAccountVerificationEmail } from '@/lib/email';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

const COOLDOWN_MS = 55 * 1000;
const verificationCooldownMap = new Map<string, number>();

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

  const now = Date.now();
  const lastSent = verificationCooldownMap.get(uid) || 0;
  if (now - lastSent < COOLDOWN_MS) {
    const retryAfterSeconds = Math.max(1, Math.ceil((COOLDOWN_MS - (now - lastSent)) / 1000));
    return NextResponse.json(
      {
        error: `Te rugăm să aștepți ${retryAfterSeconds} secunde înainte de a solicita un nou email de confirmare.`,
        retryAfterSeconds,
      },
      { status: 429 }
    );
  }

  try {
    const userRecord = await adminAuth.getUser(uid);
    const email = (userRecord.email || '').trim();
    if (!email) {
      return NextResponse.json(
        { error: 'Contul nu are o adresă de email asociată.' },
        { status: 400 }
      );
    }

    if (userRecord.emailVerified) {
      return NextResponse.json({
        ok: true,
        alreadyVerified: true,
        message: 'Adresa ta de email este deja confirmată.',
      });
    }

    let userName = userRecord.displayName || '';
    const adminDb = getAdminDb();
    if (!userName && adminDb) {
      const profileSnap = await adminDb.collection('users').doc(uid).get().catch(() => null);
      if (profileSnap?.exists) {
        const profileName = profileSnap.data()?.name;
        if (typeof profileName === 'string') {
          userName = profileName;
        }
      }
    }

    const appUrl = getAppUrl();
    const verificationUrl = await adminAuth.generateEmailVerificationLink(email, {
      url: `${appUrl}/cont`,
    });

    const emailRes = await sendAccountVerificationEmail({
      to: email,
      userName,
      verificationUrl,
    });

    verificationCooldownMap.set(uid, now);
    if (verificationCooldownMap.size > 2000) {
      for (const [key, ts] of verificationCooldownMap.entries()) {
        if (now - ts > COOLDOWN_MS * 2) verificationCooldownMap.delete(key);
      }
    }

    return NextResponse.json({
      ok: true,
      sent: emailRes.sent,
      skipped: emailRes.skipped,
      message: 'Emailul de confirmare a fost trimis.',
    });
  } catch (err) {
    console.warn('[Auth SendVerification] Error:', err);
    return NextResponse.json(
      { error: 'Nu am putut trimite emailul de confirmare. Încearcă din nou.' },
      { status: 500 }
    );
  }
}
