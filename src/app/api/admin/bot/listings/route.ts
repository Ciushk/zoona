import { NextResponse } from 'next/server';
import { verifyAdminBotRequest } from '@/lib/admin-bot-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import type { Listing } from '@/lib/types';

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
  const statusParam = (searchParams.get('status') || '').trim();
  const sinceParam = (searchParams.get('since') || '').trim();
  const rawLimit = parseInt(searchParams.get('limit') || '50', 10);
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 100) : 50;

  let queryRef: FirebaseFirestore.Query = adminDb.collection('listings');
  if (statusParam) {
    queryRef = queryRef.where('status', '==', statusParam);
  }
  if (sinceParam) {
    queryRef = queryRef.where('created_at', '>=', sinceParam);
  }

  const snap = await queryRef
    .orderBy('created_at', 'desc')
    .limit(limit)
    .get()
    .catch(async () => {
      // Fallback if composite index is not present
      const fallbackSnap = await adminDb
        .collection('listings')
        .orderBy('created_at', 'desc')
        .limit(200)
        .get();
      return fallbackSnap;
    });

  const rawItems = snap.docs
    .map((d) => ({ ...(d.data() as Listing), id: d.id }))
    .filter((l) => {
      if (statusParam && l.status !== statusParam) return false;
      if (sinceParam && (l.created_at || '') < sinceParam) return false;
      return true;
    })
    .slice(0, limit);

  // Fetch open report counts only for returned listings (chunks of 30)
  const listingIds = rawItems.map((l) => l.id);
  const reportCounts = new Map<string, number>();
  if (listingIds.length > 0) {
    const chunks: string[][] = [];
    for (let i = 0; i < listingIds.length; i += 30) {
      chunks.push(listingIds.slice(i, i + 30));
    }
    const chunkSnaps = await Promise.all(
      chunks.map((chunk) =>
        adminDb
          .collection('reports')
          .where('status', '==', 'open')
          .where('listingId', 'in', chunk)
          .get()
          .catch(() => null)
      )
    );
    for (const reportsSnap of chunkSnaps) {
      if (!reportsSnap) continue;
      reportsSnap.docs.forEach((d) => {
        const data = d.data() as { listing_id?: string; listingId?: string };
        const lid = data.listingId || data.listing_id;
        if (lid) {
          reportCounts.set(lid, (reportCounts.get(lid) || 0) + 1);
        }
      });
    }
  }

  const items = rawItems.map((l) => ({
    id: l.id,
    title: l.title,
    slug: l.slug,
    description: l.description,
    category_id: l.category_id,
    price: l.price,
    currency: l.currency,
    city: l.city,
    county: l.county,
    images: l.images,
    contact_phone: l.contact_phone || null,
    user_id: l.user_id,
    seller_name: l.company_name || l.contact_name || '',
    status: l.status,
    created_at: l.created_at,
    updated_at: l.updated_at || l.created_at,
    reportsCount: reportCounts.get(l.id) || 0,
  }));

  return NextResponse.json({
    ok: true,
    count: items.length,
    items,
  });
}
