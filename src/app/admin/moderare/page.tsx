'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  CheckCircle2,
  Loader2,
  Package,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { getCategoryById } from '@/lib/categories';
import { formatPrice } from '@/lib/diacritics';
import { auth } from '@/lib/firebase';
import type { Listing, UserProfile } from '@/lib/types';
import { useMarketplace } from '@/components/MarketplaceProvider';

export default function AdminModerationPage() {
  const { currentUser, openAuthModal, showToast } = useMarketplace();
  const [tab, setTab] = useState<'businesses' | 'listings'>('businesses');
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [pendingBusinesses, setPendingBusinesses] = useState<UserProfile[]>([]);
  const [pendingListings, setPendingListings] = useState<Listing[]>([]);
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
      };
      setPendingBusinesses(data.pendingBusinesses || []);
      setPendingListings(data.pendingListings || []);
    } catch {
      showToast('Eroare de rețea la încărcarea moderării.');
    } finally {
      setLoading(false);
    }
  }, [currentUser, showToast]);

  useEffect(() => {
    void loadQueue();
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
            className="mt-5 w-full rounded-xl bg-[var(--primary)] py-3 text-sm font-bold text-white"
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
            className="mt-5 inline-flex rounded-xl bg-[var(--primary)] px-5 py-2.5 text-sm font-bold text-white"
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
              Aprobare firme noi și anunțuri în verificare
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadQueue()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-bold text-[var(--text)] hover:border-[var(--primary)]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Reîmprospătează
        </button>
      </div>

      {/* Tabs */}
      <div className="mt-5 flex gap-2 border-b border-[var(--border)] pb-2">
        <button
          type="button"
          onClick={() => setTab('businesses')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
            tab === 'businesses'
              ? 'bg-[var(--primary)] text-white'
              : 'text-[var(--text-muted)] hover:bg-[var(--surface)]'
          }`}
        >
          <Building2 className="h-4 w-4" />
          <span>Firme în așteptare ({pendingBusinesses.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('listings')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
            tab === 'listings'
              ? 'bg-[var(--primary)] text-white'
              : 'text-[var(--text-muted)] hover:bg-[var(--surface)]'
          }`}
        >
          <Package className="h-4 w-4" />
          <span>Anunțuri în verificare ({pendingListings.length})</span>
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
                      <p className="mt-0.5 text-xs text-[var(--text-subtle)]">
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
      ) : (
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
                        {catName} · {formatPrice(item.price, item.currency)} · Tip:{' '}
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
      )}
    </div>
  );
}
