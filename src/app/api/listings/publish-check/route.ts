import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { checkListingModeration } from '@/lib/moderation';
import type { AccountType, ListingStatus, UserProfile } from '@/lib/types';

export async function POST(req: Request) {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!idToken) {
    return NextResponse.json({ error: 'Autentificare necesară.' }, { status: 401 });
  }

  const adminAuth = getAdminAuth();
  const adminDb = getAdminDb();
  if (!adminAuth || !adminDb) {
    return NextResponse.json({ error: 'Firebase Admin indisponibil.' }, { status: 500 });
  }

  let uid: string;
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    uid = decoded.uid;
  } catch {
    return NextResponse.json({ error: 'Sesiune invalidă.' }, { status: 401 });
  }

  let body: { listingId?: string };
  try {
    body = (await req.json()) as { listingId?: string };
  } catch {
    return NextResponse.json({ error: 'Payload invalid.' }, { status: 400 });
  }

  const listingId = typeof body.listingId === 'string' ? body.listingId.trim() : '';
  if (!listingId) {
    return NextResponse.json({ error: 'listingId lipsă.' }, { status: 400 });
  }

  const listingRef = adminDb.collection('listings').doc(listingId);
  const listingSnap = await listingRef.get();
  if (!listingSnap.exists) {
    return NextResponse.json({ error: 'Anunțul nu a fost găsit.' }, { status: 404 });
  }

  const listingData = listingSnap.data() as Record<string, unknown>;
  if (listingData.user_id !== uid) {
    return NextResponse.json({ error: 'Nu ai permisiunea pentru acest anunț.' }, { status: 403 });
  }

  const userSnap = await adminDb.collection('users').doc(uid).get();
  const userProfile = userSnap.exists ? (userSnap.data() as UserProfile) : null;

  const isBusiness = userProfile?.accountType === 'business';
  const sellerType: AccountType = isBusiness ? 'business' : 'individual';
  const isVerifiedBusiness = Boolean(
    isBusiness && userProfile?.businessProfile?.verificationStatus === 'verified'
  );

  const mod = checkListingModeration({
    title: String(listingData.title || ''),
    description: String(listingData.description || ''),
  });

  let nextStatus: ListingStatus = 'active';
  let moderationNote = '';

  if (mod.flagged) {
    nextStatus = 'pending_review';
    moderationNote = mod.reason || 'Anunțul necesită verificare manuală.';
  } else if (isBusiness && !isVerifiedBusiness) {
    nextStatus = 'pending_review';
    moderationNote =
      'Contul tău de firmă și anunțul sunt în verificare — de obicei sub câteva ore.';
  }

  const hideSellerProfile = isBusiness ? false : Boolean(listingData.hideSellerProfile);

  await listingRef.update({
    status: nextStatus,
    sellerType,
    seller_type: isBusiness ? 'firma' : 'persoana_fizica',
    sellerVerifiedBusiness: isVerifiedBusiness,
    hideSellerProfile,
    moderationNote,
    updated_at: new Date().toISOString(),
  });

  if (nextStatus === 'active') {
    const { notifySavedSearchMatchesForListing } = await import('@/lib/notification-triggers');
    const updatedListing = {
      ...(listingData as Record<string, unknown>),
      status: nextStatus,
      sellerType,
      sellerVerifiedBusiness: isVerifiedBusiness,
      hideSellerProfile,
    } as unknown as import('@/lib/types').Listing;
    void notifySavedSearchMatchesForListing(updatedListing);
  }

  return NextResponse.json({
    ok: true,
    status: nextStatus,
    moderationNote,
    sellerType,
    sellerVerifiedBusiness: isVerifiedBusiness,
    hideSellerProfile,
  });
}
