import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getServerInitialListings, toFeedListing } from '@/lib/server-listings';
import type { Listing } from '@/lib/types';

const CACHE_HEADERS = {
  'Cache-Control': 'public, s-maxage=10, stale-while-revalidate=15',
};

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
};

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const limitParam = searchParams.get('limit');
  const cursor = searchParams.get('cursor')?.trim() || '';
  const category = searchParams.get('category')?.trim() || '';
  const city = searchParams.get('city')?.trim() || '';
  const sort = searchParams.get('sort')?.trim() || '';
  const freshParam = searchParams.get('fresh');
  const isFresh = freshParam === '1' || freshParam === 'true';
  const versionParam = searchParams.get('v');
  const version =
    versionParam !== null && /^\d{1,16}$/.test(versionParam) && Number.isSafeInteger(Number(versionParam))
      ? Number(versionParam)
      : undefined;
  const responseHeaders = isFresh
    ? NO_STORE_HEADERS
    : version !== undefined
      ? { 'Cache-Control': 'public, max-age=0, s-maxage=300' }
      : CACHE_HEADERS;

  // Backward-compatible fast path for callers without pagination/filter params
  if (!limitParam && !cursor && !category && !city && !sort) {
    let items: Listing[];
    try {
      items = await getServerInitialListings({
        bypassCache: isFresh,
        version: isFresh ? undefined : version,
        throwOnError: version !== undefined,
      });
    } catch {
      return NextResponse.json(
        { ok: false, items: [], listings: [] },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }
    const lastId = items.length > 0 ? items[items.length - 1].id : null;
    return NextResponse.json(
      {
        ok: true,
        items,
        listings: items,
        nextCursor: items.length >= 250 ? lastId : null,
        hasMore: items.length >= 250,
      },
      { headers: responseHeaders }
    );
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json(
      { ok: true, items: [], listings: [], nextCursor: null, hasMore: false },
      { headers: responseHeaders }
    );
  }

  const parsedLimit = parseInt(limitParam || '24', 10);
  const limitNum = Number.isFinite(parsedLimit)
    ? Math.min(Math.max(parsedLimit, 1), 100)
    : 24;

  try {
    let queryRef: FirebaseFirestore.Query = adminDb
      .collection('listings')
      .where('status', '==', 'active');

    if (category) {
      queryRef = queryRef.where('category_id', '==', category);
    }
    if (city && city !== 'Toată țara') {
      queryRef = queryRef.where('city', '==', city);
    }

    if (sort === 'price_asc') {
      queryRef = queryRef.orderBy('price', 'asc');
    } else if (sort === 'price_desc') {
      queryRef = queryRef.orderBy('price', 'desc');
    } else {
      queryRef = queryRef.orderBy('created_at', 'desc');
    }

    if (cursor) {
      const cursorSnap = await adminDb.collection('listings').doc(cursor).get();
      if (cursorSnap.exists) {
        queryRef = queryRef.startAfter(cursorSnap);
      }
    }

    const snap = await queryRef.limit(limitNum + 1).get();
    const hasMore = snap.docs.length > limitNum;
    const pageDocs = hasMore ? snap.docs.slice(0, limitNum) : snap.docs;
    const listings = pageDocs.map((d) =>
      toFeedListing({
        ...(d.data() as Listing),
        id: d.id,
      })
    );
    const nextCursor = hasMore && listings.length > 0 ? listings[listings.length - 1].id : null;

    return NextResponse.json(
      { ok: true, items: listings, listings, nextCursor, hasMore },
      { headers: responseHeaders }
    );
  } catch {
    return NextResponse.json(
      { ok: true, items: [], listings: [], nextCursor: null, hasMore: false },
      { headers: responseHeaders }
    );
  }
}
