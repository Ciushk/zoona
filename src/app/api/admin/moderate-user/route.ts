import { revalidatePublicListings } from '@/lib/revalidate-listings';
import { touchListingsMeta } from '@/lib/listings-meta-server';
import { NextResponse } from 'next/server';
import { getConfiguredAdminEmails, verifyAdminRequest } from '@/lib/admin-auth';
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
    action?: 'suspend' | 'ban' | 'unblock';
    days?: number;
    reason?: string;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Payload invalid.' }, { status: 400 });
  }

  const userId = typeof body.userId === 'string' ? body.userId.trim() : '';
  const action = body.action;
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  if (!userId || (action !== 'suspend' && action !== 'ban' && action !== 'unblock')) {
    return NextResponse.json({ error: 'Parametri invalizi.' }, { status: 400 });
  }

  const nowIso = new Date().toISOString();
  const userRef = adminDb.collection('users').doc(userId);

  if (action === 'suspend' || action === 'ban') {
    const [targetSnap, targetAuth] = await Promise.all([
      userRef.get(),
      adminAuth.getUser(userId).catch(() => null),
    ]);
    const targetData = targetSnap.exists ? targetSnap.data() : null;
    const targetEmail = String(
      targetData?.email || targetAuth?.email || ''
    )
      .trim()
      .toLowerCase();
    const adminEmails = getConfiguredAdminEmails();
    if (targetData?.role === 'admin' || (targetEmail && adminEmails.includes(targetEmail))) {
      return NextResponse.json(
        { error: 'Nu poți bloca sau bana un cont de administrator.' },
        { status: 403 }
      );
    }
  }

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

  if (action === 'suspend') {
    const rawDays = Number(body.days);
    if (!Number.isInteger(rawDays) || rawDays < 1 || rawDays > 365) {
      return NextResponse.json(
        { error: 'Durata blocării trebuie să fie un număr întreg între 1 și 365 zile.' },
        { status: 400 }
      );
    }
    const suspendedUntil = new Date(Date.now() + rawDays * 24 * 60 * 60 * 1000).toISOString();
    const finalReason = reason || 'Cont blocat temporar de administrator.';

    await userRef.set(
      {
        banned: true,
        chatSuspended: true,
        suspendedAt: nowIso,
        suspendedUntil,
        suspendedDays: rawDays,
        suspendedReason: finalReason,
      },
      { merge: true }
    );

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
        moderationNote: finalReason,
        updated_at: nowIso,
      });
      suspendedListingsCount += 1;
    });

    reportsSnap.docs.forEach((d) => {
      batch.update(d.ref, {
        status: 'resolved',
        resolution: `suspended_${rawDays}d`,
        resolvedAt: nowIso,
      });
    });

    incidentsSnap.docs.forEach((d) => {
      batch.update(d.ref, {
        status: 'resolved',
        resolution: `suspended_${rawDays}d`,
        resolvedAt: nowIso,
      });
    });

    if (suspendedListingsCount > 0 || !reportsSnap.empty || !incidentsSnap.empty) {
      await batch.commit();
    }
    if (suspendedListingsCount > 0) {
      await touchListingsMeta(null, 'hidden');
      revalidatePublicListings();
    }

    return NextResponse.json({
      ok: true,
      action: 'suspend',
      days: rawDays,
      suspendedUntil,
      suspendedListingsCount,
    });
  }

  if (action === 'ban') {
    await userRef.set(
      {
        banned: true,
        chatSuspended: true,
        bannedAt: nowIso,
        suspendedAt: nowIso,
        suspendedUntil: null,
        suspendedDays: null,
        ...(reason ? { suspendedReason: reason } : {}),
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
        moderationNote: reason || 'Cont banat definitiv de echipa de moderare Zoona.',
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
    if (suspendedListingsCount > 0) {
      await touchListingsMeta(null, 'hidden');
      revalidatePublicListings();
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
      banned: false,
      chatSuspended: false,
      bannedAt: null,
      suspendedAt: null,
      suspendedUntil: null,
      suspendedDays: null,
      suspendedReason: '',
      spamStrikes: 0,
    },
    { merge: true }
  );

  await adminAuth.updateUser(userId, { disabled: false }).catch((err) => {
    console.warn('[Admin ModerateUser] Firebase Auth enable warning:', err);
  });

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
