'use client';

import React, { useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { isAndroidWebViewOrNative, shouldDeferNativeFacebookReload } from '@/lib/capacitor';

export function PwaRegister() {
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [hasNewBuild, setHasNewBuild] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Inside the native Android app (Capacitor WebView loading https://zoona.ro) the
    // service worker is not needed and can turn navigations/images into WebView error
    // pages. Remove any existing registration and its caches, and never register one.
    if (isAndroidWebViewOrNative()) {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => Promise.all(regs.map((r) => r.unregister())))
          .catch(() => {});
      }
      if ('caches' in window) {
        caches
          .keys()
          .then((keys) =>
            Promise.all(keys.filter((k) => k.startsWith('zoona-')).map((k) => caches.delete(k)))
          )
          .catch(() => {});
      }
      return;
    }

    let refreshing = false;
    let hadController = 'serviceWorker' in navigator && Boolean(navigator.serviceWorker.controller);
    const onControllerChange = () => {
      if (refreshing) return;
      // The first service worker taking control does not require reloading the current page.
      if (!hadController) {
        hadController = true;
        return;
      }
      if (new URLSearchParams(window.location.search).has('pwa_handoff')) return;
      if (shouldDeferNativeFacebookReload()) {
        // Keep the current page after returning from native Facebook login.
        setHasNewBuild(true);
        setDismissed(false);
        return;
      }
      refreshing = true;
      window.location.reload();
    };

    const hasSw = 'serviceWorker' in navigator;
    if (hasSw) {
      navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    }

    let regRef: ServiceWorkerRegistration | null = null;

    const trackInstalling = (worker: ServiceWorker) => {
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) {
          setWaitingWorker(worker);
          setDismissed(false);
        }
      });
    };

    const register = async () => {
      if (!hasSw) return;
      try {
        const registration = await navigator.serviceWorker.register('/sw.js', {
          scope: '/',
          updateViaCache: 'none',
        });
        regRef = registration;
        registration.update().catch(() => {});

        if (registration.waiting && navigator.serviceWorker.controller) {
          setWaitingWorker(registration.waiting);
        }

        registration.addEventListener('updatefound', () => {
          if (registration.installing) {
            trackInstalling(registration.installing);
          }
        });
      } catch {
        // Ignore registration errors in unsupported/private contexts
      }
    };

    const checkServerVersion = async () => {
      try {
        const res = await fetch('/api/version', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as { buildId?: string };
        const currentBuildId = process.env.NEXT_PUBLIC_BUILD_ID;
        if (data.buildId && currentBuildId && data.buildId !== currentBuildId) {
          setHasNewBuild(true);
          setDismissed(false);
        }
      } catch {
        // Ignore transient offline/network errors
      }
    };

    if (document.readyState === 'complete') {
      void register();
    } else {
      window.addEventListener('load', () => void register(), { once: true });
    }
    void checkServerVersion();

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        regRef?.update().catch(() => {});
        void checkServerVersion();
      }
    };
    const onFocus = () => {
      regRef?.update().catch(() => {});
      void checkServerVersion();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', onFocus);
    const intervalId = window.setInterval(() => {
      void checkServerVersion();
    }, 3 * 60 * 1000);

    return () => {
      if (hasSw) {
        navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      }
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', onFocus);
      window.clearInterval(intervalId);
    };
  }, []);

  const handleUpdate = async () => {
    if (typeof window !== 'undefined' && 'caches' in window) {
      try {
        const keys = await caches.keys();
        await Promise.all(
          keys.filter((k) => k.startsWith('zoona-pwa-')).map((k) => caches.delete(k))
        );
      } catch {
        // Ignore cache cleanup errors
      }
    }
    if (waitingWorker) {
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
      window.setTimeout(() => {
        window.location.reload();
      }, 500);
      return;
    }
    window.location.reload();
  };

  if ((!waitingWorker && !hasNewBuild) || dismissed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-1/2 z-[100] flex w-[calc(100%-24px)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border border-[var(--primary)]/30 bg-[#0F172A] px-4 py-3 text-white shadow-2xl md:bottom-6"
    >
      <button
        type="button"
        onClick={handleUpdate}
        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--primary)] text-white">
          <RefreshCw className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-bold text-white">Versiune nouă disponibilă</p>
          <p className="truncate text-[11px] text-slate-300">
            Apasă aici pentru a actualiza aplicația
          </p>
        </div>
      </button>

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={handleUpdate}
          className="rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[var(--accent-hover)]"
        >
          Update
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Închide"
          className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
