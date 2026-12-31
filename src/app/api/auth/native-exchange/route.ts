import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const EXPECTED_PROJECT_ID = 'zoona-bf1c2';
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 10;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function clientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for') || '';
  const first = forwarded.split(',')[0]?.trim();
  return first || req.headers.get('x-real-ip') || 'unknown';
}

function isRateLimited(key: string): boolean {
  const now = Date.now();
  if (rateBuckets.size > 5000) {
    for (const [k, v] of rateBuckets) {
      if (v.resetAt <= now) rateBuckets.delete(k);
    }
  }
  const bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }
  bucket.count += 1;
  return bucket.count > RATE_LIMIT_MAX;
}

function logAuth(step: string, code = '', extra?: Record<string, unknown>) {
  const payload: Record<string, unknown> = { provider: 'yahoo', step };
  if (code) payload.code = String(code).slice(0, 80);
  if (extra) Object.assign(payload, extra);
  console.log('ZOONA_AUTH_LOG ' + JSON.stringify(payload));
}

function jsonError(error: string, status: number, code?: string) {
  return NextResponse.json(
    code ? { ok: false, error, code } : { ok: false, error },
    { status, headers: { 'Cache-Control': 'no-store' } }
  );
}

function cleanText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Exchanges a Firebase ID token obtained by the native Android Firebase Auth SDK
 * (Yahoo sign-in via @capacitor-firebase/authentication) for a custom token that
 * the WebView signs in with using signInWithCustomToken. Tokens are never logged.
 */
export async function POST(req: Request) {
  if (isRateLimited(clientIp(req))) {
    logAuth('rate_limited', 'rate_limited', { status: 429 });
    return jsonError('Prea multe încercări. Așteaptă un minut și încearcă din nou.', 429, 'rate_limited');
  }

  let body: { idToken?: unknown };
  try {
    body = (await req.json()) as { idToken?: unknown };
  } catch {
    logAuth('parse_body', 'invalid_json', { status: 400 });
    return jsonError('Cerere invalidă.', 400, 'invalid_json');
  }

  const idToken = cleanText(body?.idToken);
  if (!idToken || idToken.length < 100 || idToken.length > 8192) {
    logAuth('validate_token', 'missing_or_invalid_len', { status: 400, len: idToken.length });
    return jsonError('Lipsește tokenul de autentificare.', 400, 'missing_id_token');
  }

  const adminAuth = getAdminAuth();
  const adminDb = getAdminDb();
  if (!adminAuth || !adminDb) {
    logAuth('init_admin', 'admin_unavailable', { status: 503, hasAuth: Boolean(adminAuth), hasDb: Boolean(adminDb) });
    return jsonError('Serviciul de autentificare nu este disponibil momentan.', 503, 'admin_unavailable');
  }

  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(idToken, true);
  } catch (err) {
    const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code: unknown }).code) : 'verify_failed';
    logAuth('verify_id_token', code, { status: 401 });
    return jsonError('Sesiunea de autentificare nu este validă sau a expirat. Încearcă din nou.', 401, code);
  }

  if (decoded.aud !== EXPECTED_PROJECT_ID || !decoded.uid) {
    logAuth('verify_aud', 'aud_mismatch', { status: 401, aud: String(decoded.aud || '').slice(0, 48), hasUid: Boolean(decoded.uid) });
    return jsonError('Sesiunea de autentificare nu aparține Zoona.ro.', 401, 'aud_mismatch');
  }

  try {
    const userRecord = await adminAuth.getUser(decoded.uid);
    if (userRecord.disabled) {
      logAuth('get_user', 'user_disabled', { status: 403 });
      return jsonError('Acest cont este dezactivat.', 403, 'user_disabled');
    }

    // Upsert the Firestore profile the same way the web login does, without
    // overwriting existing fields with blank values.
    const yahooProfile = userRecord.providerData.find((p) => p.providerId === 'yahoo.com');
    const name = cleanText(userRecord.displayName) || cleanText(yahooProfile?.displayName);
    const email = cleanText(userRecord.email) || cleanText(yahooProfile?.email);
    const photo = cleanText(userRecord.photoURL) || cleanText(yahooProfile?.photoURL);
    const providerIds = userRecord.providerData.map((p) => p.providerId);
    const authProvider = providerIds.includes('google.com')
      ? 'google'
      : providerIds.includes('facebook.com')
        ? 'facebook'
        : 'email';

    const ref = adminDb.collection('users').doc(decoded.uid);
    await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) {
        tx.set(ref, {
          id: decoded.uid,
          name: name || (email ? email.split('@')[0] : '') || 'Utilizator Zoona',
          email,
          avatar_url: photo || null,
          phone: '',
          phone_verified: false,
          id_verified: Boolean(userRecord.emailVerified),
          email_verified: Boolean(userRecord.emailVerified),
          auth_provider: authProvider,
          accountType: 'individual',
          onboardingCompleted: false,
          avg_response_minutes: null,
          response_sample_count: 0,
          rating_avg: 0,
          rating_count: 0,
          city: '',
          county: '',
          created_at: new Date().toISOString(),
        });
        return;
      }
      const data = snap.data() || {};
      const patch: Record<string, unknown> = {};
      if (!cleanText(data.name) && name) patch.name = name;
      if (!cleanText(data.email) && email) patch.email = email;
      if (!cleanText(data.avatar_url) && photo) patch.avatar_url = photo;
      if (!cleanText(data.created_at)) {
        patch.created_at = userRecord.metadata.creationTime
          ? new Date(userRecord.metadata.creationTime).toISOString()
          : new Date().toISOString();
      }
      if (Object.keys(patch).length > 0) tx.set(ref, patch, { merge: true });
    });

    const customToken = await adminAuth.createCustomToken(decoded.uid);
    logAuth('success', 'ok', { status: 200, providers: providerIds.slice(0, 5) });
    return NextResponse.json(
      { ok: true, customToken },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code: unknown }).code)
        : 'unknown';
    logAuth('exchange_exception', code, { status: 500 });
    return jsonError('Autentificarea nu a putut fi finalizată. Încearcă din nou.', 500, code);
  }
}
