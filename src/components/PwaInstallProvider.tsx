'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { usePathname } from 'next/navigation';
import { onAuthStateChanged, signInWithCustomToken } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import {
  applyIosHandoffToUrlAndManifest,
  clearIosPwaHandoff,
  detectDevicePlatform,
  prepareIosPwaHandoff,
  type DevicePlatformInfo,
} from '@/lib/pwa-notifications-client';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface PwaInstallContextValue {
  platform: DevicePlatformInfo;
  canInstallNatively: boolean;
  promptNativeInstall: () => Promise<boolean>;
  openedFromIosHandoff: boolean;
  clearIosHandoffFlag: () => void;
  notificationModalOpen: boolean;
  openNotificationModal: () => void;
  closeNotificationModal: () => void;
}

const SERVER_PLATFORM_SNAPSHOT: DevicePlatformInfo = {
  isIos: false,
  isIosSafari: false,
  isAndroid: false,
  isStandalone: false,
  deviceLabel: 'Browser',
};

let cachedClientPlatform: DevicePlatformInfo | null = null;

function getClientPlatformSnapshot(): DevicePlatformInfo {
  const next = detectDevicePlatform();
  if (
    cachedClientPlatform &&
    cachedClientPlatform.isIos === next.isIos &&
    cachedClientPlatform.isIosSafari === next.isIosSafari &&
    cachedClientPlatform.isAndroid === next.isAndroid &&
    cachedClientPlatform.isStandalone === next.isStandalone &&
    cachedClientPlatform.deviceLabel === next.deviceLabel
  ) {
    return cachedClientPlatform;
  }
  cachedClientPlatform = next;
  return next;
}

function getServerPlatformSnapshot(): DevicePlatformInfo {
  return SERVER_PLATFORM_SNAPSHOT;
}

function subscribePlatform(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const mq = window.matchMedia('(display-mode: standalone)');
  const notify = () => {
    cachedClientPlatform = null;
    onStoreChange();
  };
  window.addEventListener('appinstalled', notify);
  mq.addEventListener?.('change', notify);
  return () => {
    window.removeEventListener('appinstalled', notify);
    mq.removeEventListener?.('change', notify);
  };
}

const PwaInstallContext = createContext<PwaInstallContextValue | null>(null);

export function PwaInstallProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const platform = useSyncExternalStore(
    subscribePlatform,
    getClientPlatformSnapshot,
    getServerPlatformSnapshot
  );
  const [openedFromIosHandoff, setOpenedFromIosHandoff] = useState(false);
  const [notificationModalOpen, setNotificationModalOpen] = useState(false);

  const handoffPreparedForUidRef = useRef<string | null>(null);
  const activeHandoffTokenRef = useRef<string | null>(null);
  const handoffConsumedRef = useRef(false);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    // iOS PWA automatic session handoff (?pwa_handoff=<token>)
    // Consumăm token-ul DOAR când aplicația rulează în modul standalone (PWA instalat),
    // niciodată în tab-ul Safari normal (altfel s-ar consuma înainte de „Add to Home Screen”).
    const detectedPlatform = detectDevicePlatform();
    if (detectedPlatform.isStandalone && !handoffConsumedRef.current) {
      const params = new URLSearchParams(window.location.search);
      const handoffToken = params.get('pwa_handoff');
      if (handoffToken) {
        handoffConsumedRef.current = true;

        const stripHandoffFromUrl = () => {
          try {
            const currentParams = new URLSearchParams(window.location.search);
            if (!currentParams.has('pwa_handoff')) return;
            currentParams.delete('pwa_handoff');
            const cleanUrl = `${window.location.pathname}${
              currentParams.toString() ? `?${currentParams.toString()}` : ''
            }${window.location.hash}`;
            window.history.replaceState({}, '', cleanUrl);
          } catch {
            // Ignore history errors
          }
        };

        void (async () => {
          try {
            if (auth && typeof auth.authStateReady === 'function') {
              await auth.authStateReady().catch(() => {});
            }

            if (auth?.currentUser) {
              return;
            }

            const res = await fetch('/api/auth/pwa-exchange', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ token: handoffToken }),
            });

            if (!res.ok) {
              const errBody = await res.text().catch(() => '');
              console.error('[PWA Handoff] Exchange failed:', res.status, errBody);
              return;
            }

            const data = (await res.json()) as { customToken?: string } | null;
            if (data?.customToken && auth) {
              await signInWithCustomToken(auth, data.customToken);
              setOpenedFromIosHandoff(true);
              setNotificationModalOpen(true);
            }
          } catch (err) {
            console.error('[PWA Handoff] Exchange error:', err);
          } finally {
            stripHandoffFromUrl();
          }
        })();
      }
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  // Pregătește automat token-ul de handoff o singură dată pentru utilizatorii autentificați
  // pe iOS în afara modului standalone (ca să meargă și direct din Share → Add to Home Screen).
  useEffect(() => {
    if (!auth || !platform.isIos || platform.isStandalone) return;

    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      if (!fbUser) {
        const hadPrepared = Boolean(
          handoffPreparedForUidRef.current || activeHandoffTokenRef.current
        );
        handoffPreparedForUidRef.current = null;
        activeHandoffTokenRef.current = null;
        if (hadPrepared || new URLSearchParams(window.location.search).has('pwa_handoff')) {
          void clearIosPwaHandoff();
        }
        return;
      }

      if (handoffPreparedForUidRef.current === fbUser.uid) return;
      handoffPreparedForUidRef.current = fbUser.uid;

      void prepareIosPwaHandoff().then((token) => {
        if (token) {
          activeHandoffTokenRef.current = token;
        } else {
          handoffPreparedForUidRef.current = null;
        }
      });
    });

    return () => unsubscribe();
  }, [platform.isIos, platform.isStandalone]);

  // Păstrează token-ul deja generat în bara de adrese și manifest la navigarea client-side pe iOS
  // fără a regenera un nou token pe server; dacă pregătirea anterioară a eșuat, reîncearcă.
  useEffect(() => {
    if (!platform.isIos || platform.isStandalone) return;
    if (activeHandoffTokenRef.current) {
      applyIosHandoffToUrlAndManifest(activeHandoffTokenRef.current);
      return;
    }
    const uid = auth?.currentUser?.uid;
    if (uid && handoffPreparedForUidRef.current !== uid) {
      handoffPreparedForUidRef.current = uid;
      void prepareIosPwaHandoff().then((token) => {
        if (token) {
          activeHandoffTokenRef.current = token;
        } else {
          handoffPreparedForUidRef.current = null;
        }
      });
    }
  }, [pathname, platform.isIos, platform.isStandalone]);

  const promptNativeInstall = useCallback(async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      return choice.outcome === 'accepted';
    } catch {
      return false;
    }
  }, [deferredPrompt]);

  return (
    <PwaInstallContext.Provider
      value={{
        platform,
        canInstallNatively: Boolean(deferredPrompt),
        promptNativeInstall,
        openedFromIosHandoff,
        clearIosHandoffFlag: () => setOpenedFromIosHandoff(false),
        notificationModalOpen,
        openNotificationModal: () => setNotificationModalOpen(true),
        closeNotificationModal: () => setNotificationModalOpen(false),
      }}
    >
      {children}
    </PwaInstallContext.Provider>
  );
}

export function usePwaInstall(): PwaInstallContextValue {
  const ctx = useContext(PwaInstallContext);
  if (!ctx) {
    throw new Error('usePwaInstall must be used within PwaInstallProvider');
  }
  return ctx;
}
