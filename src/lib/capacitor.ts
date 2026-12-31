'use client';

/**
 * Client-safe Capacitor bridge for Zoona.ro Android app (ro.zoona.app).
 * Uses window.Capacitor.Plugins directly so the Next.js web bundle
 * never depends on mobile/node_modules at build time.
 */

interface NativeLocationPermissions {
  location?: string;
  coarseLocation?: string;
}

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
    checkPermissions?: () => Promise<NativeLocationPermissions>;
    requestPermissions?: (opts?: {
      permissions: ('coarseLocation' | 'location')[];
    }) => Promise<NativeLocationPermissions>;
    getCurrentPosition: (opts?: {
      enableHighAccuracy?: boolean;
      timeout?: number;
      maximumAge?: number;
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
    ) => Promise<{ remove: () => Promise<void> }> | { remove: () => Promise<void> };
  };
  FirebaseAuthentication?: {
    signInWithYahoo: (opts?: {
      skipNativeAuth?: boolean;
      scopes?: string[];
      customParameters?: Record<string, string>;
    }) => Promise<unknown>;
    getIdToken: (opts?: { forceRefresh?: boolean }) => Promise<{ token?: string | null }>;
    signOut?: () => Promise<void>;
  };
  SocialLogin?: {
    initialize: (opts: {
      google?: {
        webClientId: string;
        mode?: 'online' | 'offline';
      };
      facebook?: {
        appId: string;
        clientToken?: string;
      };
    }) => Promise<void>;
    login: {
      (opts: {
        provider: 'google';
        options: {
          scopes?: string[];
        };
      }): Promise<{
        provider: string;
        result?: {
          idToken?: string | null;
          accessToken?: { token?: string } | null;
        };
      }>;
      (opts: {
        provider: 'facebook';
        options: {
          permissions: string[];
        };
      }): Promise<{
        provider: string;
        result?: {
          idToken?: string | null;
          accessToken?: { token?: string } | string | null;
        };
      }>;
    };
    getAuthorizationCode?: (opts: {
      provider: 'facebook';
    }) => Promise<{ accessToken?: string }>;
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

export function isAndroidWebViewOrNative(): boolean {
  if (isNativeAndroidApp()) return true;
  if (typeof navigator === 'undefined') return false;
  return /;\s*wv\)/i.test(navigator.userAgent || '');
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

type PositionResult =
  | { ok: true; lat: number; lng: number }
  | { ok: false; denied: boolean };

let nativePositionInFlight: Promise<PositionResult> | null = null;

async function resolveNativePosition(): Promise<PositionResult> {
  const geo = getCapacitor()?.Plugins?.Geolocation;
  if (!isNativeAndroidApp() || !geo?.getCurrentPosition) {
    return { ok: false, denied: false };
  }
  try {
    let permission: NativeLocationPermissions | null = null;
    if (geo.checkPermissions) {
      try {
        permission = await geo.checkPermissions();
      } catch {
        // Fall through to requesting permission.
      }
    }
    const granted = (p: NativeLocationPermissions | null) =>
      p?.coarseLocation === 'granted' || p?.location === 'granted';

    if (!granted(permission) && geo.requestPermissions) {
      try {
        // The Android app declares only ACCESS_COARSE_LOCATION.
        permission = await geo.requestPermissions({ permissions: ['coarseLocation'] });
      } catch {
        // Let getCurrentPosition report the final error.
        permission = null;
      }
    }
    if (permission?.coarseLocation === 'denied' && !granted(permission)) {
      return { ok: false, denied: true };
    }

    const options = { enableHighAccuracy: false, timeout: 15_000, maximumAge: 60_000 };
    let pos;
    try {
      pos = await geo.getCurrentPosition(options);
    } catch (err) {
      const code = (err as { code?: string } | null)?.code;
      const message = err instanceof Error ? err.message : String(err);
      if (code === 'OS-PLUG-GLOC-0003' || /denied|permission/i.test(message)) {
        return { ok: false, denied: true };
      }
      // Retry once: the first coarse fix can fail right after granting permission.
      await new Promise((resolve) => setTimeout(resolve, 700));
      pos = await geo.getCurrentPosition(options);
    }
    return { ok: true, lat: pos.coords.latitude, lng: pos.coords.longitude };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, denied: /denied|permission/i.test(message) };
  }
}

function getNativePositionResult(): Promise<PositionResult> {
  if (!nativePositionInFlight) {
    nativePositionInFlight = resolveNativePosition().finally(() => {
      nativePositionInFlight = null;
    });
  }
  return nativePositionInFlight;
}

export async function getNativeCurrentPosition(): Promise<{
  lat: number;
  lng: number;
} | null> {
  const result = await getNativePositionResult();
  return result.ok ? { lat: result.lat, lng: result.lng } : null;
}

export async function getCurrentPositionWithFallback(): Promise<PositionResult> {
  if (isNativeAndroidApp()) {
    const native = await getNativePositionResult();
    if (native.ok || native.denied) return native;
  }
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return { ok: false, denied: false };
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ ok: true, lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) => resolve({ ok: false, denied: err.code === 1 }),
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 60_000 }
    );
  });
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
  let handle: { remove: () => Promise<void> | void } | null = null;
  let removed = false;
  try {
    const res = appPlugin.addListener('appUrlOpen', (data) => {
      if (data?.url) onUrl(data.url);
    }) as
      | Promise<{ remove?: () => Promise<void> | void }>
      | { remove?: () => Promise<void> | void }
      | undefined;

    if (res && typeof (res as Promise<unknown>).then === 'function') {
      void (res as Promise<{ remove?: () => Promise<void> | void }>)
        .then((h) => {
          if (removed) {
            void h?.remove?.();
          } else if (h && typeof h.remove === 'function') {
            handle = { remove: () => h.remove?.() };
          }
        })
        .catch(() => {});
    } else if (res && typeof (res as { remove?: unknown }).remove === 'function') {
      handle = {
        remove: () => (res as { remove: () => Promise<void> | void }).remove(),
      };
    }
  } catch {
    return () => {};
  }

  return () => {
    removed = true;
    try {
      void handle?.remove?.();
    } catch {
      // Ignore cleanup errors.
    }
  };
}

const GOOGLE_WEB_CLIENT_ID =
  process.env.NEXT_PUBLIC_GOOGLE_WEB_CLIENT_ID ||
  '749829067856-5si2meg1484hdgml02jpfd3i5a2n1k12.apps.googleusercontent.com';

let socialLoginGoogleInitialized = false;


function redactAuthDiagText(text: string): string {
  return text
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, '[jwt]')
    .replace(/ya29\.[A-Za-z0-9._-]{10,}/g, '[oauth_token]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [redacted]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]');
}

function serializeAuthError(err: unknown): { code: string; err: string } {
  const out: Record<string, unknown> = {};
  let code = '';
  try {
    if (err instanceof Error) {
      out.name = err.name;
      out.message = err.message;
    }
    if (typeof err === 'object' && err !== null) {
      for (const k of Object.keys(err as Record<string, unknown>)) {
        const v = (err as Record<string, unknown>)[k];
        if (k === 'code' && (typeof v === 'string' || typeof v === 'number')) code = String(v);
        if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' || v === null) {
          out[k] = v;
        } else if (typeof v === 'object') {
          try {
            out[k] = JSON.stringify(v).slice(0, 200);
          } catch {
            out[k] = String(v);
          }
        }
      }
      const anyErr = err as { code?: unknown; message?: unknown; name?: unknown };
      if (!code && (typeof anyErr.code === 'string' || typeof anyErr.code === 'number')) {
        code = String(anyErr.code);
      }
      if (!out.message && typeof anyErr.message === 'string') out.message = anyErr.message;
      if (!out.name && typeof anyErr.name === 'string') out.name = anyErr.name;
    } else {
      out.raw = String(err);
    }
  } catch {
    out.raw = String(err);
  }
  return {
    code: redactAuthDiagText(code).slice(0, 80),
    err: redactAuthDiagText(JSON.stringify(out)).slice(0, 600),
  };
}

function describeObjectShape(obj: unknown): string {
  if (!obj || typeof obj !== 'object') return typeof obj;
  const rec = obj as Record<string, unknown>;
  const parts: string[] = [];
  for (const k of Object.keys(rec).slice(0, 20)) {
    const v = rec[k];
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      parts.push(k + ':{' + Object.keys(v as Record<string, unknown>).slice(0, 12).join(',') + '}');
    } else if (typeof v === 'string') {
      parts.push(k + ':str(' + v.length + ')');
    } else {
      parts.push(k + ':' + typeof v);
    }
  }
  return parts.join(',');
}

export function sendNativeAuthDiag(data: {
  provider: 'google' | 'yahoo' | 'facebook';
  step: string;
  method?: string;
  opts?: Record<string, unknown>;
  shape?: string;
  code?: string;
  err?: string;
  httpStatus?: number;
  msg?: string;
}): void {
  if (typeof window === 'undefined' || !isAndroidWebViewOrNative()) return;
  try {
    const payload: Record<string, unknown> = {
      provider: data.provider,
      step: data.step,
    };
    if (data.method) payload.method = data.method;
    if (data.opts) payload.opts = redactAuthDiagText(JSON.stringify(data.opts)).slice(0, 300);
    if (data.shape) payload.shape = data.shape.slice(0, 300);
    if (data.code) payload.code = redactAuthDiagText(data.code).slice(0, 80);
    if (data.err) payload.err = redactAuthDiagText(data.err).slice(0, 600);
    if (typeof data.httpStatus === 'number') payload.httpStatus = data.httpStatus;
    if (data.msg) payload.msg = redactAuthDiagText(data.msg).slice(0, 300);

    const w = window as unknown as {
      __zoonaDiagSend?: (ev: string, extra?: Record<string, unknown>) => void;
    };
    if (typeof w.__zoonaDiagSend === 'function') {
      w.__zoonaDiagSend('auth_' + data.step, payload);
      return;
    }
    const body = JSON.stringify({ ev: 'auth_' + data.step, url: window.location.pathname, ...payload });
    if (navigator.sendBeacon) {
      if (navigator.sendBeacon('/api/client-log', new Blob([body], { type: 'application/json' }))) return;
    }
    void fetch('/api/client-log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Ignore diagnostic errors.
  }
}

export function serializeNativeAuthError(err: unknown): { code: string; err: string } {
  return serializeAuthError(err);
}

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
    sendNativeAuthDiag({
      provider: 'google',
      step: 'unavailable',
      method: 'SocialLogin',
      opts: { hasCap: Boolean(cap), hasSocial: Boolean(social), hasInit: Boolean(social?.initialize), hasLogin: Boolean(social?.login) },
    });
    return { ok: false, unavailable: true };
  }

  try {
    if (!socialLoginGoogleInitialized) {
      const initOpts = {
        google: {
          webClientId: GOOGLE_WEB_CLIENT_ID,
          mode: 'online' as const,
        },
      };
      sendNativeAuthDiag({
        provider: 'google',
        step: 'init_call',
        method: 'SocialLogin.initialize',
        opts: initOpts.google,
      });
      await social.initialize(initOpts);
      socialLoginGoogleInitialized = true;
      sendNativeAuthDiag({ provider: 'google', step: 'init_ok', method: 'SocialLogin.initialize' });
    }

    const loginOpts = { provider: 'google' as const, options: {} };
    sendNativeAuthDiag({
      provider: 'google',
      step: 'plugin_call',
      method: 'SocialLogin.login',
      opts: loginOpts,
    });
    const res = await social.login(loginOpts);

    const idToken = res?.result?.idToken || undefined;
    const accessToken = res?.result?.accessToken?.token || undefined;
    sendNativeAuthDiag({
      provider: 'google',
      step: 'plugin_result',
      method: 'SocialLogin.login',
      shape: describeObjectShape(res),
      opts: { hasIdToken: Boolean(idToken), hasAccessToken: Boolean(accessToken) },
    });
    if (!idToken) {
      return { ok: false, error: 'Google nu a returnat un token valid de autentificare.' };
    }
    return { ok: true, idToken, accessToken };
  } catch (err) {
    const info = serializeAuthError(err);
    sendNativeAuthDiag({
      provider: 'google',
      step: 'plugin_error',
      method: 'SocialLogin.login',
      code: info.code,
      err: info.err,
    });
    if (isNativeAuthCancellation(err) || /no credentials/i.test(nativeErrorText(err))) {
      console.error('[Native auth]', 'google', nativeErrorText(err) || err);
      return { ok: false, cancelled: true };
    }
    return { ok: false, error: mapNativeAuthError('google', err) };
  }
}

export class NativeFacebookLoginCancelledError extends Error {
  constructor() {
    super('Autentificarea cu Facebook a fost anulată.');
    this.name = 'NativeFacebookLoginCancelledError';
  }
}

export function isNativeFacebookLoginCancelled(err: unknown): boolean {
  return (
    err instanceof NativeFacebookLoginCancelledError ||
    (typeof err === 'object' &&
      err !== null &&
      'name' in err &&
      (err as { name?: unknown }).name === 'NativeFacebookLoginCancelledError')
  );
}

interface NativeFacebookResult {
  ok: boolean;
  accessToken?: string;
  cancelled?: boolean;
  unavailable?: boolean;
  error?: string;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : null;
}

function extractFacebookAccessToken(response: unknown): string | undefined {
  const root = asRecord(response);
  const result = asRecord(root?.result);
  for (const candidate of [result?.accessToken, root?.accessToken]) {
    const token =
      typeof candidate === 'string' ? candidate : asRecord(candidate)?.token;
    if (typeof token === 'string' && token.trim()) return token;
  }
  // An OIDC idToken is not a Facebook OAuth access token.
  return undefined;
}

let nativeFacebookInFlight: Promise<NativeFacebookResult> | null = null;
let nativeFacebookAuthActive = false;
let nativeFacebookAuthCompletedAt = 0;

export function shouldDeferNativeFacebookReload(): boolean {
  return (
    nativeFacebookAuthActive ||
    (nativeFacebookAuthCompletedAt > 0 &&
      Date.now() - nativeFacebookAuthCompletedAt < 5000)
  );
}

export function setNativeFacebookAuthActive(active: boolean): void {
  nativeFacebookAuthActive = active;
  if (!active) nativeFacebookAuthCompletedAt = Date.now();
}

export function signInWithNativeFacebook(): Promise<NativeFacebookResult> {
  if (!nativeFacebookInFlight) {
    nativeFacebookInFlight = performNativeFacebookLogin().finally(() => {
      nativeFacebookInFlight = null;
    });
  }
  return nativeFacebookInFlight;
}

async function performNativeFacebookLogin(): Promise<NativeFacebookResult> {
  const social = getCapacitor()?.Plugins?.SocialLogin;
  if (!isNativeAndroidApp() || !social?.initialize || !social?.login) {
    return { ok: false, unavailable: true };
  }

  try {
    // New Android builds load the client token from their native resources.
    // Older builds reject this initialization and use the redirect flow.
    await social.initialize({
      facebook: { appId: '2067034177258488' },
    });
  } catch {
    return { ok: false, unavailable: true };
  }

  const recoverStoredToken = async (): Promise<string | undefined> => {
    try {
      // Android stores the OAuth token before calling onSuccess. This reads it
      // without opening Facebook again. The plugin omits it from login() when
      // Facebook also returns an OIDC authentication token.
      const stored = await social.getAuthorizationCode?.({ provider: 'facebook' });
      return extractFacebookAccessToken(stored);
    } catch {
      return undefined;
    }
  };

  try {
    const res: unknown = await social.login({
      provider: 'facebook',
      options: { permissions: ['email', 'public_profile'] },
    });
    const accessToken =
      extractFacebookAccessToken(res) || (await recoverStoredToken());
    if (!accessToken) {
      return {
        ok: false,
        error: 'Facebook nu a returnat un token valid de autentificare. Încearcă din nou.',
      };
    }
    return { ok: true, accessToken };
  } catch (err) {
    const details = asRecord(err);
    const code = typeof details?.code === 'string' ? details.code : '';
    const message =
      typeof details?.message === 'string'
        ? details.message
        : typeof err === 'string'
          ? err
          : '';
    if (code === 'USER_CANCELLED' || isNativeAuthCancellation(err)) {
      return { ok: false, cancelled: true };
    }

    // Never start a second login after calling the native login method.
    return { ok: false, error: mapNativeAuthError('facebook', err) };
  }
}

export type NativeAuthProvider = 'google' | 'facebook' | 'yahoo';

export class NativeAuthCancelledError extends Error {
  readonly provider: NativeAuthProvider;
  constructor(provider: NativeAuthProvider) {
    super('Autentificarea a fost anulată.');
    this.name = 'NativeAuthCancelledError';
    this.provider = provider;
  }
}

export function isNativeAuthCancelled(err: unknown): boolean {
  return (
    err instanceof NativeAuthCancelledError ||
    (typeof err === 'object' &&
      err !== null &&
      'name' in err &&
      (err as { name?: unknown }).name === 'NativeAuthCancelledError')
  );
}

function nativeErrorText(err: unknown): string {
  if (typeof err === 'string') return err;
  const record = asRecord(err);
  const parts = [
    record?.code,
    record?.message,
    err instanceof Error ? err.message : '',
  ];
  return parts.filter((part) => typeof part === 'string' || typeof part === 'number').join(' ');
}

export function isNativeAuthCancellation(err: unknown): boolean {
  const text = nativeErrorText(err);
  // "[16] Account reauth failed" is a real Google Credential Manager failure, not a cancel.
  if (/account reauth failed/i.test(text)) return false;
  if (/user_cancelled|canceled|cancelled|dismissed|closed by user/i.test(text)) return true;
  // Google Play Services: 12501 = cancelled.
  return /(?:^|[^\d])12501(?:[^\d]|$)/.test(text) && !/developer_error/i.test(text);
}

export function mapNativeAuthError(provider: NativeAuthProvider, err: unknown): string {
  const text = nativeErrorText(err);
  console.error('[Native auth]', provider, text || err);
  const label = provider === 'google' ? 'Google' : provider === 'facebook' ? 'Facebook' : 'Yahoo';
  if (isNativeAuthCancellation(err)) {
    return 'Autentificarea cu ' + label + ' a fost anulată.';
  }
  if (/network|timeout|unreachable|offline|failed to connect|unable to resolve/i.test(text)) {
    return 'Eroare de rețea la conectare. Verifică conexiunea la internet și încearcă din nou.';
  }
  if (/(?:^|[^\d])10(?:[^\d]|$)/.test(text) || /developer_error/i.test(text)) {
    return 'Autentificarea cu ' + label + ' nu este disponibilă în această versiune a aplicației. Folosește altă metodă.';
  }
  if (provider === 'yahoo') {
    return 'Autentificarea cu Yahoo nu a reușit. Încearcă din nou sau folosește altă metodă.';
  }
  return 'Autentificarea cu ' + label + ' nu a reușit. Încearcă din nou sau folosește altă metodă.';
}

export interface NativeYahooResult {
  ok: boolean;
  /** Firebase ID token issued by the native Firebase Auth Android SDK. */
  idToken?: string;
  cancelled?: boolean;
  unavailable?: boolean;
  error?: string;
}

/**
 * Native Yahoo sign-in for the Android app (build 1.0.20+), via
 * @capacitor-firebase/authentication. The plugin signs in with the Firebase
 * Android SDK through Custom Tabs and returns to the app, so the broken
 * signInWithRedirect flow in Chrome is avoided. Older builds don't ship the
 * plugin and report `unavailable`.
 */
export async function signInWithNativeYahoo(): Promise<NativeYahooResult> {
  const cap = getCapacitor();
  const plugin = cap?.Plugins?.FirebaseAuthentication;
  if (!isNativeAndroidApp() || !plugin?.signInWithYahoo || !plugin?.getIdToken) {
    sendNativeAuthDiag({
      provider: 'yahoo',
      step: 'unavailable',
      method: 'FirebaseAuthentication',
      opts: { hasCap: Boolean(cap), hasPlugin: Boolean(plugin), hasSignIn: Boolean(plugin?.signInWithYahoo), hasGetIdToken: Boolean(plugin?.getIdToken) },
    });
    return { ok: false, unavailable: true };
  }

  const signInOpts = {
    skipNativeAuth: false,
    scopes: ['email', 'profile'],
  };
  try {
    sendNativeAuthDiag({
      provider: 'yahoo',
      step: 'plugin_call',
      method: 'FirebaseAuthentication.signInWithYahoo',
      opts: signInOpts,
    });
    const signInRes = await plugin.signInWithYahoo(signInOpts);
    sendNativeAuthDiag({
      provider: 'yahoo',
      step: 'plugin_result',
      method: 'FirebaseAuthentication.signInWithYahoo',
      shape: describeObjectShape(signInRes),
    });
  } catch (err) {
    const info = serializeAuthError(err);
    sendNativeAuthDiag({
      provider: 'yahoo',
      step: 'plugin_error',
      method: 'FirebaseAuthentication.signInWithYahoo',
      code: info.code,
      err: info.err,
    });
    if (isNativeAuthCancellation(err)) {
      console.error('[Native auth]', 'yahoo', 'cancelled');
      return { ok: false, cancelled: true };
    }
    return { ok: false, error: mapNativeAuthError('yahoo', err) };
  }

  try {
    const tokenOpts = { forceRefresh: false };
    sendNativeAuthDiag({
      provider: 'yahoo',
      step: 'get_id_token_call',
      method: 'FirebaseAuthentication.getIdToken',
      opts: tokenOpts,
    });
    const res = await plugin.getIdToken(tokenOpts);
    const idToken = typeof res?.token === 'string' ? res.token : '';
    sendNativeAuthDiag({
      provider: 'yahoo',
      step: 'get_id_token_result',
      method: 'FirebaseAuthentication.getIdToken',
      shape: describeObjectShape(res),
      opts: { hasToken: Boolean(idToken), tokenLen: idToken.length },
    });
    if (!idToken) {
      return {
        ok: false,
        error: 'Autentificarea cu Yahoo nu a reușit. Încearcă din nou sau folosește altă metodă.',
      };
    }
    return { ok: true, idToken };
  } catch (err) {
    const info = serializeAuthError(err);
    sendNativeAuthDiag({
      provider: 'yahoo',
      step: 'get_id_token_error',
      method: 'FirebaseAuthentication.getIdToken',
      code: info.code,
      err: info.err,
    });
    return { ok: false, error: mapNativeAuthError('yahoo', err) };
  }
}
