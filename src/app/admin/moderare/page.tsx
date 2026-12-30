'use client';

import { PriceDisplay } from '@/components/PriceDisplay';
import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Ban,
  Building2,
  CheckCircle2,
  Flag,
  Loader2,
  Package,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  XCircle,
} from 'lucide-react';
import { getCategoryById } from '@/lib/categories';
import { formatListingPriceText, formatRelativeTimeRo } from '@/lib/diacritics';
import { auth } from '@/lib/firebase';
import type { Listing, SpamIncident, UserProfile, UserReport } from '@/lib/types';
import { useMarketplace } from '@/components/MarketplaceProvider';

export default function AdminModerationPage() {
  const { currentUser, openAuthModal, showToast } = useMarketplace();
  const [tab, setTab] = useState<'businesses' | 'listings' | 'antispam'>('businesses');
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [pendingBusinesses, setPendingBusinesses] = useState<UserProfile[]>([]);
  const [pendingListings, setPendingListings] = useState<Listing[]>([]);
  const [suspendedUsers, setSuspendedUsers] = useState<UserProfile[]>([]);
  const [userReports, setUserReports] = useState<UserReport[]>([]);
  const [spamIncidents, setSpamIncidents] = useState<SpamIncident[]>([]);
  const [approveBizListings, setApproveBizListings] = useState(true);
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    if (!currentUser) {
      setLoading(false);
      return;
    }
    const token = await auth?.currentUser?.getIdToken().catch(() => null);
    if (!token) {
      setForbidden(true);
      setLoading(false);
      return;
    }

    setLoading(true);
    setForbidden(false);
    try {
      const res = await fetch('/api/admin/queue', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (res.status === 401 || res.status === 403) {
        setForbidden(true);
        setLoading(false);
        return;
      }
      if (!res.ok) {
        showToast('Nu am putut încărca coada de moderare.');
        setLoading(false);
        return;
      }
      const data = (await res.json()) as {
        pendingBusinesses: UserProfile[];
        pendingListings: Listing[];
        suspendedUsers?: UserProfile[];
        userReports?: UserReport[];
        spamIncidents?: SpamIncident[];
      };
      setPendingBusinesses(data.pendingBusinesses || []);
      setPendingListings(data.pendingListings || []);
      setSuspendedUsers(data.suspendedUsers || []);
      setUserReports(data.userReports || []);
      setSpamIncidents(data.spamIncidents || []);
    } catch {
      showToast('Eroare de rețea la încărcarea moderării.');
    } finally {
      setLoading(false);
    }
  }, [currentUser, showToast]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadQueue();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadQueue]);

  const handleModerateBusiness = async (userId: string, action: 'approve' | 'reject') => {
    const token = await auth?.currentUser?.getIdToken().catch(() => null);
    if (!token) return;
    setBusyId(userId);
    try {
      const res = await fetch('/api/admin/moderate-business', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          userId,
          action,
          approvePendingListings: approveBizListings,
          reason: rejectReasons[userId] || '',
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        showToast(data.error || 'Eroare la moderarea firmei.');
        return;
      }
      setPendingBusinesses((prev) => prev.filter((u) => u.id !== userId));
      if (action === 'approve' && approveBizListings) {
        setPendingListings((prev) => prev.filter((l) => l.user_id !== userId));
      }
      showToast(action === 'approve' ? 'Firma a fost aprobată!' : 'Firma a fost respinsă.');
    } finally {
      setBusyId(null);
    }
  };

  const handleModerateListing = async (listingId: string, action: 'approve' | 'reject') => {
    const token = await auth?.currentUser?.getIdToken().catch(() => null);
    if (!token) return;
    setBusyId(listingId);
    try {
      const res = await fetch('/api/admin/moderate-listing', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          listingId,
          action,
          reason: rejectReasons[listingId] || '',
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        showToast(data.error || 'Eroare la moderarea anunțului.');
        return;
      }
      setPendingListings((prev) => prev.filter((l) => l.id !== listingId));
      showToast(action === 'approve' ? 'Anunțul a fost aprobat și publicat live!' : 'Anunțul a fost respins.');
    } finally {
      setBusyId(null);
    }
  };

  const handleModerateUser = async (userId: string, action: 'ban' | 'unblock') => {
    const token = await auth?.currentUser?.getIdToken().catch(() => null);
    if (!token) return;
    setBusyId(`user-${userId}`);
    try {
      const res = await fetch('/api/admin/moderate-user', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ userId, action }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        suspendedListingsCount?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        showToast(data.error || 'Eroare la moderarea utilizatorului.');
        return;
      }
      setSuspendedUsers((prev) => prev.filter((u) => u.id !== userId));
      setUserReports((prev) => prev.filter((r) => r.reportedUserId !== userId));
      setSpamIncidents((prev) =>
        prev.map((inc) =>
          inc.userId === userId
            ? { ...inc, status: 'resolved', resolution: action === 'ban' ? 'banned' : 'unblocked' }
            : inc
        )
      );
      showToast(
        action === 'ban'
          ? `Cont banat definitiv (${data.suspendedListingsCount || 0} anunțuri suspendate).`
          : 'Cont deblocat și raportările marcate ca rezolvate.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const openSpamIncidentsCount = spamIncidents.filter((i) => i.status !== 'resolved').length;
  const openAntiSpamCount = suspendedUsers.length + userReports.length + openSpamIncidentsCount;

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-lg px-4 py-14 text-center">
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-8 shadow-sm">
          <ShieldAlert className="mx-auto h-10 w-10 text-[var(--primary)]" />
          <h1 className="mt-3 font-heading text-xl font-extrabold text-[var(--text)]">
            Panou Moderare Zoona
          </h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Autentifică-te cu un cont de administrator pentru a accesa moderarea.
          </p>
          <button
            type="button"
            onClick={() => openAuthModal()}
            className="mt-5 min-h-[44px] w-full rounded-xl bg-[#2563EB] py-3 text-sm font-bold text-white transition hover:bg-[#1D4ED8]"
          >
            Intră în cont
          </button>
        </div>
      </div>
    );
  }

  if (forbidden) {
    return (
      <div className="mx-auto max-w-lg px-4 py-14 text-center">
        <div className="rounded-3xl border border-[var(--danger)]/30 bg-[var(--surface)] p-8 shadow-sm">
          <ShieldAlert className="mx-auto h-10 w-10 text-[var(--danger)]" />
          <h1 className="mt-3 font-heading text-xl font-extrabold text-[var(--text)]">
            Acces interzis (403)
          </h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Acest cont nu are drepturi de administrator pentru panoul de moderare.
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex min-h-[44px] items-center rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#1D4ED8]"
          >
            Înapoi la prima pagină
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-3 py-5 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)]">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-heading text-xl font-extrabold text-[var(--text)] sm:text-2xl">
              Moderare Zoona
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Aprobare firme, anunțuri în verificare și protecție Anti-Spam
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadQueue()}
          disabled={loading}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-bold text-[var(--text)] hover:border-[var(--primary)]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Reîmprospătează
        </button>
      </div>

      {/* Tabs */}
      <div className="no-scrollbar mt-5 flex gap-2 overflow-x-auto border-b border-[var(--border)] pb-2">
        <button
          type="button"
          onClick={() => setTab('businesses')}
          className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
            tab === 'businesses'
              ? 'bg-[#2563EB] text-white'
              : 'text-[var(--text-muted)] hover:bg-[var(--surface)]'
          }`}
        >
          <Building2 className="h-4 w-4" />
          <span>Firme în așteptare ({pendingBusinesses.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('listings')}
          className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
            tab === 'listings'
              ? 'bg-[#2563EB] text-white'
              : 'text-[var(--text-muted)] hover:bg-[var(--surface)]'
          }`}
        >
          <Package className="h-4 w-4" />
          <span>Anunțuri în verificare ({pendingListings.length})</span>
        </button>
        <button
          type="button"
          id="admin-tab-antispam"
          onClick={() => setTab('antispam')}
          className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
            tab === 'antispam'
              ? 'bg-[#2563EB] text-white'
              : 'text-[var(--text-muted)] hover:bg-[var(--surface)]'
          }`}
        >
          <ShieldAlert className="h-4 w-4" />
          <span>Anti-Spam &amp; Raportări</span>
          {openAntiSpamCount > 0 && (
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                tab === 'antispam'
                  ? 'bg-white text-[#2563EB]'
                  : 'bg-[var(--danger)] text-white'
              }`}
            >
              {openAntiSpamCount}
            </span>
          )}
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-[var(--primary)]" />
        </div>
      ) : tab === 'businesses' ? (
        <div className="mt-4 space-y-3">
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs font-medium text-[var(--text)]">
            <input
              type="checkbox"
              checked={approveBizListings}
              onChange={(e) => setApproveBizListings(e.target.checked)}
              className="h-4 w-4 accent-[var(--primary)]"
            />
            <span>Aprobă automat și anunțurile în așteptare ale firmei la aprobare</span>
          </label>

          {pendingBusinesses.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--text-muted)]">
              Nicio firmă în așteptare momentan.
            </div>
          ) : (
            pendingBusinesses.map((u) => {
              const bp = u.businessProfile;
              if (!bp) return null;
              const isBusy = busyId === u.id;
              return (
                <div
                  key={u.id}
                  className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-heading text-base font-extrabold text-[var(--text)]">
                        {bp.companyName}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        CUI: <strong>{bp.vatPayer ? `RO${bp.cui}` : bp.cui}</strong> · Status ANAF:{' '}
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                          {bp.anafStatus}
                        </span>
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">{bp.address}</p>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        Tel: {bp.phone || u.phone || '-'} · Email: {u.email || '-'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      value={rejectReasons[u.id] || ''}
                      onChange={(e) =>
                        setRejectReasons((prev) => ({ ...prev, [u.id]: e.target.value }))
                      }
                      placeholder="Motiv respingere (opțional)"
                      className="min-h-[38px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-xs text-[var(--text)]"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleModerateBusiness(u.id, 'approve')}
                        className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60 sm:flex-none"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Aprobă firmă
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleModerateBusiness(u.id, 'reject')}
                        className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-4 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-60 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300 sm:flex-none"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Respinge
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : tab === 'listings' ? (
        <div className="mt-4 space-y-3">
          {pendingListings.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--text-muted)]">
              Niciun anunț în verificare momentan.
            </div>
          ) : (
            pendingListings.map((item) => {
              const isBusy = busyId === item.id;
              const catName = getCategoryById(item.category_id)?.name || item.category_id;
              return (
                <div
                  key={item.id}
                  className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm"
                >
                  <div className="flex items-start gap-3">
                    <img
                      src={
                        item.thumbnailUrl ||
                        item.imageThumbs?.[0] ||
                        item.images[0]?.url ||
                        '/images/iphone_14_pro.jpg'
                      }
                      alt={item.title}
                      className="h-16 w-20 shrink-0 rounded-xl object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-heading text-sm font-bold text-[var(--text)]">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {catName} · {item.priceType === 'on_request' ? <PriceDisplay priceType="on_request" size="compact" /> : formatListingPriceText(item)} · Tip:{' '}
                        <strong>{item.sellerType === 'business' ? 'Firmă' : 'Persoană fizică'}</strong>
                      </p>
                      {item.moderationNote && (
                        <p className="mt-1.5 rounded-lg bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                          {item.moderationNote}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      value={rejectReasons[item.id] || ''}
                      onChange={(e) =>
                        setRejectReasons((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      placeholder="Motiv respingere (dacă respingi)"
                      className="min-h-[38px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-xs text-[var(--text)]"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleModerateListing(item.id, 'approve')}
                        className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60 sm:flex-none"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Aprobă (publică live)
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleModerateListing(item.id, 'reject')}
                        className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-4 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-60 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300 sm:flex-none"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Respinge
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        /* Tab 3: Anti-Spam & Raportări */
        <div className="mt-4 space-y-6">
          {/* 1. Conturi auto-suspendate */}
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-[var(--danger)]" />
              <h2 className="font-heading text-base font-extrabold text-[var(--text)]">
                Conturi auto-suspendate ({suspendedUsers.length})
              </h2>
            </div>

            {suspendedUsers.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center text-xs text-[var(--text-muted)]">
                Niciun cont auto-suspendat în așteptare.
              </div>
            ) : (
              suspendedUsers.map((u) => {
                const isBusy = busyId === `user-${u.id}`;
                return (
                  <div
                    key={u.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-rose-200 bg-[var(--surface)] p-4 shadow-sm sm:flex-row sm:items-center dark:border-rose-900/60"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-heading text-sm font-extrabold text-[var(--text)]">
                          {u.name}
                        </p>
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-extrabold text-rose-800 dark:bg-rose-950/70 dark:text-rose-300">
                          chatSuspended · {u.spamStrikes || 0} strikes
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {u.email || u.phone || u.id} · UID: <code className="text-[11px]">{u.id}</code>
                      </p>
                      {u.suspendedReason && (
                        <p className="mt-1.5 rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
                          {u.suspendedReason}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleModerateUser(u.id, 'ban')}
                        className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--danger)] px-3.5 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-60 sm:flex-none"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        Banează definitiv
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleModerateUser(u.id, 'unblock')}
                        className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-400 bg-emerald-50 px-3.5 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-60 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200 sm:flex-none"
                      >
                        <Unlock className="h-3.5 w-3.5" />
                        Deblochează
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </section>

          {/* 2. Raportări primite (userReports) */}
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <Flag className="h-4 w-4 text-[var(--accent)]" />
              <h2 className="font-heading text-base font-extrabold text-[var(--text)]">
                Raportări utilizatori ({userReports.length})
              </h2>
            </div>

            {userReports.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center text-xs text-[var(--text-muted)]">
                Nicio raportare deschisă momentan.
              </div>
            ) : (
              userReports.map((rep) => {
                const isBusy = busyId === `user-${rep.reportedUserId}`;
                return (
                  <div
                    key={rep.id}
                    className="space-y-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-[11px] font-extrabold text-orange-900 dark:bg-orange-950/60 dark:text-orange-200">
                            {rep.reason}
                          </span>
                          <span className="text-[11px] text-[var(--text-muted)]">
                            {formatRelativeTimeRo(rep.createdAt)}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs text-[var(--text)]">
                          Raportat: <strong>{rep.reportedUserName || rep.reportedUserId}</strong>{' '}
                          <span className="text-[var(--text-muted)]">
                            ({rep.reportedUserEmail || rep.reportedUserId})
                          </span>
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          De la: {rep.reporterName || rep.reporterId}
                        </p>
                        {rep.details && (
                          <p className="mt-1.5 rounded-xl bg-[var(--surface-muted)] px-3 py-2 text-xs text-[var(--text)]">
                            „{rep.details}”
                          </p>
                        )}
                      </div>

                      <div className="flex w-full shrink-0 gap-2 sm:w-auto">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleModerateUser(rep.reportedUserId, 'ban')}
                          className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--danger)] px-3 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-60 sm:flex-none"
                        >
                          <Ban className="h-3.5 w-3.5" />
                          Banează definitiv
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleModerateUser(rep.reportedUserId, 'unblock')}
                          className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-400 bg-emerald-50 px-3 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-60 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200 sm:flex-none"
                        >
                          <Unlock className="h-3.5 w-3.5" />
                          Deblochează
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </section>

          {/* 3. Mesaje blocate recent (spamIncidents) */}
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[var(--primary)]" />
              <h2 className="font-heading text-base font-extrabold text-[var(--text)]">
                Mesaje blocate automat ({spamIncidents.length})
              </h2>
            </div>

            {spamIncidents.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center text-xs text-[var(--text-muted)]">
                Niciun incident de spam blocat recent.
              </div>
            ) : (
              spamIncidents.map((inc) => {
                const isBusy = busyId === `user-${inc.userId}`;
                return (
                  <div
                    key={inc.id}
                    className="space-y-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-extrabold text-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
                            {inc.reason}
                          </span>
                          {inc.status === 'resolved' && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              Rezolvat ({inc.resolution || 'ok'})
                            </span>
                          )}
                          <span className="text-[11px] text-[var(--text-muted)]">
                            {formatRelativeTimeRo(inc.createdAt)}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs text-[var(--text)]">
                          Utilizator: <strong>{inc.userName || inc.userId}</strong>{' '}
                          <span className="text-[var(--text-muted)]">
                            ({inc.userEmail || inc.userId})
                          </span>
                        </p>
                        <p className="mt-1.5 break-all rounded-xl border border-rose-200/70 bg-rose-50/70 px-3 py-2 font-mono text-xs text-rose-950 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-100">
                          {inc.messageSnippet}
                        </p>
                      </div>

                      {inc.status !== 'resolved' && (
                        <div className="flex w-full shrink-0 gap-2 sm:w-auto">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleModerateUser(inc.userId, 'ban')}
                            className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--danger)] px-3 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-60 sm:flex-none"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            Banează definitiv
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleModerateUser(inc.userId, 'unblock')}
                            className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-400 bg-emerald-50 px-3 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-60 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200 sm:flex-none"
                          >
                            <Unlock className="h-3.5 w-3.5" />
                            Deblochează
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </section>
        </div>
      )}
    </div>
  );
}
