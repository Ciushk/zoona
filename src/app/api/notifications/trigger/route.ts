import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { notifyPriceDropForListing } from '@/lib/notification-triggers';
import { notifyUser } from '@/lib/notifications';
import type { Conversation, Listing, UserProfile } from '@/lib/types';

type TriggerBody =
  | {
      type: 'chat_message';
      recipientId: string;
      listingId: string;
      conversationId: string;
      previewText: string;
      senderName?: string;
    }
  | {
      type: 'price_drop';
      listingId: string;
      oldPrice: number;
      newPrice: number;
    }
  | {
      type: 'review_event';
      recipientId: string;
      title?: string;
      body?: string;
      url?: string;
    };

function isValidInternalPath(rawUrl?: string | null): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  return trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.includes('\n') && !trimmed.includes('\r');
}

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

  let body: TriggerBody;
  try {
    body = (await req.json()) as TriggerBody;
  } catch {
    return NextResponse.json({ error: 'Payload invalid.' }, { status: 400 });
  }

  if (body.type === 'chat_message') {
    const conversationId = typeof body.conversationId === 'string' ? body.conversationId.trim() : '';
    const recipientId = typeof body.recipientId === 'string' ? body.recipientId.trim() : '';
    if (!conversationId || !recipientId || recipientId === uid) {
      return NextResponse.json({ error: 'Date conversație invalide.' }, { status: 400 });
    }

    const [convSnap, senderSnap] = await Promise.all([
      adminDb.collection('conversations').doc(conversationId).get(),
      adminDb.collection('users').doc(uid).get(),
    ]);

    if (!convSnap.exists) {
      return NextResponse.json({ error: 'Conversația nu a fost găsită.' }, { status: 404 });
    }

    const conv = convSnap.data() as Conversation;
    if (conv.buyer_id !== uid && conv.seller_id !== uid) {
      return NextResponse.json({ error: 'Nu ești participant în această conversație.' }, { status: 403 });
    }

    const expectedRecipient = conv.buyer_id === uid ? conv.seller_id : conv.buyer_id;
    if (recipientId !== expectedRecipient) {
      return NextResponse.json({ error: 'Destinatar invalid pentru această conversație.' }, { status: 403 });
    }

    const senderProfile = senderSnap.exists ? (senderSnap.data() as UserProfile) : null;
    const senderLabel =
      senderProfile?.accountType === 'business' && senderProfile.businessProfile?.companyName
        ? senderProfile.businessProfile.companyName
        : senderProfile?.name?.trim() || 'Un utilizator Zoona';

    const preview = typeof body.previewText === 'string' ? body.previewText.trim().slice(0, 120) : '';
    await notifyUser(recipientId, {
      category: 'chat',
      title: `Mesaj nou de la ${senderLabel}`,
      body: preview || 'Ai primit un mesaj nou pe Zoona.',
      url: `/mesaje?c=${encodeURIComponent(conversationId)}`,
      tag: `chat-${conversationId}`,
      conversationId,
      emailSubject: `Mesaj nou pe Zoona de la ${senderLabel}`,
      ctaLabel: 'Răspunde în chat',
    });
    return NextResponse.json({ ok: true });
  }

  if (body.type === 'price_drop') {
    const listingId = typeof body.listingId === 'string' ? body.listingId.trim() : '';
    const oldPrice = Number(body.oldPrice);
    const newPrice = Number(body.newPrice);
    if (
      !listingId ||
      !Number.isFinite(oldPrice) ||
      !Number.isFinite(newPrice) ||
      newPrice < 0 ||
      newPrice >= oldPrice
    ) {
      return NextResponse.json({ error: 'Date de reducere de preț invalide.' }, { status: 400 });
    }

    const listingSnap = await adminDb.collection('listings').doc(listingId).get();
    if (!listingSnap.exists) {
      return NextResponse.json({ error: 'Anunțul nu a fost găsit.' }, { status: 404 });
    }

    const listing = listingSnap.data() as Listing;
    if (listing.user_id !== uid) {
      return NextResponse.json({ error: 'Doar proprietarul anunțului poate declanșa notificarea.' }, { status: 403 });
    }

    if (typeof listing.price !== 'number' || listing.price > newPrice || listing.price >= oldPrice) {
      return NextResponse.json({ error: 'Prețul anunțului din baza de date nu confirmă reducerea.' }, { status: 400 });
    }

    await notifyPriceDropForListing({
      listingId,
      oldPrice,
      newPrice,
    });
    return NextResponse.json({ ok: true });
  }

  if (body.type === 'review_event') {
    const recipientId = typeof body.recipientId === 'string' ? body.recipientId.trim() : '';
    if (!recipientId || recipientId === uid) {
      return NextResponse.json({ error: 'Destinatar invalid.' }, { status: 400 });
    }

    if (body.url !== undefined && body.url !== '' && !isValidInternalPath(body.url)) {
      return NextResponse.json({ error: 'URL extern nepermis.' }, { status: 400 });
    }

    const reviewSnap = await adminDb
      .collection('reviews')
      .where('reviewer_id', '==', uid)
      .where('reviewee_id', '==', recipientId)
      .limit(1)
      .get();

    if (reviewSnap.empty) {
      return NextResponse.json(
        { error: 'Nu există o evaluare reală asociată acestui eveniment.' },
        { status: 403 }
      );
    }

    const safeUrl = isValidInternalPath(body.url) ? body.url!.trim() : '/cont/evaluari';
    await notifyUser(recipientId, {
      category: 'reviews',
      title: 'Evaluare nouă pe Zoona',
      body: 'Ai primit o actualizare la evaluările tale pe Zoona.',
      url: safeUrl,
      tag: 'zoona-review',
      ctaLabel: 'Vezi evaluările',
    });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Tip de notificare necunoscut.' }, { status: 400 });
}
