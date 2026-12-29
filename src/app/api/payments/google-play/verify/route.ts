import { touchListingsMeta } from '@/lib/listings-meta-server';
import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { computeExpiresAt } from '@/lib/listing-lifecycle';
import {
  GOOGLE_PLAY_SKU_PRICES_RON,
  getPromotionPackage,
  parseGooglePlaySku,
  type GooglePlaySku,
} from '@/lib/pricing';
import type { Listing } from '@/lib/types';

const ANDROID_PACKAGE_NAME = process.env.GOOGLE_PLAY_PACKAGE_NAME?.trim() || 'ro.zoona.app';
const PLAY_SCOPE = 'https://www.googleapis.com/auth/androidpublisher';

interface ServiceAccountCreds {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

function loadPlayServiceAccount(): ServiceAccountCreds | null {
  const rawJson = process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON?.trim();
  const rawB64 = process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_B64?.trim();

  let jsonText = rawJson || '';
  if (!jsonText && rawB64) {
    try {
      jsonText = Buffer.from(rawB64, 'base64').toString('utf8');
    } catch {
      return null;
    }
  }
  if (!jsonText) return null;

  try {
    const parsed = JSON.parse(jsonText) as Partial<ServiceAccountCreds>;
    if (!parsed.client_email || !parsed.private_key) return null;
    return {
      client_email: parsed.client_email,
      private_key: parsed.private_key.replace(/\\n/g, '\n'),
      token_uri: parsed.token_uri || 'https://oauth2.googleapis.com/token',
    };
  } catch {
    return null;
  }
}

function base64Url(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function getGooglePlayAccessToken(creds: ServiceAccountCreds): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64Url(
    JSON.stringify({
      iss: creds.client_email,
      scope: PLAY_SCOPE,
      aud: creds.token_uri || 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );
  const unsigned = `${header}.${claim}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsigned);
  const signature = base64Url(signer.sign(creds.private_key));
  const jwt = `${unsigned}.${signature}`;

  const tokenRes = await fetch(creds.token_uri || 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });

  if (!tokenRes.ok) {
    throw new Error(`Google OAuth token exchange failed (${tokenRes.status})`);
  }
  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    throw new Error('Missing access_token from Google OAuth');
  }
  return tokenData.access_token;
}

export async function POST(req: Request) {
  const adminAuth = getAdminAuth();
  const adminDb = getAdminDb();
  if (!adminAuth || !adminDb) {
    return NextResponse.json({ error: 'Serviciu server indisponibil.' }, { status: 500 });
  }

  const authHeader = req.headers.get('authorization') || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!bearerToken) {
    return NextResponse.json({ error: 'Autentificare necesară.' }, { status: 401 });
  }

  let uid = '';
  try {
    const decoded = await adminAuth.verifyIdToken(bearerToken);
    uid = decoded.uid;
  } catch {
    return NextResponse.json({ error: 'Token invalid sau expirat.' }, { status: 401 });
  }

  const creds = loadPlayServiceAccount();
  if (!creds) {
    return NextResponse.json(
      {
        error:
          'Google Play Billing nu este configurat încă pe server (lipsește GOOGLE_PLAY_SERVICE_ACCOUNT_JSON).',
      },
      { status: 503 }
    );
  }

  let body: {
    purchaseToken?: unknown;
    productId?: unknown;
    listingId?: unknown;
    orderId?: unknown;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Payload JSON invalid.' }, { status: 400 });
  }

  const purchaseToken = String(body.purchaseToken || '').trim();
  const productId = String(body.productId || '').trim();
  const listingId = String(body.listingId || '').trim();
  const playOrderId = String(body.orderId || '').trim();

  if (!purchaseToken || !productId || !listingId) {
    return NextResponse.json(
      { error: 'Lipsesc purchaseToken, productId sau listingId.' },
      { status: 400 }
    );
  }

  const parsedSku = parseGooglePlaySku(productId);
  if (!parsedSku) {
    return NextResponse.json({ error: 'SKU Google Play necunoscut.' }, { status: 400 });
  }

  const listingRef = adminDb.collection('listings').doc(listingId);
  const preListingSnap = await listingRef.get();
  if (!preListingSnap.exists) {
    return NextResponse.json({ error: 'Anunțul nu a fost găsit.' }, { status: 404 });
  }
  const preListing = preListingSnap.data() as Listing;
  if (preListing.user_id !== uid) {
    return NextResponse.json({ error: 'Nu ești proprietarul acestui anunț.' }, { status: 403 });
  }

  const pkg = getPromotionPackage(parsedSku.tier, preListing.category_id);
  if (!pkg) {
    return NextResponse.json({ error: 'Pachet de promovare invalid.' }, { status: 400 });
  }

  // Verify purchase with Google Play Developer API v3
  try {
    const accessToken = await getGooglePlayAccessToken(creds);
    const baseProductUrl = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(
      ANDROID_PACKAGE_NAME
    )}/purchases/products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(purchaseToken)}`;

    const verifyRes = await fetch(baseProductUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!verifyRes.ok) {
      return NextResponse.json(
        { error: 'Achiziția nu a putut fi verificată la Google Play.' },
        { status: 402 }
      );
    }

    const playData = (await verifyRes.json()) as {
      purchaseState?: number; // 0 = Purchased, 1 = Canceled, 2 = Pending
      consumptionState?: number; // 0 = Yet to be consumed, 1 = Consumed
      acknowledgementState?: number; // 0 = Yet to be acknowledged, 1 = Acknowledged
      orderId?: string;
    };

    if (playData.purchaseState !== 0) {
      return NextResponse.json(
        { error: 'Plata Google Play nu este finalizată (status invalid).' },
        { status: 402 }
      );
    }

    // Consume consumable SKU if not already consumed
    if (playData.consumptionState === 0) {
      await fetch(`${baseProductUrl}:consume`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
      }).catch(() => {});
    } else if (playData.acknowledgementState === 0) {
      await fetch(`${baseProductUrl}:acknowledge`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      }).catch(() => {});
    }

    const tokenHash = crypto.createHash('sha256').update(purchaseToken).digest('hex');
    const purchaseRef = adminDb.collection('google_play_purchases').doc(tokenHash);
    const DAY_MS = 24 * 60 * 60 * 1000;
    const priceRon = GOOGLE_PLAY_SKU_PRICES_RON[productId as GooglePlaySku];
    let alreadyProcessed = false;

    await adminDb.runTransaction(async (tx) => {
      const [purchaseSnap, listingSnap] = await Promise.all([
        tx.get(purchaseRef),
        tx.get(listingRef),
      ]);

      if (purchaseSnap.exists) {
        alreadyProcessed = true;
        return;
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

      tx.set(purchaseRef, {
        tokenHash,
        productId,
        tier: pkg.id,
        priceTier: parsedSku.priceTier,
        amountRon: priceRon,
        userId: uid,
        listingId,
        orderId: playData.orderId || playOrderId || null,
        verifiedAt: nowIso,
      });

      const gpOrderRef = adminDb.collection('promotion_orders').doc(`gp-${tokenHash.slice(0, 20)}`);
      tx.set(gpOrderRef, {
        id: gpOrderRef.id,
        user_id: uid,
        listing_id: listingId,
        tier: pkg.id,
        amount_ron: priceRon,
        currency: 'RON',
        provider: 'google_play',
        product_id: productId,
        status: 'paid',
        paid_at: nowIso,
        created_at: nowIso,
      });

      if (listingSnap.exists) {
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

    if (!alreadyProcessed) {
      await touchListingsMeta(null, 'edited');
    }

    return NextResponse.json({
      ok: true,
      alreadyProcessed,
      tier: pkg.id,
      listingId,
    });
  } catch (err) {
    console.error('[google-play/verify] error:', err);
    return NextResponse.json(
      { error: 'Eroare la verificarea achiziției Google Play.' },
      { status: 500 }
    );
  }
}
