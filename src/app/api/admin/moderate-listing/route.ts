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
    listingId?: string;
    action?: 'approve' | 'reject';
    reason?: string;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Payload invalid.' }, { status: 400 });
  }

  const listingId = typeof body.listingId === 'string' ? body.listingId.trim() : '';
  const action = body.action;
  if (!listingId || (action !== 'approve' && action !== 'reject')) {
    return NextResponse.json({ error: 'Parametri invalizi.' }, { status: 400 });
  }

  const listingRef = adminDb.collection('listings').doc(listingId);
  const snap = await listingRef.get();
  if (!snap.exists) {
    return NextResponse.json({ error: 'Anunțul nu există.' }, { status: 404 });
  }

  const nowIso = new Date().toISOString();

  if (action === 'approve') {
    await listingRef.update({
      status: 'active',
      moderationNote: '',
      updated_at: nowIso,
    });
    return NextResponse.json({ ok: true, status: 'active' });
  }

  const reason =
    typeof body.reason === 'string' && body.reason.trim()
      ? body.reason.trim()
      : 'Anunțul nu respectă regulile de publicare Zoona.';

  await listingRef.update({
    status: 'rejected',
    moderationNote: reason,
    updated_at: nowIso,
  });

  return NextResponse.json({ ok: true, status: 'rejected', reason });
}
