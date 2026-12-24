import { cookies } from 'next/headers';
import { Resend } from 'resend';
import {
  DEFAULT_ADS_CONFIG,
  DEFAULT_TRAFFIC_ESTIMATES,
  type AdCampaign,
  type AdPromoCode,
  type AdSlotId,
  type AdsGlobalConfig,
} from './ads';
import { normalizeRo } from './diacritics';
import { getAppUrl, getResendFromEmail } from './email';
import { getAdminAuth, getAdminDb } from './firebase-admin';
import { LEGAL_CONFIG } from './legal';

const CONFIG_CACHE_TTL_MS = 10_000;

declare global {
  var __zoonaAdsConfigCache:
    | { value: AdsGlobalConfig; expiresAt: number }
    | undefined;
}

export function invalidateAdsConfigCache(): void {
  globalThis.__zoonaAdsConfigCache = undefined;
}

export async function getAdsGlobalConfig(): Promise<AdsGlobalConfig> {
  const now = Date.now();
  const cached = globalThis.__zoonaAdsConfigCache;
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return DEFAULT_ADS_CONFIG;
  }

  try {
    const snap = await adminDb.collection('settings').doc('ads_config').get();
    if (!snap.exists) {
      globalThis.__zoonaAdsConfigCache = {
        value: DEFAULT_ADS_CONFIG,
        expiresAt: now + CONFIG_CACHE_TTL_MS,
      };
      return DEFAULT_ADS_CONFIG;
    }

    const data = snap.data() as Partial<AdsGlobalConfig> | undefined;
    const config: AdsGlobalConfig = {
      adSlotsVisible: Boolean(data?.adSlotsVisible),
      publicPageLinked: Boolean(data?.publicPageLinked),
      adminPreviewOnly:
        typeof data?.adminPreviewOnly === 'boolean' ? data.adminPreviewOnly : true,
      trafficEstimates: {
        ...DEFAULT_TRAFFIC_ESTIMATES,
        ...(data?.trafficEstimates || {}),
      },
      updatedAt: typeof data?.updatedAt === 'string' ? data.updatedAt : undefined,
      updatedBy: typeof data?.updatedBy === 'string' ? data.updatedBy : undefined,
    };

    globalThis.__zoonaAdsConfigCache = {
      value: config,
      expiresAt: now + CONFIG_CACHE_TTL_MS,
    };
    return config;
  } catch {
    return DEFAULT_ADS_CONFIG;
  }
}

export const ADS_OWNER_PREVIEW_EMAIL = 'eu.andrei89@gmail.com';

export async function verifyOwnerPreviewToken(req: Request): Promise<boolean> {
  const adminAuth = getAdminAuth();
  if (!adminAuth) return false;

  const authHeader = req.headers.get('authorization') || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!bearerToken) return false;

  try {
    const decoded = await adminAuth.verifyIdToken(bearerToken);
    return (decoded.email || '').toLowerCase() === ADS_OWNER_PREVIEW_EMAIL;
  } catch {
    return false;
  }
}

export async function verifyUserRequest(
  req: Request
): Promise<{ uid: string; email: string } | null> {
  const adminAuth = getAdminAuth();
  if (!adminAuth) return null;

  const authHeader = req.headers.get('authorization') || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (bearerToken) {
    try {
      const decoded = await adminAuth.verifyIdToken(bearerToken);
      return { uid: decoded.uid, email: (decoded.email || '').toLowerCase() };
    } catch {
      return null;
    }
  }

  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get('zoona_session')?.value;
    if (sessionCookie) {
      const decoded = await adminAuth.verifySessionCookie(sessionCookie, false);
      return { uid: decoded.uid, email: (decoded.email || '').toLowerCase() };
    }
  } catch {
    // ignore cookie failure
  }

  return null;
}

export async function getValidPromoCode(rawCode: string): Promise<{
  promo: AdPromoCode | null;
  error?: string;
}> {
  const code = rawCode.trim().toUpperCase();
  if (!code) {
    return { promo: null, error: 'Introdu un cod promoțional.' };
  }

  const adminDb = getAdminDb();
  if (!adminDb) {
    return { promo: null, error: 'Serviciu indisponibil momentan.' };
  }

  const snap = await adminDb.collection('ad_promo_codes').doc(code).get();
  if (!snap.exists) {
    return { promo: null, error: 'Codul promoțional nu există.' };
  }

  const promo = { ...(snap.data() as AdPromoCode), code: snap.id };
  if (!promo.active) {
    return { promo: null, error: 'Acest cod promoțional este dezactivat.' };
  }

  if (promo.expiresAt) {
    const expMs = Date.parse(promo.expiresAt);
    if (!Number.isNaN(expMs) && Date.now() > expMs) {
      return { promo: null, error: 'Codul promoțional a expirat.' };
    }
  }

  if (
    typeof promo.maxUses === 'number' &&
    promo.maxUses > 0 &&
    (promo.usedCount || 0) >= promo.maxUses
  ) {
    return { promo: null, error: 'Codul promoțional a atins limita maximă de utilizări.' };
  }

  return { promo };
}

export async function getMatchingActiveCampaigns(params: {
  slot: Exclude<AdSlotId, 'combo'>;
  category?: string;
  county?: string;
}): Promise<AdCampaign[]> {
  const adminDb = getAdminDb();
  if (!adminDb) return [];

  try {
    // Query active & scheduled campaigns (scheduled with startsAt <= now also qualify)
    const snap = await adminDb
      .collection('ad_campaigns')
      .where('status', 'in', ['active', 'scheduled'])
      .limit(100)
      .get();

    const nowMs = Date.now();
    const targetCat = (params.category || '').trim().toLowerCase();
    const targetCounty = params.county ? normalizeRo(params.county) : '';

    const matched: AdCampaign[] = [];

    for (const doc of snap.docs) {
      const c = { ...(doc.data() as Omit<AdCampaign, 'id'>), id: doc.id };

      // Slot match (combo covers category_top, in_feed, listing_detail)
      const isComboMatch =
        c.slot === 'combo' &&
        (params.slot === 'category_top' ||
          params.slot === 'in_feed' ||
          params.slot === 'listing_detail');
      if (c.slot !== params.slot && !isComboMatch) continue;

      // Time window
      if (c.startsAt) {
        const sMs = Date.parse(c.startsAt);
        if (!Number.isNaN(sMs) && nowMs < sMs) continue;
      }
      if (c.endsAt) {
        const eMs = Date.parse(c.endsAt);
        if (!Number.isNaN(eMs) && nowMs > eMs) continue;
      }

      // Budget cap for CPM/CPC
      if (
        (c.billingModel === 'cpm' || c.billingModel === 'cpc') &&
        typeof c.budgetEur === 'number' &&
        (c.stats?.spentEur || 0) >= c.budgetEur
      ) {
        continue;
      }

      // Category targeting
      if (Array.isArray(c.categories) && c.categories.length > 0) {
        const isAllCat = c.categories.includes('all');
        if (!isAllCat) {
          if (!targetCat || !c.categories.includes(targetCat)) continue;
        }
      }

      // County targeting
      if (Array.isArray(c.counties) && c.counties.length > 0) {
        const isAllCounties = c.counties.includes('all');
        if (!isAllCounties) {
          if (!targetCounty) continue;
          const countyMatches = c.counties.some((ct) => normalizeRo(ct) === targetCounty);
          if (!countyMatches) continue;
        }
      }

      matched.push(c);
    }

    return matched;
  } catch (err) {
    console.error('[ads-server] getMatchingActiveCampaigns error:', err);
    return [];
  }
}

export async function sendAdProformaEmail(campaign: AdCampaign): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey || !campaign.billing?.contactEmail) return;

  const resend = new Resend(apiKey);
  const appUrl = getAppUrl();
  const proformaNo = campaign.proformaNumber || `PF-${campaign.id.slice(-6).toUpperCase()}`;

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;color:#0F172A;background:#FFFFFF;">
      <h1 style="font-size:20px;margin:0 0 12px;">Proformă publicitate Zoona.ro — ${proformaNo}</h1>
      <p style="font-size:14px;line-height:1.6;color:#334155;">
        Bună ziua, ${campaign.billing.contactName || campaign.billing.companyName},<br/>
        Am înregistrat cererea de campanie publicitară <strong>${campaign.title}</strong> (${campaign.brandName}).
      </p>
      <div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;padding:16px;margin:16px 0;font-size:14px;">
        <p style="margin:4px 0;"><strong>Nr. Proformă:</strong> ${proformaNo}</p>
        <p style="margin:4px 0;"><strong>Beneficiar:</strong> ${campaign.billing.companyName} (CUI: ${campaign.billing.cui})</p>
        <p style="margin:4px 0;"><strong>Total de plată:</strong> ${campaign.finalTotal} ${campaign.currency} (preț final, neplătitor de TVA)</p>
        <p style="margin:4px 0;"><strong>Prestator:</strong> ${LEGAL_CONFIG.companyName} · CUI ${LEGAL_CONFIG.cui}</p>
      </div>
      <p style="font-size:13px;color:#475569;line-height:1.6;">
        După confirmarea plății prin transfer bancar (menționați numărul <strong>${proformaNo}</strong>), campania va fi activată în urma verificării.
      </p>
      <p style="margin-top:20px;">
        <a href="${appUrl}/cont/reclamele-mele" style="display:inline-block;background:#2563EB;color:#FFFFFF;text-decoration:none;padding:10px 18px;border-radius:10px;font-weight:600;font-size:14px;">
          Vezi campaniile mele
        </a>
      </p>
    </div>
  `;

  try {
    await resend.emails.send({
      from: getResendFromEmail(),
      to: campaign.billing.contactEmail,
      subject: `Proformă ${proformaNo} — Publicitate Zoona.ro`,
      html,
    });
  } catch (err) {
    console.error('[ads-server] sendAdProformaEmail error:', err);
  }
}

export async function sendAdModerationEmail(
  campaign: AdCampaign,
  outcome: 'approved' | 'rejected'
): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const toEmail = campaign.billing?.contactEmail || campaign.userEmail;
  if (!apiKey || !toEmail) return;

  const resend = new Resend(apiKey);
  const appUrl = getAppUrl();

  const isApproved = outcome === 'approved';
  const subject = isApproved
    ? `Campania "${campaign.title}" a fost aprobată pe Zoona.ro`
    : `Campania "${campaign.title}" necesită modificări pe Zoona.ro`;

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;color:#0F172A;background:#FFFFFF;">
      <h1 style="font-size:20px;margin:0 0 12px;">${
        isApproved ? 'Campania ta a fost aprobată!' : 'Campania necesită ajustări'
      }</h1>
      <p style="font-size:14px;line-height:1.6;color:#334155;">
        Campania <strong>${campaign.title}</strong> (${campaign.brandName}) a fost ${
    isApproved ? 'aprobată și programată/activată' : 'respinsă temporar la moderare'
  }.
      </p>
      ${
        !isApproved && campaign.rejectionReason
          ? `<div style="background:#FEF2F2;border:1px solid #FECACA;border-radius:12px;padding:14px;margin:16px 0;color:#991B1B;font-size:14px;">
              <strong>Motiv:</strong> ${campaign.rejectionReason}
            </div>`
          : ''
      }
      <p style="margin-top:20px;">
        <a href="${appUrl}/cont/reclamele-mele" style="display:inline-block;background:#2563EB;color:#FFFFFF;text-decoration:none;padding:10px 18px;border-radius:10px;font-weight:600;font-size:14px;">
          Gestionează campania în Cont
        </a>
      </p>
    </div>
  `;

  try {
    await resend.emails.send({
      from: getResendFromEmail(),
      to: toEmail,
      subject,
      html,
    });
  } catch (err) {
    console.error('[ads-server] sendAdModerationEmail error:', err);
  }
}
