import { isListingPubliclyVisible } from '@/lib/listing-visibility';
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
    items = items.filter((item) => isListingPubliclyVisible(item, { allowInactive: true }));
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

    if (sort === 'price_asc' || sort === 'price_desc') {
      // Two passes over the existing price ordering keep on-request listings last
      // across pages, without requiring a new Firestore index.
      const prefix = '~on_request~';
      let phase: 1 | 2 = cursor.startsWith(prefix) ? 2 : 1;
      const cursorId = phase === 2 ? cursor.slice(prefix.length) : cursor;
      let after: FirebaseFirestore.DocumentSnapshot | null = null;
      if (cursorId) {
        const cursorSnap = await adminDb.collection('listings').doc(cursorId).get();
        if (cursorSnap.exists) after = cursorSnap;
      }

      const collected: { listing: Listing; phase: 1 | 2 }[] = [];
      let hasMore = false;
      scanning: while (true) {
        let pageQuery = queryRef;
        if (after) pageQuery = pageQuery.startAfter(after);
        const page = await pageQuery.limit(100).get();
        for (const d of page.docs) {
          after = d;
          const item = { ...(d.data() as Listing), id: d.id };
          if (!isListingPubliclyVisible(item)) continue;
          const matches =
            phase === 1 ? item.priceType !== 'on_request' : item.priceType === 'on_request';
          if (!matches) continue;
          if (collected.length === limitNum) {
            hasMore = true;
            break scanning;
          }
          collected.push({ listing: toFeedListing(item), phase });
        }
        if (page.docs.length < 100) {
          if (phase === 1) {
            phase = 2;
            after = null;
            continue;
          }
          break;
        }
      }

      const listings = collected.map((entry) => entry.listing);
      const last = collected[collected.length - 1];
      const nextCursor =
        hasMore && last
          ? (last.phase === 2 ? prefix : '') + last.listing.id
          : null;
      return NextResponse.json(
        { ok: true, items: listings, listings, nextCursor, hasMore },
        { headers: responseHeaders }
      );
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
    const listings = pageDocs
      .map((d) => ({ ...(d.data() as Listing), id: d.id }))
      .filter((item) => isListingPubliclyVisible(item))
      .map(toFeedListing);
    const nextCursor = hasMore && pageDocs.length > 0 ? pageDocs[pageDocs.length - 1].id : null;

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
