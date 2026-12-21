import { NextResponse } from 'next/server';
import { getAppUrl, sendPasswordResetEmail } from '@/lib/email';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

const IP_WINDOW_MS = 15 * 60 * 1000;
const IP_MAX_REQUESTS = 8;
const EMAIL_COOLDOWN_MS = 60 * 1000;

const ipHitsMap = new Map<string, number[]>();
const emailCooldownMap = new Map<string, number>();

const GENERIC_SUCCESS_MESSAGE =
  'Dacă există un cont Zoona asociat acestei adrese de email, vei primi în câteva momente un mesaj cu linkul de resetare a parolei.';

function getClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for') || '';
  const first = forwarded.split(',')[0]?.trim();
  return first || req.headers.get('x-real-ip')?.trim() || 'unknown';
}

function isIpRateLimited(ip: string, now: number): boolean {
  const existing = (ipHitsMap.get(ip) || []).filter((ts) => now - ts < IP_WINDOW_MS);
  if (existing.length >= IP_MAX_REQUESTS) {
    ipHitsMap.set(ip, existing);
    return true;
  }
  existing.push(now);
  ipHitsMap.set(ip, existing);

  if (ipHitsMap.size > 2000) {
    for (const [k, hits] of ipHitsMap.entries()) {
      const recent = hits.filter((ts) => now - ts < IP_WINDOW_MS);
      if (recent.length === 0) ipHitsMap.delete(k);
      else ipHitsMap.set(k, recent);
    }
  }
  return false;
}

export async function POST(req: Request) {
  const now = Date.now();
  const clientIp = getClientIp(req);

  if (isIpRateLimited(clientIp, now)) {
    return NextResponse.json(
      {
        ok: true,
        rateLimited: true,
        message: GENERIC_SUCCESS_MESSAGE,
      },
      { status: 200 }
    );
  }

  let email = '';
  try {
    const body = (await req.json()) as { email?: unknown };
    email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  } catch {
    return NextResponse.json({ ok: true, message: GENERIC_SUCCESS_MESSAGE }, { status: 200 });
  }

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ ok: true, message: GENERIC_SUCCESS_MESSAGE }, { status: 200 });
  }

  const lastForEmail = emailCooldownMap.get(email) || 0;
  if (now - lastForEmail < EMAIL_COOLDOWN_MS) {
    return NextResponse.json({ ok: true, message: GENERIC_SUCCESS_MESSAGE }, { status: 200 });
  }

  const adminAuth = getAdminAuth();
  if (!adminAuth) {
    return NextResponse.json({ ok: true, message: GENERIC_SUCCESS_MESSAGE }, { status: 200 });
  }

  try {
    const requestedAt = new Date(now);
    const appUrl = getAppUrl();
    const resetUrl = await adminAuth.generatePasswordResetLink(email, {
      url: `${appUrl}/cont`,
    });

    emailCooldownMap.set(email, now);
    if (emailCooldownMap.size > 2000) {
      for (const [k, ts] of emailCooldownMap.entries()) {
        if (now - ts > EMAIL_COOLDOWN_MS * 2) emailCooldownMap.delete(k);
      }
    }

    await sendPasswordResetEmail({
      to: email,
      resetUrl,
      requestedAt,
    });

    // Record reset request timestamp so we can confirm password change after reset
    const adminDb = getAdminDb();
    if (adminDb) {
      const userRecord = await adminAuth.getUserByEmail(email).catch(() => null);
      if (userRecord?.uid) {
        await adminDb
          .collection('auth_events')
          .doc(userRecord.uid)
          .set(
            {
              passwordResetRequestedAt: requestedAt.toISOString(),
            },
            { merge: true }
          )
          .catch(() => {});
      }
    }
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code: unknown }).code)
        : '';
    if (code !== 'auth/user-not-found') {
      console.warn('[Auth ResetPassword] Non-disclosed error:', code || err);
    }
  }

  // Always return 200 OK with generic message to prevent account enumeration
  return NextResponse.json({ ok: true, message: GENERIC_SUCCESS_MESSAGE }, { status: 200 });
}
