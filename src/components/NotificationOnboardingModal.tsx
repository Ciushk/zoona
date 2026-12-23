'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Download,
  Loader2,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { resolveNotificationPreferences } from '@/lib/notification-defaults';
import {
  getCurrentDevicePushEndpoint,
  isPushSupported,
  prepareIosPwaHandoff,
  subscribeCurrentDeviceToPush,
} from '@/lib/pwa-notifications-client';
import { useMarketplace } from './MarketplaceProvider';
import { usePwaInstall } from './PwaInstallProvider';

export function NotificationOnboardingModal() {
  const pathname = usePathname() || '/';
  const { currentUser, authModalOpen, updateUserProfile, showToast, appReady } = useMarketplace();
  const {
    platform,
    canInstallNatively,
    promptNativeInstall,
    openedFromIosHandoff,
    clearIosHandoffFlag,
    notificationModalOpen,
    closeNotificationModal,
  } = usePwaInstall();

  const [step, setStep] = useState<'ask' | 'ios_guide' | 'denied' | 'done'>('ask');
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [autoShownForUser, setAutoShownForUser] = useState<string | null>(null);
  const [hasSub, setHasSub] = useState(false);
  const [subChecked, setSubChecked] = useState(false);
  const [canAutoShowNow, setCanAutoShowNow] = useState(false);
  const silentSubscribedUidRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    void getCurrentDevicePushEndpoint().then((ep) => {
      if (!active) return;
      setHasSub(Boolean(ep));
      setSubChecked(true);
    });
    return () => {
      active = false;
    };
  }, [currentUser?.id]);

  // Silent background auto-subscribe in standalone PWA if permission is already granted but subscription is missing
  useEffect(() => {
    if (!currentUser || !platform.isStandalone || !subChecked || hasSub) return;
    if (!isPushSupported()) return;
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    if (silentSubscribedUidRef.current === currentUser.id) return;

    silentSubscribedUidRef.current = currentUser.id;
    void subscribeCurrentDeviceToPush().then((res) => {
      if (res.ok) {
        setHasSub(true);
      }
    });
  }, [currentUser, platform.isStandalone, subChecked, hasSub]);

  const isStandaloneEligiblePage =
    pathname === '/' ||
    pathname === '/anunturi' ||
    pathname.startsWith('/anunturi/') ||
    pathname === '/mesaje' ||
    pathname.startsWith('/mesaje/') ||
    pathname === '/favorite' ||
    pathname === '/cont' ||
    pathname.startsWith('/cont/');

  const isBrowsingPage =
    pathname === '/' ||
    pathname === '/anunturi' ||
    pathname.startsWith('/anunturi/');

  let browserDismissed = false;
  let pwaDismissed = false;
  if (currentUser && typeof window !== 'undefined') {
    try {
      browserDismissed =
        window.localStorage.getItem(`zoona_notif_prompt_dismissed_${currentUser.id}`) === '1';
      pwaDismissed =
        window.localStorage.getItem(`zoona_pwa_push_prompt_dismissed_${currentUser.id}`) === '1';
    } catch {
      browserDismissed = false;
      pwaDismissed = false;
    }
  }

  const pushPermission =
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';

  const eligibleForStandaloneAutoShow = Boolean(
    platform.isStandalone &&
      appReady &&
      subChecked &&
      isStandaloneEligiblePage &&
      currentUser &&
      !authModalOpen &&
      !hasSub &&
      isPushSupported() &&
      pushPermission === 'default' &&
      !pwaDismissed &&
      autoShownForUser !== currentUser.id
  );

  const eligibleForBrowserAutoShow = Boolean(
    !platform.isStandalone &&
      subChecked &&
      isBrowsingPage &&
      currentUser &&
      currentUser.onboardingCompleted === true &&
      !authModalOpen &&
      !currentUser.notificationPromptDismissedAt &&
      !browserDismissed &&
      !currentUser.notificationsMuted &&
      !hasSub &&
      autoShownForUser !== currentUser.id
  );

  const eligibleForAutoShow = eligibleForStandaloneAutoShow || eligibleForBrowserAutoShow;

  useEffect(() => {
    if (!eligibleForAutoShow) return;
    const delayMs = platform.isStandalone ? 1400 : 2500;
    const timer = window.setTimeout(() => {
      const otherDialog = document.querySelector(
        '[role="dialog"][aria-modal="true"]:not([aria-labelledby="notif-onboarding-title"])'
      );
      setCanAutoShowNow(!otherDialog);
    }, delayMs);
    return () => {
      window.clearTimeout(timer);
      queueMicrotask(() => setCanAutoShowNow(false));
    };
  }, [eligibleForAutoShow, pathname, platform.isStandalone]);

  const isOpen =
    notificationModalOpen || (eligibleForAutoShow && canAutoShowNow) || openedFromIosHandoff;

  if (!currentUser || !isOpen) return null;

  const dismissPrompt = async () => {
    setAutoShownForUser(currentUser.id);
    setCanAutoShowNow(false);
    clearIosHandoffFlag();
    closeNotificationModal();
    try {
      if (platform.isStandalone) {
        window.localStorage.setItem(`zoona_pwa_push_prompt_dismissed_${currentUser.id}`, '1');
      } else {
        window.localStorage.setItem(`zoona_notif_prompt_dismissed_${currentUser.id}`, '1');
      }
    } catch {
      // Ignore storage errors
    }
    if (!platform.isStandalone && !currentUser.notificationPromptDismissedAt) {
      await updateUserProfile({
        notificationPromptDismissedAt: new Date().toISOString(),
      }).catch(() => {});
    }
  };

  const handleActivate = async () => {
    setStatusMessage(null);

    if (typeof Notification !== 'undefined' && Notification.permission === 'denied') {
      setStep('denied');
      return;
    }

    // 1. iOS outside standalone PWA -> prepare handoff manifest + show 3-step Safari guide
    if (platform.isIos && !platform.isStandalone) {
      setBusy(true);
      await prepareIosPwaHandoff(true);
      setBusy(false);
      setStep('ios_guide');
      return;
    }

    // 2. Android / Windows / Standalone PWA: trigger native install if available, then subscribe to Push
    setBusy(true);
    try {
      if (!platform.isIos && !platform.isStandalone && canInstallNatively) {
        await promptNativeInstall();
      }

      if (!isPushSupported()) {
        setStatusMessage(
          'Browserul nu suportă Web Push aici. Vei primi notificările pe email.'
        );
        setStep('done');
        return;
      }

      const res = await subscribeCurrentDeviceToPush();
      if (res.permission === 'denied') {
        setStep('denied');
        return;
      }

      if (!res.ok) {
        setStatusMessage(
          res.error || 'Nu am putut activa notificările Push pe acest dispozitiv.'
        );
        return;
      }

      setHasSub(true);
      setAutoShownForUser(currentUser.id);
      setCanAutoShowNow(false);
      clearIosHandoffFlag();
      closeNotificationModal();
      try {
        window.localStorage.setItem(`zoona_pwa_push_prompt_dismissed_${currentUser.id}`, '1');
        window.localStorage.setItem(`zoona_notif_prompt_dismissed_${currentUser.id}`, '1');
      } catch {
        // Ignore storage errors
      }
      await updateUserProfile({
        notificationsMuted: false,
        notificationPreferences: resolveNotificationPreferences(currentUser.notificationPreferences),
        ...(currentUser.notificationPromptDismissedAt
          ? {}
          : { notificationPromptDismissedAt: new Date().toISOString() }),
      }).catch(() => {});
      showToast('Notificările au fost activate automat!');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="notif-onboarding-title"
    >
      <div className="max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl sm:max-w-md sm:rounded-3xl sm:p-6">
        <div className="flex items-start justify-between gap-2">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)]">
            <Bell className="h-5 w-5" />
          </span>
          <button
            type="button"
            onClick={() => void dismissPrompt()}
            aria-label="Închide"
            className="rounded-full p-1.5 text-[var(--text-subtle)] hover:bg-[var(--surface-muted)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {step === 'ask' && (
          <div className="mt-3">
            <h2
              id="notif-onboarding-title"
              className="font-heading text-lg font-extrabold text-[var(--text)]"
            >
              Notificări instant pe {platform.isIos ? 'iPhone' : 'dispozitivul tău'}
            </h2>
            <p className="mt-1.5 text-sm text-[var(--text-muted)]">
              Vrei să primești notificări instant pentru mesaje noi, căutări salvate și oferte?
            </p>

            {statusMessage && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{statusMessage}</span>
              </div>
            )}

            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                id="notif-onboarding-accept"
                disabled={busy}
                onClick={() => void handleActivate()}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-sm font-bold text-white transition hover:bg-[var(--primary-hover)] disabled:opacity-60"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Bell className="h-4 w-4" />
                )}
                <span>Da, activează</span>
              </button>
              <button
                type="button"
                id="notif-onboarding-dismiss"
                onClick={() => void dismissPrompt()}
                className="min-h-[44px] rounded-xl border border-[var(--border)] px-4 text-sm font-semibold text-[var(--text-muted)] hover:bg-[var(--surface-muted)]"
              >
                Nu acum
              </button>
            </div>
          </div>
        )}

        {step === 'ios_guide' && (
          <div className="mt-3 space-y-3.5">
            <h2 className="font-heading text-lg font-extrabold text-[var(--text)]">
              Instalează Zoona pe iPhone (3 pași)
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Pe iPhone / iPad (iOS 16.4+), notificările Push funcționează după ce adaugi aplicația
              pe ecranul principal. Contul tău rămâne logat automat!
            </p>

            <div className="space-y-2.5">
              <div className="flex items-start gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)]">
                  <Share className="h-4 w-4" />
                </span>
                <p className="text-xs text-[var(--text)]">
                  <strong>Pasul 1:</strong> Apasă butonul <strong>Partajare</strong> (pătratul cu
                  săgeată în sus) din bara de jos a browserului.
                </p>
              </div>
              <div className="flex items-start gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)]">
                  <PlusSquare className="h-4 w-4" />
                </span>
                <p className="text-xs text-[var(--text)]">
                  <strong>Pasul 2:</strong> Derulează și alege{' '}
                  <strong>„Adaugă la ecranul principal”</strong> (Add to Home Screen), apoi apasă{' '}
                  <strong>Adaugă</strong>.
                </p>
              </div>
              <div className="flex items-start gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)]/15 text-[var(--accent)]">
                  <Smartphone className="h-4 w-4" />
                </span>
                <p className="text-xs text-[var(--text)]">
                  <strong>Pasul 3:</strong> Deschide aplicația <strong>Zoona</strong> din iconița
                  nouă de pe ecran și apasă <strong>„Activează notificările”</strong>.
                </p>
              </div>
            </div>

            {!platform.isIosSafari && (
              <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                Sfat: Dacă nu vezi opțiunea „Adaugă la ecranul principal”, deschide acest link în{' '}
                <strong>Safari</strong> sau folosește meniul Share → Add to Home Screen.
              </p>
            )}

            <button
              type="button"
              onClick={() => void dismissPrompt()}
              className="min-h-[44px] w-full rounded-xl bg-[var(--primary)] text-sm font-bold text-white"
            >
              Am înțeles
            </button>
          </div>
        )}

        {step === 'denied' && (
          <div className="mt-3 space-y-3">
            <h2 className="font-heading text-lg font-extrabold text-[var(--text)]">
              Notificările sunt blocate în browser
            </h2>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              Ai blocat anterior permisiunea pentru notificări pe acest site. Pentru a le reactiva,
              intră în setările browserului (iconița lacăt/setări din bara de adrese) sau Setările
              telefonului → Notificări → Zoona și permite notificările.
            </p>
            <button
              type="button"
              onClick={() => void dismissPrompt()}
              className="min-h-[44px] w-full rounded-xl bg-[var(--primary)] text-sm font-bold text-white"
            >
              Am înțeles
            </button>
          </div>
        )}

        {step === 'done' && (
          <div className="mt-3 space-y-3">
            <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-5 w-5" />
              <h2 className="font-heading text-lg font-extrabold text-[var(--text)]">
                Ești pregătit!
              </h2>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              {statusMessage ||
                'Vei primi notificări instant chiar și când aplicația este închisă. Poți personaliza oricând categoriile din Contul meu → Notificări.'}
            </p>
            {!platform.isStandalone && !platform.isIos && !canInstallNatively && (
              <p className="flex items-center gap-1.5 rounded-xl bg-[var(--surface-muted)] px-3 py-2 text-[11px] text-[var(--text-muted)]">
                <Download className="h-3.5 w-3.5 shrink-0 text-[var(--primary)]" />
                <span>
                  Poți instala Zoona și ca aplicație din iconița de instalare din bara de adrese.
                </span>
              </p>
            )}
            <button
              type="button"
              onClick={() => void dismissPrompt()}
              className="min-h-[44px] w-full rounded-xl bg-[var(--primary)] text-sm font-bold text-white"
            >
              Continuă spre Zoona
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
