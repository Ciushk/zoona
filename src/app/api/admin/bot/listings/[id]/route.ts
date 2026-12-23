import { NextResponse } from 'next/server';
import { verifyAdminBotRequest } from '@/lib/admin-bot-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import type { Listing, UserProfile } from '@/lib/types';

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = verifyAdminBotRequest(req);
  if (!authResult.ok) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ error: 'Firebase Admin unavailable.' }, { status: 500 });
  }

  const { id } = await context.params;
  const listingId = (id || '').trim();
  if (!listingId) {
    return NextResponse.json({ error: 'Missing listing id.' }, { status: 400 });
  }

  const listingSnap = await adminDb.collection('listings').doc(listingId).get();
  if (!listingSnap.exists) {
    return NextResponse.json({ error: 'Listing not found.' }, { status: 404 });
  }

  const listing = { ...(listingSnap.data() as Listing), id: listingSnap.id };

  const [authorSnap, authorListingsSnap, dsaReportsSnap, dsaLegacySnap, userReportsSnap] =
    await Promise.all([
      listing.user_id
        ? adminDb.collection('users').doc(listing.user_id).get()
        : Promise.resolve(null),
      listing.user_id
        ? adminDb.collection('listings').where('user_id', '==', listing.user_id).count().get()
        : Promise.resolve(null),
      adminDb.collection('reports').where('listingId', '==', listingId).get().catch(() => null),
      adminDb.collection('reports').where('listing_id', '==', listingId).get().catch(() => null),
      adminDb
        .collection('userReports')
        .where('listingId', '==', listingId)
        .get()
        .catch(() => null),
    ]);

  const authorData = authorSnap?.exists ? (authorSnap.data() as UserProfile) : null;
  const authorStatus = authorData?.banned
    ? authorData.suspendedUntil && new Date(authorData.suspendedUntil).getTime() > Date.now()
      ? 'suspended'
      : authorData.suspendedUntil
      ? 'active'
      : 'banned'
    : authorData?.chatSuspended
    ? 'suspended'
    : 'active';

  let authorReportsCount = 0;
  if (listing.user_id) {
    const authorRepsSnap = await adminDb
      .collection('userReports')
      .where('reportedUserId', '==', listing.user_id)
      .count()
      .get()
      .catch(() => null);
    authorReportsCount = authorRepsSnap ? authorRepsSnap.data().count : 0;
  }

  const reportMap = new Map<string, Record<string, unknown>>();
  for (const snap of [dsaReportsSnap, dsaLegacySnap, userReportsSnap]) {
    if (!snap) continue;
    snap.docs.forEach((d) => {
      reportMap.set(d.id, { id: d.id, ...d.data() });
    });
  }

  return NextResponse.json({
    ok: true,
    listing,
    author: authorData
      ? {
          id: authorData.id || listing.user_id,
          name: authorData.name,
          accountType: authorData.accountType || 'individual',
          status: authorStatus,
          listingsCount: authorListingsSnap ? authorListingsSnap.data().count : 0,
          priorReportsCount: authorReportsCount,
          suspendedUntil: authorData.suspendedUntil || null,
          created_at: authorData.created_at,
        }
      : null,
    reports: Array.from(reportMap.values()),
  });
}
