import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/admin-auth';
import type { AdCampaign } from '@/lib/ads';
import { sendAdModerationEmail } from '@/lib/ads-server';
import { getAdminDb } from '@/lib/firebase-admin';

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await verifyAdminRequest(req);
  if (!admin.isAdmin) {
    return NextResponse.json({ error: admin.error || 'Acces interzis.' }, { status: admin.status });
  }

  const { id } = await context.params;
  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ error: 'Firestore Admin indisponibil.' }, { status: 500 });
  }

  const docRef = adminDb.collection('ad_campaigns').doc(id);
  const snap = await docRef.get();
  if (!snap.exists) {
    return NextResponse.json({ error: 'Campania nu există.' }, { status: 404 });
  }

  const existing = { ...(snap.data() as Omit<AdCampaign, 'id'>), id: snap.id };

  let body: { action?: unknown; rejectionReason?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Payload invalid.' }, { status: 400 });
  }

  const action = String(body.action || '');
  const now = new Date();
  const nowIso = now.toISOString();

  if (action === 'approve') {
    const totalDays = Math.max(1, (existing.durationDays || 30) + (existing.bonusDays || 0));
    const startsAt = existing.startsAt || nowIso;
    const startMs = Date.parse(startsAt) || now.getTime();
    const endsAt =
      existing.endsAt || new Date(startMs + totalDays * 24 * 60 * 60 * 1000).toISOString();

    const nextStatus = startMs > now.getTime() + 60_000 ? 'scheduled' : 'active';
    const update: Partial<AdCampaign> = {
      status: nextStatus,
      startsAt,
      endsAt,
      rejectionReason: '',
      reviewedAt: nowIso,
      reviewedBy: admin.email || admin.uid || 'admin',
      updatedAt: nowIso,
    };

    await docRef.update(update);
    await sendAdModerationEmail({ ...existing, ...update }, 'approved');
    return NextResponse.json({ ok: true, status: nextStatus });
  }

  if (action === 'reject') {
    const reason = String(body.rejectionReason || '').trim();
    if (!reason) {
      return NextResponse.json(
        { error: 'Motivul respingerii este obligatoriu.' },
        { status: 400 }
      );
    }

    const update: Partial<AdCampaign> = {
      status: 'rejected',
      rejectionReason: reason,
      reviewedAt: nowIso,
      reviewedBy: admin.email || admin.uid || 'admin',
      updatedAt: nowIso,
    };

    await docRef.update(update);
    await sendAdModerationEmail({ ...existing, ...update }, 'rejected');
    return NextResponse.json({ ok: true, status: 'rejected' });
  }

  if (action === 'pause') {
    await docRef.update({ status: 'paused', updatedAt: nowIso });
    return NextResponse.json({ ok: true, status: 'paused' });
  }

  if (action === 'resume') {
    await docRef.update({ status: 'active', updatedAt: nowIso });
    return NextResponse.json({ ok: true, status: 'active' });
  }

  return NextResponse.json({ error: 'Acțiune invalidă.' }, { status: 400 });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await verifyAdminRequest(req);
  if (!admin.isAdmin) {
    return NextResponse.json({ error: admin.error || 'Acces interzis.' }, { status: admin.status });
  }

  const { id } = await context.params;
  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ error: 'Firestore Admin indisponibil.' }, { status: 500 });
  }

  await adminDb.collection('ad_campaigns').doc(id).delete();
  return NextResponse.json({ ok: true });
}
