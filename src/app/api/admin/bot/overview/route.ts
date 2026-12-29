import { NextResponse } from 'next/server';
import { verifyAdminBotRequest } from '@/lib/admin-bot-auth';
import { getAdminDb } from '@/lib/firebase-admin';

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
    activeSnap,
    pendingSnap,
    suspendedSnap,
    pausedSnap,
    deletedSnap,
    dsaOpenSnap,
    userReportsOpenSnap,
    suspendedUsersSnap,
    pendingBusinessesSnap,
    verifiedBusinessesSnap,
    totalBusinessesSnap,
  ] = await Promise.all([
    adminDb.collection('listings').where('status', '==', 'active').count().get(),
    adminDb.collection('listings').where('status', '==', 'pending_review').count().get(),
    adminDb.collection('listings').where('status', '==', 'suspended').count().get(),
    adminDb.collection('listings').where('status', '==', 'paused').count().get(),
    adminDb.collection('listings').where('status', '==', 'deleted').count().get(),
    adminDb.collection('reports').where('status', '==', 'open').count().get(),
    adminDb.collection('userReports').where('status', '==', 'open').count().get(),
    adminDb.collection('users').where('chatSuspended', '==', true).count().get(),
    adminDb
      .collection('users')
      .where('businessProfile.verificationStatus', '==', 'pending')
      .count()
      .get(),
    adminDb
      .collection('users')
      .where('businessProfile.verificationStatus', '==', 'verified')
      .count()
      .get(),
    adminDb.collection('users').where('accountType', '==', 'business').count().get(),
  ]);

  const dsaOpen = dsaOpenSnap.data().count;
  const userReportsOpen = userReportsOpenSnap.data().count;

  return NextResponse.json({
    ok: true,
    listings: {
      active: activeSnap.data().count,
      pending_review: pendingSnap.data().count,
      suspended: suspendedSnap.data().count,
      hidden: pausedSnap.data().count,
      soft_deleted: deletedSnap.data().count,
    },
    reports: {
      open: dsaOpen + userReportsOpen,
      dsa_open: dsaOpen,
      user_reports_open: userReportsOpen,
    },
    users: {
      suspended_or_banned: suspendedUsersSnap.data().count,
    },
    businesses: {
      pending: pendingBusinessesSnap.data().count,
      approved: verifiedBusinessesSnap.data().count,
      total: totalBusinessesSnap.data().count,
    },
    generatedAt: new Date().toISOString(),
  });
}
