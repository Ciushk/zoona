import { revalidatePublicListings } from '@/lib/revalidate-listings';
import { touchListingsMeta } from '@/lib/listings-meta-server';
import { NextResponse } from 'next/server';
import { writeAdminAuditLog } from '@/lib/admin-audit';
import { verifyAdminBotRequest } from '@/lib/admin-bot-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { invalidateServerListingsCache } from '@/lib/server-listings';
import type { ListingStatus } from '@/lib/types';

type BotListingAction = 'approve' | 'hide' | 'soft_delete' | 'restore';

export async function POST(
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

  let body: {
    action?: BotListingAction;
    reason?: string;
    internalNote?: string;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const action = body.action;
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  const internalNote = typeof body.internalNote === 'string' ? body.internalNote.trim() : '';

  if (
    action !== 'approve' &&
    action !== 'hide' &&
    action !== 'soft_delete' &&
    action !== 'restore'
  ) {
    return NextResponse.json({ error: 'Invalid action.' }, { status: 400 });
  }
  if (!reason) {
    return NextResponse.json({ error: 'Reason is required.' }, { status: 400 });
  }

  const listingRef = adminDb.collection('listings').doc(listingId);
  const snap = await listingRef.get();
  if (!snap.exists) {
    return NextResponse.json({ error: 'Listing not found.' }, { status: 404 });
  }

  const prevData = snap.data() as Record<string, unknown>;
  const previousStatus = String(prevData.status || 'active');
  const nextStatus: ListingStatus =
    action === 'approve' || action === 'restore'
      ? 'active'
      : action === 'hide'
      ? 'suspended'
      : 'deleted';

  const nowIso = new Date().toISOString();
  await listingRef.update({
    status: nextStatus,
    softDeleted: action === 'soft_delete',
    moderationReason: reason,
    moderationNote: internalNote || reason,
    moderatedAt: nowIso,
    moderatedBy: 'admin-bot',
    updated_at: nowIso,
  });
  await touchListingsMeta(
    nextStatus === 'active' ? listingId : null,
    nextStatus === 'active' ? 'approved' : nextStatus === 'deleted' ? 'deleted' : 'hidden'
  );

  revalidatePublicListings(listingId, prevData);

  const auditLogId = await writeAdminAuditLog(adminDb, {
    actor: 'admin-bot',
    action: `listing.${action}`,
    targetType: 'listing',
    targetId: listingId,
    reason,
    previousState: { status: previousStatus },
    newState: { status: nextStatus, softDeleted: action === 'soft_delete' },
    ...(internalNote ? { internalNote } : {}),
    createdAt: nowIso,
  });

  return NextResponse.json({
    ok: true,
    listingId,
    action,
    previousStatus,
    newStatus: nextStatus,
    auditLogId,
  });
}
