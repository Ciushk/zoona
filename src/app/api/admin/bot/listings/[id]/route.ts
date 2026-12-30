import { revalidatePublicListings } from '@/lib/revalidate-listings';
import { touchListingsMeta } from '@/lib/listings-meta-server';
import { NextResponse } from 'next/server';
import { writeAdminAuditLog } from '@/lib/admin-audit';
import { verifyAdminBotRequest } from '@/lib/admin-bot-auth';
import {
  getCategoryById,
  getCategoryBySlug,
  normalizeSubcategorySlug,
} from '@/lib/categories';
import { getAdminDb } from '@/lib/firebase-admin';
import { invalidateServerListingsCache } from '@/lib/server-listings';
import type { Listing, PriceType, UserProfile } from '@/lib/types';

const PRICE_TYPES: readonly PriceType[] = ['fixed', 'negotiable', 'free', 'exchange', 'on_request'];

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = verifyAdminBotRequest(req);
  if (!authResult.ok) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ error: 'Firebase Admin unavailable.' }, { status: 500 });
  }

  const { id } = await context.params;
  const listingId = (id || '').trim();
  if (!listingId) {
    return NextResponse.json({ error: 'Missing listing id.' }, { status: 400 });
  }

  const listingSnap = await adminDb.collection('listings').doc(listingId).get();
  if (!listingSnap.exists) {
    return NextResponse.json({ error: 'Listing not found.' }, { status: 404 });
  }

  const listing = { ...(listingSnap.data() as Listing), id: listingSnap.id };

  const [authorSnap, authorListingsSnap, dsaReportsSnap, dsaLegacySnap, userReportsSnap] =
    await Promise.all([
      listing.user_id
        ? adminDb.collection('users').doc(listing.user_id).get()
        : Promise.resolve(null),
      listing.user_id
        ? adminDb.collection('listings').where('user_id', '==', listing.user_id).count().get()
        : Promise.resolve(null),
      adminDb.collection('reports').where('listingId', '==', listingId).get().catch(() => null),
      adminDb.collection('reports').where('listing_id', '==', listingId).get().catch(() => null),
      adminDb
        .collection('userReports')
        .where('listingId', '==', listingId)
        .get()
        .catch(() => null),
    ]);

  const authorData = authorSnap?.exists ? (authorSnap.data() as UserProfile) : null;
  const authorStatus = authorData?.banned
    ? authorData.suspendedUntil && new Date(authorData.suspendedUntil).getTime() > Date.now()
      ? 'suspended'
      : authorData.suspendedUntil
      ? 'active'
      : 'banned'
    : authorData?.chatSuspended
    ? 'suspended'
    : 'active';

  let authorReportsCount = 0;
  if (listing.user_id) {
    const authorRepsSnap = await adminDb
      .collection('userReports')
      .where('reportedUserId', '==', listing.user_id)
      .count()
      .get()
      .catch(() => null);
    authorReportsCount = authorRepsSnap ? authorRepsSnap.data().count : 0;
  }

  const reportMap = new Map<string, Record<string, unknown>>();
  for (const snap of [dsaReportsSnap, dsaLegacySnap, userReportsSnap]) {
    if (!snap) continue;
    snap.docs.forEach((d) => {
      reportMap.set(d.id, { id: d.id, ...d.data() });
    });
  }

  return NextResponse.json({
    ok: true,
    listing,
    author: authorData
      ? {
          id: authorData.id || listing.user_id,
          name: authorData.name,
          accountType: authorData.accountType || 'individual',
          status: authorStatus,
          listingsCount: authorListingsSnap ? authorListingsSnap.data().count : 0,
          priorReportsCount: authorReportsCount,
          suspendedUntil: authorData.suspendedUntil || null,
          created_at: authorData.created_at,
        }
      : null,
    reports: Array.from(reportMap.values()),
  });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = verifyAdminBotRequest(req);
  if (!authResult.ok) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ error: 'Firebase Admin unavailable.' }, { status: 500 });
  }

  const { id } = await context.params;
  const listingId = (id || '').trim();
  if (!listingId) {
    return NextResponse.json({ error: 'Missing listing id.' }, { status: 400 });
  }

  let body: {
    category_id?: unknown;
    categorySlug?: unknown;
    subcategory?: unknown;
    subcategorySlug?: unknown;
    priceType?: unknown;
    price?: unknown;
    reason?: unknown;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const hasPriceType = body.priceType !== undefined;
  const hasPrice = body.price !== undefined;
  const hasPriceChange = hasPriceType || hasPrice;

  if (
    hasPriceType &&
    (typeof body.priceType !== 'string' || !PRICE_TYPES.includes(body.priceType as PriceType))
  ) {
    return NextResponse.json(
      { error: 'Invalid priceType. Allowed values: fixed, negotiable, free, exchange, on_request.' },
      { status: 400 }
    );
  }
  if (
    hasPrice &&
    body.priceType !== 'on_request' &&
    (typeof body.price !== 'number' || !Number.isFinite(body.price) || body.price < 0)
  ) {
    return NextResponse.json(
      { error: 'Invalid price. Expected a finite number greater than or equal to 0.' },
      { status: 400 }
    );
  }

  const rawCategory =
    typeof body.category_id === 'string' && body.category_id.trim()
      ? body.category_id.trim()
      : typeof body.categorySlug === 'string' && body.categorySlug.trim()
      ? body.categorySlug.trim()
      : '';

  if (
    !rawCategory &&
    (!hasPriceChange || body.subcategorySlug !== undefined || body.subcategory !== undefined)
  ) {
    return NextResponse.json(
      { error: 'category_id or categorySlug is required.' },
      { status: 400 }
    );
  }

  const category = rawCategory
    ? getCategoryById(rawCategory) || getCategoryBySlug(rawCategory)
    : undefined;
  if (rawCategory && !category) {
    return NextResponse.json(
      { error: `Invalid category: "${rawCategory}".` },
      { status: 400 }
    );
  }

  const hasSubcategoryParam =
    body.subcategorySlug !== undefined || body.subcategory !== undefined;
  const rawSubcategory =
    typeof body.subcategorySlug === 'string'
      ? body.subcategorySlug.trim()
      : typeof body.subcategory === 'string'
      ? body.subcategory.trim()
      : '';

  let validatedSubSlug: string | null = null;
  if (category) {
  if (rawSubcategory) {
    const normalizedSub = normalizeSubcategorySlug(rawSubcategory);
    const matchedSub = category.subcategories.find(
      (s) => s.slug === rawSubcategory || s.slug === normalizedSub
    );
    if (!matchedSub) {
      return NextResponse.json(
        {
          error: `Invalid subcategory "${rawSubcategory}" for category "${category.slug}".`,
        },
        { status: 400 }
      );
    }
    validatedSubSlug = matchedSub.slug;
  }

  }

  const reason =
    typeof body.reason === 'string' && body.reason.trim()
      ? body.reason.trim()
      : category
      ? 'Recategorized via admin bot'
      : 'Price updated via admin bot';

  const listingRef = adminDb.collection('listings').doc(listingId);
  const snap = await listingRef.get();
  if (!snap.exists) {
    return NextResponse.json({ error: 'Listing not found.' }, { status: 404 });
  }

  const prevData = snap.data() as Listing;
  const prevCategoryId = prevData.category_id || '';
  const prevSubcategorySlug = prevData.subcategorySlug || prevData.subcategory || '';

  const updates: Record<string, unknown> = {};
  const before: Record<string, unknown> = {};
  const after: Record<string, unknown> = {};

  if (category) {
    const nextSubcategorySlug =
      validatedSubSlug !== null
        ? validatedSubSlug
        : hasSubcategoryParam
        ? ''
        : prevCategoryId === category.id
        ? prevSubcategorySlug
        : '';
    Object.assign(updates, {
      category_id: category.id,
      subcategorySlug: nextSubcategorySlug,
      subcategory: nextSubcategorySlug,
    });
    Object.assign(before, {
      category_id: prevCategoryId,
      subcategorySlug: prevSubcategorySlug,
    });
    Object.assign(after, {
      category_id: category.id,
      subcategorySlug: nextSubcategorySlug,
    });
  }

  if (hasPriceChange) {
    const previousType: PriceType =
      prevData.priceType || (prevData.negotiable ? 'negotiable' : 'fixed');
    const nextType = hasPriceType ? (body.priceType as PriceType) : previousType;
    let nextPrice: number;

    if (!hasPriceType && previousType === 'on_request') {
      return NextResponse.json(
        { error: 'priceType is required to set a numeric price on an on-request listing.' },
        { status: 400 }
      );
    }

    if (nextType === 'on_request') {
      const effectiveCategory =
        category || getCategoryById(prevCategoryId) || getCategoryBySlug(prevCategoryId);
      const effectiveSubSlug =
        (updates.subcategorySlug as string | undefined) ?? prevSubcategorySlug;
      const effectiveSub = effectiveCategory?.subcategories.find(
        (sub) => sub.slug === effectiveSubSlug
      );
      if (
        effectiveCategory?.slug === 'locuri-de-munca' ||
        effectiveSub?.priceMode === 'salary' ||
        effectiveSub?.priceMode === 'adoption'
      ) {
        return NextResponse.json(
          { error: 'on_request is not available for job or adoption listings.' },
          { status: 400 }
        );
      }
      nextPrice = 0;
    } else if (nextType === 'free') {
      nextPrice = 0;
    } else {
      if (!hasPrice && nextType !== 'exchange' && (previousType === 'on_request' || previousType === 'free')) {
        return NextResponse.json(
          { error: 'price is required when changing from an unpriced or free listing.' },
          { status: 400 }
        );
      }
      nextPrice = hasPrice
        ? (body.price as number)
        : nextType === 'exchange' && (previousType === 'on_request' || previousType === 'free')
        ? 0
        : Number(prevData.price || 0);
      if ((nextType === 'fixed' || nextType === 'negotiable') && nextPrice <= 0) {
        return NextResponse.json(
          { error: 'price must be greater than 0 for fixed or negotiable listings.' },
          { status: 400 }
        );
      }
    }

    Object.assign(updates, {
      priceType: nextType,
      price: nextPrice,
      negotiable: nextType === 'negotiable',
    });
    Object.assign(before, {
      priceType: prevData.priceType ?? null,
      price: prevData.price ?? null,
      negotiable: prevData.negotiable ?? null,
    });
    Object.assign(after, {
      priceType: nextType,
      price: nextPrice,
      negotiable: nextType === 'negotiable',
    });
  }

  const nowIso = new Date().toISOString();
  await listingRef.update({
    ...updates,
    updated_at: nowIso,
    ...(hasPriceChange ? { updatedAt: nowIso } : {}),
  });
  await touchListingsMeta(prevData.status === 'active' ? listingId : null, 'edited');
  revalidatePublicListings(listingId, prevData);
  revalidatePublicListings(listingId, { ...prevData, ...updates });

  const auditLogId = await writeAdminAuditLog(adminDb, {
    actor: 'admin-bot',
    action: hasPriceChange
      ? category
        ? 'update_listing'
        : 'update_listing_price'
      : 'recategorize_listing',
    targetType: 'listing',
    targetId: listingId,
    reason,
    previousState: before,
    newState: after,
    createdAt: nowIso,
  });

  return NextResponse.json({
    ok: true,
    id: listingId,
    before,
    after,
    auditLogId,
  });
}
