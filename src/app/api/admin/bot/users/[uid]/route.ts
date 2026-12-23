import { NextResponse } from 'next/server';
import { verifyAdminBotRequest } from '@/lib/admin-bot-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import type { UserProfile } from '@/lib/types';

export async function GET(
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
  const targetUid = (uid || '').trim();
  if (!targetUid) {
    return NextResponse.json({ error: 'Missing uid.' }, { status: 400 });
  }

  const [userSnap, listingsCountSnap, auditLogsSnap] = await Promise.all([
    adminDb.collection('users').doc(targetUid).get(),
    adminDb.collection('listings').where('user_id', '==', targetUid).count().get(),
    adminDb
      .collection('admin_audit_logs')
      .where('targetId', '==', targetUid)
      .limit(20)
      .get()
      .catch(() => null),
  ]);

  if (!userSnap.exists) {
    return NextResponse.json({ error: 'User not found.' }, { status: 404 });
  }

  const u = userSnap.data() as UserProfile;
  const hasActiveTimedBlock =
    Boolean(u.suspendedUntil) && new Date(u.suspendedUntil!).getTime() > Date.now();
  const status: 'active' | 'suspended' | 'banned' = hasActiveTimedBlock
    ? 'suspended'
    : u.banned && !u.suspendedUntil
    ? 'banned'
    : u.chatSuspended
    ? 'suspended'
    : 'active';

  const auditLogs = (auditLogsSnap?.docs || [])
    .map((d) => d.data() as Record<string, unknown>)
    .sort(
      (a, b) =>
        new Date(String(b.createdAt || 0)).getTime() -
        new Date(String(a.createdAt || 0)).getTime()
    );

  return NextResponse.json({
    ok: true,
    user: {
      id: u.id || targetUid,
      name: u.name,
      email: u.email || u.contactEmail || '',
      role: u.role || 'user',
      accountType: u.accountType || 'individual',
      status,
      listingsCount: listingsCountSnap.data().count,
      suspendedUntil: u.suspendedUntil || null,
      suspendedReason: u.suspendedReason || null,
      created_at: u.created_at,
    },
    auditLogs,
  });
}
