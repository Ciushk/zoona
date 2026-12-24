import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/firebase-admin';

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
    await adminDb
      .collection('listing_stats')
      .doc(listingId)
      .set(
        {
          views_count: FieldValue.increment(1),
          updated_at: new Date().toISOString(),
        },
        { merge: true }
      );

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Failed to increment listing_stats views_count:', err);
    return NextResponse.json(
      { ok: false, error: 'Nu am putut actualiza vizualizările.' },
      { status: 500 }
    );
  }
}
