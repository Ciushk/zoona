import { revalidatePublicListings } from '@/lib/revalidate-listings';
import { touchListingsMeta } from '@/lib/listings-meta-server';
import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/admin-auth';
import { getAdminDb } from '@/lib/firebase-admin';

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
    userId?: string;
    action?: 'approve' | 'reject';
    reason?: string;
    approvePendingListings?: boolean;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Payload invalid.' }, { status: 400 });
  }

  const userId = typeof body.userId === 'string' ? body.userId.trim() : '';
  const action = body.action;
  if (!userId || (action !== 'approve' && action !== 'reject')) {
    return NextResponse.json({ error: 'Parametri invalizi.' }, { status: 400 });
  }

  const userRef = adminDb.collection('users').doc(userId);
  const userSnap = await userRef.get();
  if (!userSnap.exists) {
    return NextResponse.json({ error: 'Utilizatorul nu există.' }, { status: 404 });
  }

  const nowIso = new Date().toISOString();
  const { notifyUser } = await import('@/lib/notifications');

  if (action === 'approve') {
    await userRef.update({
      accountType: 'business',
      'businessProfile.verificationStatus': 'verified',
      'businessProfile.verifiedAt': nowIso,
      'businessProfile.rejectionReason': '',
    });

    let approvedListingsCount = 0;
    if (body.approvePendingListings !== false) {
      const pendingSnap = await adminDb
        .collection('listings')
        .where('user_id', '==', userId)
        .where('status', '==', 'pending_review')
        .get();

      const batch = adminDb.batch();
      pendingSnap.docs.forEach((docSnap) => {
        batch.update(docSnap.ref, {
          status: 'active',
          sellerVerifiedBusiness: true,
          moderationNote: '',
          updated_at: nowIso,
        });
        approvedListingsCount += 1;
      });
      if (approvedListingsCount > 0) {
        await batch.commit();
        await touchListingsMeta(pendingSnap.docs[0].id, 'approved');
        revalidatePublicListings();
      }
    }

    try {
      await notifyUser(userId, {
        category: 'business',
        title: 'Contul de firmă a fost verificat ✓',
        body: 'Felicitări! Profilul firmei tale are acum badge-ul „Firmă verificată” pe Zoona.',
        url: '/cont',
        tag: `biz-mod-${userId}`,
        ctaLabel: 'Deschide Contul meu',
      });
    } catch (err) {
      console.warn('[moderate-business] notifyUser failed:', err);
    }

    return NextResponse.json({
      ok: true,
      verificationStatus: 'verified',
      approvedListingsCount,
    });
  }

  const reason =
    typeof body.reason === 'string' && body.reason.trim()
      ? body.reason.trim()
      : 'Datele firmei nu au putut fi validate.';

  await userRef.update({
    'businessProfile.verificationStatus': 'rejected',
    'businessProfile.rejectionReason': reason,
    'businessProfile.verifiedAt': null,
  });

  try {
    await notifyUser(userId, {
      category: 'business',
      title: 'Verificarea contului de firmă a fost respinsă',
      body: `Motiv: ${reason}. Poți actualiza datele din Contul meu.`,
      url: '/cont',
      tag: `biz-mod-${userId}`,
      ctaLabel: 'Actualizează datele',
    });
  } catch (err) {
    console.warn('[moderate-business] notifyUser failed:', err);
  }

  return NextResponse.json({
    ok: true,
    verificationStatus: 'rejected',
    reason,
  });
}
