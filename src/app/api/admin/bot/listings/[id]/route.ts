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
import type { Listing, UserProfile } from '@/lib/types';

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
    reason?: unknown;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const rawCategory =
    typeof body.category_id === 'string' && body.category_id.trim()
      ? body.category_id.trim()
      : typeof body.categorySlug === 'string' && body.categorySlug.trim()
      ? body.categorySlug.trim()
      : '';

  if (!rawCategory) {
    return NextResponse.json(
      { error: 'category_id or categorySlug is required.' },
      { status: 400 }
    );
  }

  const category = getCategoryById(rawCategory) || getCategoryBySlug(rawCategory);
  if (!category) {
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

  const reason =
    typeof body.reason === 'string' && body.reason.trim()
      ? body.reason.trim()
      : 'Recategorized via admin bot';

  const listingRef = adminDb.collection('listings').doc(listingId);
  const snap = await listingRef.get();
  if (!snap.exists) {
    return NextResponse.json({ error: 'Listing not found.' }, { status: 404 });
  }

  const prevData = snap.data() as Listing;
  const prevCategoryId = prevData.category_id || '';
  const prevSubcategorySlug = prevData.subcategorySlug || prevData.subcategory || '';

  const nextSubcategorySlug =
    validatedSubSlug !== null
      ? validatedSubSlug
      : hasSubcategoryParam
      ? ''
      : prevCategoryId === category.id
      ? prevSubcategorySlug
      : '';

  const nowIso = new Date().toISOString();
  await listingRef.update({
    category_id: category.id,
    subcategorySlug: nextSubcategorySlug,
    subcategory: nextSubcategorySlug,
    updated_at: nowIso,
  });
  await touchListingsMeta(prevData.status === 'active' ? listingId : null, 'edited');

  const before = {
    category_id: prevCategoryId,
    subcategorySlug: prevSubcategorySlug,
  };
  const after = {
    category_id: category.id,
    subcategorySlug: nextSubcategorySlug,
  };

  const auditLogId = await writeAdminAuditLog(adminDb, {
    actor: 'admin-bot',
    action: 'recategorize_listing',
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
