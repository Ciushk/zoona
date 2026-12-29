'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Ban,
  Building2,
  CheckCircle2,
  ExternalLink,
  Flag,
  Loader2,
  Package,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  Unlock,
  Users,
  XCircle,
} from 'lucide-react';
import { auth } from '@/lib/firebase';
import { normalizeRo } from '@/lib/diacritics';
import type { Listing, SpamIncident, UserProfile, UserReport } from '@/lib/types';
import { useMarketplace } from './MarketplaceProvider';

type AdminSubTab = 'reported' | 'listings' | 'users' | 'queue';

interface DsaReportItem {
  id: string;
  target?: string;
  listingId?: string;
  reason?: string;
  details?: string;
  reporterName?: string;
  reporterEmail?: string;
  status?: 'open' | 'resolved';
  resolution?: string;
  createdAt?: string;
  source?: string;
}

interface AdminListingItem {
  id: string;
  title: string;
  slug: string;
  price: number;
  currency?: string;
  city: string;
  status: string;
  user_id: string;
  seller_name?: string;
  created_at: string;
  category_id: string;
  images?: { url: string }[];
}

interface AdminUserItem {
  id: string;
  name: string;
  email: string;
  role?: 'user' | 'admin';
  banned: boolean;
  chatSuspended: boolean;
  suspendedUntil?: string | null;
  suspendedDays?: number | null;
  suspendedReason?: string;
  created_at: string;
}

interface AdminQueueData {
  pendingBusinesses: UserProfile[];
  pendingListings: Listing[];
  suspendedUsers: UserProfile[];
  userReports: UserReport[];
  spamIncidents: SpamIncident[];
  dsaReports: DsaReportItem[];
  allListings: AdminListingItem[];
  allUsers: AdminUserItem[];
}

const DURATION_PRESETS = [
  { label: '1 zi', days: 1 },
  { label: '3 zile', days: 3 },
  { label: '7 zile', days: 7 },
  { label: '14 zile', days: 14 },
  { label: '30 zile', days: 30 },
] as const;

function extractListingIdFromReport(report: DsaReportItem): string | undefined {
  if (report.listingId && report.listingId.trim()) return report.listingId.trim();
  const target = (report.target || '').trim();
  if (!target) return undefined;
  const match = target.match(/\/anunt\/[^/?#]+-([a-zA-Z0-9_-]+)(?:[/?#]|$)/);
  return match?.[1];
}

function formatShortDateRo(iso?: string | null): string {
  if (!iso) return '—';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '—';
  return new Date(ts).toLocaleDateString('ro-RO', {
    timeZone: 'Europe/Bucharest',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function AdminAccountTab({
  onOpenReportsCountChange,
}: {
  onOpenReportsCountChange?: (count: number) => void;
}) {
  const { showToast, refreshListings } = useMarketplace();
  const [subTab, setSubTab] = useState<AdminSubTab>('reported');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [data, setData] = useState<AdminQueueData>({
    pendingBusinesses: [],
    pendingListings: [],
    suspendedUsers: [],
    userReports: [],
    spamIncidents: [],
    dsaReports: [],
    allListings: [],
    allUsers: [],
  });

  // Search & filter states
  const [listingQuery, setListingQuery] = useState('');
  const [listingStatusFilter, setListingStatusFilter] = useState<string>('all');
  const [userQuery, setUserQuery] = useState('');
  const [selectedUserDays, setSelectedUserDays] = useState<Record<string, number>>({});
  const [userReasons, setUserReasons] = useState<Record<string, string>>({});

  const getToken = useCallback(async (): Promise<string | null> => {
    if (!auth?.currentUser) return null;
    return auth.currentUser.getIdToken();
  }, []);

  const fetchQueue = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) {
        setError('Sesiune expirată. Reîncarcă pagina.');
        return;
      }
      const res = await fetch('/api/admin/queue', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = (await res.json().catch(() => ({}))) as Partial<AdminQueueData> & {
        error?: string;
      };
      if (!res.ok) {
        setError(json.error || 'Nu am putut încărca datele de administrare.');
        return;
      }
      const next: AdminQueueData = {
        pendingBusinesses: json.pendingBusinesses || [],
        pendingListings: json.pendingListings || [],
        suspendedUsers: json.suspendedUsers || [],
        userReports: json.userReports || [],
        spamIncidents: json.spamIncidents || [],
        dsaReports: json.dsaReports || [],
        allListings: json.allListings || [],
        allUsers: json.allUsers || [],
      };
      setNowMs(Date.now());
      setData(next);
      const openDsa = next.dsaReports.filter((r) => (r.status || 'open') === 'open').length;
      const openUserRep = next.userReports.filter((r) => r.status === 'open').length;
      onOpenReportsCountChange?.(openDsa + openUserRep);
    } catch {
      setError('Eroare de rețea la încărcarea panoului Admin.');
    } finally {
      setLoading(false);
    }
  }, [getToken, onOpenReportsCountChange]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void fetchQueue();
    });
    return () => {
      cancelled = true;
    };
  }, [fetchQueue]);

  const handleResolveReport = async (
    reportId: string,
    collection: 'reports' | 'userReports',
    resolution: 'resolved' | 'dismissed',
    deleteListingId?: string
  ) => {
    if (deleteListingId) {
      const ok = window.confirm(
        'Ești sigur că vrei să ștergi definitiv anunțul raportat și să marchezi raportul ca rezolvat?'
      );
      if (!ok) return;
    }
    setBusyKey(`rep-${reportId}`);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/admin/resolve-report', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ reportId, collection, resolution, deleteListingId }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        showToast(json.error || 'Nu am putut procesa raportul.');
        return;
      }
      showToast(
        deleteListingId
          ? 'Anunțul a fost șters și raportul marcat rezolvat.'
          : resolution === 'resolved'
          ? 'Raport marcat ca rezolvat.'
          : 'Raport respins.'
      );
      if (deleteListingId) void refreshListings({ fresh: true });
      await fetchQueue();
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteListing = async (listing: AdminListingItem) => {
    const ok = window.confirm(
      `Ștergi definitiv anunțul „${listing.title}” (#${listing.id})? Acțiunea este ireversibilă.`
    );
    if (!ok) return;
    setBusyKey(`del-${listing.id}`);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/admin/moderate-listing', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ listingId: listing.id, action: 'delete' }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        showToast(json.error || 'Nu am putut șterge anunțul.');
        return;
      }
      showToast('Anunțul a fost șters definitiv.');
      void refreshListings({ fresh: true });
      await fetchQueue();
    } finally {
      setBusyKey(null);
    }
  };

  const handleModeratePendingListing = async (
    listingId: string,
    action: 'approve' | 'reject'
  ) => {
    setBusyKey(`mod-l-${listingId}`);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/admin/moderate-listing', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ listingId, action }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        showToast(json.error || 'Eroare la moderarea anunțului.');
        return;
      }
      showToast(action === 'approve' ? 'Anunț aprobat!' : 'Anunț respins.');
      void refreshListings({ fresh: true });
      await fetchQueue();
    } finally {
      setBusyKey(null);
    }
  };

  const handleModerateBusiness = async (userId: string, action: 'approve' | 'reject') => {
    setBusyKey(`mod-b-${userId}`);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/admin/moderate-business', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ userId, action }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        showToast(json.error || 'Eroare la verificarea firmei.');
        return;
      }
      showToast(action === 'approve' ? 'Firmă aprobată!' : 'Firmă respinsă.');
      await fetchQueue();
    } finally {
      setBusyKey(null);
    }
  };

  const handleSuspendUser = async (user: AdminUserItem) => {
    const days = selectedUserDays[user.id] ?? 7;
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      showToast('Introdu un număr valid de zile (1–365).');
      return;
    }
    const ok = window.confirm(
      `Blochezi contul „${user.name || user.email}” pentru ${days} ${days === 1 ? 'zi' : 'zile'}?`
    );
    if (!ok) return;
    setBusyKey(`usr-${user.id}`);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/admin/moderate-user', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          userId: user.id,
          action: 'suspend',
          days,
          reason: (userReasons[user.id] || '').trim() || undefined,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        showToast(json.error || 'Nu am putut bloca contul.');
        return;
      }
      showToast(`Cont blocat pentru ${days} ${days === 1 ? 'zi' : 'zile'}.`);
      void refreshListings({ fresh: true });
      await fetchQueue();
    } finally {
      setBusyKey(null);
    }
  };

  const handleUnblockUser = async (user: AdminUserItem) => {
    const ok = window.confirm(`Deblochezi contul „${user.name || user.email}”?`);
    if (!ok) return;
    setBusyKey(`usr-${user.id}`);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/admin/moderate-user', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ userId: user.id, action: 'unblock' }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        showToast(json.error || 'Nu am putut debloca contul.');
        return;
      }
      showToast('Cont deblocat cu succes!');
      await fetchQueue();
    } finally {
      setBusyKey(null);
    }
  };

  const openReportsCount = useMemo(() => {
    const openDsa = data.dsaReports.filter((r) => (r.status || 'open') === 'open').length;
    return openDsa + data.userReports.filter((r) => r.status === 'open').length;
  }, [data.dsaReports, data.userReports]);

  const queueCount =
    data.pendingBusinesses.length + data.pendingListings.length + data.spamIncidents.length;

  const filteredListings = useMemo(() => {
    const q = normalizeRo(listingQuery.trim());
    return data.allListings.filter((item) => {
      if (listingStatusFilter !== 'all' && item.status !== listingStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        normalizeRo(item.title).includes(q) ||
        normalizeRo(item.city).includes(q) ||
        normalizeRo(item.seller_name || '').includes(q) ||
        item.id.toLowerCase().includes(q)
      );
    });
  }, [data.allListings, listingQuery, listingStatusFilter]);

  const filteredUsers = useMemo(() => {
    const q = normalizeRo(userQuery.trim());
    return data.allUsers.filter((u) => {
      if (!q) return true;
      return (
        normalizeRo(u.name).includes(q) ||
        normalizeRo(u.email).includes(q) ||
        u.id.toLowerCase().includes(q)
      );
    });
  }, [data.allUsers, userQuery]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xs">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)]">
            <Shield className="h-5 w-5" />
          </span>
          <div>
            <h2 className="font-heading text-lg font-extrabold text-[var(--text)]">
              Panou Administrator
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Gestionează raportările, anunțurile, suspendările pe zile și coada de moderare.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void fetchQueue()}
          disabled={loading}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2 text-xs font-bold text-[var(--text)] transition hover:border-[var(--primary)] disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Reîncarcă</span>
        </button>
      </div>

      {/* 4 Subcategory Pills */}
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setSubTab('reported')}
          className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition sm:text-sm ${
            subTab === 'reported'
              ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:border-[var(--primary)]'
          }`}
        >
          <Flag className="h-4 w-4" />
          <span>Raportate</span>
          {openReportsCount > 0 && (
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                subTab === 'reported'
                  ? 'bg-white/20 text-white'
                  : 'bg-[var(--danger-bg)] text-[var(--danger)]'
              }`}
            >
              {openReportsCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setSubTab('listings')}
          className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition sm:text-sm ${
            subTab === 'listings'
              ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:border-[var(--primary)]'
          }`}
        >
          <Package className="h-4 w-4" />
          <span>Anunțuri ({data.allListings.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('users')}
          className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition sm:text-sm ${
            subTab === 'users'
              ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:border-[var(--primary)]'
          }`}
        >
          <Users className="h-4 w-4" />
          <span>Conturi ({data.allUsers.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('queue')}
          className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition sm:text-sm ${
            subTab === 'queue'
              ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:border-[var(--primary)]'
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          <span>Coadă moderare</span>
          {queueCount > 0 && (
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                subTab === 'queue'
                  ? 'bg-white/20 text-white'
                  : 'bg-[var(--warning-bg)] text-[#B45309] dark:text-[#FCD34D]'
              }`}
            >
              {queueCount}
            </span>
          )}
        </button>
      </div>

      {error && (
        <div className="rounded-2xl border border-[var(--danger)]/30 bg-[var(--danger-bg)] p-4 text-sm font-medium text-[var(--danger)]">
          {error}
        </div>
      )}

      {loading && data.allListings.length === 0 && data.allUsers.length === 0 ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] py-12 text-sm text-[var(--text-muted)]">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--primary)]" />
          <span>Se încarcă datele de administrare...</span>
        </div>
      ) : null}

      {/* 1. RAPORTATE */}
      {subTab === 'reported' && (
        <div className="space-y-4">
          <div className="space-y-3">
            <h3 className="font-heading text-base font-bold text-[var(--text)]">
              Raportări anunțuri / DSA ({data.dsaReports.length})
            </h3>
            {data.dsaReports.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center text-sm text-[var(--text-muted)]">
                Nu există raportări DSA înregistrate.
              </div>
            ) : (
              <div className="space-y-3">
                {data.dsaReports.map((rep) => {
                  const isOpen = (rep.status || 'open') === 'open';
                  const targetListingId = extractListingIdFromReport(rep);
                  const isBusy = busyKey === `rep-${rep.id}`;
                  return (
                    <div
                      key={rep.id}
                      className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                isOpen
                                  ? 'bg-[var(--danger-bg)] text-[var(--danger)]'
                                  : 'bg-[var(--success-bg)] text-[#047857] dark:text-[#34D399]'
                              }`}
                            >
                              {isOpen ? 'Deschis' : `Rezolvat (${rep.resolution || 'ok'})`}
                            </span>
                            <span className="font-heading text-sm font-bold text-[var(--text)]">
                              {rep.reason || 'Raportare conținut'}
                            </span>
                          </div>
                          <p className="text-xs text-[var(--text-muted)]">
                            Raportor: {rep.reporterEmail || 'Anonim'} ·{' '}
                            {formatShortDateRo(rep.createdAt)}
                          </p>
                        </div>
                        {rep.target && (
                          <a
                            href={rep.target}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-xs font-bold text-[var(--primary)] hover:border-[var(--primary)]"
                          >
                            <span>Deschide ținta</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>

                      {rep.details && (
                        <p className="mt-2.5 rounded-xl bg-[var(--surface-muted)] p-3 text-xs leading-relaxed text-[var(--text)]">
                          {rep.details}
                        </p>
                      )}

                      {isOpen && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {targetListingId && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleResolveReport(
                                  rep.id,
                                  'reports',
                                  'resolved',
                                  targetListingId
                                )
                              }
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--danger)] px-3.5 py-2 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Șterge anunțul</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleResolveReport(rep.id, 'reports', 'resolved')
                            }
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#1D4ED8] disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Marchează rezolvat</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleResolveReport(rep.id, 'reports', 'dismissed')
                            }
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2 text-xs font-bold text-[var(--text)] transition hover:border-[var(--primary)] disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Respinge raport</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {data.userReports.length > 0 && (
            <div className="space-y-3">
              <h3 className="font-heading text-base font-bold text-[var(--text)]">
                Raportări utilizatori din chat ({data.userReports.length})
              </h3>
              <div className="space-y-3">
                {data.userReports.map((ur) => {
                  const isBusy = busyKey === `rep-${ur.id}`;
                  return (
                    <div
                      key={ur.id}
                      className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-heading text-sm font-bold text-[var(--text)]">
                            {ur.reason}
                          </p>
                          <p className="text-xs text-[var(--text-muted)]">
                            Utilizator raportat: {ur.reportedUserId} · {formatShortDateRo(ur.createdAt)}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleResolveReport(ur.id, 'userReports', 'resolved')
                            }
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-xs font-bold text-white"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Marchează rezolvat</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleResolveReport(ur.id, 'userReports', 'dismissed')
                            }
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2 text-xs font-bold text-[var(--text)]"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Respinge</span>
                          </button>
                        </div>
                      </div>
                      {ur.details && (
                        <p className="mt-2 rounded-xl bg-[var(--surface-muted)] p-3 text-xs text-[var(--text)]">
                          {ur.details}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. ANUNȚURI */}
      {subTab === 'listings' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-subtle)]" />
              <input
                type="text"
                value={listingQuery}
                onChange={(e) => setListingQuery(e.target.value)}
                placeholder="Caută anunț după titlu, oraș, vânzător sau ID..."
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] pl-10 pr-3.5 text-base text-[var(--text)] placeholder:text-[var(--text-subtle)] focus:border-[var(--primary)] focus:outline-none"
              />
            </div>
            <select
              value={listingStatusFilter}
              onChange={(e) => setListingStatusFilter(e.target.value)}
              aria-label="Filtrează după status"
              className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-base font-medium text-[var(--text)]"
            >
              <option value="all">Toate statusurile</option>
              <option value="active">Active</option>
              <option value="pending_review">În verificare</option>
              <option value="suspended">Suspendate</option>
              <option value="sold">Vândute</option>
              <option value="expired">Expirate</option>
            </select>
          </div>

          <div className="space-y-2.5">
            {filteredListings.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center text-sm text-[var(--text-muted)]">
                Niciun anunț nu corespunde căutării.
              </div>
            ) : (
              filteredListings.map((item) => {
                const isBusy = busyKey === `del-${item.id}`;
                return (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-xs sm:flex-row sm:items-center"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="h-14 w-16 shrink-0 overflow-hidden rounded-xl bg-[var(--surface-muted)]">
                        {item.images?.[0]?.url ? (
                          <img
                            src={item.images[0].url}
                            alt={item.title}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[var(--text-subtle)]">
                            <Package className="h-5 w-5" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-[var(--surface-muted)] px-2 py-0.5 text-[10px] font-bold uppercase text-[var(--text-muted)]">
                            {item.status}
                          </span>
                          <span className="font-mono text-[10px] text-[var(--text-subtle)]">
                            #{item.id}
                          </span>
                        </div>
                        <p className="truncate font-heading text-sm font-bold text-[var(--text)]">
                          {item.title}
                        </p>
                        <p className="truncate text-xs text-[var(--text-muted)]">
                          {item.price} {item.currency || 'RON'} · {item.city}
                          {item.seller_name ? ` · ${item.seller_name}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <Link
                        href={`/anunt/${item.slug}-${item.id}`}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-xs font-bold text-[var(--primary)] hover:border-[var(--primary)]"
                      >
                        <span>Vezi</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDeleteListing(item)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--danger)] px-3.5 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Șterge definitiv</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* 3. CONTURI (Blocare pe zile) */}
      {subTab === 'users' && (
        <div className="space-y-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-subtle)]" />
            <input
              type="text"
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
              placeholder="Caută cont după nume, email sau UID..."
              className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] pl-10 pr-3.5 text-base text-[var(--text)] placeholder:text-[var(--text-subtle)] focus:border-[var(--primary)] focus:outline-none"
            />
          </div>

          <div className="space-y-3">
            {filteredUsers.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center text-sm text-[var(--text-muted)]">
                Niciun utilizator găsit.
              </div>
            ) : (
              filteredUsers.map((u) => {
                const isAdminAccount =
                  u.role === 'admin' || u.email.toLowerCase() === 'eu.andrei89@gmail.com';
                const hasActiveTimedBlock =
                  Boolean(u.suspendedUntil) &&
                  new Date(u.suspendedUntil!).getTime() > nowMs;
                const isPermanentlyBanned = u.banned && !u.suspendedUntil;
                const isBlocked = u.banned || u.chatSuspended || hasActiveTimedBlock;
                const currentDays = selectedUserDays[u.id] ?? 7;
                const isBusy = busyKey === `usr-${u.id}`;

                return (
                  <div
                    key={u.id}
                    className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-heading text-sm font-bold text-[var(--text)]">
                            {u.name || 'Fără nume'}
                          </span>
                          {isAdminAccount && (
                            <span className="rounded-full bg-[var(--primary-soft)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--primary)]">
                              Admin
                            </span>
                          )}
                          {hasActiveTimedBlock ? (
                            <span className="rounded-full bg-[var(--warning-bg)] px-2.5 py-0.5 text-[11px] font-bold text-[#B45309] dark:text-[#FCD34D]">
                              Blocat până la {formatShortDateRo(u.suspendedUntil)}
                            </span>
                          ) : isPermanentlyBanned ? (
                            <span className="rounded-full bg-[var(--danger-bg)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--danger)]">
                              Banat definitiv
                            </span>
                          ) : isBlocked ? (
                            <span className="rounded-full bg-[var(--warning-bg)] px-2.5 py-0.5 text-[11px] font-bold text-[#B45309] dark:text-[#FCD34D]">
                              Suspendat
                            </span>
                          ) : (
                            <span className="rounded-full bg-[var(--success-bg)] px-2.5 py-0.5 text-[11px] font-bold text-[#047857] dark:text-[#34D399]">
                              Activ
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                          {u.email || 'Fără email'} · <span className="font-mono">{u.id}</span>
                        </p>
                        {u.suspendedReason && isBlocked && (
                          <p className="mt-1 text-xs text-[var(--danger)]">
                            Motiv: {u.suspendedReason}
                          </p>
                        )}
                      </div>

                      {isBlocked && !isAdminAccount && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleUnblockUser(u)}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#047857] px-4 py-2 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-50"
                        >
                          <Unlock className="h-3.5 w-3.5" />
                          <span>Deblochează</span>
                        </button>
                      )}
                    </div>

                    {!isAdminAccount && (
                      <div className="mt-3 space-y-2.5 border-t border-[var(--border)] pt-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="mr-1 text-xs font-semibold text-[var(--text-muted)]">
                            Durată blocare:
                          </span>
                          {DURATION_PRESETS.map((preset) => (
                            <button
                              key={preset.days}
                              type="button"
                              onClick={() =>
                                setSelectedUserDays((prev) => ({ ...prev, [u.id]: preset.days }))
                              }
                              className={`min-h-[38px] rounded-lg border px-2.5 text-xs font-bold transition ${
                                currentDays === preset.days
                                  ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                                  : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)] hover:border-[var(--primary)]'
                              }`}
                            >
                              {preset.label}
                            </button>
                          ))}
                          <input
                            type="number"
                            min={1}
                            max={365}
                            value={currentDays}
                            onChange={(e) => {
                              const parsed = parseInt(e.target.value || '1', 10);
                              setSelectedUserDays((prev) => ({
                                ...prev,
                                [u.id]: Number.isNaN(parsed) ? 1 : parsed,
                              }));
                            }}
                            aria-label="Număr personalizat de zile"
                            className="min-h-[40px] w-20 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-2.5 text-center text-base font-bold text-[var(--text)]"
                          />
                          <span className="text-xs text-[var(--text-muted)]">zile</span>
                        </div>

                        <div className="flex flex-col gap-2 sm:flex-row">
                          <input
                            type="text"
                            value={userReasons[u.id] || ''}
                            onChange={(e) =>
                              setUserReasons((prev) => ({ ...prev, [u.id]: e.target.value }))
                            }
                            placeholder="Motiv (opțional)..."
                            className="min-h-[44px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-base text-[var(--text)] placeholder:text-[var(--text-subtle)]"
                          />
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleSuspendUser(u)}
                            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[var(--danger)] px-4 py-2 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-50"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            <span>Blochează cont ({currentDays}z)</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* 4. COADĂ MODERARE */}
      {subTab === 'queue' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <p className="text-xs text-[var(--text-muted)]">
              Pentru moderare avansată poți deschide și pagina dedicată.
            </p>
            <Link
              href="/admin/moderare"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 text-xs font-bold text-[var(--primary)] hover:border-[var(--primary)]"
            >
              <span>Deschide /admin/moderare</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>

          {/* Pending Businesses */}
          <div className="space-y-2.5">
            <h3 className="font-heading text-base font-bold text-[var(--text)]">
              Firme în așteptare ({data.pendingBusinesses.length})
            </h3>
            {data.pendingBusinesses.length === 0 ? (
              <p className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs text-[var(--text-muted)]">
                Nicio firmă în așteptare.
              </p>
            ) : (
              data.pendingBusinesses.map((biz) => {
                const isBusy = busyKey === `mod-b-${biz.id}`;
                return (
                  <div
                    key={biz.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"
                  >
                    <div className="flex items-center gap-3">
                      <Building2 className="h-5 w-5 text-[var(--primary)]" />
                      <div>
                        <p className="font-heading text-sm font-bold text-[var(--text)]">
                          {biz.businessProfile?.companyName || biz.name}
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">
                          CUI: {biz.businessProfile?.cui || '—'} · {biz.email}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleModerateBusiness(biz.id, 'approve')}
                        className="min-h-[44px] rounded-xl bg-[#047857] px-3.5 text-xs font-bold text-white"
                      >
                        Aprobă
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleModerateBusiness(biz.id, 'reject')}
                        className="min-h-[44px] rounded-xl bg-[var(--danger)] px-3.5 text-xs font-bold text-white"
                      >
                        Respinge
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Pending Listings */}
          <div className="space-y-2.5">
            <h3 className="font-heading text-base font-bold text-[var(--text)]">
              Anunțuri în verificare ({data.pendingListings.length})
            </h3>
            {data.pendingListings.length === 0 ? (
              <p className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs text-[var(--text-muted)]">
                Niciun anunț în așteptare.
              </p>
            ) : (
              data.pendingListings.map((item) => {
                const isBusy = busyKey === `mod-l-${item.id}`;
                return (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-heading text-sm font-bold text-[var(--text)]">
                        {item.title}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {item.city} · {item.moderationNote || 'Verificare automată'}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleModeratePendingListing(item.id, 'approve')}
                        className="min-h-[44px] rounded-xl bg-[#047857] px-3.5 text-xs font-bold text-white"
                      >
                        Aprobă
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleModeratePendingListing(item.id, 'reject')}
                        className="min-h-[44px] rounded-xl bg-[var(--danger)] px-3.5 text-xs font-bold text-white"
                      >
                        Respinge
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Spam Incidents */}
          <div className="space-y-2.5">
            <h3 className="font-heading text-base font-bold text-[var(--text)]">
              Incidente spam recente ({data.spamIncidents.length})
            </h3>
            {data.spamIncidents.length === 0 ? (
              <p className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs text-[var(--text-muted)]">
                Niciun incident de spam.
              </p>
            ) : (
              data.spamIncidents.map((inc) => (
                <div
                  key={inc.id}
                  className="flex items-start gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 text-xs"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]" />
                  <div>
                    <p className="font-bold text-[var(--text)]">
                      {inc.reasonCode || 'Spam'} · {inc.userName || inc.userEmail || inc.userId}
                    </p>
                    <p className="text-[var(--text-muted)]">
                      {inc.reason} · {formatShortDateRo(inc.createdAt)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
