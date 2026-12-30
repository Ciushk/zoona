import { isListingPubliclyVisible } from '@/lib/listing-visibility';
import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import type { Listing } from '@/lib/types';

function parseListingId(id: string): string {
  return typeof id === 'string' ? decodeURIComponent(id).trim() : '';
}

function isValidListingId(listingId: string): boolean {
  return Boolean(listingId && listingId.length <= 128 && !listingId.includes('/'));
}

function extractBearerToken(req: Request): string {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  return authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const listingId = parseListingId(id);
  if (!isValidListingId(listingId)) {
    return NextResponse.json({ ok: true, active: false });
  }

  const idToken = extractBearerToken(req);
  if (!idToken) {
    return NextResponse.json({ ok: true, active: false });
  }

  const adminAuth = getAdminAuth();
  const adminDb = getAdminDb();
  if (!adminAuth || !adminDb) {
    return NextResponse.json({ ok: true, active: false });
  }

  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    const alertId = `${listingId}_${decoded.uid}`;
    const snap = await adminDb.collection('price_alerts').doc(alertId).get();
    if (!snap.exists) {
      return NextResponse.json({ ok: true, active: false });
    }
    const data = snap.data() as { notify_push?: boolean; notify_email?: boolean } | undefined;
    return NextResponse.json({
      ok: true,
      active: true,
      notifyPush: data?.notify_push !== false,
      notifyEmail: data?.notify_email !== false,
    });
  } catch {
    return NextResponse.json({ ok: true, active: false });
  }
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const listingId = parseListingId(id);
  if (!isValidListingId(listingId)) {
    return NextResponse.json({ ok: false, error: 'ID anunț invalid.' }, { status: 400 });
  }

  const idToken = extractBearerToken(req);
  if (!idToken) {
    return NextResponse.json(
      { ok: false, error: 'Conectează-te pentru a activa alerta de preț.' },
      { status: 401 }
    );
  }

  const adminAuth = getAdminAuth();
  const adminDb = getAdminDb();
  if (!adminAuth || !adminDb) {
    return NextResponse.json({ ok: false, error: 'Firebase Admin indisponibil.' }, { status: 500 });
  }

  let uid: string;
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    uid = decoded.uid;
  } catch {
    return NextResponse.json({ ok: false, error: 'Sesiune invalidă sau expirată.' }, { status: 401 });
  }

  let notifyPush = true;
  let notifyEmail = true;
  try {
    const body = (await req.json()) as { notifyPush?: unknown; notifyEmail?: unknown } | null;
    if (body && typeof body === 'object') {
      if (typeof body.notifyPush === 'boolean') notifyPush = body.notifyPush;
      if (typeof body.notifyEmail === 'boolean') notifyEmail = body.notifyEmail;
    }
  } catch {
    // Empty or non-JSON body defaults to both true
  }

  if (!notifyPush && !notifyEmail) {
    return NextResponse.json(
      { ok: false, error: 'Alege cel puțin un canal: notificare sau email.' },
      { status: 400 }
    );
  }

  const listingSnap = await adminDb.collection('listings').doc(listingId).get();
  if (!listingSnap.exists) {
    return NextResponse.json({ ok: false, error: 'Anunțul nu a fost găsit.' }, { status: 404 });
  }

  const listing = listingSnap.data() as Listing;
  if (!isListingPubliclyVisible(listing, { allowInactive: true })) {
    return NextResponse.json({ ok: false, error: 'Anunț indisponibil' }, { status: 404 });
  }

  if (listing.user_id === uid) {
    return NextResponse.json(
      { ok: false, error: 'Nu poți seta alertă de preț la propriul anunț.' },
      { status: 400 }
    );
  }

  const numericPrice = Number(listing.price);
  if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
    return NextResponse.json(
      { ok: false, error: 'Alerta de preț este disponibilă doar pentru anunțurile cu preț.' },
      { status: 400 }
    );
  }

  const alertId = `${listingId}_${uid}`;
  const nowIso = new Date().toISOString();
  await adminDb.collection('price_alerts').doc(alertId).set(
    {
      listing_id: listingId,
      user_id: uid,
      watched_price: numericPrice,
      currency: listing.currency || 'RON',
      listing_title: listing.title || '',
      notify_push: notifyPush,
      notify_email: notifyEmail,
      updated_at: nowIso,
      created_at: nowIso,
    },
    { merge: true }
  );

  return NextResponse.json({ ok: true, active: true, notifyPush, notifyEmail });
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const listingId = parseListingId(id);
  if (!isValidListingId(listingId)) {
    return NextResponse.json({ ok: false, error: 'ID anunț invalid.' }, { status: 400 });
  }

  const idToken = extractBearerToken(req);
  if (!idToken) {
    return NextResponse.json(
      { ok: false, error: 'Conectează-te pentru a gestiona alerta de preț.' },
      { status: 401 }
    );
  }

  const adminAuth = getAdminAuth();
  const adminDb = getAdminDb();
  if (!adminAuth || !adminDb) {
    return NextResponse.json({ ok: false, error: 'Firebase Admin indisponibil.' }, { status: 500 });
  }

  let uid: string;
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    uid = decoded.uid;
  } catch {
    return NextResponse.json({ ok: false, error: 'Sesiune invalidă sau expirată.' }, { status: 401 });
  }

  const alertId = `${listingId}_${uid}`;
  await adminDb.collection('price_alerts').doc(alertId).delete().catch(() => {});

  return NextResponse.json({ ok: true, active: false });
}
