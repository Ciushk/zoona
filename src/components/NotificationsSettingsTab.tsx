'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { collection, deleteDoc, doc, getDocs } from 'firebase/firestore';
import {
  Bell,
  BellOff,
  CheckCircle2,
  Download,
  Loader2,
  Mail,
  Send,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { auth, db, isFirebaseConfigured } from '@/lib/firebase';
import {
  NOTIFICATION_CATEGORY_META,
  resolveNotificationPreferences,
} from '@/lib/notification-defaults';
import {
  getCurrentDevicePushEndpoint,
  isPushSupported,
  subscribeCurrentDeviceToPush,
  unsubscribeCurrentDeviceFromPush,
} from '@/lib/pwa-notifications-client';
import type { NotificationCategory, PushSubscriptionRecord } from '@/lib/types';
import { useMarketplace } from './MarketplaceProvider';
import { usePwaInstall } from './PwaInstallProvider';

export function NotificationsSettingsTab() {
  const { currentUser, updateUserProfile, showToast } = useMarketplace();
  const { platform, canInstallNatively, promptNativeInstall, openNotificationModal } =
    usePwaInstall();

  const [devices, setDevices] = useState<PushSubscriptionRecord[]>([]);
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [currentEndpoint, setCurrentEndpoint] = useState<string | null>(null);
  const [pushBusy, setPushBusy] = useState(false);

  const [emailInput, setEmailInput] = useState(
    currentUser?.notificationEmail || currentUser?.email || ''
  );
  const [savingEmail, setSavingEmail] = useState(false);

  const [testBusy, setTestBusy] = useState<'push' | 'email' | null>(null);
  const [testNotice, setTestNotice] = useState<string | null>(null);

  const loadDevices = useCallback(async () => {
    const endpoint = await getCurrentDevicePushEndpoint();
    setCurrentEndpoint(endpoint);

    if (!currentUser || !isFirebaseConfigured || !db) return;
    setLoadingDevices(true);
    try {
      const snap = await getDocs(
        collection(db, 'users', currentUser.id, 'pushSubscriptions')
      );
      setDevices(snap.docs.map((d) => d.data() as PushSubscriptionRecord));
    } catch {
      // ignore read error
    } finally {
      setLoadingDevices(false);
    }
  }, [currentUser]);

  useEffect(() => {
    setEmailInput(currentUser?.notificationEmail || currentUser?.email || '');
    void loadDevices();
  }, [currentUser?.id, currentUser?.notificationEmail, currentUser?.email, loadDevices]);

  if (!currentUser) return null;

  const isMuted = Boolean(currentUser.notificationsMuted);
  const emailGlobalOn = currentUser.emailNotificationsEnabled !== false;
  const prefs = resolveNotificationPreferences(currentUser.notificationPreferences);

  const handleToggleGlobalMute = async () => {
    const nextMuted = !isMuted;
    if (nextMuted) {
      await unsubscribeCurrentDeviceFromPush();
      setCurrentEndpoint(null);
    }
    await updateUserProfile({ notificationsMuted: nextMuted });
    void loadDevices();
  };

  const handleActivateThisDevice = async () => {
    if (platform.isIos && !platform.isStandalone) {
      openNotificationModal();
      return;
    }
    setPushBusy(true);
    try {
      if (!platform.isIos && !platform.isStandalone && canInstallNatively) {
        await promptNativeInstall();
      }
      const res = await subscribeCurrentDeviceToPush();
      if (!res.ok) {
        showToast(res.error || 'Nu am putut activa notificările Push.');
        if (res.permission === 'denied') {
          openNotificationModal();
        }
        return;
      }
      if (isMuted) {
        await updateUserProfile({ notificationsMuted: false });
      }
      showToast('Notificările Push sunt active pe acest dispozitiv!');
      await loadDevices();
    } finally {
      setPushBusy(false);
    }
  };

  const handleRemoveDevice = async (subId: string, endpoint: string) => {
    if (endpoint === currentEndpoint) {
      await unsubscribeCurrentDeviceFromPush();
      setCurrentEndpoint(null);
    } else if (isFirebaseConfigured && db) {
      await deleteDoc(doc(db, 'users', currentUser.id, 'pushSubscriptions', subId)).catch(
        () => {}
      );
    }
    setDevices((prev) => prev.filter((d) => d.id !== subId));
    showToast('Dispozitiv eliminat.');
  };

  const handleSaveEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = emailInput.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      showToast('Introdu o adresă de email validă.');
      return;
    }
    setSavingEmail(true);
    try {
      await updateUserProfile({ notificationEmail: cleaned });
      showToast('Adresa de email pentru notificări a fost salvată.');
    } finally {
      setSavingEmail(false);
    }
  };

  const handleToggleCategory = async (
    category: NotificationCategory,
    channel: 'push' | 'email'
  ) => {
    const nextPrefs = {
      ...prefs,
      [category]: {
        ...prefs[category],
        [channel]: !prefs[category][channel],
      },
    };
    await updateUserProfile({ notificationPreferences: nextPrefs });
  };

  const handleSendTest = async (channel: 'push' | 'email') => {
    const token = await auth?.currentUser?.getIdToken().catch(() => null);
    if (!token) {
      showToast('Autentifică-te din nou pentru a testa notificările.');
      return;
    }
    setTestBusy(channel);
    setTestNotice(null);
    try {
      const res = await fetch('/api/notifications/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ channel }),
      });
      const data = (await res.json()) as {
        pushMessage?: string;
        emailMessage?: string;
        error?: string;
      };
      if (!res.ok) {
        setTestNotice(data.error || 'Nu am putut trimite notificarea de test.');
        return;
      }
      setTestNotice(
        channel === 'push'
          ? data.pushMessage || 'Test Push procesat.'
          : data.emailMessage || 'Test Email procesat.'
      );
    } catch {
      setTestNotice('Eroare de rețea la trimiterea notificării de test.');
    } finally {
      setTestBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Global Mute */}
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="flex items-start gap-3">
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              isMuted
                ? 'bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300'
                : 'bg-[var(--primary-soft)] text-[var(--primary)]'
            }`}
          >
            {isMuted ? <BellOff className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
          </span>
          <div>
            <p className="text-sm font-bold text-[var(--text)]">Oprește toate notificările</p>
            <p className="text-xs text-[var(--text-muted)]">
              Dezactivează rapid toate alertele Push și Email din contul tău.
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          id="notif-global-mute-switch"
          aria-checked={isMuted}
          onClick={() => void handleToggleGlobalMute()}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
            isMuted ? 'bg-rose-600' : 'bg-slate-300 dark:bg-slate-700'
          }`}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
              isMuted ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      {/* Current Device Push & Connected Devices */}
      <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)]">
              <Smartphone className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-bold text-[var(--text)]">
                Dispozitiv curent ({platform.deviceLabel})
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                {currentEndpoint
                  ? 'Notificările Push sunt active pe acest dispozitiv.'
                  : !isPushSupported() && !platform.isIos
                  ? 'Browserul curent nu suportă Web Push.'
                  : 'Notificările Push nu sunt activate pe acest dispozitiv.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {!currentEndpoint && (
              <button
                type="button"
                id="notif-activate-device-btn"
                disabled={pushBusy}
                onClick={() => void handleActivateThisDevice()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[var(--primary-hover)] disabled:opacity-60"
              >
                {pushBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Bell className="h-3.5 w-3.5" />
                )}
                <span>Activează pe acest dispozitiv</span>
              </button>
            )}
            {!platform.isStandalone && (canInstallNatively || platform.isIos) && (
              <button
                type="button"
                onClick={() =>
                  platform.isIos ? openNotificationModal() : void promptNativeInstall()
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-xs font-bold text-[var(--text)] hover:border-[var(--primary)]"
              >
                <Download className="h-3.5 w-3.5 text-[var(--primary)]" />
                <span>Instalează aplicația</span>
              </button>
            )}
          </div>
        </div>

        {/* Connected Devices List */}
        <div className="border-t border-[var(--border)] pt-3">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-[var(--text-subtle)]">
            Dispozitive conectate ({devices.length})
          </p>
          {loadingDevices ? (
            <p className="text-xs text-[var(--text-muted)]">Se încarcă dispozitivele...</p>
          ) : devices.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              Niciun dispozitiv conectat încă pentru notificări Push.
            </p>
          ) : (
            <div className="space-y-2">
              {devices.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/60 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[var(--text)]">
                      {d.deviceLabel}
                      {d.endpoint === currentEndpoint && (
                        <span className="ml-1.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          Acest dispozitiv
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-[var(--text-subtle)]">
                      Activ din {new Date(d.createdAt).toLocaleDateString('ro-RO', { timeZone: 'Europe/Bucharest' })}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRemoveDevice(d.id, d.endpoint)}
                    aria-label="Elimină dispozitivul"
                    className="rounded-lg p-1.5 text-[var(--danger)] hover:bg-[var(--danger-bg)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Email for Notifications */}
      <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)]">
              <Mail className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-bold text-[var(--text)]">
                Activează notificările prin email
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Primești alerte importante și rezumate pe adresa ta de email.
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            id="notif-email-global-switch"
            aria-checked={emailGlobalOn}
            onClick={() =>
              void updateUserProfile({ emailNotificationsEnabled: !emailGlobalOn })
            }
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
              emailGlobalOn ? 'bg-[var(--primary)]' : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                emailGlobalOn ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <form onSubmit={handleSaveEmail} className="flex flex-col gap-2 sm:flex-row">
          <input
            type="email"
            id="notif-email-input"
            value={emailInput}
            onChange={(e) => setEmailInput(e.target.value)}
            placeholder="email@exemplu.ro"
            className="min-h-[42px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-sm text-[var(--text)]"
          />
          <button
            type="submit"
            disabled={savingEmail}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-xs font-bold text-white hover:bg-[var(--primary-hover)] disabled:opacity-60"
          >
            {savingEmail ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" />
            )}
            <span>Salvează emailul</span>
          </button>
        </form>
      </div>

      {/* Granular Preferences */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h3 className="font-heading text-sm font-extrabold text-[var(--text)]">
          Preferințe pe categorii
        </h3>
        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
          Alege separat pentru fiecare tip de alertă dacă vrei Push și/sau Email.
        </p>

        <div className="mt-3 divide-y divide-[var(--border)]">
          {NOTIFICATION_CATEGORY_META.filter(
            (cat) => !cat.businessOnly || currentUser.accountType === 'business' || Boolean(currentUser.businessProfile)
          ).map((cat) => {
            const val = prefs[cat.key];
            return (
              <div
                key={cat.key}
                className="flex flex-col gap-2.5 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[var(--text)] sm:text-sm">{cat.label}</p>
                  <p className="text-[11px] text-[var(--text-muted)]">{cat.description}</p>
                </div>

                <div className="flex shrink-0 items-center gap-4">
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
                    <input
                      type="checkbox"
                      checked={val.push}
                      disabled={isMuted}
                      onChange={() => void handleToggleCategory(cat.key, 'push')}
                      className="h-4 w-4 accent-[var(--primary)]"
                    />
                    <span>Push</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
                    <input
                      type="checkbox"
                      checked={val.email}
                      disabled={isMuted || !emailGlobalOn}
                      onChange={() => void handleToggleCategory(cat.key, 'email')}
                      className="h-4 w-4 accent-[var(--primary)]"
                    />
                    <span>Email</span>
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Test Notifications */}
      <div className="space-y-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <p className="text-xs font-bold text-[var(--text)]">Verifică livrarea notificărilor</p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            id="notif-test-push-btn"
            disabled={testBusy !== null}
            onClick={() => void handleSendTest('push')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2 text-xs font-bold text-[var(--text)] hover:border-[var(--primary)] disabled:opacity-60"
          >
            {testBusy === 'push' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5 text-[var(--primary)]" />
            )}
            <span>Trimite notificare Push de test</span>
          </button>
          <button
            type="button"
            id="notif-test-email-btn"
            disabled={testBusy !== null}
            onClick={() => void handleSendTest('email')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2 text-xs font-bold text-[var(--text)] hover:border-[var(--primary)] disabled:opacity-60"
          >
            {testBusy === 'email' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Mail className="h-3.5 w-3.5 text-[var(--accent)]" />
            )}
            <span>Trimite Email de test</span>
          </button>
        </div>
        {testNotice && (
          <p className="rounded-xl bg-[var(--primary-soft)] px-3 py-2 text-xs font-medium text-[var(--text)]">
            {testNotice}
          </p>
        )}
      </div>
    </div>
  );
}
