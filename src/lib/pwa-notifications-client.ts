import { auth } from './firebase';

export interface DevicePlatformInfo {
  isIos: boolean;
  isIosSafari: boolean;
  isAndroid: boolean;
  isStandalone: boolean;
  deviceLabel: string;
}

export function detectDevicePlatform(): DevicePlatformInfo {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      isIos: false,
      isIosSafari: false,
      isAndroid: false,
      isStandalone: false,
      deviceLabel: 'Browser',
    };
  }

  const ua = navigator.userAgent || '';
  const isIos =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  const isIosSafari =
    isIos && /Safari/i.test(ua) && !/CriOS|FxiOS|OPiOS|EdgiOS/i.test(ua);

  let deviceLabel = 'Browser Desktop';
  if (isIos) {
    deviceLabel = isStandalone ? 'iPhone (PWA)' : 'iPhone Safari';
  } else if (isAndroid) {
    deviceLabel = isStandalone ? 'Android (PWA)' : 'Android Chrome';
  } else if (/Windows/i.test(ua)) {
    deviceLabel = /Edg/i.test(ua) ? 'Windows Edge' : 'Windows Chrome';
  } else if (/Macintosh/i.test(ua)) {
    deviceLabel = 'Mac Browser';
  }

  return {
    isIos,
    isIosSafari,
    isAndroid,
    isStandalone,
    deviceLabel,
  };
}

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function getCurrentDevicePushEndpoint(): Promise<string | null> {
  if (!isPushSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    return sub?.endpoint || null;
  } catch {
    return null;
  }
}

export async function subscribeCurrentDeviceToPush(): Promise<{
  ok: boolean;
  permission: NotificationPermission | 'unsupported';
  endpoint?: string;
  error?: string;
}> {
  if (!isPushSupported()) {
    return {
      ok: false,
      permission: 'unsupported',
      error: 'Browserul sau dispozitivul curent nu suportă notificări Web Push.',
    };
  }

  const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  if (!vapidKey) {
    return {
      ok: false,
      permission: Notification.permission,
      error:
        'Cheia publică VAPID (NEXT_PUBLIC_VAPID_PUBLIC_KEY) nu este încă configurată pe server.',
    };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return {
      ok: false,
      permission,
      error:
        permission === 'denied'
          ? 'Permisiunea pentru notificări a fost blocată în setările browserului.'
          : 'Nu ai acordat permisiunea pentru notificări.',
    };
  }

  const reg = await navigator.serviceWorker.ready;
  let subscription = await reg.pushManager.getSubscription();
  if (!subscription) {
    subscription = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidKey) as unknown as BufferSource,
    });
  }

  const token = await auth?.currentUser?.getIdToken().catch(() => null);
  if (!token) {
    return {
      ok: false,
      permission,
      error: 'Trebuie să fii autentificat pentru a salva subscripția.',
    };
  }

  const { deviceLabel } = detectDevicePlatform();
  const res = await fetch('/api/notifications/subscribe', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      subscription: subscription.toJSON(),
      deviceLabel,
    }),
  });

  if (!res.ok) {
    return {
      ok: false,
      permission,
      error: 'Nu am putut salva dispozitivul pe server.',
    };
  }

  return {
    ok: true,
    permission,
    endpoint: subscription.endpoint,
  };
}

export async function unsubscribeCurrentDeviceFromPush(): Promise<void> {
  if (!isPushSupported()) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return;
    const endpoint = sub.endpoint;
    await sub.unsubscribe().catch(() => {});

    const token = await auth?.currentUser?.getIdToken().catch(() => null);
    if (token) {
      await fetch('/api/notifications/unsubscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ endpoint }),
      }).catch(() => {});
    }
  } catch {
    // Ignore unsubscribe errors
  }
}

function replaceManifestLink(href: string): void {
  if (typeof document === 'undefined') return;
  const existing = document.querySelectorAll('link[rel="manifest"]');
  existing.forEach((node) => node.parentNode?.removeChild(node));

  const link = document.createElement('link');
  link.rel = 'manifest';
  link.href = href;
  document.head.appendChild(link);
}

export function applyIosHandoffToUrlAndManifest(
  handoffToken: string,
  updateUrl = false
): void {
  if (!handoffToken) return;

  // Replace the <link rel="manifest"> node (instead of mutating href in place)
  // so iOS Safari/WebKit re-reads the updated manifest start_url.
  replaceManifestLink(`/api/pwa-manifest?handoff=${encodeURIComponent(handoffToken)}`);

  // Only update window.history.replaceState when explicitly triggered by the user
  // (e.g., opening iOS Add to Home Screen instructions), never during Next.js navigation.
  if (updateUrl && typeof window !== 'undefined') {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.get('pwa_handoff') !== handoffToken) {
        url.searchParams.set('pwa_handoff', handoffToken);
        const urlWithHandoff = `${url.pathname}${url.search}${url.hash}`;
        window.history.replaceState({}, '', urlWithHandoff);
      }
    } catch {
      // Ignore URL / history errors
    }
  }
}

export async function clearIosPwaHandoff(): Promise<void> {
  replaceManifestLink('/api/pwa-manifest');
  if (typeof window !== 'undefined') {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.has('pwa_handoff')) {
        params.delete('pwa_handoff');
        const cleanUrl = `${window.location.pathname}${
          params.toString() ? `?${params.toString()}` : ''
        }${window.location.hash}`;
        window.history.replaceState({}, '', cleanUrl);
      }
    } catch {
      // Ignore URL / history errors
    }
  }
  await fetch('/api/auth/pwa-handoff', { method: 'DELETE' }).catch(() => {});
}

export async function prepareIosPwaHandoff(updateUrl = false): Promise<string | null> {
  if (detectDevicePlatform().isStandalone) return null;

  const token = await auth?.currentUser?.getIdToken().catch(() => null);
  if (!token) return null;

  try {
    const res = await fetch('/api/auth/pwa-handoff', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { token?: string };
    if (!data.token) return null;

    applyIosHandoffToUrlAndManifest(data.token, updateUrl);
    return data.token;
  } catch {
    return null;
  }
}
