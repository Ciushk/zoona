import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

// Called by the owner after a client-side write that puts a listing into pending_review
// (e.g. re-submitting a rejected listing, or when publish-check could not be reached).
// Emits the admin bot webhook only if the listing really is pending_review.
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

  let body: { listingId?: string; source?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Payload invalid.' }, { status: 400 });
  }

  const listingId = typeof body.listingId === 'string' ? body.listingId.trim() : '';
  if (!listingId) {
    return NextResponse.json({ error: 'listingId lipsă.' }, { status: 400 });
  }

  const listingRef = adminDb.collection('listings').doc(listingId);
  let listingSnap = await listingRef.get();
  if (!listingSnap.exists) {
    return NextResponse.json({ error: 'Anunțul nu a fost găsit.' }, { status: 404 });
  }

  let listingData = listingSnap.data() as Record<string, unknown>;
  if (listingData.user_id !== uid) {
    return NextResponse.json({ error: 'Nu ai permisiunea pentru acest anunț.' }, { status: 403 });
  }

  // The client write may still be in flight; wait briefly for pending_review to land.
  for (let attempt = 0; attempt < 3 && listingData.status !== 'pending_review'; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    listingSnap = await listingRef.get();
    listingData = (listingSnap.data() || {}) as Record<string, unknown>;
  }

  if (listingData.status !== 'pending_review') {
    return NextResponse.json({ ok: true, notified: false, status: listingData.status || null });
  }

  const moderationNote = String(listingData.moderationNote || '');
  const source = typeof body.source === 'string' && body.source.trim() ? body.source.trim().slice(0, 40) : 'client';
  const { emitAdminBotWebhook } = await import('@/lib/admin-bot-webhook');
  emitAdminBotWebhook({
    event: 'listing.pending_review',
    id: listingId,
    listingId,
    userId: uid,
    sellerId: uid,
    title: String(listingData.title || ''),
    status: 'pending_review',
    moderationReasons: moderationNote ? [moderationNote] : [],
    ...(moderationNote ? { moderationNote } : {}),
    source,
    timestamp: new Date().toISOString(),
  });

  return NextResponse.json({ ok: true, notified: true, status: 'pending_review' });
}
