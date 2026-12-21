'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { signInWithCustomToken } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { detectDevicePlatform, type DevicePlatformInfo } from '@/lib/pwa-notifications-client';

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

const PwaInstallContext = createContext<PwaInstallContextValue | null>(null);

export function PwaInstallProvider({ children }: { children: React.ReactNode }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [platform, setPlatform] = useState<DevicePlatformInfo>(() => ({
    isIos: false,
    isIosSafari: false,
    isAndroid: false,
    isStandalone: false,
    deviceLabel: 'Browser',
  }));
  const [openedFromIosHandoff, setOpenedFromIosHandoff] = useState(false);
  const [notificationModalOpen, setNotificationModalOpen] = useState(false);

  useEffect(() => {
    setPlatform(detectDevicePlatform());

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setPlatform(detectDevicePlatform());
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    // iOS PWA automatic session handoff (?pwa_handoff=<token>)
    const params = new URLSearchParams(window.location.search);
    const handoffToken = params.get('pwa_handoff');
    if (handoffToken) {
      params.delete('pwa_handoff');
      const cleanUrl = `${window.location.pathname}${
        params.toString() ? `?${params.toString()}` : ''
      }${window.location.hash}`;
      window.history.replaceState({}, '', cleanUrl);

      fetch('/api/auth/pwa-exchange', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: handoffToken }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then(async (data: { customToken?: string } | null) => {
          if (data?.customToken && auth) {
            await signInWithCustomToken(auth, data.customToken);
            setOpenedFromIosHandoff(true);
            setNotificationModalOpen(true);
          }
        })
        .catch(() => {
          // If expired or already used, existing IndexedDB session remains active silently
        });
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const promptNativeInstall = useCallback(async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      setPlatform(detectDevicePlatform());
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
