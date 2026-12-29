import crypto from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import {
  AD_SLOTS_META,
  calculateAdQuote,
  extractYoutubeVideoId,
  normalizeAdDisplayMode,
  type AdBillingModel,
  type AdCampaign,
  type AdCampaignBilling,
  type AdCtaType,
  type AdDisplayMode,
  type AdPaymentMethod,
  type AdSlotId,
  type AdTargetingScope,
  type AdVideoSource,
} from '@/lib/ads';
import {
  getAdsGlobalConfig,
  getValidPromoCode,
  sendAdProformaEmail,
  verifyUserRequest,
} from '@/lib/ads-server';
import { getAppUrl } from '@/lib/email';
import { getAdminDb } from '@/lib/firebase-admin';

const VALID_SLOTS = new Set<AdSlotId>([
  'homepage_spotlight',
  'category_top',
  'in_feed',
  'listing_detail',
  'combo',
]);

const VALID_CTA_TYPES = new Set<AdCtaType>([
  'site',
  'phone',
  'whatsapp',
  'facebook',
  'social',
  'offer',
]);

export async function POST(req: Request) {
  const user = await verifyUserRequest(req);
  if (!user) {
    return NextResponse.json(
      { error: 'Trebuie să fii autentificat pentru a publica o campanie.' },
      { status: 401 }
    );
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ error: 'Serviciu indisponibil.' }, { status: 500 });
  }

  let body: {
    slot?: unknown;
    billingModel?: unknown;
    targetingScope?: unknown;
    counties?: unknown;
    categories?: unknown;
    durationDays?: unknown;
    budgetEur?: unknown;
    displayMode?: unknown;
    title?: unknown;
    subtitle?: unknown;
    brandName?: unknown;
    desktopImageUrl?: unknown;
    mobileImageUrl?: unknown;
    videoSource?: unknown;
    videoUrl?: unknown;
    youtubeUrl?: unknown;
    youtubeVideoId?: unknown;
    videoPosterUrl?: unknown;
    ctaType?: unknown;
    ctaValue?: unknown;
    ctaButtonText?: unknown;
    bgStyle?: unknown;
    ctaColor?: unknown;
    logoUrl?: unknown;
    promoCode?: unknown;
    paymentMethod?: unknown;
    billing?: Partial<AdCampaignBilling>;
  };

  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Payload JSON invalid.' }, { status: 400 });
  }

  const slot = body.slot as AdSlotId;
  if (!VALID_SLOTS.has(slot)) {
    return NextResponse.json({ error: 'Slot publicitar invalid.' }, { status: 400 });
  }

  const billingModel: AdBillingModel =
    body.billingModel === 'cpm' || body.billingModel === 'cpc' ? body.billingModel : 'fixed';
  const targetingScope: AdTargetingScope =
    body.targetingScope === 'national' || body.targetingScope === 'local_multi'
      ? body.targetingScope
      : 'local_single';

  const counties = Array.isArray(body.counties)
    ? body.counties.map((c) => String(c).trim()).filter(Boolean)
    : ['all'];
  const categories = Array.isArray(body.categories)
    ? body.categories.map((c) => String(c).trim()).filter(Boolean)
    : ['all'];

  const durationDays = Math.max(7, Math.min(90, Number(body.durationDays) || 30));
  const budgetEur = typeof body.budgetEur === 'number' ? body.budgetEur : undefined;
  const displayMode: AdDisplayMode = normalizeAdDisplayMode(body.displayMode);

  const title = String(body.title || '').trim();
  const subtitle = String(body.subtitle || '').trim();
  const brandName = String(body.brandName || '').trim();
  const ctaType = (VALID_CTA_TYPES.has(body.ctaType as AdCtaType)
    ? body.ctaType
    : 'site') as AdCtaType;
  const ctaValue = String(body.ctaValue || '').trim();
  const ctaButtonText = String(body.ctaButtonText || '').trim();
  const desktopImageUrl = String(body.desktopImageUrl || '').trim();
  const mobileImageUrl = String(body.mobileImageUrl || '').trim();
  const logoUrl = String(body.logoUrl || '').trim();
  const videoSource: AdVideoSource = body.videoSource === 'youtube' ? 'youtube' : 'upload';
  const videoUrl = String(body.videoUrl || '').trim();
  const youtubeUrl = String(body.youtubeUrl || '').trim();
  const youtubeVideoId = extractYoutubeVideoId(youtubeUrl || String(body.youtubeVideoId || '')) || '';
  const videoPosterUrl = String(body.videoPosterUrl || '').trim();
  const bgStyle =
    body.bgStyle === 'accent' || body.bgStyle === 'dark' ? body.bgStyle : 'light';
  const rawCtaColor = typeof body.ctaColor === 'string' ? body.ctaColor.trim().toUpperCase() : '';
  const ctaColor = /^#[0-9A-F]{6}$/.test(rawCtaColor) ? rawCtaColor : '#1668F3';

  if (!title || title.length < 3 || title.length > 90) {
    return NextResponse.json(
      { error: 'Titlul campaniei trebuie să aibă între 3 și 90 de caractere.' },
      { status: 400 }
    );
  }
  if (!brandName) {
    return NextResponse.json({ error: 'Numele brandului este obligatoriu.' }, { status: 400 });
  }
  if (!ctaValue) {
    return NextResponse.json(
      { error: 'Destinația CTA (link sau telefon) este obligatorie.' },
      { status: 400 }
    );
  }
  if (displayMode === 'banner' && !desktopImageUrl && !mobileImageUrl) {
    return NextResponse.json(
      { error: 'Încarcă cel puțin o imagine pentru modul Banner.' },
      { status: 400 }
    );
  }
  if (displayMode === 'video') {
    if (videoSource === 'youtube') {
      if (!youtubeVideoId) {
        return NextResponse.json(
          { error: 'Link YouTube invalid. Acceptăm youtube.com/watch?v=..., youtu.be/... sau youtube.com/shorts/...' },
          { status: 400 }
        );
      }
    } else if (!videoUrl) {
      return NextResponse.json(
        { error: 'Încarcă un videoclip MP4 sau WebM (max 8 MB) pentru modul Video.' },
        { status: 400 }
      );
    }
  }

  const billingInput = body.billing || {};
  const billing: AdCampaignBilling = {
    companyName: String(billingInput.companyName || '').trim(),
    cui: String(billingInput.cui || '').trim(),
    regCom: String(billingInput.regCom || '').trim(),
    address: String(billingInput.address || '').trim(),
    city: String(billingInput.city || '').trim(),
    county: String(billingInput.county || '').trim(),
    contactName: String(billingInput.contactName || '').trim(),
    contactEmail: String(billingInput.contactEmail || user.email || '').trim(),
    contactPhone: String(billingInput.contactPhone || '').trim(),
  };

  if (!billing.companyName || !billing.cui || !billing.contactEmail) {
    return NextResponse.json(
      { error: 'Completează datele firmei (Denumire, CUI și email de contact).' },
      { status: 400 }
    );
  }

  const paymentMethod: AdPaymentMethod =
    body.paymentMethod === 'proforma' ? 'proforma' : 'stripe';

  const config = await getAdsGlobalConfig();

  let promo = null;
  if (typeof body.promoCode === 'string' && body.promoCode.trim()) {
    const promoResult = await getValidPromoCode(body.promoCode);
    if (!promoResult.promo) {
      return NextResponse.json(
        { error: promoResult.error || 'Cod promoțional invalid.' },
        { status: 400 }
      );
    }
    promo = promoResult.promo;
  }

  const effectiveCounties =
    targetingScope === 'national' ? ['all'] : counties.length > 0 ? counties : ['all'];
  const effectiveCategories = categories.length > 0 ? categories : ['all'];

  const quote = calculateAdQuote({
    slot,
    billingModel,
    targetingScope,
    countiesCount:
      targetingScope === 'local_multi' ? Math.max(2, effectiveCounties.length) : 1,
    durationDays,
    budgetEur,
    promo,
    trafficEstimates: config.trafficEstimates,
  });

  const nowIso = new Date().toISOString();
  const campaignId = `adc-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const proformaNumber =
    paymentMethod === 'proforma'
      ? `PF-${new Date().getFullYear()}-${campaignId.slice(-5).toUpperCase()}`
      : undefined;

  const campaign: AdCampaign = {
    id: campaignId,
    userId: user.uid,
    userEmail: user.email,
    slot,
    billingModel: quote.billingModel,
    targetingScope: quote.targetingScope,
    counties: effectiveCounties,
    categories: effectiveCategories,
    durationDays: quote.durationDays,
    bonusDays: quote.bonusDays,
    ...(typeof budgetEur === 'number' ? { budgetEur } : {}),
    displayMode,
    title,
    subtitle,
    brandName,
    badgeText: 'Sponsorizat',
    desktopImageUrl,
    mobileImageUrl,
    logoUrl,
    ...(displayMode === 'video'
      ? {
          videoSource,
          videoUrl: videoSource === 'upload' ? videoUrl : '',
          youtubeUrl: videoSource === 'youtube' ? youtubeUrl : '',
          youtubeVideoId: videoSource === 'youtube' ? youtubeVideoId : '',
          videoPosterUrl,
        }
      : {}),
    bgStyle,
    ctaColor,
    ctaType,
    ctaValue,
    ctaButtonText,
    currency: quote.currency,
    subtotal: quote.subtotal,
    autoDiscountAmount: quote.autoDiscountAmount,
    promoCode: quote.promoCode,
    promoDiscountAmount: quote.promoDiscountAmount,
    finalTotal: quote.finalTotal,
    finalTotalRon: quote.finalTotalRon,
    finalTotalEur: quote.finalTotalEur,
    paymentMethod,
    ...(proformaNumber ? { proformaNumber } : {}),
    status: paymentMethod === 'proforma' ? 'pending_review' : 'pending_payment',
    billing,
    stats: { impressions: 0, clicks: 0, spentEur: 0 },
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await adminDb.collection('ad_campaigns').doc(campaignId).set(campaign);

  if (promo) {
    await adminDb
      .collection('ad_promo_codes')
      .doc(promo.code)
      .update({ usedCount: FieldValue.increment(1) })
      .catch(() => {});
  }

  if (paymentMethod === 'proforma') {
    await sendAdProformaEmail(campaign);
    return NextResponse.json({
      ok: true,
      campaignId,
      status: campaign.status,
      proformaNumber,
      quote,
    });
  }

  // Stripe Checkout dynamic price_data
  const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!stripeKey) {
    return NextResponse.json(
      { error: 'Plata cu cardul nu este configurată momentan. Alege Proformă.' },
      { status: 503 }
    );
  }

  try {
    const stripe = new Stripe(stripeKey);
    const appUrl = getAppUrl();
    const slotMeta = AD_SLOTS_META[slot];
    const unitAmount = Math.round(quote.finalTotal * 100);

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: billing.contactEmail || user.email || undefined,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: quote.currency.toLowerCase(),
            unit_amount: unitAmount,
            product_data: {
              name: `Publicitate Zoona.ro — ${slotMeta.shortName}`,
              description: `${title} (${quote.effectiveDurationDays} zile · fără TVA)`,
            },
          },
        },
      ],
      metadata: {
        type: 'ad_campaign',
        campaignId,
        userId: user.uid,
      },
      success_url: `${appUrl}/cont/reclamele-mele?payment=success&campaign=${campaignId}`,
      cancel_url: `${appUrl}/publicitate?payment=cancel&campaign=${campaignId}`,
    });

    await adminDb
      .collection('ad_campaigns')
      .doc(campaignId)
      .update({ stripeSessionId: session.id, updatedAt: new Date().toISOString() });

    return NextResponse.json({
      ok: true,
      campaignId,
      checkoutUrl: session.url,
      quote,
    });
  } catch (err) {
    console.error('[ads/campaigns] Stripe session creation failed:', err);
    return NextResponse.json(
      { error: 'Nu am putut iniția plata Stripe. Încearcă din nou.' },
      { status: 500 }
    );
  }
}
