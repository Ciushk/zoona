import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/firebase-admin';
import type { Listing } from '@/lib/types';

const BOT_UA_REGEX =
  /bot|crawler|spider|headless|lighthouse|slurp|bingpreview|facebookexternalhit|semrush|ahrefs|mj12bot|dotbot|petalbot|bytespider|gptbot|claudebot/i;

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const listingId = typeof id === 'string' ? decodeURIComponent(id).trim() : '';

  if (!listingId || listingId.length > 128 || listingId.includes('/')) {
    return NextResponse.json({ ok: false, error: 'ID anunț invalid.' }, { status: 400 });
  }

  const userAgent = req.headers.get('user-agent') || '';
  if (!userAgent || BOT_UA_REGEX.test(userAgent)) {
    return NextResponse.json({ ok: true, skipped: true });
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json(
      { ok: false, error: 'Firebase Admin indisponibil.' },
      { status: 500 }
    );
  }

  try {
    const listingRef = adminDb.collection('listings').doc(listingId);
    const snap = await listingRef.get();

    if (!snap.exists) {
      return NextResponse.json({ ok: false, error: 'Anunțul nu a fost găsit.' }, { status: 404 });
    }

    const data = snap.data() as Partial<Listing> | undefined;
    if (!data || data.status !== 'active') {
      return NextResponse.json({ ok: true, skipped: true });
    }

    const prevCount =
      typeof data.views_count === 'number' && Number.isFinite(data.views_count)
        ? data.views_count
        : 0;

    await listingRef.update({
      views_count: FieldValue.increment(1),
    });

    const updatedSnap = await listingRef.get();
    const updatedViews = updatedSnap.data()?.views_count;
    const viewsCount =
      typeof updatedViews === 'number' && Number.isFinite(updatedViews)
        ? updatedViews
        : prevCount + 1;

    return NextResponse.json({ ok: true, views_count: viewsCount });
  } catch (err) {
    console.error('Failed to increment listing views_count:', err);
    return NextResponse.json(
      { ok: false, error: 'Nu am putut actualiza vizualizările.' },
      { status: 500 }
    );
  }
}
