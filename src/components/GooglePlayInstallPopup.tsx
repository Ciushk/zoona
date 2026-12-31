'use client';

import React, { useEffect, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';
import { readCookieConsent } from '@/lib/analytics';
import styles from './GooglePlayInstallPopup.module.css';

const PLAY_URL = 'https://play.google.com/store/apps/details?id=ro.zoona.app';
const DISMISSED_KEY = 'zoona_gp_popup_dismissed_at';
const INSTALLED_KEY = 'zoona_gp_popup_installed';
const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;

type Phase = 'hidden' | 'open' | 'leaving';
let phase: Phase = 'hidden';
let chatOpen = false;
let requestCheck: (() => void) | null = null;
const listeners = new Set<() => void>();

function setPhase(next: Phase) {
  if (phase === next) return;
  phase = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setGooglePlayPopupChatOpen(open: boolean) {
  chatOpen = open;
  requestCheck?.();
}

function matches(path: string, base: string) {
  return path === base || path.startsWith(base + '/');
}

function isExcludedPath(path: string) {
  return [
    '/publica',
    '/editeaza',
    '/login',
    '/signin',
    '/signup',
    '/auth',
    '/autentificare',
    '/inregistrare',
  ].some((base) => matches(path, base));
}

function isVisible(el: Element | null): boolean {
  if (!el || el.getClientRects().length === 0) return false;
  const style = window.getComputedStyle(el);
  return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
}

interface CapacitorBridge {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  platform?: string;
}

function isEligibleBrowser(): boolean {
  const ua = navigator.userAgent || '';
  if (!/Android/i.test(ua) || /iPhone|iPad|iPod/i.test(ua)) return false;
  if (ua.includes('; wv)') || /\bwv\)/i.test(ua)) return false;
  try {
    const w = window as Window & { Capacitor?: CapacitorBridge; androidBridge?: unknown };
    const cap = w.Capacitor;
    if (cap?.isNativePlatform?.()) return false;
    if (cap && (cap.getPlatform?.() === 'android' || cap.platform === 'android')) return false;
    if (w.androidBridge) return false;
    if (/\bZoona(?:App|Android|Native)\b/i.test(ua)) return false;
  } catch {
    return false;
  }
  if (window.matchMedia('(display-mode: standalone)').matches) return false;
  if ((navigator as Navigator & { standalone?: boolean }).standalone === true) return false;
  return true;
}

const memory = new Map<string, string>();

function save(key: string, value: string) {
  memory.set(key, value);
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage may be unavailable; keep the choice for this session.
  }
}

function stored(key: string): string | null {
  let value: string | null = null;
  try {
    value = window.localStorage.getItem(key);
  } catch {
    // Ignore unavailable storage.
  }
  return value || memory.get(key) || null;
}

function isSuppressed(): boolean {
  if (stored(INSTALLED_KEY) === '1') return true;
  const dismissed = Number(stored(DISMISSED_KEY));
  return Number.isFinite(dismissed) && dismissed > 0 && Date.now() - dismissed < THIRTY_DAYS;
}

function track(name: string, params?: Record<string, string>) {
  try {
    if (readCookieConsent()?.analytics && typeof window.gtag === 'function') {
      window.gtag('event', name, params || {});
    }
  } catch {
    // Analytics is optional.
  }
}

export function GooglePlayInstallPopup() {
  const pathname = usePathname();
  const current = useSyncExternalStore<Phase>(subscribe, () => phase, () => 'hidden');
  const rootRef = useRef<HTMLElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const closedRef = useRef(false);
  const checkRef = useRef<(() => void) | null>(null);
  const dismissRef = useRef<(method: 'x' | 'later' | 'escape') => void>(() => undefined);

  const restoreFocus = () => {
    const root = rootRef.current;
    if (!root || !root.contains(document.activeElement)) return;
    const previous = restoreRef.current;
    if (previous && previous !== document.body && previous.isConnected && !root.contains(previous)) {
      previous.focus({ preventScroll: true });
    } else {
      (document.activeElement as HTMLElement | null)?.blur();
    }
  };

  useEffect(() => {
    const ua = navigator.userAgent || '';
    if (!/Android/i.test(ua) || /iPhone|iPad|iPod/i.test(ua)) return;

    let disposed = false;
    let consentStart: number | null = null;
    let waitedForConsent = false;
    let sessionConsent = false;
    let scrolled = false;
    let triggered = false;
    let relatedPending = false;
    let relatedInstalled = false;
    let shownTracked = false;
    let queued = 0;
    let relatedTimeout: number | undefined;
    closedRef.current = false;

    const nav = navigator as Navigator & {
      getInstalledRelatedApps?: () => Promise<Array<{ id?: string; platform?: string; url?: string }>>;
    };

    const updatePosition = () => {
      const root = rootRef.current;
      if (!root) return;
      let required = 0;
      document
        .querySelectorAll<HTMLElement>('nav.zoona-dock-mobile-pos, [data-zoona-bottom-bar]')
        .forEach((bar) => {
          if (!isVisible(bar)) return;
          const rect = bar.getBoundingClientRect();
          if (rect.height <= 0) return;
          required = Math.max(required, Math.ceil(window.innerHeight - rect.top + 12));
        });
      const previousBottom = root.style.bottom;
      root.style.bottom = '';
      const defaultBottom = parseFloat(window.getComputedStyle(root).bottom) || 82;
      const nextBottom = required > defaultBottom + 1 ? required + 'px' : '';
      root.style.bottom = nextBottom === previousBottom ? previousBottom : nextBottom;
      root.style.maxHeight =
        'calc(100dvh - ' + (nextBottom ? required : defaultBottom) + 'px - 12px)';
    };

    const hideTemporarily = () => {
      if (phase === 'hidden') return;
      restoreFocus();
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setPhase('hidden');
    };

    const check = () => {
      if (disposed) return;
      const now = performance.now();

      const cookieOpen =
        isVisible(document.getElementById('cookie-consent-banner')) ||
        isVisible(document.getElementById('cookie-modal-title'));
      const consent = (sessionConsent || readCookieConsent() !== null) && !cookieOpen;

      if (!consent) {
        consentStart = null;
        waitedForConsent = true;
        scrolled = false;
        triggered = false;
        hideTemporarily();
        return;
      }
      if (consentStart === null) {
        consentStart = waitedForConsent ? now : 0;
      }

      if (closedRef.current) {
        if (phase === 'open') hideTemporarily();
        return;
      }
      if (isSuppressed() || relatedInstalled || !isEligibleBrowser()) {
        hideTemporarily();
        return;
      }

      const elapsed = now - consentStart;
      if (elapsed >= 8000 || (scrolled && elapsed >= 3000 && now >= 3000)) {
        triggered = true;
      }

      const path = window.location.pathname || '/';
      let excluded = isExcludedPath(path);
      if (matches(path, '/mesaje')) {
        const params = new URLSearchParams(window.location.search);
        if (chatOpen || params.get('conv') || params.get('c')) excluded = true;
      }
      if (Array.from(document.querySelectorAll('[data-zoona-auth]')).some(isVisible)) {
        excluded = true;
      }

      if (excluded) {
        hideTemporarily();
        return;
      }

      if (triggered && now >= 3000 && !relatedPending && phase === 'hidden') {
        setPhase('open');
        if (!shownTracked) {
          shownTracked = true;
          track('gp_popup_shown');
        }
        window.requestAnimationFrame(() => {
          if (!disposed) updatePosition();
        });
      }
      if (phase !== 'hidden') updatePosition();
    };

    const schedule = () => {
      if (disposed || queued) return;
      queued = window.setTimeout(() => {
        queued = 0;
        check();
      }, 0);
    };

    const onScroll = (event: Event) => {
      if (consentStart === null || scrolled) return;
      if (rootRef.current && event.target instanceof Node && rootRef.current.contains(event.target)) {
        return;
      }
      if (event.type === 'keydown') {
        const key = (event as KeyboardEvent).key;
        const target = event.target as HTMLElement | null;
        if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) {
          return;
        }
        if (!['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(key)) {
          return;
        }
      }
      scrolled = true;
      schedule();
    };

    const onConsent = () => {
      sessionConsent = true;
      schedule();
    };

    let lastOutsideFocus: HTMLElement | null =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const onFocus = (event: FocusEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      const root = rootRef.current;
      if (!root || !root.contains(target)) {
        lastOutsideFocus = target;
        return;
      }
      const from = event.relatedTarget;
      if (from instanceof Node && root.contains(from)) return;
      restoreRef.current =
        from instanceof HTMLElement && from !== document.body ? from : lastOutsideFocus;
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || phase !== 'open') return;
      // Let an open modal handle Escape for itself.
      const modals = Array.from(document.querySelectorAll('[aria-modal="true"]'));
      if (modals.some(isVisible)) return;
      dismissRef.current('escape');
    };

    const interval = window.setInterval(check, 250);
    const observer = new MutationObserver((records) => {
      const selector = '#cookie-consent-banner, #cookie-modal-title, [data-zoona-auth]';
      for (const record of records) {
        const nodes = Array.from(record.addedNodes).concat(Array.from(record.removedNodes));
        for (const node of nodes) {
          if (!(node instanceof HTMLElement) || rootRef.current?.contains(node)) continue;
          if (node.matches(selector) || node.querySelector(selector)) {
            schedule();
            return;
          }
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });

    const onChat = (event: Event) => {
      chatOpen = Boolean((event as CustomEvent<{ open?: boolean }>).detail?.open);
      check();
    };

    checkRef.current = check;
    requestCheck = schedule;

    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    window.addEventListener('wheel', onScroll, { passive: true });
    window.addEventListener('touchmove', onScroll, { passive: true });
    window.addEventListener('keydown', onScroll);
    document.addEventListener('keydown', onKey);
    window.addEventListener('zoona:cookie-consent-updated', onConsent);
    window.addEventListener('zoona:mesaje-chat-open', onChat);
    window.addEventListener('storage', schedule);
    window.addEventListener('popstate', schedule);
    window.addEventListener('resize', schedule);
    document.addEventListener('focusin', onFocus);

    if (typeof nav.getInstalledRelatedApps === 'function') {
      relatedPending = true;
      relatedTimeout = window.setTimeout(() => {
        relatedPending = false;
        schedule();
      }, 1500);
      try {
        nav.getInstalledRelatedApps()
          .then((apps) => {
            relatedInstalled =
              Array.isArray(apps) &&
              apps.some(
                (app) =>
                  app.id === 'ro.zoona.app' || Boolean(app.url?.includes('id=ro.zoona.app'))
              );
          })
          .catch(() => undefined)
          .then(() => {
            relatedPending = false;
            schedule();
          });
      } catch {
        relatedPending = false;
      }
    }

    check();

    return () => {
      disposed = true;
      window.clearInterval(interval);
      if (queued) window.clearTimeout(queued);
      if (relatedTimeout !== undefined) window.clearTimeout(relatedTimeout);
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
      observer.disconnect();
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('wheel', onScroll);
      window.removeEventListener('touchmove', onScroll);
      window.removeEventListener('keydown', onScroll);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('zoona:cookie-consent-updated', onConsent);
      window.removeEventListener('zoona:mesaje-chat-open', onChat);
      window.removeEventListener('storage', schedule);
      window.removeEventListener('popstate', schedule);
      window.removeEventListener('resize', schedule);
      document.removeEventListener('focusin', onFocus);
      checkRef.current = null;
      requestCheck = null;
      setPhase('hidden');
    };
  }, []);

  useEffect(() => {
    checkRef.current?.();
  }, [pathname]);

  const close = () => {
    if (closedRef.current) return;
    closedRef.current = true;
    restoreFocus();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setPhase('hidden');
      return;
    }
    setPhase('leaving');
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setPhase('hidden');
    }, 180);
  };

  const dismiss = (method: 'x' | 'later' | 'escape') => {
    if (closedRef.current) return;
    save(DISMISSED_KEY, String(Date.now()));
    track('gp_popup_dismiss', { method });
    close();
  };

  const install = (source: 'button' | 'badge') => {
    save(INSTALLED_KEY, '1');
    track('gp_popup_install_click', { source });
    close();
  };

  useEffect(() => {
    dismissRef.current = dismiss;
  });

  if (
    current === 'hidden' ||
    isExcludedPath(pathname || '/') ||
    typeof document === 'undefined'
  ) {
    return null;
  }

  return createPortal(
    <aside
      ref={rootRef}
      className={styles.popup + (current === 'leaving' ? ' ' + styles.leaving : '')}
      role="dialog"
      aria-modal="false"
      aria-labelledby="zoona-gp-title"
      aria-describedby="zoona-gp-sub"
      id="zoona-google-play-popup"
    >
      <div className={styles.head}>
        {/* eslint-disable @next/next/no-img-element */}
        <img
          className={styles.icon}
          src="/app-popup/zoona-app-icon-512x512.png"
          width={54}
          height={54}
          alt=""
        />
        <h2 className={styles.title} id="zoona-gp-title">
          Acum ne găsești și pe Google Play
        </h2>
        <button
          type="button"
          className={styles.close}
          aria-label="Închide"
          onClick={() => dismiss('x')}
        >
          <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path
              d="M5 5l10 10M15 5L5 15"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </div>
      <p className={styles.sub} id="zoona-gp-sub">
        Publici anunțuri și primești notificări la mesaje.
      </p>
      <a
        className={styles.cta}
        href={PLAY_URL}
        target="_blank"
        rel="noopener"
        onClick={() => install('button')}
        onAuxClick={(e) => {
          if (e.button === 1) install('button');
        }}
      >
        Instalează aplicația
      </a>
      <a
        className={styles.badge}
        href={PLAY_URL}
        target="_blank"
        rel="noopener"
        aria-label="Descarcă de pe Google Play"
        onClick={() => install('badge')}
        onAuxClick={(e) => {
          if (e.button === 1) install('badge');
        }}
      >
        <img
          src="/app-popup/ro_badge_web_generic.png"
          width={145}
          height={56}
          alt="Descarcă de pe Google Play"
        />
        {/* eslint-enable @next/next/no-img-element */}
      </a>
      <button type="button" className={styles.later} onClick={() => dismiss('later')}>
        <span>Nu acum</span>
      </button>
    </aside>,
    document.body
  );
}
