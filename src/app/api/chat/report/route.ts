import { randomBytes } from 'crypto';
import { NextResponse } from 'next/server';
import { ANTI_SPAM_LIMITS, CHAT_REPORT_REASONS } from '@/lib/anti-spam';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import type { UserProfile, UserReport } from '@/lib/types';

const DAY_MS = 24 * 60 * 60 * 1000;

export async function POST(req: Request) {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!idToken) {
    return NextResponse.json({ error: 'Autentificare necesară.' }, { status: 401 });
  }

  const adminAuth = getAdminAuth();
  const adminDb = getAdminDb();
  if (!adminAuth || !adminDb) {
    return NextResponse.json({ error: 'Firebase Admin indisponibil.' }, { status: 500 });
  }

  let uid: string;
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    uid = decoded.uid;
  } catch {
    return NextResponse.json({ error: 'Sesiune invalidă.' }, { status: 401 });
  }

  let body: {
    reportedUserId?: string;
    conversationId?: string;
    listingId?: string;
    reason?: string;
    details?: string;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Payload invalid.' }, { status: 400 });
  }

  const reportedUserId =
    typeof body.reportedUserId === 'string' ? body.reportedUserId.trim() : '';
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  const details =
    typeof body.details === 'string' ? body.details.trim().slice(0, 500) : '';
  const conversationId =
    typeof body.conversationId === 'string' ? body.conversationId.trim() : null;
  const listingId = typeof body.listingId === 'string' ? body.listingId.trim() : null;

  if (!reportedUserId || reportedUserId === uid) {
    return NextResponse.json({ error: 'Utilizator raportat invalid.' }, { status: 400 });
  }

  if (!reason) {
    return NextResponse.json({ error: 'Alege un motiv pentru raportare.' }, { status: 400 });
  }

  const validReason = CHAT_REPORT_REASONS.includes(reason as (typeof CHAT_REPORT_REASONS)[number])
    ? reason
    : reason.slice(0, 120);

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const cutoff24h = nowMs - DAY_MS;

  // Check all existing reports for reportedUserId (also deduplicates reporterId within 24h)
  const existingReportsSnap = await adminDb
    .collection('userReports')
    .where('reportedUserId', '==', reportedUserId)
    .get();

  const existingReports = existingReportsSnap.docs.map((d) => d.data() as UserReport);

  const alreadyReportedRecently = existingReports.some(
    (r) => r.reporterId === uid && new Date(r.createdAt).getTime() >= cutoff24h
  );
  if (alreadyReportedRecently) {
    return NextResponse.json({
      ok: true,
      duplicate: true,
      message: 'Ai raportat deja acest utilizator în ultimele 24 de ore. Echipa Zoona verifică cazul.',
    });
  }

  const [reporterSnap, reportedSnap] = await Promise.all([
    adminDb.collection('users').doc(uid).get(),
    adminDb.collection('users').doc(reportedUserId).get(),
  ]);
  const reporterProfile = reporterSnap.exists ? (reporterSnap.data() as UserProfile) : null;
  const reportedProfile = reportedSnap.exists ? (reportedSnap.data() as UserProfile) : null;

  const reportId = `urep-${nowMs}-${randomBytes(4).toString('hex')}`;
  const newReport: UserReport = {
    id: reportId,
    reporterId: uid,
    reporterName: reporterProfile?.name || 'Utilizator Zoona',
    reporterEmail: reporterProfile?.email || '',
    reportedUserId,
    reportedUserName: reportedProfile?.name || 'Utilizator Zoona',
    reportedUserEmail: reportedProfile?.email || '',
    conversationId,
    listingId,
    reason: validReason,
    details: details || undefined,
    status: 'open',
    createdAt: nowIso,
  };

  await adminDb.collection('userReports').doc(reportId).set(newReport);

  const { emitAdminBotWebhook } = await import('@/lib/admin-bot-webhook');
  emitAdminBotWebhook({
    event: 'report.created',
    id: reportId,
    ...(listingId ? { listingId } : {}),
    userId: reportedUserId,
    timestamp: nowIso,
  });

  // Auto-suspend check: >= 2 distinct reporters in 24h OR >= 3 distinct reporters total
  const allReportsForUser = [...existingReports, newReport];
  const distinctReporters24h = new Set(
    allReportsForUser
      .filter((r) => new Date(r.createdAt).getTime() >= cutoff24h)
      .map((r) => r.reporterId)
  );
  const distinctReportersTotal = new Set(allReportsForUser.map((r) => r.reporterId));

  let autoSuspended = false;
  if (
    distinctReporters24h.size >= ANTI_SPAM_LIMITS.USER_REPORTS_24H_SUSPEND_THRESHOLD ||
    distinctReportersTotal.size >= ANTI_SPAM_LIMITS.USER_REPORTS_TOTAL_SUSPEND_THRESHOLD
  ) {
    autoSuspended = true;
    await adminDb
      .collection('users')
      .doc(reportedUserId)
      .set(
        {
          chatSuspended: true,
          suspendedReason:
            distinctReporters24h.size >= ANTI_SPAM_LIMITS.USER_REPORTS_24H_SUSPEND_THRESHOLD
              ? `Auto-suspendat: ${distinctReporters24h.size} raportări distincte în 24h`
              : `Auto-suspendat: ${distinctReportersTotal.size} raportări distincte în total`,
          suspendedAt: nowIso,
        },
        { merge: true }
      );
  }

  return NextResponse.json({
    ok: true,
    reportId,
    autoSuspended,
    message: 'Raportarea a fost înregistrată. Îți mulțumim că menții Zoona în siguranță!',
  });
}
