import { touchListingsMeta } from '@/lib/listings-meta-server';
import { FieldValue } from 'firebase-admin/firestore';
import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { checkListingModeration } from '@/lib/moderation';
import { correctedListingCoords } from '@/lib/localities-server';
import type { AccountType, Listing, ListingStatus, UserProfile } from '@/lib/types';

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

  const userRef = adminDb.collection('users').doc(uid);
  const userSnap = await userRef.get();
  let userProfile = userSnap.exists ? (userSnap.data() as UserProfile) : null;

  if (
    userProfile?.suspendedUntil &&
    new Date(userProfile.suspendedUntil).getTime() <= Date.now()
  ) {
    await userRef
      .set(
        {
          banned: false,
          chatSuspended: false,
          suspendedUntil: null,
          suspendedDays: null,
          suspendedReason: '',
        },
        { merge: true }
      )
      .catch(() => {});
    userProfile = {
      ...userProfile,
      banned: false,
      chatSuspended: false,
      suspendedUntil: null,
      suspendedDays: null,
      suspendedReason: '',
    };
  }

  if (userProfile?.banned === true) {
    return NextResponse.json(
      { error: 'Contul tău este restricționat și nu poate publica anunțuri.' },
      { status: 403 }
    );
  }

  const isBusinessAccount = userProfile?.accountType === 'business';
  const requestedIndividual =
    listingData.sellerType === 'individual' || listingData.seller_type === 'persoana_fizica';

  // Contul de firmă postează implicit ca 'business', dar poate alege punctual 'individual'
  const effectiveSellerType: AccountType =
    isBusinessAccount && !requestedIndividual ? 'business' : 'individual';
  const isPostingAsBusiness = effectiveSellerType === 'business';
  const isVerifiedBusiness = Boolean(
    isPostingAsBusiness && userProfile?.businessProfile?.verificationStatus === 'verified'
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
  } else if (isPostingAsBusiness && !isVerifiedBusiness) {
    nextStatus = 'pending_review';
    moderationNote =
      'Contul tău de firmă și anunțul sunt în verificare — de obicei sub câteva ore.';
  }

  const hideSellerProfile = isPostingAsBusiness ? false : Boolean(listingData.hideSellerProfile);
  const companyName = isPostingAsBusiness
    ? String(listingData.company_name || userProfile?.businessProfile?.companyName || '').trim() ||
      undefined
    : undefined;
  const companyCui = isPostingAsBusiness
    ? String(listingData.company_cui || userProfile?.businessProfile?.cui || '').trim() ||
      undefined
    : undefined;

  const listingUpdate: Record<string, unknown> = {
    status: nextStatus,
    sellerType: effectiveSellerType,
    seller_type: isPostingAsBusiness ? 'firma' : 'persoana_fizica',
    sellerVerifiedBusiness: isVerifiedBusiness,
    hideSellerProfile,
    moderationNote,
    updated_at: new Date().toISOString(),
  };

  const correctedCoords = correctedListingCoords(listingData);
  if (correctedCoords) {
    listingUpdate.lat = correctedCoords.lat;
    listingUpdate.lng = correctedCoords.lng;
  }

  if (isPostingAsBusiness) {
    if (companyName) listingUpdate.company_name = companyName;
    if (companyCui) listingUpdate.company_cui = companyCui;
  } else {
    listingUpdate.company_name = FieldValue.delete();
    listingUpdate.company_cui = FieldValue.delete();
  }

  await listingRef.update(listingUpdate);

  // Bonus „Primul anunț = 7 zile promovare gratuită” (o singură dată per cont, atomic în tranzacție Firestore)
  let firstListingPromoGranted = false;
  let grantedPromoTier: string | undefined;
  let grantedPromotedUntil: string | null | undefined;
  if (nextStatus === 'active') {
    try {
      const existingListingsSnap = await adminDb
        .collection('listings')
        .where('user_id', '==', uid)
        .limit(2)
        .get();
      const hasOtherListing = existingListingsSnap.docs.some((docSnap) => docSnap.id !== listingId);

      if (!hasOtherListing) {
        const promoRes = await adminDb.runTransaction(async (tx) => {
          const [uSnap, lSnap] = await Promise.all([tx.get(userRef), tx.get(listingRef)]);
          const uData = uSnap.exists ? (uSnap.data() as Record<string, unknown>) : {};
          const lData = lSnap.exists ? (lSnap.data() as Record<string, unknown>) : {};
          if (uData.firstListingPromoUsed === true) {
            return null;
          }
          const nowMs = Date.now();
          const hasActivePromo =
            typeof lData.promoted_until === 'string' &&
            new Date(lData.promoted_until).getTime() > nowMs &&
            lData.promotion_tier &&
            lData.promotion_tier !== 'none';
          if (hasActivePromo) {
            return null;
          }
          const nowIso = new Date(nowMs).toISOString();
          const promotedUntilIso = new Date(nowMs + 7 * 86400 * 1000).toISOString();
          const nextBumpIso = new Date(nowMs + 2 * 86400 * 1000).toISOString();

          tx.set(
            userRef,
            {
              firstListingPromoUsed: true,
              firstListingPromoListingId: listingId,
              firstListingPromoGrantedAt: nowIso,
            },
            { merge: true }
          );
          tx.update(listingRef, {
            promotion_tier: 'standard_7d',
            promoted_until: promotedUntilIso,
            homepage_promoted_until: null,
            auto_bumps_remaining: 3,
            next_bump_at: nextBumpIso,
            bumped_at: nowIso,
            firstListingFreePromo: true,
            updated_at: nowIso,
          });
          return {
            promotion_tier: 'standard_7d',
            promoted_until: promotedUntilIso,
          };
        });

        if (promoRes) {
          firstListingPromoGranted = true;
          grantedPromoTier = promoRes.promotion_tier;
          grantedPromotedUntil = promoRes.promoted_until;
        }
      }
    } catch (promoErr) {
      console.warn('[publish-check] First-listing free promo transaction skipped:', promoErr);
    }
  }

  if (nextStatus === 'active') {
    await touchListingsMeta(listingId, 'published');
  } else if (listingData.status && ['active', 'sold', 'expired', 'paused'].includes(String(listingData.status))) {
    await touchListingsMeta(null, 'hidden');
  }

  const { emitAdminBotWebhook } = await import('@/lib/admin-bot-webhook');
  const webhookTimestamp = new Date().toISOString();
  const listingTitle = String(listingData.title || '');
  const moderationReasons =
    nextStatus === 'pending_review' && moderationNote ? [moderationNote] : [];
  emitAdminBotWebhook({
    event: 'listing.created',
    id: listingId,
    listingId,
    userId: uid,
    sellerId: uid,
    title: listingTitle,
    status: nextStatus,
    moderationReasons,
    ...(moderationNote ? { moderationNote } : {}),
    timestamp: webhookTimestamp,
  });
  if (nextStatus === 'pending_review') {
    emitAdminBotWebhook({
      event: 'listing.pending_review',
      id: listingId,
      listingId,
      userId: uid,
      sellerId: uid,
      title: listingTitle,
      status: 'pending_review',
      moderationReasons,
      ...(moderationNote ? { moderationNote } : {}),
      source: 'publish',
      timestamp: webhookTimestamp,
    });
  }

  // Auto-salvare date lipsă în profil la primul anunț (NU suprascrie niciodată datele deja salvate!)
  if (userProfile) {
    const profilePatch: Record<string, unknown> = {};
    const listingPhone = typeof listingData.contact_phone === 'string' ? listingData.contact_phone.trim() : '';
    const listingEmail = typeof listingData.contact_email === 'string' ? listingData.contact_email.trim() : '';
    const listingCounty = typeof listingData.county === 'string' ? listingData.county.trim() : '';
    const listingCity = typeof listingData.city === 'string' ? listingData.city.trim() : '';
    const listingStreet = typeof listingData.streetAddress === 'string' ? listingData.streetAddress.trim() : '';

    if (!isPostingAsBusiness) {
      if (!userProfile.phone?.trim() && listingPhone) {
        profilePatch.phone = listingPhone;
      }
      if (!userProfile.contactEmail?.trim() && listingEmail && listingEmail !== userProfile.email) {
        profilePatch.contactEmail = listingEmail;
      }
      if (
        (!userProfile.savedAddress?.county || !userProfile.savedAddress?.city) &&
        listingCounty &&
        listingCity
      ) {
        profilePatch.savedAddress = {
          county: listingCounty,
          city: listingCity,
          ...(listingStreet ? { streetAddress: listingStreet } : {}),
        };
      }
    } else if (userProfile.businessProfile) {
      const bp = userProfile.businessProfile;
      const bpPatch: Record<string, unknown> = {};
      if (!bp.phone?.trim() && listingPhone) {
        bpPatch['businessProfile.phone'] = listingPhone;
      }
      if (!bp.email?.trim() && listingEmail) {
        bpPatch['businessProfile.email'] = listingEmail;
      }
      if (!bp.county?.trim() && listingCounty) {
        bpPatch['businessProfile.county'] = listingCounty;
      }
      if (!bp.city?.trim() && listingCity) {
        bpPatch['businessProfile.city'] = listingCity;
      }
      if (!bp.address?.trim() && listingStreet) {
        bpPatch['businessProfile.address'] = listingStreet;
      }
      Object.assign(profilePatch, bpPatch);

      // Și pentru un cont de firmă, dacă lipsește adresa/telefonul personal complet, îl salvăm ca fallback
      if (!userProfile.phone?.trim() && listingPhone) {
        profilePatch.phone = listingPhone;
      }
      if (
        (!userProfile.savedAddress?.county || !userProfile.savedAddress?.city) &&
        listingCounty &&
        listingCity
      ) {
        profilePatch.savedAddress = {
          county: listingCounty,
          city: listingCity,
          ...(listingStreet ? { streetAddress: listingStreet } : {}),
        };
      }
    }

    if (Object.keys(profilePatch).length > 0) {
      await userRef.update(profilePatch).catch(() => {});
    }
  }

  if (nextStatus === 'active') {
    const { notifySavedSearchMatchesForListing } = await import('@/lib/notification-triggers');
    const updatedListing = {
      ...(listingData as Record<string, unknown>),
      ...(correctedCoords || {}),
      status: nextStatus,
      sellerType: effectiveSellerType,
      seller_type: isPostingAsBusiness ? 'firma' : 'persoana_fizica',
      sellerVerifiedBusiness: isVerifiedBusiness,
      hideSellerProfile,
      company_name: companyName,
      company_cui: companyCui,
    } as unknown as Listing;
    void notifySavedSearchMatchesForListing(updatedListing);
  }

  return NextResponse.json({
    ok: true,
    status: nextStatus,
    moderationNote,
    sellerType: effectiveSellerType,
    seller_type: isPostingAsBusiness ? 'firma' : 'persoana_fizica',
    sellerVerifiedBusiness: isVerifiedBusiness,
    hideSellerProfile,
    company_name: companyName,
    company_cui: companyCui,
    firstListingPromoGranted,
    ...(firstListingPromoGranted
      ? {
          promotion_tier: grantedPromoTier,
          promoted_until: grantedPromotedUntil,
        }
      : {}),
  });
}
