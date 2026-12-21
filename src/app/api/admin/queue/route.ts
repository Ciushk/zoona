import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/admin-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import type { Listing, UserProfile } from '@/lib/types';

export async function GET(req: Request) {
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

  const [usersSnap, listingsSnap] = await Promise.all([
    adminDb
      .collection('users')
      .where('businessProfile.verificationStatus', '==', 'pending')
      .get(),
    adminDb
      .collection('listings')
      .where('status', '==', 'pending_review')
      .get(),
  ]);

  const pendingBusinesses = usersSnap.docs.map((d) => d.data() as UserProfile);
  const pendingListings = listingsSnap.docs
    .map((d) => d.data() as Listing)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  return NextResponse.json({
    pendingBusinesses,
    pendingListings,
  });
}
