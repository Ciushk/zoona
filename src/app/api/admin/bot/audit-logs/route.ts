import { NextResponse } from 'next/server';
import { verifyAdminBotRequest } from '@/lib/admin-bot-auth';
import { getAdminDb } from '@/lib/firebase-admin';

export async function GET(req: Request) {
  const authResult = verifyAdminBotRequest(req);
  if (!authResult.ok) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ error: 'Firebase Admin unavailable.' }, { status: 500 });
  }

  const { searchParams } = new URL(req.url);
  const rawLimit = parseInt(searchParams.get('limit') || '50', 10);
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 100) : 50;

  const snap = await adminDb
    .collection('admin_audit_logs')
    .orderBy('createdAt', 'desc')
    .limit(limit)
    .get()
    .catch(() => adminDb.collection('admin_audit_logs').limit(limit).get());

  const items = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort(
      (a, b) =>
        new Date(String((b as { createdAt?: string }).createdAt || 0)).getTime() -
        new Date(String((a as { createdAt?: string }).createdAt || 0)).getTime()
    )
    .slice(0, limit);

  return NextResponse.json({
    ok: true,
    count: items.length,
    items,
  });
}
