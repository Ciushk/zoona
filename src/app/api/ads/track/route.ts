import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { ADS_CONFIG } from '@/lib/ads';
import { getAdminDb } from '@/lib/firebase-admin';

export async function POST(req: Request) {
  if (!ADS_CONFIG.enabled) {
    return NextResponse.json({ ok: false, skipped: true });
  }

  try {
    const body = (await req.json()) as {
      adId?: string;
      event?: 'impression' | 'click';
    };
    const adId = typeof body.adId === 'string' ? body.adId.trim() : '';
    const event = body.event;

    if (!adId || (event !== 'impression' && event !== 'click')) {
      return NextResponse.json(
        { error: 'Parametri invalizi pentru tracking reclamă.' },
        { status: 400 }
      );
    }

    const adminDb = getAdminDb();
    if (!adminDb) {
      return NextResponse.json({ ok: false, skipped: true });
    }

    const field = event === 'click' ? 'clicks' : 'impressions';
    await adminDb
      .collection('sponsored_ads')
      .doc(adId)
      .update({
        [field]: FieldValue.increment(1),
      });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}
