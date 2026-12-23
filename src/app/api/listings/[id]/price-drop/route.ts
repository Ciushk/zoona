import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { notifyUser } from '@/lib/notifications';
import type { Listing } from '@/lib/types';

interface PriceAlertDoc {
  listing_id: string;
  user_id: string;
  watched_price?: number;
  last_notified_price?: number;
  notify_push?: boolean;
  notify_email?: boolean;
}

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
    return NextResponse.json({ ok: false, error: 'Neautorizat.' }, { status: 401 });
  }

  const adminAuth = getAdminAuth();
  const adminDb = getAdminDb();
  if (!adminAuth || !adminDb) {
    return NextResponse.json({ ok: false, error: 'Firebase Admin indisponibil.' }, { status: 500 });
  }

  let uid: string;
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    uid = decoded.uid;
  } catch {
    return NextResponse.json({ ok: false, error: 'Sesiune invalidă sau expirată.' }, { status: 401 });
  }

  let body: {
    oldPrice?: unknown;
    newPrice?: unknown;
    currency?: unknown;
    title?: unknown;
    slug?: unknown;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'Body JSON invalid.' }, { status: 400 });
  }

  const oldPrice = Number(body.oldPrice);
  const newPrice = Number(body.newPrice);
  if (
    !Number.isFinite(oldPrice) ||
    !Number.isFinite(newPrice) ||
    newPrice <= 0 ||
    newPrice >= oldPrice
  ) {
    return NextResponse.json({ ok: false, error: 'Scădere de preț invalidă.' }, { status: 400 });
  }

  const listingSnap = await adminDb.collection('listings').doc(listingId).get();
  if (!listingSnap.exists) {
    return NextResponse.json({ ok: false, error: 'Anunțul nu a fost găsit.' }, { status: 404 });
  }

  const listing = listingSnap.data() as Listing;
  if (listing.user_id !== uid) {
    return NextResponse.json({ ok: false, error: 'Interzis.' }, { status: 403 });
  }

  const currency =
    typeof body.currency === 'string' && body.currency.trim()
      ? body.currency.trim()
      : listing.currency || 'RON';
  const listingTitle =
    typeof body.title === 'string' && body.title.trim()
      ? body.title.trim()
      : listing.title || 'Anunț Zoona';
  const listingSlug =
    typeof body.slug === 'string' && body.slug.trim()
      ? body.slug.trim()
      : listing.slug || 'anunt';
  const listingUrl = `/anunt/${encodeURIComponent(`${listingSlug}-${listingId}`)}`;

  const alertsSnap = await adminDb
    .collection('price_alerts')
    .where('listing_id', '==', listingId)
    .get();

  const nowIso = new Date().toISOString();
  let notified = 0;

  for (const docSnap of alertsSnap.docs) {
    const sub = docSnap.data() as PriceAlertDoc;
    if (!sub.user_id || sub.user_id === uid) continue;
    if (typeof sub.last_notified_price === 'number' && sub.last_notified_price <= newPrice) {
      continue;
    }

    try {
      await Promise.race([
        notifyUser(sub.user_id, {
          category: 'price_alerts',
          title: `A scăzut prețul: ${listingTitle}`,
          body: `Preț nou: ${newPrice} ${currency} (redus de la ${oldPrice} ${currency}).`,
          url: listingUrl,
          tag: `price-drop-${listingId}`,
          emailSubject: `Scădere de preț pe Zoona: ${listingTitle}`,
          ctaLabel: 'Vezi anunțul',
          channelOverride: {
            push: sub.notify_push !== false,
            email: sub.notify_email !== false,
          },
        }),
        new Promise((r) => setTimeout(r, 6000)),
      ]);

      await docSnap.ref.update({
        last_notified_price: newPrice,
        last_notified_at: nowIso,
        watched_price: newPrice,
      });
      notified += 1;
    } catch (err) {
      console.warn('[price-drop] notify subscriber failed:', err);
    }
  }

  return NextResponse.json({ ok: true, notified });
}
