'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Heart, Loader2, MessageCircle, Phone, X } from 'lucide-react';
import { FullscreenZoomImage } from './FullscreenZoomImage';

export interface GalleryImage {
  id: string;
  url: string;
  thumbUrl?: string;
  alt?: string;
}

export interface ListingGalleryDesktopContact {
  price: ReactNode;
  title: string;
  locality: string;
  fav: boolean;
  onToggleFavorite: () => void;
  /** Phone contact available (not hidePhone, seller has a number). */
  phoneAvailable: boolean;
  phoneRevealed: boolean;
  revealedNumber: string | null;
  revealingPhone: boolean;
  onRevealPhone: () => void;
  phoneAuthPrompt: boolean;
  onOpenAuth: () => void;
  phoneRevealError: { message: string; code?: string } | null;
  onMessage: () => void;
  messageLabel: string;
  unavailable: boolean;
}

interface ListingGalleryProps {
  images: GalleryImage[];
  index: number;
  onIndexChange: (next: number | ((i: number) => number)) => void;
  onClose: () => void;
  listingTitle: string;
  zoomed: boolean;
  onToggleZoom: () => void;
  /** A dialog opened from the gallery (message / auth) is on top: suspend keys and trap. */
  suspended: boolean;
  callMenuOpen: boolean;
  onCloseCallMenu: () => void;
  mobileContact: ReactNode;
  desktop: ListingGalleryDesktopContact;
}

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

export function ListingGallery(props: ListingGalleryProps) {
  const {
    images,
    index,
    onIndexChange,
    onClose,
    listingTitle,
    zoomed,
    onToggleZoom,
    suspended,
    callMenuOpen,
    onCloseCallMenu,
    mobileContact,
    desktop,
  } = props;

  const rootRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const thumbsRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const tapTimerRef = useRef<number | null>(null);
  const [mounted, setMounted] = useState(false);
  const [chromeHidden, setChromeHidden] = useState(false);
  const [imgState, setImgState] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [slowLoad, setSlowLoad] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const count = images.length;
  const current = images[index] || images[0];

  // Captured during render, before the close button receives focus.
  const [trigger] = useState<HTMLElement | null>(() => {
    if (typeof document === 'undefined') return null;
    const a = document.activeElement as HTMLElement | null;
    if (a && a !== document.body && a !== document.documentElement) return a;
    return document.querySelector<HTMLElement>('[data-zoona-gallery-trigger]');
  });

  useEffect(() => {
    triggerRef.current = trigger;
    setMounted(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // History: Back (browser / Android) closes the gallery instead of leaving the listing.
  const pushedHistoryRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const marker = 'zoonaGallery';
    const already = Boolean((window.history.state as Record<string, unknown> | null)?.[marker]);
    if (!already) {
      try {
        window.history.pushState({ ...(window.history.state || {}), [marker]: true }, '');
      } catch {
        // ignore
      }
    }
    pushedHistoryRef.current = true;
    const onPop = () => {
      pushedHistoryRef.current = false;
      onCloseRef.current();
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      // Closed via X / Esc / other UI: drop the pushed entry without leaving the listing.
      // Deferred so React Strict Mode's mount/unmount/mount in development keeps the entry.
      window.setTimeout(() => {
        if (!pushedHistoryRef.current) return;
        if (document.querySelector('[data-zoona-gallery]')) return;
        pushedHistoryRef.current = false;
        if ((window.history.state as Record<string, unknown> | null)?.[marker]) {
          window.history.back();
        }
      }, 0);
    };
  }, []);

  // Lock background scroll is handled by the listing page. Mark <html> so overlays
  // opened from the gallery (auth) can stack above it.
  useEffect(() => {
    document.documentElement.classList.add('zoona-gallery-open');
    return () => document.documentElement.classList.remove('zoona-gallery-open');
  }, []);

  // Background inert while the gallery is open.
  useEffect(() => {
    if (!mounted) return;
    const root = rootRef.current;
    if (!root) return;
    const changed: Element[] = [];
    Array.from(document.body.children).forEach((el) => {
      if (el === root || el.contains(root)) return;
      if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE') return;
      if (!el.hasAttribute('inert')) {
        el.setAttribute('inert', '');
        changed.push(el);
      }
    });
    const t = window.setTimeout(() => closeRef.current?.focus({ preventScroll: true }), 0);
    return () => {
      window.clearTimeout(t);
      changed.forEach((el) => el.removeAttribute('inert'));
      const trigger = triggerRef.current;
      if (trigger && document.contains(trigger) && typeof trigger.focus === 'function') {
        trigger.focus({ preventScroll: true });
      }
    };
  }, [mounted]);

  const go = useCallback(
    (delta: number) => {
      if (count <= 1) return;
      onIndexChange((i) => (i + delta + count) % count);
    },
    [count, onIndexChange]
  );

  // Keyboard: Esc (bubbles first), arrows, Home/End, focus trap.
  useEffect(() => {
    if (!mounted) return;
    const onKey = (e: KeyboardEvent) => {
      const root = rootRef.current;
      if (!root) return;
      if (suspended) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (callMenuOpen) {
          onCloseCallMenu();
          const suna = root.querySelector<HTMLElement>('[data-zoona-gallery-contact] [aria-haspopup="menu"]');
          suna?.focus({ preventScroll: true });
          return;
        }
        onClose();
        return;
      }
      if (e.key === 'Tab') {
        const nodes = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
          (el) => !el.closest('[inert]') && el.offsetParent !== null && el.getAttribute('aria-hidden') !== 'true'
        );
        if (nodes.length === 0) {
          e.preventDefault();
          root.focus();
          return;
        }
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (!active || !root.contains(active)) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        } else if (e.shiftKey && (active === first || active === root)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        }
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (count <= 1) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Home' || e.key === 'End') {
        if (chromeHidden) setChromeHidden(false);
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        go(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        go(-1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        onIndexChange(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        onIndexChange(count - 1);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [mounted, suspended, callMenuOpen, onCloseCallMenu, onClose, go, count, onIndexChange, chromeHidden]);

  // Photo change: reset load state, show controls, keep active thumb in view.
  useEffect(() => {
    setImgState('loading');
    setSlowLoad(false);
    setChromeHidden(false);
    const t = window.setTimeout(() => setSlowLoad(true), 150);
    return () => window.clearTimeout(t);
  }, [index, retryKey]);

  useEffect(() => {
    const strip = thumbsRef.current;
    if (!strip) return;
    const active = strip.querySelector<HTMLElement>('[aria-current="true"]');
    if (!active) return;
    const left = active.offsetLeft - (strip.clientWidth - active.clientWidth) / 2;
    strip.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
  }, [index, mounted]);

  // Zoom hides the gallery controls (contact bar stays).
  useEffect(() => {
    if (zoomed) setChromeHidden(true);
  }, [zoomed]);

  const handleSingleTap = useCallback(() => {
    if (callMenuOpen) return;
    setChromeHidden((v) => !v);
  }, [callMenuOpen]);

  // Swipe between photos at 1x.
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  if (!mounted || !current) return null;

  const multi = count > 1;
  const chromeCls = chromeHidden
    ? 'zoona-gallery-chrome zoona-gallery-chrome-hidden'
    : 'zoona-gallery-chrome';

  const node = (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label="Galeria foto a anunțului"
      tabIndex={-1}
      data-zoona-gallery="true"
      data-chrome={chromeHidden ? 'hidden' : 'visible'}
      className="zoona-listing-gallery fixed inset-0 z-[100] flex h-[100vh] flex-col overflow-hidden bg-[#020617] text-white outline-none select-none"
      onMouseMove={() => {
        if (chromeHidden && !zoomed && window.matchMedia('(hover: hover)').matches) setChromeHidden(false);
      }}
      onFocusCapture={(e) => {
        const t = e.target as HTMLElement;
        if (chromeHidden && t !== rootRef.current && t.matches(':focus-visible')) setChromeHidden(false);
      }}
    >
      {/* Photo stage: fills the space above the contact area */}
      <div
        className="zoona-gallery-stage relative min-h-0 flex-1 touch-none overflow-hidden"
        onTouchStart={(e) => {
          if (zoomed || !multi || e.touches.length !== 1) {
            touchStart.current = null;
            return;
          }
          touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }}
        onTouchEnd={(e) => {
          const start = touchStart.current;
          touchStart.current = null;
          if (zoomed || !multi || !start || e.changedTouches.length === 0) return;
          const dx = e.changedTouches[0].clientX - start.x;
          const dy = e.changedTouches[0].clientY - start.y;
          if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
        }}
      >
        <div
          className="zoona-gallery-photo absolute inset-x-0"
          data-chrome={chromeHidden ? 'hidden' : 'visible'}
          data-thumbs={multi ? 'true' : 'false'}
        >
          {imgState !== 'error' && (
            <FullscreenZoomImage
              key={current.id + '-' + retryKey}
              src={current.url}
              alt={current.alt || listingTitle + ' — imaginea ' + (index + 1) + ' din ' + count}
              zoomed={zoomed}
              onToggleZoom={onToggleZoom}
              onSingleTap={handleSingleTap}
              onLoadState={setImgState}
            />
          )}
          {imgState === 'loading' && slowLoad && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
              <Loader2 className="h-7 w-7 animate-spin text-white/70 motion-reduce:animate-none" />
            </div>
          )}
          {imgState === 'error' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
              <p className="text-sm font-semibold text-white">Fotografia nu a putut fi încărcată</p>
              <button
                type="button"
                onClick={() => setRetryKey((k) => k + 1)}
                className="min-h-[44px] rounded-full border border-white/30 bg-white/10 px-5 text-sm font-bold text-white"
              >
                Încearcă din nou
              </button>
            </div>
          )}
        </div>

        {/* Arrows */}
        {multi && (
          <>
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label="Imaginea anterioară"
              inert={chromeHidden ? true : undefined}
              className={chromeCls + ' zoona-gallery-arrow absolute left-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 bg-black/60 text-white shadow-lg transition hover:bg-black/80 active:scale-95 lg:left-6 lg:h-12 lg:w-12'}
            >
              <ChevronLeft className="h-6 w-6 stroke-[2.5]" />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              aria-label="Imaginea următoare"
              inert={chromeHidden ? true : undefined}
              className={chromeCls + ' zoona-gallery-arrow absolute right-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 bg-black/60 text-white shadow-lg transition hover:bg-black/80 active:scale-95 lg:right-6 lg:h-12 lg:w-12'}
            >
              <ChevronRight className="h-6 w-6 stroke-[2.5]" />
            </button>
          </>
        )}

        {/* Thumbnails, overlaid at the bottom of the stage */}
        {multi && (
          <div
            inert={chromeHidden ? true : undefined}
            className={chromeCls + ' zoona-gallery-thumbs absolute inset-x-0 bottom-0 z-10 px-3'}
          >
            <div
              ref={thumbsRef}
              className="no-scrollbar mx-auto flex max-w-3xl touch-pan-x items-center gap-2 overflow-x-auto lg:justify-center"
            >
              {images.map((img, idx) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => onIndexChange(idx)}
                  aria-label={'Imaginea ' + (idx + 1) + ' din ' + count}
                  aria-current={idx === index ? 'true' : undefined}
                  className={
                    'zoona-gallery-thumb shrink-0 overflow-hidden rounded-[10px] border-2 transition-opacity duration-200 motion-reduce:transition-none ' +
                    (idx === index ? 'border-[#60A5FA] opacity-100' : 'border-transparent opacity-55 hover:opacity-90')
                  }
                >
                  <img
                    src={img.thumbUrl || img.url}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Top bar (overlay) */}
      <div
        inert={chromeHidden ? true : undefined}
        className={
          chromeCls +
          ' zoona-gallery-top absolute inset-x-0 top-0 z-20 flex items-start justify-between px-4 pt-[calc(0.75rem+env(safe-area-inset-top,0px))] lg:px-6'
        }
      >
        <span
          aria-live="polite"
          aria-label={'Imaginea ' + (index + 1) + ' din ' + count}
          className="mt-2 text-[14px] font-semibold text-white lg:mt-2.5"
        >
          {index + 1} / {count}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleZoom}
            aria-pressed={zoomed}
            aria-label={zoomed ? 'Micșorează imaginea' : 'Mărește imaginea'}
            title={zoomed ? 'Micșorează imaginea' : 'Mărește imaginea'}
            className="flex h-11 min-w-11 items-center justify-center rounded-full border border-white/[0.28] bg-[rgba(2,6,23,0.68)] px-3 text-sm font-bold text-white transition hover:bg-[rgba(2,6,23,0.85)]"
          >
            {zoomed ? '2×' : '1×'}
          </button>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Închide galeria"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-white/[0.28] bg-[rgba(2,6,23,0.68)] text-white transition hover:bg-[rgba(2,6,23,0.85)]"
          >
            <X className="h-6 w-6" />
          </button>
        </div>
      </div>

      {/* Reserved space for the contact bar */}
      <div className="zoona-gallery-contact-space shrink-0" aria-hidden="true" />

      {/* Mobile: the listing page contact bar, unchanged */}
      {mobileContact}

      {/* Desktop ≥1024: glass contact bar */}
      <div className="zoona-gallery-desktop-wrap pointer-events-none absolute inset-x-0 bottom-0 z-[6] hidden justify-center px-6 lg:flex">
        <div className="zoona-gallery-desktop-bar pointer-events-auto flex w-full max-w-[1200px] items-center gap-6">
          <div className="min-w-0 flex-1">
            <div className="zoona-gallery-price truncate text-[24px] font-bold leading-tight">{desktop.price}</div>
            <div className="zoona-gallery-title truncate text-[15px]" title={desktop.title + (desktop.locality ? ' · ' + desktop.locality : '')}>
              {desktop.title}
              {desktop.locality ? <span className="zoona-gallery-locality"> · {desktop.locality}</span> : null}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <button
              type="button"
              onClick={desktop.onToggleFavorite}
              aria-pressed={desktop.fav}
              aria-label={desktop.fav ? 'Scoate de la favorite' : 'Adaugă la favorite'}
              className="zoona-gallery-btn-secondary flex h-12 items-center justify-center gap-2 rounded-[14px] px-4 text-[15px] font-semibold"
            >
              <Heart className={'h-5 w-5 ' + (desktop.fav ? 'fill-[#EF4444] text-[#EF4444]' : '')} />
              <span>{desktop.fav ? 'Salvat' : 'Salvează'}</span>
            </button>

            {desktop.phoneAvailable &&
              (desktop.phoneRevealed && desktop.revealedNumber ? (
                <span className="zoona-gallery-phone flex h-12 select-text items-center gap-2 rounded-[14px] px-4 text-[15px] font-bold">
                  <Phone className="h-4 w-4 shrink-0" />
                  <span className="select-text whitespace-nowrap">{desktop.revealedNumber}</span>
                </span>
              ) : (
                <button
                  type="button"
                  disabled={desktop.revealingPhone || desktop.unavailable}
                  onClick={desktop.onRevealPhone}
                  className="zoona-gallery-btn-secondary flex h-12 items-center justify-center gap-2 rounded-[14px] px-4 text-[15px] font-semibold disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {desktop.revealingPhone ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                  ) : (
                    <Phone className="h-4 w-4 shrink-0" />
                  )}
                  <span>{desktop.revealingPhone ? 'Se verifică...' : 'Arată numărul de telefon'}</span>
                </button>
              ))}

            <button
              type="button"
              disabled={desktop.unavailable}
              onClick={desktop.onMessage}
              className="flex h-12 items-center justify-center gap-2 rounded-[14px] bg-[#2563EB] px-5 text-[15px] font-bold text-white shadow-sm transition hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <MessageCircle className="h-4 w-4 shrink-0" />
              <span>{desktop.messageLabel}</span>
            </button>
          </div>
          {desktop.phoneAvailable && desktop.phoneAuthPrompt && (
            <div className="zoona-gallery-auth absolute bottom-full right-6 mb-3 max-w-sm rounded-xl px-3 py-2.5 text-xs">
              <p className="font-semibold">Autentifică-te pentru a vedea numărul de telefon</p>
              <button
                type="button"
                onClick={desktop.onOpenAuth}
                className="mt-1.5 inline-flex min-h-[36px] items-center rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1D4ED8]"
              >
                Intră în cont
              </button>
            </div>
          )}
          {desktop.phoneAvailable && desktop.phoneRevealError && (
            <div role="alert" className="zoona-gallery-auth absolute bottom-full right-6 mb-3 max-w-sm rounded-xl px-3 py-2 text-xs font-medium">
              {desktop.phoneRevealError.message}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(node, document.body);
}
