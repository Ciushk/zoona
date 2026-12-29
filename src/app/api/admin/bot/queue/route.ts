import { NextResponse } from 'next/server';
import { verifyAdminBotRequest } from '@/lib/admin-bot-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import type { Listing, SpamIncident, UserProfile, UserReport } from '@/lib/types';

export const dynamic = 'force-dynamic';

// Parity with GET /api/admin/queue (same payload), protected by the admin bot API key.
export async function GET(req: Request) {
  const authResult = verifyAdminBotRequest(req);
  if (!authResult.ok) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ error: 'Firebase Admin unavailable.' }, { status: 500 });
  }

  const [
    usersSnap,
    listingsSnap,
    suspendedUsersSnap,
    userReportsSnap,
    spamIncidentsSnap,
    dsaReportsSnap,
    allListingsSnap,
    allUsersSnap,
  ] = await Promise.all([
    adminDb
      .collection('users')
      .where('businessProfile.verificationStatus', '==', 'pending')
      .limit(100)
      .get(),
    adminDb
      .collection('listings')
      .where('status', '==', 'pending_review')
      .limit(100)
      .get(),
    adminDb
      .collection('users')
      .where('chatSuspended', '==', true)
      .limit(100)
      .get(),
    adminDb
      .collection('userReports')
      .where('status', '==', 'open')
      .limit(100)
      .get(),
    adminDb
      .collection('spamIncidents')
      .limit(50)
      .get(),
    adminDb
      .collection('reports')
      .orderBy('createdAt', 'desc')
      .limit(100)
      .get()
      .catch(() => adminDb.collection('reports').limit(100).get()),
    adminDb
      .collection('listings')
      .orderBy('created_at', 'desc')
      .limit(150)
      .get()
      .catch(() => adminDb.collection('listings').limit(150).get()),
    adminDb
      .collection('users')
      .orderBy('created_at', 'desc')
      .limit(150)
      .get()
      .catch(() => adminDb.collection('users').limit(150).get()),
  ]);

  const pendingBusinesses = usersSnap.docs.map((d) => ({
    ...(d.data() as UserProfile),
    id: (d.data() as UserProfile).id || d.id,
  }));
  const pendingListings = listingsSnap.docs
    .map((d) => ({ ...(d.data() as Listing), id: (d.data() as Listing).id || d.id }))
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const suspendedUsers = suspendedUsersSnap.docs
    .map((d) => ({ ...(d.data() as UserProfile), id: (d.data() as UserProfile).id || d.id }))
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

  const dsaReports = dsaReportsSnap.docs
    .map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        ...data,
        id: String(data.id || d.id),
      };
    })
    .sort(
      (a, b) =>
        new Date(String((b as { createdAt?: string }).createdAt || 0)).getTime() -
        new Date(String((a as { createdAt?: string }).createdAt || 0)).getTime()
    )
    .slice(0, 100);

  const allListings = allListingsSnap.docs
    .map((d) => {
      const data = d.data() as Listing & { contact_name?: string; company_name?: string };
      const firstImage =
        data.thumbnailUrl ||
        data.imageThumbs?.[0] ||
        data.images?.[0]?.thumbUrl ||
        data.images?.[0]?.url ||
        null;
      return {
        id: data.id || d.id,
        title: data.title || '',
        slug: data.slug || '',
        price: data.price ?? 0,
        currency: data.currency || 'RON',
        city: data.city || '',
        status: data.status || 'active',
        user_id: data.user_id || '',
        seller_name: data.company_name || data.contact_name || '',
        created_at: data.created_at || '',
        category_id: data.category_id || '',
        images: firstImage ? [{ url: firstImage }] : [],
      };
    })
    .sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime())
    .slice(0, 150);

  const allUsers = allUsersSnap.docs
    .map((d) => {
      const u = d.data() as UserProfile;
      return {
        id: u.id || d.id,
        name: u.name || '',
        email: u.email || u.contactEmail || '',
        role: u.role || 'user',
        banned: Boolean(u.banned),
        chatSuspended: Boolean(u.chatSuspended),
        suspendedUntil: u.suspendedUntil || null,
        suspendedDays: u.suspendedDays ?? null,
        suspendedReason: u.suspendedReason || '',
        created_at: u.created_at || '',
      };
    })
    .sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime())
    .slice(0, 150);

  const openDsaReports = dsaReports.filter(
    (r) => String((r as { status?: string }).status || 'open') === 'open'
  );

  return NextResponse.json({
    ok: true,
    pendingBusinesses,
    pendingListings,
    suspendedUsers,
    userReports,
    spamIncidents,
    dsaReports,
    allListings,
    allUsers,
    counts: {
      pendingBusinesses: pendingBusinesses.length,
      pendingListings: pendingListings.length,
      openUserReports: userReports.length,
      openDsaReports: openDsaReports.length,
      suspendedUsers: suspendedUsers.length,
    },
    generatedAt: new Date().toISOString(),
  });
}
