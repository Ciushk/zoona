import { isListingPubliclyVisible } from '@/lib/listing-visibility';
import { NextResponse } from 'next/server';
import { ANTI_SPAM_LIMITS } from '@/lib/anti-spam';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import type { Conversation, Listing, UserProfile } from '@/lib/types';

interface PhoneRevealEntry {
  listingId: string;
  ts: number;
}

interface PhoneRevealActivityDoc {
  reveals?: PhoneRevealEntry[];
  updatedAt?: string;
}

function isUserEmailVerified(
  decoded: { email_verified?: boolean; firebase?: { sign_in_provider?: string } },
  userRecord: { emailVerified?: boolean; providerData?: { providerId: string }[] },
  profile: UserProfile | null
): boolean {
  const provider =
    decoded.firebase?.sign_in_provider || userRecord.providerData?.[0]?.providerId || '';
  if (
    provider === 'google.com' ||
    provider === 'facebook.com' ||
    profile?.auth_provider === 'google' ||
    profile?.auth_provider === 'facebook'
  ) {
    return true;
  }
  return Boolean(decoded.email_verified || userRecord.emailVerified || profile?.email_verified);
}

export async function POST(req: Request) {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!idToken) {
    return NextResponse.json(
      {
        error: 'Autentifică-te pentru a vedea numărul de telefon.',
        code: 'unauthenticated',
      },
      { status: 401 }
    );
  }

  const adminAuth = getAdminAuth();
  const adminDb = getAdminDb();
  if (!adminAuth || !adminDb) {
    return NextResponse.json({ error: 'Firebase Admin indisponibil.' }, { status: 500 });
  }

  let uid: string;
  let decodedToken: Awaited<ReturnType<typeof adminAuth.verifyIdToken>>;
  try {
    decodedToken = await adminAuth.verifyIdToken(idToken);
    uid = decodedToken.uid;
  } catch {
    return NextResponse.json(
      { error: 'Sesiune invalidă sau expirată.', code: 'unauthenticated' },
      { status: 401 }
    );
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

  const [requesterSnap, requesterAuth, listingSnap] = await Promise.all([
    adminDb.collection('users').doc(uid).get(),
    adminAuth.getUser(uid).catch(() => null),
    adminDb.collection('listings').doc(listingId).get(),
  ]);

  if (!listingSnap.exists) {
    return NextResponse.json({ error: 'Anunțul nu a fost găsit.' }, { status: 404 });
  }

  const requesterProfile = requesterSnap.exists ? (requesterSnap.data() as UserProfile) : null;
  const listing = listingSnap.data() as Listing;
  const isOwner = listing.user_id === uid;

  if (
    !isOwner &&
    requesterProfile?.role !== 'admin' &&
    !isListingPubliclyVisible(listing, { allowInactive: true })
  ) {
    return NextResponse.json({ error: 'Anunț indisponibil' }, { status: 404 });
  }

  if (requesterProfile?.banned === true || requesterAuth?.disabled) {
    return NextResponse.json(
      { error: 'Contul tău este restricționat.', code: 'banned' },
      { status: 403 }
    );
  }

  // Require verified email for non-owner viewers
  if (!isOwner && !isUserEmailVerified(decodedToken, requesterAuth || {}, requesterProfile)) {
    return NextResponse.json(
      {
        error: 'Confirmă adresa de email din Contul meu pentru a vedea numărul de telefon.',
        code: 'email_unverified',
      },
      { status: 403 }
    );
  }

  // Respect hidePhone
  if (!isOwner && listing.hidePhone) {
    return NextResponse.json(
      {
        error: 'Vânzătorul a ales să nu afișeze numărul de telefon. Folosește chat-ul Zoona.',
        code: 'phone_hidden',
      },
      { status: 403 }
    );
  }

  // Respect hideSellerProfile: only reveal if seller already replied / revealed profile in chat
  if (!isOwner && listing.hideSellerProfile) {
    const convSnap = await adminDb
      .collection('conversations')
      .where('listing_id', '==', listingId)
      .where('buyer_id', '==', uid)
      .limit(1)
      .get();

    const conv = !convSnap.empty ? (convSnap.docs[0].data() as Conversation) : null;
    if (!conv || conv.sellerProfileRevealed !== true) {
      return NextResponse.json(
        {
          error:
            'Vânzătorul și-a ascuns profilul până la primul răspuns în chat. Trimite un mesaj mai întâi.',
          code: 'seller_profile_hidden',
        },
        { status: 403 }
      );
    }
  }

  // Enforce anti-scraping rate limit (max 15 distinct phone reveals / hour per user)
  const nowMs = Date.now();
  const windowCutoff = nowMs - ANTI_SPAM_LIMITS.RATE_WINDOW_MS;

  if (!isOwner) {
    const activityRef = adminDb.collection('phoneRevealActivity').doc(uid);
    const activitySnap = await activityRef.get();
    const activityData = activitySnap.exists
      ? (activitySnap.data() as PhoneRevealActivityDoc)
      : {};
    const recentReveals = (activityData.reveals || []).filter((r) => r.ts >= windowCutoff);
    const alreadyRevealedThisListing = recentReveals.some((r) => r.listingId === listingId);

    if (
      !alreadyRevealedThisListing &&
      recentReveals.length >= ANTI_SPAM_LIMITS.PHONE_REVEAL_MAX_PER_HOUR
    ) {
      return NextResponse.json(
        {
          error: `Ai atins limita de ${ANTI_SPAM_LIMITS.PHONE_REVEAL_MAX_PER_HOUR} dezvăluiri de telefon pe oră. Încearcă din nou mai târziu.`,
          code: 'rate_limit_phone',
        },
        { status: 429 }
      );
    }

    if (!alreadyRevealedThisListing) {
      await activityRef
        .set({
          reveals: [...recentReveals, { listingId, ts: nowMs }].slice(-50),
          updatedAt: new Date(nowMs).toISOString(),
        })
        .catch(() => {});
    }
  }

  // Resolve seller phone (contact_phone on listing or fallback to seller profile phone)
  let phone = (listing.contact_phone || '').trim();
  const whatsappPhone = (listing.whatsapp_phone || '').trim() || undefined;
  const hasExplicitContact =
    listing.contact_phone !== undefined || listing.whatsapp_phone !== undefined;

  if (!phone && !hasExplicitContact) {
    const sellerSnap = await adminDb.collection('users').doc(listing.user_id).get();
    const seller = sellerSnap.exists ? (sellerSnap.data() as UserProfile) : null;
    phone = (seller?.businessProfile?.phone || seller?.phone || '').trim();
  }

  if (!phone && !whatsappPhone) {
    return NextResponse.json(
      { error: 'Acest anunț nu are un număr de telefon disponibil.' },
      { status: 404 }
    );
  }

  return NextResponse.json({
    ok: true,
    phone: phone || null,
    whatsappPhone: whatsappPhone || null,
  });
}
