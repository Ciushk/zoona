import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/admin-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import type { Listing, SpamIncident, UserProfile, UserReport } from '@/lib/types';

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

  const [
    usersSnap,
    listingsSnap,
    suspendedUsersSnap,
    userReportsSnap,
    spamIncidentsSnap,
  ] = await Promise.all([
    adminDb
      .collection('users')
      .where('businessProfile.verificationStatus', '==', 'pending')
      .get(),
    adminDb
      .collection('listings')
      .where('status', '==', 'pending_review')
      .get(),
    adminDb
      .collection('users')
      .where('chatSuspended', '==', true)
      .get(),
    adminDb
      .collection('userReports')
      .where('status', '==', 'open')
      .get(),
    adminDb
      .collection('spamIncidents')
      .limit(50)
      .get(),
  ]);

  const pendingBusinesses = usersSnap.docs.map((d) => d.data() as UserProfile);
  const pendingListings = listingsSnap.docs
    .map((d) => d.data() as Listing)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const suspendedUsers = suspendedUsersSnap.docs
    .map((d) => d.data() as UserProfile)
    .filter((u) => u.banned !== true)
    .sort(
      (a, b) =>
        new Date(b.suspendedAt || b.created_at).getTime() -
        new Date(a.suspendedAt || a.created_at).getTime()
    );

  const userReports = userReportsSnap.docs
    .map((d) => d.data() as UserReport)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const spamIncidents = spamIncidentsSnap.docs
    .map((d) => d.data() as SpamIncident)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 50);

  return NextResponse.json({
    pendingBusinesses,
    pendingListings,
    suspendedUsers,
    userReports,
    spamIncidents,
  });
}
