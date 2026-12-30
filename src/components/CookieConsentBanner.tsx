'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Cookie, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';

const COOKIE_CONSENT_KEY = 'zoona_cookie_consent_v1';

interface CookiePreferences {
  necessary: true;
  functional: boolean;
  analytics: boolean;
  marketing: boolean;
  updatedAt: string;
}

export function CookieConsentBanner() {
  const [ready, setReady] = useState(false);
  const [showBanner, setShowBanner] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [functional, setFunctional] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const raw = window.localStorage.getItem(COOKIE_CONSENT_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<CookiePreferences>;
          setFunctional(Boolean(parsed.functional));
          setAnalytics(Boolean(parsed.analytics));
          setMarketing(Boolean(parsed.marketing));
          setShowBanner(false);
        } else {
          setShowBanner(true);
        }
      } catch {
        setShowBanner(true);
      } finally {
        setReady(true);
      }
    });

    const handleOpenSettings = () => {
      setShowModal(true);
    };

    window.addEventListener('zoona:open-cookie-settings', handleOpenSettings);
    return () => {
      cancelled = true;
      window.removeEventListener('zoona:open-cookie-settings', handleOpenSettings);
    };
  }, []);

  const savePreferences = (
    nextFunctional: boolean,
    nextAnalytics: boolean,
    nextMarketing: boolean = false
  ) => {
    const payload: CookiePreferences = {
      necessary: true,
      functional: nextFunctional,
      analytics: nextAnalytics,
      marketing: nextMarketing,
      updatedAt: new Date().toISOString(),
    };
    try {
      window.localStorage.setItem(COOKIE_CONSENT_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
    setFunctional(nextFunctional);
    setAnalytics(nextAnalytics);
    setMarketing(nextMarketing);
    setShowBanner(false);
    setShowModal(false);
    window.dispatchEvent(new Event('zoona:cookie-consent-updated'));
  };

  if (!ready) return null;

  return (
    <>
      {showBanner && !showModal && (
        <div
          id="cookie-consent-banner"
          role="region"
          aria-label="Preferințe cookies"
          className="fixed inset-x-3 bottom-20 z-[110] mx-auto max-w-4xl rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-2xl md:bottom-4 md:p-5"
        >
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)]">
                <Cookie className="h-4 w-4" />
              </span>
              <div className="text-xs leading-relaxed text-[var(--text-muted)] sm:text-sm">
                <p className="font-bold text-[var(--text)]">Preferințele tale de confidențialitate</p>
                <p className="mt-0.5">
                  Folosim stocare strict necesară pentru funcționarea Zoona și, doar cu acordul
                  tău, module funcționale, analiză de trafic (Google Analytics 4) și
                  de marketing/publicitate (Google Ads, Meta Pixel, TikTok Pixel) pentru măsurarea performanței și a campaniilor. Vezi{' '}
                  <Link href="/cookies" className="font-semibold text-[var(--primary)] hover:underline">
                    Politica de cookies
                  </Link>
                  .
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                id="cookie-btn-necessary"
                onClick={() => savePreferences(false, false, false)}
                className="min-h-[44px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2 text-xs font-bold text-[var(--text)] transition hover:border-[var(--primary)] sm:flex-none"
              >
                Doar necesare
              </button>
              <button
                type="button"
                id="cookie-btn-customize"
                onClick={() => setShowModal(true)}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-bold text-[var(--text)] transition hover:border-[var(--primary)] sm:flex-none"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Personalizează</span>
              </button>
              <button
                type="button"
                id="cookie-btn-accept-all"
                onClick={() => savePreferences(true, true, true)}
                className="min-h-[44px] flex-1 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#1D4ED8] sm:flex-none"
              >
                Acceptă toate
              </button>
            </div>
          </div>
        </div>
      )}

      {showModal && (
        <div
          className="fixed inset-0 z-[120] flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cookie-modal-title"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl sm:rounded-3xl sm:p-6">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2
                  id="cookie-modal-title"
                  className="font-heading text-lg font-extrabold text-[var(--text)]"
                >
                  Preferințe cookies și stocare locală
                </h2>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Alege ce categorii opționale permiți pe Zoona. Poți schimba oricând din Footer.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Închide"
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3">
              {/* Strict necesare */}
              <div className="flex items-start justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3.5">
                <div>
                  <p className="text-sm font-bold text-[var(--text)]">Strict necesare</p>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    Autentificare Firebase, temă Light/Dark, protecție anti-bot reCAPTCHA și
                    salvarea acestei alegeri.
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-[var(--success-bg)] px-2.5 py-1 text-[11px] font-bold text-[#047857]">
                  Mereu activ
                </span>
              </div>

              {/* Functionale */}
              <label className="flex cursor-pointer items-start justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
                <div>
                  <p className="text-sm font-bold text-[var(--text)]">Funcționale</p>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    Reține ultima locație aleasă (județ/oraș), moneda RON/EUR și schițele de
                    căutare.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={functional}
                  onChange={(e) => setFunctional(e.target.checked)}
                  className="mt-1 h-4 w-4 shrink-0 rounded accent-[var(--primary)]"
                />
              </label>

              {/* Analitice */}
              <label className="flex cursor-pointer items-start justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
                <div>
                  <p className="text-sm font-bold text-[var(--text)]">Analitice</p>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    Măsurare statistică agregată a traficului pentru îmbunătățirea platformei.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={analytics}
                  onChange={(e) => setAnalytics(e.target.checked)}
                  className="mt-1 h-4 w-4 shrink-0 rounded accent-[var(--primary)]"
                />
              </label>

              {/* Marketing / Publicitate */}
              <label className="flex cursor-pointer items-start justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
                <div>
                  <p className="text-sm font-bold text-[var(--text)]">Marketing & Publicitate</p>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    Permite măsurarea conversiilor și reclamele relevante (Google Ads, Meta Pixel),
                    doar cu acordul tău.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={marketing}
                  onChange={(e) => setMarketing(e.target.checked)}
                  className="mt-1 h-4 w-4 shrink-0 rounded accent-[var(--primary)]"
                />
              </label>
            </div>

            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => savePreferences(false, false, false)}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2.5 text-xs font-bold text-[var(--text)] transition hover:border-[var(--primary)]"
              >
                Doar necesare
              </button>
              <button
                type="button"
                onClick={() => savePreferences(true, true, true)}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2.5 text-xs font-bold text-[var(--text)] transition hover:border-[var(--primary)]"
              >
                Acceptă toate
              </button>
              <button
                type="button"
                onClick={() => savePreferences(functional, analytics, marketing)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--primary)] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[var(--primary-hover)]"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Salvează preferințele
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
