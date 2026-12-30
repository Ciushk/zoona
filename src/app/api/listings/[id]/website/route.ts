import { FieldValue } from 'firebase-admin/firestore';
import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { isBusinessUser } from '@/lib/business-account';
import { normalizeListingWebsite } from '@/lib/listing-website';
import { touchListingsMeta } from '@/lib/listings-meta-server';
import type { Listing, UserProfile } from '@/lib/types';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const authHeader = req.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return NextResponse.json({ error: 'Autentificare necesară.' }, { status: 401 });

  const adminAuth = getAdminAuth();
  const adminDb = getAdminDb();
  if (!adminAuth || !adminDb) {
    return NextResponse.json({ error: 'Firebase Admin indisponibil.' }, { status: 503 });
  }

  let uid: string;
  try {
    uid = (await adminAuth.verifyIdToken(token)).uid;
  } catch {
    return NextResponse.json({ error: 'Autentificare necesară.' }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as { website?: unknown } | null;
  if (!body || typeof body.website !== 'string') {
    return NextResponse.json({ error: 'Site web invalid.' }, { status: 400 });
  }

  const { id } = await params;
  const ref = adminDb.collection('listings').doc(id);
  const userRef = adminDb.collection('users').doc(uid);

  const result = await adminDb.runTransaction(async (tx) => {
    const [snap, userSnap] = await Promise.all([tx.get(ref), tx.get(userRef)]);
    if (!snap.exists) return { status: 404, error: 'Anunțul nu există.' };
    const listing = snap.data() as Listing;
    if (listing.user_id !== uid) return { status: 403, error: 'Nu ai permisiunea pentru acest anunț.' };
    const user = userSnap.exists ? (userSnap.data() as UserProfile & { suspendedUntil?: unknown; banned?: boolean }) : null;
    const businessListing =
      listing.sellerType === 'business' || (!listing.sellerType && listing.seller_type === 'firma');

    if (!isBusinessUser(user) || !businessListing) {
      if (listing.website !== undefined) tx.update(ref, { website: FieldValue.delete() });
      const raw = (body.website as string).trim();
      return raw
        ? { status: 403, error: 'Site-ul web este disponibil doar pentru anunțurile firmelor.' }
        : { status: 200, website: '' };
    }
    if (user && (user as unknown as Record<string, unknown>).banned) {
      return { status: 403, error: 'Nu ai permisiunea pentru acest anunț.' };
    }

    const raw = (body.website as string).trim();
    const website = raw ? normalizeListingWebsite(raw) : '';
    if (raw && !website) {
      return { status: 400, error: 'Introdu un site web valid (ex. https://www.firma.ro).' };
    }
    tx.update(ref, { website: website || '', updated_at: new Date().toISOString() });
    if (website && user?.businessProfile && !user.businessProfile.website?.trim()) {
      tx.update(userRef, { 'businessProfile.website': website });
    }
    return { status: 200, website: website || '' };
  });

  if (result.status !== 200) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  await touchListingsMeta(id, 'edited').catch(() => {});
  return NextResponse.json({ ok: true, website: result.website });
}
