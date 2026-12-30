import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { getConfiguredAdminEmails } from '@/lib/admin-auth';
import { isListingPubliclyVisible } from '@/lib/listing-visibility';
import { sanitizePublicListing } from '@/lib/server-listings';
import type { Listing } from '@/lib/types';

export const dynamic = 'force-dynamic';

const headers = { 'Cache-Control': 'private, no-store, no-cache, must-revalidate, max-age=0' };
const unavailable = (status = 404) =>
  NextResponse.json({ ok: false, error: 'Anunț indisponibil' }, { status, headers });

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!id || id.includes('/')) return unavailable();

  const db = getAdminDb();
  const adminAuth = getAdminAuth();
  if (!db || !adminAuth) return unavailable(503);

  try {
    const snap = await db.collection('listings').doc(id).get();
    if (!snap.exists) return unavailable();
    const listing = { ...(snap.data() as Listing), id: snap.id };

    const header = req.headers.get('authorization') || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) return unavailable(401);

    let uid: string;
    let email = '';
    try {
      const decoded = await adminAuth.verifyIdToken(token);
      uid = decoded.uid;
      email = (decoded.email || '').trim().toLowerCase();
    } catch {
      return unavailable(401);
    }

    let allowed = listing.user_id === uid;
    if (!allowed) {
      const user = await db.collection('users').doc(uid).get();
      allowed =
        user.data()?.role === 'admin' ||
        Boolean(email && getConfiguredAdminEmails().includes(email));
    }
    if (!allowed) return unavailable();

    const safe = sanitizePublicListing(listing) as Listing & Record<string, unknown>;
    delete safe.moderationNote;
    delete safe.moderatedBy;
    delete safe.moderationReason;
    if (listing.user_id === uid) safe.user_id = uid;

    return NextResponse.json(
      JSON.parse(
        JSON.stringify({
          ok: true,
          listing: safe,
          restricted: !isListingPubliclyVisible(listing, { allowInactive: true }),
        })
      ),
      { headers }
    );
  } catch {
    return unavailable(503);
  }
}
