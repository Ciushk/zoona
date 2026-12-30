import { revalidatePublicListings } from '@/lib/revalidate-listings';
import { touchListingsMeta } from '@/lib/listings-meta-server';
import { NextResponse } from 'next/server';
import { writeAdminAuditLog } from '@/lib/admin-audit';
import { verifyAdminBotRequest } from '@/lib/admin-bot-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import type { BusinessProfile, UserProfile } from '@/lib/types';

// Parity with POST /api/admin/moderate-business. Body: { action: 'approve'|'reject', reason?, approvePendingListings? }
export async function POST(
  req: Request,
  context: { params: Promise<{ uid: string }> }
) {
  const authResult = verifyAdminBotRequest(req);
  if (!authResult.ok) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ error: 'Firebase Admin unavailable.' }, { status: 500 });
  }

  const { uid } = await context.params;
  const userId = (uid || '').trim();

  let body: {
    action?: 'approve' | 'reject';
    reason?: string;
    approvePendingListings?: boolean;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const action = body.action;
  if (!userId || (action !== 'approve' && action !== 'reject')) {
    return NextResponse.json({ error: 'Invalid parameters.' }, { status: 400 });
  }

  const userRef = adminDb.collection('users').doc(userId);
  const userSnap = await userRef.get();
  if (!userSnap.exists) {
    return NextResponse.json({ error: 'User not found.' }, { status: 404 });
  }

  const userData = userSnap.data() as UserProfile & { businessProfile?: BusinessProfile };
  const bp = userData.businessProfile;
  if (!bp) {
    return NextResponse.json({ error: 'User has no business profile.' }, { status: 400 });
  }

  const previousState = {
    accountType: userData.accountType || 'individual',
    verificationStatus: bp.verificationStatus || null,
    rejectionReason: bp.rejectionReason || '',
    verifiedAt: bp.verifiedAt || null,
  };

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
    const approvedListingIds: string[] = [];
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
        approvedListingIds.push(docSnap.id);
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
      console.warn('[bot/businesses/moderate] notifyUser failed:', err);
    }

    const auditLogId = await writeAdminAuditLog(adminDb, {
      actor: 'admin-bot',
      action: 'business.approve',
      targetType: 'business',
      targetId: userId,
      reason: typeof body.reason === 'string' && body.reason.trim() ? body.reason.trim() : 'Firmă aprobată.',
      previousState,
      newState: {
        accountType: 'business',
        verificationStatus: 'verified',
        verifiedAt: nowIso,
        approvedListingsCount,
        approvedListingIds,
      },
      createdAt: nowIso,
    });

    return NextResponse.json({
      ok: true,
      uid: userId,
      verificationStatus: 'verified',
      approvedListingsCount,
      auditLogId,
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
    console.warn('[bot/businesses/moderate] notifyUser failed:', err);
  }

  const auditLogId = await writeAdminAuditLog(adminDb, {
    actor: 'admin-bot',
    action: 'business.reject',
    targetType: 'business',
    targetId: userId,
    reason,
    previousState,
    newState: { verificationStatus: 'rejected', rejectionReason: reason, verifiedAt: null },
    createdAt: nowIso,
  });

  return NextResponse.json({
    ok: true,
    uid: userId,
    verificationStatus: 'rejected',
    reason,
    auditLogId,
  });
}
