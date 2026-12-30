import {
  evaluateFreePromo,
  formatFreePromoExpiry,
  getAccountCreatedAt,
  FREE_PROMO_CAMPAIGN_END,
  FREE_PROMO_CAMPAIGN_ENDED_MESSAGE,
} from '@/lib/free-promo';
import type { Auth } from 'firebase-admin/auth';
import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { touchListingsMeta } from '@/lib/listings-meta-server';

const ALREADY_USED = 'Ai folosit deja activarea gratuită de 7 zile.';

async function getAuthCreationTime(adminAuth: Auth, uid: string): Promise<string | null> {
  try {
    const user = await adminAuth.getUser(uid);
    return user.metadata.creationTime || null;
  } catch (err) {
    if ((err as { code?: string }).code === 'auth/user-not-found') return null;
    throw err;
  }
}

async function evaluateForAccount(
  adminAuth: Auth,
  uid: string,
  user: Record<string, unknown>,
  hasServerClaim: boolean
) {
  let evaluation = evaluateFreePromo(user, { hasServerClaim });
  if (getAccountCreatedAt(user) === null) {
    const fallbackCreationTime = await getAuthCreationTime(adminAuth, uid);
    evaluation = evaluateFreePromo(user, { hasServerClaim, fallbackCreationTime });
  }
  return evaluation;
}

// Read-only eligibility check used by the promote page.
export async function GET(req: Request) {
  const headers = { 'Cache-Control': 'private, no-store, no-cache, must-revalidate, max-age=0' };
  const authHeader = req.headers.get('authorization') || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!idToken) {
    return NextResponse.json({ ok: false, error: 'Autentifică-te pentru a folosi activarea gratuită.' }, { status: 401, headers });
  }
  const adminAuth = getAdminAuth();
  const adminDb = getAdminDb();
  if (!adminAuth || !adminDb) {
    return NextResponse.json(
      { ok: false, error: 'Nu am putut verifica activarea gratuită. Încearcă din nou.' },
      { status: 500, headers }
    );
  }
  let uid: string;
  try {
    uid = (await adminAuth.verifyIdToken(idToken)).uid;
  } catch {
    return NextResponse.json({ ok: false, error: 'Sesiunea ta a expirat. Autentifică-te din nou.' }, { status: 401, headers });
  }
  try {
    const [uSnap, cSnap] = await Promise.all([
      adminDb.collection('users').doc(uid).get(),
      adminDb.collection('free_promo_claims').doc(uid).get(),
    ]);
    const user = uSnap.exists ? (uSnap.data() as Record<string, unknown>) : {};
    const evaluation = await evaluateForAccount(adminAuth, uid, user, cSnap.exists);
    return NextResponse.json({ ok: true, ...evaluation }, { headers });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Nu am putut verifica activarea gratuită. Încearcă din nou.' },
      { status: 500, headers }
    );
  }
}

export async function POST(req: Request) {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!idToken) {
    return NextResponse.json({ ok: false, error: 'Autentifică-te pentru a folosi activarea gratuită.' }, { status: 401 });
  }

  const adminAuth = getAdminAuth();
  const adminDb = getAdminDb();
  if (!adminAuth || !adminDb) {
    return NextResponse.json({ ok: false, error: 'Activarea gratuită nu este disponibilă momentan. Încearcă din nou.' }, { status: 500 });
  }

  let uid: string;
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    uid = decoded.uid;
  } catch {
    return NextResponse.json({ ok: false, error: 'Sesiunea ta a expirat. Autentifică-te din nou.' }, { status: 401 });
  }

  let body: { listingId?: string };
  try {
    body = (await req.json()) as { listingId?: string };
  } catch {
    return NextResponse.json({ ok: false, error: 'Cererea este invalidă. Reîncarcă pagina și încearcă din nou.' }, { status: 400 });
  }

  const listingId = typeof body.listingId === 'string' ? body.listingId.trim() : '';
  if (!listingId || listingId.includes('/')) {
    return NextResponse.json({ ok: false, error: 'Alege un anunț valid pentru activarea gratuită.' }, { status: 400 });
  }

  const userRef = adminDb.collection('users').doc(uid);
  const listingRef = adminDb.collection('listings').doc(listingId);
  // Server-only claim record (no client rule => denied to clients), so resetting the
  // profile flag from the browser cannot grant the free activation a second time.
  const claimRef = adminDb.collection('free_promo_claims').doc(uid);

  type ClaimResult =
    | { kind: 'ok'; promoted_until: string }
    | { kind: 'used' }
    | { kind: 'expired'; error: string }
    | { kind: 'missing' }
    | { kind: 'forbidden' }
    | { kind: 'inactive' }
    | { kind: 'already_promoted' }
    | { kind: 'banned' };

  let result: ClaimResult;
  try {
    result = await adminDb.runTransaction(async (tx) => {
      const [uSnap, lSnap, cSnap] = await Promise.all([
        tx.get(userRef),
        tx.get(listingRef),
        tx.get(claimRef),
      ]);
      const uData = uSnap.exists ? (uSnap.data() as Record<string, unknown>) : {};
      if (uData.banned === true) return { kind: 'banned' } as const;
      const eligibility = await evaluateForAccount(adminAuth!, uid, uData, cSnap.exists);
      if (!eligibility.eligible) {
        if (Date.now() >= FREE_PROMO_CAMPAIGN_END) {
          return { kind: 'expired', error: FREE_PROMO_CAMPAIGN_ENDED_MESSAGE } as const;
        }
        if (eligibility.status === 'expired' && eligibility.expiresAt !== null) {
          return {
            kind: 'expired',
            error:
              'Activarea gratuită de 7 zile a expirat. A fost valabilă un an de la crearea contului, până la ' +
              formatFreePromoExpiry(eligibility.expiresAt) +
              '.',
          } as const;
        }
        return { kind: 'used' } as const;
      }
      if (!lSnap.exists) return { kind: 'missing' } as const;
      const lData = lSnap.data() as Record<string, unknown>;
      if (lData.user_id !== uid) return { kind: 'forbidden' } as const;
      if (lData.status !== 'active') return { kind: 'inactive' } as const;

      const nowMs = Date.now();
      if (nowMs >= FREE_PROMO_CAMPAIGN_END) {
        return { kind: 'expired', error: FREE_PROMO_CAMPAIGN_ENDED_MESSAGE } as const;
      }
      const promotedUntilMs =
        typeof lData.promoted_until === 'string' ? new Date(lData.promoted_until).getTime() : NaN;
      const hasActivePromo =
        Number.isFinite(promotedUntilMs) &&
        promotedUntilMs > nowMs &&
        Boolean(lData.promotion_tier) &&
        lData.promotion_tier !== 'none' &&
        lData.promotion_tier !== 'bump';
      if (hasActivePromo) return { kind: 'already_promoted' } as const;

      const nowIso = new Date(nowMs).toISOString();
      const promotedUntilIso = new Date(nowMs + 7 * 86400 * 1000).toISOString();
      const nextBumpIso = new Date(nowMs + 2 * 86400 * 1000).toISOString();

      tx.set(
        userRef,
        {
          firstListingPromoUsed: true,
          firstListingPromoListingId: listingId,
          firstListingPromoGrantedAt: nowIso,
        },
        { merge: true }
      );
      tx.set(claimRef, {
        uid,
        listingId,
        promotion_tier: 'standard_7d',
        claimedAt: nowIso,
      });
      tx.update(listingRef, {
        promotion_tier: 'standard_7d',
        promoted_until: promotedUntilIso,
        homepage_promoted_until: null,
        auto_bumps_remaining: 3,
        next_bump_at: nextBumpIso,
        bumped_at: nowIso,
        firstListingFreePromo: true,
        updated_at: nowIso,
      });
      return { kind: 'ok', promoted_until: promotedUntilIso } as const;
    });
  } catch (err) {
    console.error('[claim-free] transaction failed', err instanceof Error ? err.message : 'unknown');
    return NextResponse.json(
      { ok: false, error: 'Nu am putut activa promovarea gratuită. Încearcă din nou.' },
      { status: 500 }
    );
  }

  if (result.kind === 'expired') {
    return NextResponse.json({ ok: false, code: 'free_promo_expired', error: result.error }, { status: 409 });
  }
  if (result.kind === 'used') {
    return NextResponse.json({ ok: false, error: ALREADY_USED }, { status: 409 });
  }
  if (result.kind === 'banned') {
    return NextResponse.json(
      { ok: false, error: 'Contul tău este restricționat.' },
      { status: 403 }
    );
  }
  if (result.kind === 'missing') {
    return NextResponse.json({ ok: false, error: 'Anunțul nu a fost găsit.' }, { status: 404 });
  }
  if (result.kind === 'forbidden') {
    return NextResponse.json(
      { ok: false, error: 'Nu ai permisiunea pentru acest anunț.' },
      { status: 403 }
    );
  }
  if (result.kind === 'inactive') {
    return NextResponse.json(
      { ok: false, error: 'Promovarea gratuită se poate activa doar pe un anunț activ.' },
      { status: 400 }
    );
  }
  if (result.kind === 'already_promoted') {
    return NextResponse.json(
      { ok: false, error: 'Anunțul este deja promovat. Alege alt anunț pentru activarea gratuită.' },
      { status: 409 }
    );
  }

  await touchListingsMeta(listingId, 'edited');

  return NextResponse.json({
    ok: true,
    listingId,
    promoted_until: result.promoted_until,
    promotion_tier: 'standard_7d',
  });
}
