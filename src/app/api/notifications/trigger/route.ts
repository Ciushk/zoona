import { NextResponse } from 'next/server';
import { getAdminAuth } from '@/lib/firebase-admin';
import { notifyPriceDropForListing } from '@/lib/notification-triggers';
import { notifyUser } from '@/lib/notifications';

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
      title: string;
      body: string;
      url?: string;
    };

export async function POST(req: Request) {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!idToken) {
    return NextResponse.json({ error: 'Autentificare necesară.' }, { status: 401 });
  }

  const adminAuth = getAdminAuth();
  if (!adminAuth) {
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
    if (!body.recipientId || body.recipientId === uid) {
      return NextResponse.json({ ok: true, skipped: true });
    }
    const senderLabel = body.senderName?.trim() || 'Un utilizator Zoona';
    const preview = (body.previewText || '').trim().slice(0, 120);
    await notifyUser(body.recipientId, {
      category: 'chat',
      title: `Mesaj nou de la ${senderLabel}`,
      body: preview || 'Ai primit un mesaj nou pe Zoona.',
      url: `/mesaje?c=${encodeURIComponent(body.conversationId)}`,
      tag: `chat-${body.conversationId}`,
      conversationId: body.conversationId,
      emailSubject: `Mesaj nou pe Zoona de la ${senderLabel}`,
      ctaLabel: 'Răspunde în chat',
    });
    return NextResponse.json({ ok: true });
  }

  if (body.type === 'price_drop') {
    await notifyPriceDropForListing({
      listingId: body.listingId,
      oldPrice: Number(body.oldPrice),
      newPrice: Number(body.newPrice),
    });
    return NextResponse.json({ ok: true });
  }

  if (body.type === 'review_event') {
    if (!body.recipientId || body.recipientId === uid) {
      return NextResponse.json({ ok: true, skipped: true });
    }
    await notifyUser(body.recipientId, {
      category: 'reviews',
      title: body.title || 'Evaluare nouă pe Zoona',
      body: body.body || 'Ai o actualizare la evaluările tale.',
      url: body.url || '/cont/evaluari',
      tag: 'zoona-review',
      ctaLabel: 'Vezi evaluările',
    });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Tip de notificare necunoscut.' }, { status: 400 });
}
