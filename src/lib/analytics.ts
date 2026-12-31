export const COOKIE_CONSENT_KEY = 'zoona_cookie_consent_v1';

export interface CookiePreferences {
  necessary: true;
  functional: boolean;
  analytics: boolean;
  marketing: boolean;
  updatedAt: string;
}

export const GA_ID = process.env.NEXT_PUBLIC_GA_ID?.trim() || '';
export const GOOGLE_ADS_ID = process.env.NEXT_PUBLIC_GOOGLE_ADS_ID?.trim() || '';
export const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim() || '';
export const TIKTOK_PIXEL_ID = process.env.NEXT_PUBLIC_TIKTOK_PIXEL_ID?.trim() || 'DCQO0V3C77U5J8LQKB1G';

export const HAS_GOOGLE_TAG = Boolean(GA_ID || GOOGLE_ADS_ID);
export const HAS_META_PIXEL = Boolean(META_PIXEL_ID);
export const HAS_TIKTOK_PIXEL = Boolean(TIKTOK_PIXEL_ID);
export const HAS_ANY_TRACKING = HAS_GOOGLE_TAG || HAS_META_PIXEL || HAS_TIKTOK_PIXEL;

declare global {
  interface Window {
    dataLayer?: unknown[];
    __zoonaGoogleConfigured?: boolean;
    __zoonaFlushPageView?: () => void;
    gtag?: (...args: unknown[]) => void;
    fbq?: ((...args: unknown[]) => void) & {
      callMethod?: (...args: unknown[]) => void;
      queue?: unknown[];
      loaded?: boolean;
      disablePushState?: boolean;
      version?: string;
      push?: (...args: unknown[]) => void;
    };
    _fbq?: unknown;
    ttq?: {
      page: (...args: unknown[]) => void;
      track: (...args: unknown[]) => void;
      load?: (id: string) => void;
      disableCookie?: () => void;
      enableCookie?: () => void;
      holdConsent?: () => void;
      revokeConsent?: () => void;
      grantConsent?: () => void;
    };
    TiktokAnalyticsObject?: string;
  }
}

export function readCookieConsent(): CookiePreferences | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(COOKIE_CONSENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CookiePreferences>;
    return {
      necessary: true,
      functional: Boolean(parsed.functional),
      analytics: Boolean(parsed.analytics),
      marketing: Boolean(parsed.marketing),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    };
  } catch {
    return null;
  }
}

export function updateGoogleConsent(prefs: CookiePreferences | null): void {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') return;
  const analyticsGranted = Boolean(prefs?.analytics);
  const marketingGranted = Boolean(prefs?.marketing);
  window.gtag('consent', 'update', {
    analytics_storage: analyticsGranted ? 'granted' : 'denied',
    ad_storage: marketingGranted ? 'granted' : 'denied',
    ad_user_data: marketingGranted ? 'granted' : 'denied',
    ad_personalization: marketingGranted ? 'granted' : 'denied',
  });
}

function canSendGoogle(): boolean {
  // Google Consent Mode v2 „basic”: gtag există doar după acord; evenimentele GA4 cer acordul pentru analitice.
  if (typeof window === 'undefined' || !HAS_GOOGLE_TAG || typeof window.gtag !== 'function') return false;
  return Boolean(readCookieConsent()?.analytics);
}

function canSendGoogleAdsConversion(): boolean {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') {
    return false;
  }
  const consent = readCookieConsent();
  return Boolean(consent?.marketing);
}

function canSendMeta(): boolean {
  if (typeof window === 'undefined' || !HAS_META_PIXEL || typeof window.fbq !== 'function') {
    return false;
  }
  const consent = readCookieConsent();
  return Boolean(consent?.marketing);
}

export function canSendTikTok(): boolean {
  if (typeof window === 'undefined' || !HAS_TIKTOK_PIXEL || !window.ttq || typeof window.ttq.track !== 'function') {
    return false;
  }
  const consent = readCookieConsent();
  return Boolean(consent?.marketing);
}

/**
 * Eveniment conversie 1: Cont creat
 * - GA4 / Google Ads: sign_up
 * - Meta Pixel: CompleteRegistration
 */
export function trackSignUp(method: string = 'email'): void {
  try {
    if (canSendGoogle()) {
      window.gtag!('event', 'sign_up', { method });
    }
    if (canSendGoogleAdsConversion()) {
      window.gtag!('event', 'conversion', {
        send_to: 'AW-18567914744/mmQyCPOMrdEdEPjJ75VF',
      });
    }
    if (canSendMeta()) {
      window.fbq!('track', 'CompleteRegistration', {
        status: true,
        content_name: method,
      });
    }
    if (canSendTikTok()) {
      window.ttq!.track('CompleteRegistration', { content_name: method });
    }
  } catch {
    // Non-blocking
  }
}

/**
 * Eveniment conversie 2: Anunț publicat
 * - GA4 / Google Ads: listing_published
 * - Meta Pixel: Lead
 */
export function trackListingPublished(params: {
  category?: string;
  value?: number;
  currency?: string;
}): void {
  try {
    const cleanValue =
      typeof params.value === 'number' && Number.isFinite(params.value) && params.value > 0
        ? params.value
        : undefined;
    const cleanCurrency = params.currency || 'RON';

    if (canSendGoogle()) {
      window.gtag!('event', 'listing_published', {
        ...(params.category ? { category: params.category } : {}),
        ...(cleanValue !== undefined ? { value: cleanValue, currency: cleanCurrency } : {}),
      });
    }
    if (canSendGoogleAdsConversion()) {
      window.gtag!('event', 'conversion', {
        send_to: 'AW-18567914744/zM5nCPaMrdEdEPjJ75VF',
      });
    }
    const metaPayload = {
        ...(params.category ? { content_category: params.category } : {}),
        ...(cleanValue !== undefined ? { value: cleanValue, currency: cleanCurrency } : {}),
    };
    if (canSendMeta()) {
      window.fbq!('trackCustom', 'PublishListing', metaPayload);
      window.fbq!('track', 'Lead', metaPayload);
    }
    if (canSendTikTok()) {
      window.ttq!.track('PublishListing', metaPayload);
    }
  } catch {
    // Non-blocking
  }
}

/**
 * Eveniment conversie 3: Mesaj trimis / telefon afișat
 * - GA4 / Google Ads: contact_seller
 * - Meta Pixel: Contact
 */
export function trackContactSeller(params: {
  method: 'chat' | 'phone';
  listingId?: string;
  category?: string;
}): void {
  try {
    if (canSendGoogle()) {
      window.gtag!('event', 'contact_seller', {
        method: params.method,
        ...(params.listingId ? { listing_id: params.listingId } : {}),
        ...(params.category ? { category: params.category } : {}),
      });
    }
    if (canSendMeta()) {
      window.fbq!('track', 'Contact', {
        content_name: params.method,
        ...(params.listingId ? { content_ids: [params.listingId] } : {}),
        ...(params.category ? { content_category: params.category } : {}),
      });
    }
  } catch {
    // Non-blocking
  }
}
