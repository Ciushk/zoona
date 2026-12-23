import { NextResponse } from 'next/server';
import { writeAdminAuditLog } from '@/lib/admin-audit';
import { verifyAdminBotRequest } from '@/lib/admin-bot-auth';
import { getAdminDb } from '@/lib/firebase-admin';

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
  const reportId = (id || '').trim();
  if (!reportId) {
    return NextResponse.json({ error: 'Missing report id.' }, { status: 400 });
  }

  let body: {
    status?: 'resolved' | 'dismissed';
    actionTaken?: string;
    reason?: string;
    collection?: 'reports' | 'userReports';
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const status = body.status;
  const actionTaken = typeof body.actionTaken === 'string' ? body.actionTaken.trim() : '';
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';

  if ((status !== 'resolved' && status !== 'dismissed') || !actionTaken || !reason) {
    return NextResponse.json(
      { error: 'status (resolved|dismissed), actionTaken, and reason are required.' },
      { status: 400 }
    );
  }

  let targetCollection: 'reports' | 'userReports' =
    body.collection === 'userReports' ? 'userReports' : 'reports';
  let reportRef = adminDb.collection(targetCollection).doc(reportId);
  let snap = await reportRef.get();

  if (!snap.exists && !body.collection) {
    targetCollection = 'userReports';
    reportRef = adminDb.collection(targetCollection).doc(reportId);
    snap = await reportRef.get();
  }

  if (!snap.exists) {
    return NextResponse.json({ error: 'Report not found.' }, { status: 404 });
  }

  const prevData = snap.data() as Record<string, unknown>;
  const previousStatus = String(prevData.status || 'open');
  const nowIso = new Date().toISOString();

  await reportRef.set(
    {
      status: 'resolved',
      resolution: status,
      actionTaken,
      resolutionReason: reason,
      resolvedAt: nowIso,
      resolvedBy: 'admin-bot',
    },
    { merge: true }
  );

  const auditLogId = await writeAdminAuditLog(adminDb, {
    actor: 'admin-bot',
    action: `report.${status}`,
    targetType: 'report',
    targetId: reportId,
    reason,
    previousState: { status: previousStatus, collection: targetCollection },
    newState: { status: 'resolved', resolution: status, actionTaken },
    createdAt: nowIso,
  });

  return NextResponse.json({
    ok: true,
    reportId,
    collection: targetCollection,
    resolution: status,
    actionTaken,
    auditLogId,
  });
}
