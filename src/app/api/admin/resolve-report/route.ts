import { revalidatePublicListings } from '@/lib/revalidate-listings';
import { touchListingsMeta } from '@/lib/listings-meta-server';
import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/admin-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { invalidateServerListingsCache } from '@/lib/server-listings';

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
    reportId?: string;
    collection?: 'reports' | 'userReports';
    resolution?: 'resolved' | 'dismissed';
    deleteListingId?: string;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Payload invalid.' }, { status: 400 });
  }

  const reportId = typeof body.reportId === 'string' ? body.reportId.trim() : '';
  const collectionName = body.collection;
  const resolution = body.resolution;
  const deleteListingId =
    typeof body.deleteListingId === 'string' ? body.deleteListingId.trim() : '';

  if (
    !reportId ||
    (collectionName !== 'reports' && collectionName !== 'userReports') ||
    (resolution !== 'resolved' && resolution !== 'dismissed')
  ) {
    return NextResponse.json({ error: 'Parametri invalizi.' }, { status: 400 });
  }

  const nowIso = new Date().toISOString();
  const reportRef = adminDb.collection(collectionName).doc(reportId);
  const reportSnap = await reportRef.get();
  if (!reportSnap.exists) {
    return NextResponse.json({ error: 'Raportul nu există.' }, { status: 404 });
  }

  await reportRef.set(
    {
      status: 'resolved',
      resolution: deleteListingId ? 'listing_deleted' : resolution,
      resolvedAt: nowIso,
      resolvedBy: authResult.email || 'admin',
    },
    { merge: true }
  );

  let deletedListing = false;
  if (deleteListingId) {
    const listingRef = adminDb.collection('listings').doc(deleteListingId);
    const listingSnap = await listingRef.get();
    if (listingSnap.exists) {
      await listingRef.delete();
      await touchListingsMeta(deleteListingId, 'deleted');
      revalidatePublicListings(deleteListingId, listingSnap.data());
      deletedListing = true;
    }
  }

  return NextResponse.json({
    ok: true,
    reportId,
    collection: collectionName,
    resolution: deleteListingId ? 'listing_deleted' : resolution,
    deletedListing,
  });
}
