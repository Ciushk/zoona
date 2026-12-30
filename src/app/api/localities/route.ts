import { isListingPubliclyVisible } from '@/lib/listing-visibility';
import { touchListingsMeta } from '@/lib/listings-meta-server';
import { NextResponse } from 'next/server';
import {
  correctedListingCoords,
  findLocality,
  findNearestLocality,
} from '@/lib/localities-server';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  if (sp.has('lat') || sp.has('lng')) {
    const rawLat = sp.get('lat');
    const rawLng = sp.get('lng');
    const lat = rawLat === null || rawLat.trim() === '' ? NaN : Number(rawLat);
    const lng = rawLng === null || rawLng.trim() === '' ? NaN : Number(rawLng);
    if (
      !Number.isFinite(lat) || !Number.isFinite(lng) ||
      Math.abs(lat) > 90 || Math.abs(lng) > 180
    ) {
      return NextResponse.json({ ok: false, error: 'Coordonate invalide.' }, { status: 400 });
    }
    const location = findNearestLocality(lat, lng);
    return NextResponse.json(
      { ok: true, ...location, location },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  }

  const city = (sp.get('city') || '').trim();
  const county = (sp.get('county') || '').trim();
  if (!city || city.length > 200 || county.length > 100) {
    return NextResponse.json({ ok: false, error: 'Localitate invalidă.' }, { status: 400 });
  }
  const location = findLocality(city, county, sp.get('search') === '1') || null;
  return NextResponse.json({ ok: true, location });
}

// Listings are written directly to Firestore by the client; verify their coordinates here.
export async function POST(req: Request) {
  const header = req.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return NextResponse.json({ ok: false, error: 'Autentificare necesară.' }, { status: 401 });

  const { getAdminAuth, getAdminDb } = await import('@/lib/firebase-admin');
  const adminAuth = getAdminAuth();
  const db = getAdminDb();
  if (!adminAuth || !db) {
    return NextResponse.json({ ok: false, error: 'Serviciu indisponibil.' }, { status: 503 });
  }

  let uid: string;
  try {
    uid = (await adminAuth.verifyIdToken(token)).uid;
  } catch {
    return NextResponse.json({ ok: false, error: 'Sesiune invalidă.' }, { status: 401 });
  }

  let listingId = '';
  try {
    const body = (await req.json()) as { listingId?: unknown };
    if (typeof body.listingId === 'string') listingId = body.listingId.trim();
  } catch {
    return NextResponse.json({ ok: false, error: 'Cerere invalidă.' }, { status: 400 });
  }
  if (!listingId || listingId.includes('/') || listingId.length > 200) {
    return NextResponse.json({ ok: false, error: 'Anunț invalid.' }, { status: 400 });
  }

  try {
    const ref = db.collection('listings').doc(listingId);
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return { status: 404 as const };
      const data = snap.data() as Record<string, unknown>;
      if (data.user_id !== uid) return { status: 403 as const };
      const corrected = correctedListingCoords(data);
      if (corrected) tx.update(ref, corrected);
      return {
        status: 200 as const,
        corrected: Boolean(corrected),
        publicStatus: isListingPubliclyVisible(data, { allowInactive: true }),
        lat: corrected ? corrected.lat : data.lat,
        lng: corrected ? corrected.lng : data.lng,
      };
    });
    if (result.status !== 200) {
      return NextResponse.json({ ok: false }, { status: result.status });
    }
    if (result.corrected) {
      if (result.corrected && 'publicStatus' in result && result.publicStatus) {
        await touchListingsMeta(listingId, 'edited');
      } else {
        const { invalidateServerListingsCache } = await import('@/lib/server-listings');
        invalidateServerListingsCache();
      }
    }
    return NextResponse.json({
      ok: true,
      status: result.status,
      corrected: 'corrected' in result ? result.corrected : undefined,
      lat: 'lat' in result ? result.lat : undefined,
      lng: 'lng' in result ? result.lng : undefined,
    });
  } catch {
    return NextResponse.json({ ok: false, error: 'Nu s-au putut verifica coordonatele.' }, { status: 500 });
  }
}
