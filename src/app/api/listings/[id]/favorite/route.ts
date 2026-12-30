import { isListingPubliclyVisible } from '@/lib/listing-visibility';
import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import type { Listing } from '@/lib/types';

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const listingId = typeof id === 'string' ? decodeURIComponent(id).trim() : '';

  if (!listingId || listingId.length > 128 || listingId.includes('/')) {
    return NextResponse.json({ ok: false, error: 'ID anunț invalid.' }, { status: 400 });
  }

  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!idToken) {
    return NextResponse.json(
      { ok: false, error: 'Autentifică-te pentru a salva anunțul la favorite.' },
      { status: 401 }
    );
  }

  const adminAuth = getAdminAuth();
  const adminDb = getAdminDb();
  if (!adminAuth || !adminDb) {
    return NextResponse.json(
      { ok: false, error: 'Firebase Admin indisponibil.' },
      { status: 500 }
    );
  }

  let uid: string;
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    uid = decoded.uid;
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Sesiune invalidă sau expirată.' },
      { status: 401 }
    );
  }

  let requestedState: boolean | undefined;
  try {
    const body = (await req.json()) as { favorited?: unknown } | null;
    if (body && typeof body.favorited === 'boolean') {
      requestedState = body.favorited;
    }
  } catch {
    // Empty or non-JSON body: toggle mode
  }

  try {
    const listingRef = adminDb.collection('listings').doc(listingId);
    const favDocRef = listingRef.collection('favorites').doc(uid);

    const result = await adminDb.runTransaction(async (tx) => {
      const [listingSnap, favSnap] = await Promise.all([
        tx.get(listingRef),
        tx.get(favDocRef),
      ]);

      if (!listingSnap.exists) {
        return { notFound: true as const };
      }

      const data = listingSnap.data() as Partial<Listing> | undefined;
      const prevCount =
        typeof data?.favorites_count === 'number' && Number.isFinite(data.favorites_count)
          ? Math.max(0, data.favorites_count)
          : 0;

      const currentlyFavorited = favSnap.exists;
      const targetFavorited =
        typeof requestedState === 'boolean' ? requestedState : !currentlyFavorited;

      if (targetFavorited && !currentlyFavorited && (data?.status !== 'active' || !isListingPubliclyVisible(data, { allowInactive: true }))) {
        return { skipped: true as const, favorited: false, favorites_count: prevCount };
      }

      if (targetFavorited === currentlyFavorited) {
        return {
          notFound: false as const,
          favorited: targetFavorited,
          favorites_count: prevCount,
        };
      }

      const nextCount = targetFavorited ? prevCount + 1 : Math.max(0, prevCount - 1);

      if (targetFavorited) {
        tx.set(favDocRef, { uid, created_at: new Date().toISOString() });
      } else {
        tx.delete(favDocRef);
      }
      tx.update(listingRef, { favorites_count: nextCount });

      return {
        notFound: false as const,
        favorited: targetFavorited,
        favorites_count: nextCount,
      };
    });

    if (result.notFound) {
      return NextResponse.json({ ok: false, error: 'Anunțul nu a fost găsit.' }, { status: 404 });
    }

    return NextResponse.json({
      ok: true,
      favorited: result.favorited,
      favorites_count: result.favorites_count,
    });
  } catch (err) {
    console.error('Failed to update listing favorites_count:', err);
    return NextResponse.json(
      { ok: false, error: 'Nu am putut actualiza favoritele.' },
      { status: 500 }
    );
  }
}
