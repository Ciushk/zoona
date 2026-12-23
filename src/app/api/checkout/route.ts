import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import {
  getCategoryPriceTier,
  getPromotionPackage,
  getPromotionPriceRon,
  normalizePromotionTier,
} from '@/lib/pricing';
import type { Listing, PromotionOrder } from '@/lib/types';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { listingId, tier, acceptWaiver, acceptedWithdrawalWaiver, billingInfo } = body as {
      listingId?: string;
      tier?: string;
      acceptWaiver?: boolean;
      acceptedWithdrawalWaiver?: boolean;
      billingInfo?: {
        customerType?: 'individual' | 'company';
        fullName?: string;
        companyName?: string;
        cui?: string;
        address?: string;
      };
    };

    if (!listingId || !tier) {
      return NextResponse.json(
        { error: 'Parametri lipsă: listingId și tier sunt obligatorii.' },
        { status: 400 }
      );
    }

    if (!acceptWaiver && !acceptedWithdrawalWaiver) {
      return NextResponse.json(
        { error: 'Acordul OUG 34/2014 pentru activarea imediată este obligatoriu.' },
        { status: 400 }
      );
    }

    const customerType = billingInfo?.customerType === 'company' ? 'company' : 'individual';
    const billingFullName = (billingInfo?.fullName || '').trim();
    const billingCompanyName = (billingInfo?.companyName || '').trim();
    const billingCui = (billingInfo?.cui || '').replace(/\s+/g, '').toUpperCase();
    const billingAddress = (billingInfo?.address || '').trim();

    if (customerType === 'company') {
      if (billingCompanyName.length < 2 || !/^(RO)?\d{2,10}$/.test(billingCui) || billingAddress.length < 5) {
        return NextResponse.json(
          { error: 'Completează datele firmei (Denumire, CUI/CIF valid și adresă sediu) pentru facturarea RO e-Factura.' },
          { status: 400 }
        );
      }
    } else if (!billingInfo || billingFullName.length < 2 || billingAddress.length < 5) {
      return NextResponse.json(
        { error: 'Completează numele complet și adresa de facturare pentru emiterea facturii.' },
        { status: 400 }
      );
    }

    const normalizedBilling = {
      customerType,
      ...(customerType === 'company'
        ? { companyName: billingCompanyName, cui: billingCui, address: billingAddress }
        : { fullName: billingFullName, address: billingAddress }),
    };

    const normalizedTier = normalizePromotionTier(tier);
    if (!normalizedTier) {
      return NextResponse.json(
        { error: 'Pachetul de promovare selectat nu este valid.' },
        { status: 400 }
      );
    }

    const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
    if (!stripeSecretKey) {
      return NextResponse.json({
        mode: 'stripe_not_configured',
        message: 'Plățile online prin Stripe sunt în curs de activare. Revenim în curând!',
      });
    }

    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return NextResponse.json(
        { error: 'Autentificare necesară pentru a iniția plata.' },
        { status: 401 }
      );
    }

    const adminAuth = getAdminAuth();
    const adminDb = getAdminDb();
    if (!adminAuth || !adminDb) {
      return NextResponse.json(
        { error: 'Serviciul de autentificare server nu este configurat.' },
        { status: 500 }
      );
    }

    let uid = '';
    try {
      const decoded = await adminAuth.verifyIdToken(token);
      uid = decoded.uid;
    } catch {
      return NextResponse.json(
        { error: 'Sesiune expirată sau invalidă. Te rugăm să te autentifici din nou.' },
        { status: 401 }
      );
    }

    const listingSnap = await adminDb.collection('listings').doc(listingId).get();
    if (!listingSnap.exists) {
      return NextResponse.json({ error: 'Anunțul nu a fost găsit.' }, { status: 404 });
    }

    const listing = listingSnap.data() as Listing;
    if (listing.user_id !== uid) {
      return NextResponse.json(
        { error: 'Poți promova doar anunțurile publicate din contul tău.' },
        { status: 403 }
      );
    }

    const categoryKey = listing.category_id;
    const priceTier = getCategoryPriceTier(categoryKey);
    const priceRon = getPromotionPriceRon(normalizedTier, categoryKey);
    const pkg = getPromotionPackage(normalizedTier, categoryKey);
    if (!pkg || priceRon <= 0) {
      return NextResponse.json({ error: 'Preț invalid pentru pachetul selectat.' }, { status: 400 });
    }

    const orderId = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const nowIso = new Date().toISOString();
    const order: PromotionOrder = {
      id: orderId,
      listing_id: listingId,
      user_id: uid,
      category: categoryKey,
      price_tier: priceTier,
      tier: normalizedTier,
      amount_ron: priceRon,
      currency: 'RON',
      stripe_session_id: null,
      status: 'pending',
      created_at: nowIso,
    };

    await adminDb.collection('promotion_orders').doc(orderId).set({
      ...order,
      billing_info: normalizedBilling,
    });

    const reqOrigin = new URL(req.url).origin;
    const appOrigin = (process.env.NEXT_PUBLIC_APP_URL || reqOrigin).replace(/\/$/, '');

    const stripe = new Stripe(stripeSecretKey);
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: [
        {
          price_data: {
            currency: 'ron',
            unit_amount: priceRon * 100,
            product_data: {
              name: `Promovare Zoona — ${pkg.name}`,
              description: `${pkg.tagline} · ${listing.title.slice(0, 80)}`,
            },
          },
          quantity: 1,
        },
      ],
      metadata: {
        orderId,
        listingId,
        userId: uid,
        tier: normalizedTier,
        category: categoryKey,
        billingType: normalizedBilling.customerType,
        billingName: (normalizedBilling.customerType === 'company' ? billingCompanyName : billingFullName).slice(0, 120),
        ...(normalizedBilling.customerType === 'company' ? { billingCui } : {}),
        billingAddress: billingAddress.slice(0, 200),
      },
      success_url: `${appOrigin}/promoveaza/${listingId}?plata=succes&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appOrigin}/promoveaza/${listingId}?plata=anulata`,
    });

    await adminDb.collection('promotion_orders').doc(orderId).update({
      stripe_session_id: session.id,
    });

    return NextResponse.json({
      mode: 'stripe_checkout',
      url: session.url,
      sessionId: session.id,
      orderId,
    });
  } catch (err) {
    console.error('Stripe checkout error:', err);
    return NextResponse.json(
      { error: 'Nu s-a putut iniția sesiunea de plată Stripe.' },
      { status: 500 }
    );
  }
}
