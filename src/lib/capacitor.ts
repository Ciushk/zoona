'use client';

/**
 * Client-safe Capacitor bridge for Zoona.ro Android app (ro.zoona.app).
 * Uses window.Capacitor.Plugins directly so the Next.js web bundle
 * never depends on mobile/node_modules at build time.
 */

interface CapacitorPluginRegistry {
  PushNotifications?: {
    requestPermissions: () => Promise<{ receive: string }>;
    register: () => Promise<void>;
    addListener: (
      event: string,
      cb: (data: { value?: string; error?: unknown }) => void
    ) => Promise<{ remove: () => Promise<void> }>;
  };
  NativePurchases?: {
    isBillingSupported?: () => Promise<{ isSupported: boolean }>;
    getProducts?: (opts: {
      productIdentifiers: string[];
      productType?: string;
    }) => Promise<{
      products?: Array<{
        identifier: string;
        priceString?: string;
        price?: number;
        currencyCode?: string;
      }>;
    }>;
    purchaseProduct: (opts: {
      productIdentifier: string;
      productType?: string;
      quantity?: number;
    }) => Promise<{
      transactionId?: string;
      purchaseToken?: string;
      productIdentifier?: string;
      orderId?: string;
    }>;
  };
  Share?: {
    share: (opts: {
      title?: string;
      text?: string;
      url?: string;
      dialogTitle?: string;
    }) => Promise<void>;
  };
  Haptics?: {
    impact: (opts: { style: 'LIGHT' | 'MEDIUM' | 'HEAVY' }) => Promise<void>;
    notification: (opts: { type: 'SUCCESS' | 'WARNING' | 'ERROR' }) => Promise<void>;
  };
  Geolocation?: {
    getCurrentPosition: (opts?: {
      enableHighAccuracy?: boolean;
      timeout?: number;
    }) => Promise<{ coords: { latitude: number; longitude: number } }>;
  };
  Browser?: {
    open: (opts: { url: string; presentationStyle?: string }) => Promise<void>;
    close?: () => Promise<void>;
  };
  App?: {
    addListener: (
      event: string,
      cb: (data: { url?: string }) => void
    ) => Promise<{ remove: () => Promise<void> }>;
  };
  SocialLogin?: {
    initialize: (opts: {
      google?: {
        webClientId: string;
        mode?: 'online' | 'offline';
      };
    }) => Promise<void>;
    login: (opts: {
      provider: 'google';
      options: {
        scopes?: string[];
      };
    }) => Promise<{
      provider: string;
      result?: {
        idToken?: string | null;
        accessToken?: { token?: string } | null;
      };
    }>;
    logout?: (opts: { provider: 'google' }) => Promise<void>;
  };
}

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: CapacitorPluginRegistry;
}

function getCapacitor(): CapacitorGlobal | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
  return cap || null;
}

export function isNativeAndroidApp(): boolean {
  const cap = getCapacitor();
  if (!cap?.isNativePlatform?.()) return false;
  const platform = cap.getPlatform?.();
  return !platform || platform === 'android';
}

export async function registerNativePushNotifications(
  getIdToken: () => Promise<string | null>
): Promise<{ registered: boolean; token?: string }> {
  const cap = getCapacitor();
  const push = cap?.Plugins?.PushNotifications;
  if (!isNativeAndroidApp() || !push) {
    return { registered: false };
  }

  try {
    const perm = await push.requestPermissions();
    if (perm.receive !== 'granted') {
      return { registered: false };
    }

    return await new Promise((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve({ registered: false });
        }
      }, 10_000);

      void push.addListener('registration', async (ev) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        const fcmToken = ev?.value;
        if (!fcmToken) {
          resolve({ registered: false });
          return;
        }
        try {
          const idToken = await getIdToken();
          if (idToken) {
            await fetch('/api/users/fcm-token', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idToken}`,
              },
              body: JSON.stringify({ token: fcmToken, platform: 'android' }),
            });
          }
          resolve({ registered: true, token: fcmToken });
        } catch {
          resolve({ registered: false });
        }
      });

      void push.addListener('registrationError', () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({ registered: false });
      });

      void push.register();
    });
  } catch {
    return { registered: false };
  }
}

export interface PlayProductInfo {
  identifier: string;
  priceString?: string;
  price?: number;
  currencyCode?: string;
}

export async function getGooglePlayProducts(
  productIdentifiers: string[]
): Promise<Record<string, PlayProductInfo>> {
  const cap = getCapacitor();
  const np = cap?.Plugins?.NativePurchases;
  if (!isNativeAndroidApp() || !np?.getProducts || productIdentifiers.length === 0) {
    return {};
  }

  try {
    const res = await np.getProducts({
      productIdentifiers,
      productType: 'inapp',
    });
    const map: Record<string, PlayProductInfo> = {};
    for (const p of res.products || []) {
      if (p?.identifier) map[p.identifier] = p;
    }
    return map;
  } catch {
    return {};
  }
}

export async function purchaseGooglePlayProduct(productId: string): Promise<{
  ok: boolean;
  purchaseToken?: string;
  orderId?: string;
  error?: string;
}> {
  const cap = getCapacitor();
  const np = cap?.Plugins?.NativePurchases;
  if (!isNativeAndroidApp() || !np?.purchaseProduct) {
    return { ok: false, error: 'Google Play Billing nu este disponibil în această versiune.' };
  }

  try {
    const result = await np.purchaseProduct({
      productIdentifier: productId,
      productType: 'inapp',
      quantity: 1,
    });
    const purchaseToken = result.purchaseToken || result.transactionId;
    if (!purchaseToken) {
      return { ok: false, error: 'Achiziția nu a returnat un token de confirmare.' };
    }
    return {
      ok: true,
      purchaseToken,
      orderId: result.orderId || result.transactionId,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Achiziția a fost anulată.';
    return { ok: false, error: msg };
  }
}

export async function nativeShare(opts: {
  title?: string;
  text?: string;
  url?: string;
}): Promise<boolean> {
  const cap = getCapacitor();
  if (isNativeAndroidApp() && cap?.Plugins?.Share?.share) {
    try {
      await cap.Plugins.Share.share(opts);
      return true;
    } catch {
      return false;
    }
  }
  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share(opts);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export async function triggerNativeHaptic(
  style: 'LIGHT' | 'MEDIUM' | 'HEAVY' = 'LIGHT'
): Promise<void> {
  const cap = getCapacitor();
  if (isNativeAndroidApp() && cap?.Plugins?.Haptics?.impact) {
    await cap.Plugins.Haptics.impact({ style }).catch(() => {});
  }
}

export async function getNativeCurrentPosition(): Promise<{
  lat: number;
  lng: number;
} | null> {
  const cap = getCapacitor();
  if (isNativeAndroidApp() && cap?.Plugins?.Geolocation?.getCurrentPosition) {
    try {
      const pos = await cap.Plugins.Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 10_000,
      });
      return { lat: pos.coords.latitude, lng: pos.coords.longitude };
    } catch {
      return null;
    }
  }
  return null;
}

export async function openExternalBrowser(url: string): Promise<void> {
  const cap = getCapacitor();
  if (isNativeAndroidApp() && cap?.Plugins?.Browser?.open) {
    await cap.Plugins.Browser.open({ url });
    return;
  }
  if (typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export function listenNativeAppUrlOpen(
  onUrl: (url: string) => void
): () => void {
  const cap = getCapacitor();
  const appPlugin = cap?.Plugins?.App;
  if (!isNativeAndroidApp() || !appPlugin?.addListener) {
    return () => {};
  }
  let handle: { remove: () => Promise<void> } | null = null;
  void appPlugin
    .addListener('appUrlOpen', (data) => {
      if (data?.url) onUrl(data.url);
    })
    .then((h) => {
      handle = h;
    });

  return () => {
    void handle?.remove();
  };
}

const GOOGLE_WEB_CLIENT_ID =
  process.env.NEXT_PUBLIC_GOOGLE_WEB_CLIENT_ID ||
  '749829067856-5si2meg1484hdgml02jpfd3i5a2n1k12.apps.googleusercontent.com';

let socialLoginGoogleInitialized = false;

export async function signInWithNativeGoogle(): Promise<{
  ok: boolean;
  idToken?: string;
  accessToken?: string;
  cancelled?: boolean;
  unavailable?: boolean;
  error?: string;
}> {
  const cap = getCapacitor();
  const social = cap?.Plugins?.SocialLogin;
  if (!isNativeAndroidApp() || !social?.initialize || !social?.login) {
    return { ok: false, unavailable: true };
  }

  try {
    if (!socialLoginGoogleInitialized) {
      await social.initialize({
        google: {
          webClientId: GOOGLE_WEB_CLIENT_ID,
          mode: 'online',
        },
      });
      socialLoginGoogleInitialized = true;
    }

    const res = await social.login({
      provider: 'google',
      options: {
        scopes: ['email', 'profile'],
      },
    });

    const idToken = res?.result?.idToken || undefined;
    const accessToken = res?.result?.accessToken?.token || undefined;
    if (!idToken) {
      return { ok: false, error: 'Google nu a returnat un token valid de autentificare.' };
    }
    return { ok: true, idToken, accessToken };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err || '');
    const lower = rawMsg.toLowerCase();
    if (
      lower.includes('cancel') ||
      lower.includes('user_cancelled') ||
      lower.includes('dismissed') ||
      lower.includes('no credentials')
    ) {
      return { ok: false, cancelled: true };
    }
    return {
      ok: false,
      error: rawMsg || 'Nu am putut finaliza autentificarea nativă cu Google.',
    };
  }
}
