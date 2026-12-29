import { touchListingsMeta } from '@/lib/listings-meta-server';
import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import { getAdminDb } from '@/lib/firebase-admin';
import { computeExpiresAt } from '@/lib/listing-lifecycle';
import { getPromotionPackage } from '@/lib/pricing';
import type { Listing, PromotionOrder } from '@/lib/types';

export async function POST(req: Request) {
  const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!stripeSecretKey || !webhookSecret) {
    return NextResponse.json(
      { error: 'Stripe webhook secrets are not configured.' },
      { status: 500 }
    );
  }

  const sig = req.headers.get('stripe-signature');
  if (!sig) {
    return NextResponse.json({ error: 'Missing stripe-signature header.' }, { status: 400 });
  }

  const rawBody = await req.text();
  const stripe = new Stripe(stripeSecretKey);

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, sig, webhookSecret);
  } catch (err) {
    console.error('Stripe webhook signature verification failed:', err);
    return NextResponse.json({ error: 'Invalid webhook signature.' }, { status: 400 });
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ error: 'Firestore Admin not available.' }, { status: 500 });
  }

  const DAY_MS = 24 * 60 * 60 * 1000;

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.payment_status !== 'paid') {
      return NextResponse.json({ received: true, skipped: 'unpaid' });
    }

    if (session.metadata?.type === 'ad_campaign') {
      const campaignId = session.metadata?.campaignId;
      if (!campaignId) {
        return NextResponse.json({ error: 'Missing campaignId metadata.' }, { status: 400 });
      }
      const campaignRef = adminDb.collection('ad_campaigns').doc(campaignId);
      const campaignSnap = await campaignRef.get();
      if (!campaignSnap.exists) {
        return NextResponse.json({ error: 'Ad campaign not found.' }, { status: 404 });
      }
      const nowIso = new Date().toISOString();
      await campaignRef.update({
        status: 'pending_review',
        paidAt: nowIso,
        stripeSessionId: session.id,
        updatedAt: nowIso,
      });
      return NextResponse.json({ received: true, type: 'ad_campaign', campaignId });
    }

    const orderId = session.metadata?.orderId;
    const listingId = session.metadata?.listingId;
    const tier = session.metadata?.tier;
    const category = session.metadata?.category;

    if (!orderId || !listingId || !tier) {
      return NextResponse.json({ error: 'Missing metadata on checkout session.' }, { status: 400 });
    }

    const pkg = getPromotionPackage(tier, category);
    if (!pkg) {
      return NextResponse.json({ error: 'Invalid promotion tier in metadata.' }, { status: 400 });
    }

    const orderRef = adminDb.collection('promotion_orders').doc(orderId);
    const listingRef = adminDb.collection('listings').doc(listingId);

    let listingChanged = false;
    await adminDb.runTransaction(async (tx) => {
      listingChanged = false;
      const [orderSnap, listingSnap] = await Promise.all([tx.get(orderRef), tx.get(listingRef)]);
      if (!orderSnap.exists) return;

      const orderData = orderSnap.data() as PromotionOrder;
      if (orderData.status === 'paid') {
        return; // Idempotent exit
      }

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const promotedUntilIso = new Date(nowMs + pkg.durationDays * DAY_MS).toISOString();
      const homepageUntilIso =
        pkg.homepageDays > 0 ? new Date(nowMs + pkg.homepageDays * DAY_MS).toISOString() : null;
      const nextBumpIso =
        pkg.bumpIntervalDays > 0
          ? new Date(nowMs + pkg.bumpIntervalDays * DAY_MS).toISOString()
          : null;

      tx.update(orderRef, {
        status: 'paid',
        stripe_session_id: session.id,
        stripe_payment_intent:
          typeof session.payment_intent === 'string' ? session.payment_intent : null,
        paid_at: nowIso,
      });

      if (listingSnap.exists) {
        listingChanged = true;
        const listingData = listingSnap.data() as Listing;
        const currentExpiresMs = listingData.expires_at
          ? new Date(listingData.expires_at).getTime()
          : 0;

        if (pkg.id === 'bump') {
          const hasActivePaidPromo =
            Boolean(listingData.promoted_until) &&
            new Date(listingData.promoted_until as string).getTime() > nowMs &&
            listingData.promotion_tier !== 'none' &&
            listingData.promotion_tier !== 'bump';

          const nextExpiresAt =
            listingData.status === 'expired' || currentExpiresMs < nowMs
              ? computeExpiresAt(nowIso, 30)
              : listingData.expires_at;

          tx.update(listingRef, {
            status: listingData.status === 'expired' ? 'active' : listingData.status,
            expires_at: nextExpiresAt,
            ...(listingData.status === 'expired'
              ? { expiryReminderSentAt: null, expiredNotificationSentAt: null }
              : {}),
            ...(!hasActivePaidPromo
              ? {
                  promotion_tier: 'bump',
                  promoted_until: null,
                  homepage_promoted_until: null,
                  auto_bumps_remaining: 0,
                  next_bump_at: null,
                }
              : {}),
            bumped_at: nowIso,
            updated_at: nowIso,
          });
        } else {
          const promotedMs = new Date(promotedUntilIso).getTime();
          const nextExpiresAt =
            currentExpiresMs < promotedMs
              ? computeExpiresAt(nowIso, Math.max(30, pkg.durationDays))
              : listingData.expires_at;

          tx.update(listingRef, {
            status: listingData.status === 'expired' ? 'active' : listingData.status,
            expires_at: nextExpiresAt,
            ...(listingData.status === 'expired'
              ? { expiryReminderSentAt: null, expiredNotificationSentAt: null }
              : {}),
            promotion_tier: pkg.id,
            promoted_until: promotedUntilIso,
            homepage_promoted_until: homepageUntilIso,
            auto_bumps_remaining: pkg.autoBumps,
            next_bump_at: nextBumpIso,
            bumped_at: nowIso,
            updated_at: nowIso,
          });
        }
      }
    });

    if (listingChanged) {
      await touchListingsMeta(null, 'edited');
    }

    return NextResponse.json({ received: true });
  }

  if (event.type === 'checkout.session.expired') {
    const session = event.data.object as Stripe.Checkout.Session;
    const orderId = session.metadata?.orderId;
    if (orderId) {
      await adminDb.collection('promotion_orders').doc(orderId).update({ status: 'failed' }).catch(() => {});
    }
  } else if (event.type === 'payment_intent.payment_failed') {
    const pi = event.data.object as Stripe.PaymentIntent;
    const orderId = pi.metadata?.orderId;
    if (orderId) {
      await adminDb.collection('promotion_orders').doc(orderId).update({ status: 'failed' }).catch(() => {});
    }
  }

  return NextResponse.json({ received: true });
}
