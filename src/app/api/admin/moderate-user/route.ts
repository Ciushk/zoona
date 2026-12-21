import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/admin-auth';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

export async function POST(req: Request) {
  const authResult = await verifyAdminRequest(req);
  if (!authResult.isAdmin) {
    return NextResponse.json(
      { error: authResult.error || 'Acces interzis.' },
      { status: authResult.status }
    );
  }

  const adminAuth = getAdminAuth();
  const adminDb = getAdminDb();
  if (!adminAuth || !adminDb) {
    return NextResponse.json({ error: 'Firebase Admin indisponibil.' }, { status: 500 });
  }

  let body: {
    userId?: string;
    action?: 'ban' | 'unblock';
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Payload invalid.' }, { status: 400 });
  }

  const userId = typeof body.userId === 'string' ? body.userId.trim() : '';
  const action = body.action;
  if (!userId || (action !== 'ban' && action !== 'unblock')) {
    return NextResponse.json({ error: 'Parametri invalizi.' }, { status: 400 });
  }

  const nowIso = new Date().toISOString();
  const userRef = adminDb.collection('users').doc(userId);

  const [reportsSnap, incidentsSnap] = await Promise.all([
    adminDb
      .collection('userReports')
      .where('reportedUserId', '==', userId)
      .where('status', '==', 'open')
      .get(),
    adminDb
      .collection('spamIncidents')
      .where('userId', '==', userId)
      .where('status', '==', 'open')
      .get(),
  ]);

  if (action === 'ban') {
    await userRef.set(
      {
        banned: true,
        chatSuspended: true,
        bannedAt: nowIso,
        suspendedAt: nowIso,
      },
      { merge: true }
    );

    // Dezactivează contul în Firebase Auth
    await adminAuth.updateUser(userId, { disabled: true }).catch((err) => {
      console.warn('[Admin ModerateUser] Firebase Auth disable warning:', err);
    });

    // Trece toate anunțurile active ale utilizatorului în status: 'suspended'
    const activeListingsSnap = await adminDb
      .collection('listings')
      .where('user_id', '==', userId)
      .where('status', '==', 'active')
      .get();

    const batch = adminDb.batch();
    let suspendedListingsCount = 0;

    activeListingsSnap.docs.forEach((d) => {
      batch.update(d.ref, {
        status: 'suspended',
        moderationNote: 'Cont banat definitiv de echipa de moderare Zoona.',
        updated_at: nowIso,
      });
      suspendedListingsCount += 1;
    });

    reportsSnap.docs.forEach((d) => {
      batch.update(d.ref, { status: 'resolved', resolution: 'banned', resolvedAt: nowIso });
    });

    incidentsSnap.docs.forEach((d) => {
      batch.update(d.ref, { status: 'resolved', resolution: 'banned', resolvedAt: nowIso });
    });

    if (
      suspendedListingsCount > 0 ||
      !reportsSnap.empty ||
      !incidentsSnap.empty
    ) {
      await batch.commit();
    }

    return NextResponse.json({
      ok: true,
      action: 'ban',
      suspendedListingsCount,
    });
  }

  // action === 'unblock'
  await userRef.set(
    {
      chatSuspended: false,
      spamStrikes: 0,
      suspendedReason: '',
      suspendedAt: null,
    },
    { merge: true }
  );

  if (!reportsSnap.empty || !incidentsSnap.empty) {
    const batch = adminDb.batch();
    reportsSnap.docs.forEach((d) => {
      batch.update(d.ref, { status: 'resolved', resolution: 'unblocked', resolvedAt: nowIso });
    });
    incidentsSnap.docs.forEach((d) => {
      batch.update(d.ref, { status: 'resolved', resolution: 'unblocked', resolvedAt: nowIso });
    });
    await batch.commit();
  }

  return NextResponse.json({
    ok: true,
    action: 'unblock',
  });
}
