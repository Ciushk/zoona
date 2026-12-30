import { revalidatePublicListings } from '@/lib/revalidate-listings';
import { touchListingsMeta } from '@/lib/listings-meta-server';
import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/admin-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { invalidateServerListingsCache } from '@/lib/server-listings';
import { correctedListingCoords } from '@/lib/localities-server';

export async function POST(req: Request) {
  const authResult = await verifyAdminRequest(req);
  if (!authResult.isAdmin) {
    return NextResponse.json(
      { error: authResult.error || 'Acces interzis.' },
      { status: authResult.status }
    );
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ error: 'Firebase Admin indisponibil.' }, { status: 500 });
  }

  let body: {
    listingId?: string;
    action?: 'approve' | 'reject' | 'delete';
    reason?: string;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Payload invalid.' }, { status: 400 });
  }

  const listingId = typeof body.listingId === 'string' ? body.listingId.trim() : '';
  const action = body.action;
  if (!listingId || (action !== 'approve' && action !== 'reject' && action !== 'delete')) {
    return NextResponse.json({ error: 'Parametri invalizi.' }, { status: 400 });
  }

  const listingRef = adminDb.collection('listings').doc(listingId);
  const snap = await listingRef.get();
  if (!snap.exists) {
    return NextResponse.json({ error: 'Anunțul nu există.' }, { status: 404 });
  }

  const nowIso = new Date().toISOString();

  if (action === 'delete') {
    await listingRef.delete();
    await touchListingsMeta(listingId, 'deleted');
    revalidatePublicListings(listingId, snap.data());
    const openReportsSnap = await adminDb
      .collection('reports')
      .where('listingId', '==', listingId)
      .where('status', '==', 'open')
      .get()
      .catch(() => null);
    if (openReportsSnap && !openReportsSnap.empty) {
      const batch = adminDb.batch();
      openReportsSnap.docs.forEach((d) => {
        batch.update(d.ref, {
          status: 'resolved',
          resolution: 'listing_deleted',
          resolvedAt: nowIso,
          resolvedBy: authResult.email || 'admin',
        });
      });
      await batch.commit().catch(() => {});
    }
    return NextResponse.json({ ok: true, action: 'delete', listingId });
  }

  const listing = snap.data() as import('@/lib/types').Listing;
  const { notifyUser } = await import('@/lib/notifications');

  if (action === 'approve') {
    const correctedCoords = correctedListingCoords(listing);
    await listingRef.update({
      ...(correctedCoords || {}),
      status: 'active',
      moderationNote: '',
      updated_at: nowIso,
    });
    await touchListingsMeta(listingId, 'approved');
    revalidatePublicListings(listingId, snap.data());
    try {
      await notifyUser(listing.user_id, {
        category: 'my_listings',
        title: 'Anunțul tău a fost aprobat!',
        body: `„${listing.title}” este acum activ și vizibil pe Zoona.`,
        url: `/anunt/${listing.slug}-${listing.id}`,
        tag: `mod-listing-${listing.id}`,
        ctaLabel: 'Vezi anunțul',
      });
    } catch (err) {
      console.warn('[moderate-listing] notifyUser failed:', err);
    }
    try {
      const { notifySavedSearchMatchesForListing } = await import('@/lib/notification-triggers');
      await notifySavedSearchMatchesForListing({ ...listing, ...(correctedCoords || {}), status: 'active' });
    } catch (err) {
      console.warn('[moderate-listing] notifySavedSearchMatchesForListing failed:', err);
    }
    return NextResponse.json({ ok: true, status: 'active' });
  }

  const reason =
    typeof body.reason === 'string' && body.reason.trim()
      ? body.reason.trim()
      : 'Anunțul nu respectă regulile de publicare Zoona.';

  await listingRef.update({
    status: 'rejected',
    moderationNote: reason,
    updated_at: nowIso,
  });
  await touchListingsMeta(null, 'rejected');
  revalidatePublicListings(listingId, snap.data());

  try {
    await notifyUser(listing.user_id, {
      category: 'my_listings',
      title: 'Anunțul necesită modificări',
      body: `„${listing.title}” nu a putut fi publicat: ${reason}`,
      url: '/cont',
      tag: `mod-listing-${listing.id}`,
      ctaLabel: 'Editează în Contul meu',
    });
  } catch (err) {
    console.warn('[moderate-listing] notifyUser failed:', err);
  }

  return NextResponse.json({ ok: true, status: 'rejected', reason });
}
