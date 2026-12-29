import { NextResponse } from 'next/server';
import { writeAdminAuditLog } from '@/lib/admin-audit';
import { verifyAdminBotRequest } from '@/lib/admin-bot-auth';
import type { AdCampaign } from '@/lib/ads';
import { sendAdModerationEmail } from '@/lib/ads-server';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, context: Ctx) {
  const authResult = verifyAdminBotRequest(req);
  if (!authResult.ok) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  const { id } = await context.params;
  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ error: 'Firestore Admin unavailable.' }, { status: 500 });
  }

  const snap = await adminDb.collection('ad_campaigns').doc(id).get();
  if (!snap.exists) {
    return NextResponse.json({ error: 'Campaign not found.' }, { status: 404 });
  }
  return NextResponse.json({
    ok: true,
    campaign: { ...(snap.data() as Omit<AdCampaign, 'id'>), id: snap.id },
  });
}

// Parity with PATCH /api/admin/ads/campaigns/[id]. Body: { action: 'approve'|'reject'|'pause'|'resume', rejectionReason? }
export async function PATCH(req: Request, context: Ctx) {
  const authResult = verifyAdminBotRequest(req);
  if (!authResult.ok) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  const { id } = await context.params;
  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ error: 'Firestore Admin unavailable.' }, { status: 500 });
  }

  const docRef = adminDb.collection('ad_campaigns').doc(id);
  const snap = await docRef.get();
  if (!snap.exists) {
    return NextResponse.json({ error: 'Campaign not found.' }, { status: 404 });
  }

  const existing = { ...(snap.data() as Omit<AdCampaign, 'id'>), id: snap.id };

  let body: { action?: unknown; rejectionReason?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const action = String(body.action || '');
  const now = new Date();
  const nowIso = now.toISOString();
  const previousState = { status: existing.status, rejectionReason: existing.rejectionReason || '' };

  const audit = (newState: Record<string, unknown>, reason: string) =>
    writeAdminAuditLog(adminDb, {
      actor: 'admin-bot',
      action: `ad_campaign.${action}`,
      targetType: 'ad_campaign',
      targetId: id,
      reason,
      previousState,
      newState,
      createdAt: nowIso,
    });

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
      reviewedBy: 'admin-bot',
      updatedAt: nowIso,
    };

    await docRef.update(update);
    await sendAdModerationEmail({ ...existing, ...update }, 'approved');
    const auditLogId = await audit({ status: nextStatus, startsAt, endsAt }, 'Campanie aprobată.');
    return NextResponse.json({ ok: true, status: nextStatus, auditLogId });
  }

  if (action === 'reject') {
    const reason = String(body.rejectionReason || '').trim();
    if (!reason) {
      return NextResponse.json(
        { error: 'rejectionReason is required.' },
        { status: 400 }
      );
    }

    const update: Partial<AdCampaign> = {
      status: 'rejected',
      rejectionReason: reason,
      reviewedAt: nowIso,
      reviewedBy: 'admin-bot',
      updatedAt: nowIso,
    };

    await docRef.update(update);
    await sendAdModerationEmail({ ...existing, ...update }, 'rejected');
    const auditLogId = await audit({ status: 'rejected', rejectionReason: reason }, reason);
    return NextResponse.json({ ok: true, status: 'rejected', auditLogId });
  }

  if (action === 'pause') {
    await docRef.update({ status: 'paused', updatedAt: nowIso });
    const auditLogId = await audit({ status: 'paused' }, 'Campanie pusă pe pauză.');
    return NextResponse.json({ ok: true, status: 'paused', auditLogId });
  }

  if (action === 'resume') {
    await docRef.update({ status: 'active', updatedAt: nowIso });
    const auditLogId = await audit({ status: 'active' }, 'Campanie reluată.');
    return NextResponse.json({ ok: true, status: 'active', auditLogId });
  }

  return NextResponse.json({ error: 'Invalid action.' }, { status: 400 });
}

// Parity with DELETE /api/admin/ads/campaigns/[id].
export async function DELETE(req: Request, context: Ctx) {
  const authResult = verifyAdminBotRequest(req);
  if (!authResult.ok) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  const { id } = await context.params;
  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ error: 'Firestore Admin unavailable.' }, { status: 500 });
  }

  const docRef = adminDb.collection('ad_campaigns').doc(id);
  const snap = await docRef.get();
  if (!snap.exists) {
    return NextResponse.json({ error: 'Campaign not found.' }, { status: 404 });
  }
  const existing = snap.data() as Partial<AdCampaign>;

  await docRef.delete();
  const auditLogId = await writeAdminAuditLog(adminDb, {
    actor: 'admin-bot',
    action: 'ad_campaign.delete',
    targetType: 'ad_campaign',
    targetId: id,
    reason: 'Campanie ștearsă de admin bot.',
    previousState: { status: existing.status || null, title: existing.title || '' },
    newState: null,
  });
  return NextResponse.json({ ok: true, auditLogId });
}
