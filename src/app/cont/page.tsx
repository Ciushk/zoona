'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BadgeCheck,
  Bell,
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  Heart,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Star,
  Trash2,
  TrendingUp,
  User,
  Users,
  X,
} from 'lucide-react';
import { getCategoryById } from '@/lib/categories';
import { formatDualPrice, getInitials } from '@/lib/diacritics';
import {
  getDaysRemaining,
  getEffectiveListingStatus,
  isListingPromoted,
  isListingTopBadge,
} from '@/lib/listing-lifecycle';
import { getCitiesByCounty, ROMANIAN_COUNTIES } from '@/lib/locations';
import { getPromotionPackage } from '@/lib/pricing';
import {
  computeUserRatingStats,
  formatScore10,
  isReviewVisible,
  isTransactionWindowOpen,
} from '@/lib/ratings';
import type { Listing } from '@/lib/types';
import { useMarketplace } from '@/components/MarketplaceProvider';
import { BusinessAccountTab } from '@/components/BusinessAccountTab';
import { BusinessRegistrationForm } from '@/components/BusinessRegistrationForm';
import { EmployerJobsTab } from '@/components/EmployerJobsTab';
import { MarkSoldModal } from '@/components/MarkSoldModal';
import { MyReviewsPanel } from '@/components/MyReviewsPanel';
import { NotificationsSettingsTab } from '@/components/NotificationsSettingsTab';
import { UserJobsTab } from '@/components/UserJobsTab';

type MyListingsFilter = 'all' | 'active' | 'pending_review' | 'expired' | 'closed';

export default function AccountPage() {
  const {
    currentUser,
    openAuthModal,
    logout,
    listings,
    reviews,
    transactions,
    promotionOrders,
    deleteListing,
    updateListing,
    republishListing,
    currency,
    setCurrency,
    theme,
    toggleTheme,
    updateUserProfile,
    showToast,
  } = useMarketplace();
  const [tab, setTab] = useState<
    'listings' | 'reviews' | 'business' | 'employer_jobs' | 'notifications' | 'jobs' | 'settings'
  >('listings');
  const [returnTo, setReturnTo] = useState<string | null>(null);
  const [upgradeBusinessOpen, setUpgradeBusinessOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<MyListingsFilter>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [markSoldListingId, setMarkSoldListingId] = useState<string | null>(null);
  const [editingListing, setEditingListing] = useState<Listing | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPrice, setEditPrice] = useState('');

  const [avatarError, setAvatarError] = useState(false);
  const [editPhone, setEditPhone] = useState(currentUser?.phone || '');
  const [editCounty, setEditCounty] = useState(currentUser?.county || 'Constanța');
  const [editCity, setEditCity] = useState(currentUser?.city || 'Constanța');
  const [savingProfile, setSavingProfile] = useState(false);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab')?.toLowerCase();
    const ret = params.get('returnTo');
    if (ret && ret.startsWith('/')) {
      setReturnTo(ret);
    }
    if (tabParam === 'joburi' || tabParam === 'jobs') {
      setTab('jobs');
    } else if (tabParam === 'angajator' || tabParam === 'employer_jobs') {
      setTab('employer_jobs');
    } else if (tabParam === 'notificari' || tabParam === 'notifications') {
      setTab('notifications');
    } else if (tabParam === 'evaluari' || tabParam === 'reviews') {
      setTab('reviews');
    } else if (tabParam === 'firma' || tabParam === 'business') {
      setTab('business');
    } else if (tabParam === 'setari' || tabParam === 'settings') {
      setTab('settings');
    }
  }, []);

  React.useEffect(() => {
    setAvatarError(false);
    setEditPhone(currentUser?.phone || '');
    setEditCounty(currentUser?.county || 'Constanța');
    setEditCity(currentUser?.city || 'Constanța');
  }, [currentUser]);

  const citiesInEditCounty = useMemo(
    () => getCitiesByCounty(editCounty),
    [editCounty]
  );

  const pendingToRateCount = useMemo(() => {
    if (!currentUser) return 0;
    return transactions.filter((tx) => {
      if (!isTransactionWindowOpen(tx)) return false;
      const isParticipant = tx.seller_id === currentUser.id || tx.buyer_id === currentUser.id;
      if (!isParticipant) return false;
      if (!tx.buyer_id) return tx.seller_id === currentUser.id;
      return !reviews.some(
        (r) => r.transaction_id === tx.id && r.reviewer_id === currentUser.id
      );
    }).length;
  }, [currentUser, reviews, transactions]);

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-lg px-4 py-14 text-center">
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-8 shadow-sm">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)]">
            <User className="h-7 w-7" />
          </span>
          <h1 className="mt-4 font-heading text-2xl font-extrabold text-[var(--text)]">
            Contul meu Zoona
          </h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Intră în cont pentru a gestiona anunțurile tale gratuite, statusul promovărilor și
            mesajele. (Poți publica și începe draftul oricând fără login!)
          </p>
          <button
            type="button"
            onClick={() => openAuthModal()}
            className="mt-6 w-full rounded-xl bg-[var(--primary)] py-3.5 text-sm font-bold text-white transition hover:bg-[var(--primary-hover)]"
          >
            Intră în cont
          </button>
        </div>
      </div>
    );
  }

  const myListings = listings.filter((l) => l.user_id === currentUser.id);

  const counts = myListings.reduce(
    (acc, item) => {
      const eff = getEffectiveListingStatus(item);
      acc.all += 1;
      if (eff === 'active') acc.active += 1;
      else if (eff === 'pending_review' || eff === 'rejected') acc.pending_review += 1;
      else if (eff === 'expired') acc.expired += 1;
      else if (eff === 'sold' || eff === 'paused') acc.closed += 1;
      return acc;
    },
    { all: 0, active: 0, pending_review: 0, expired: 0, closed: 0 }
  );

  const filteredListings = myListings.filter((item) => {
    const eff = getEffectiveListingStatus(item);
    if (statusFilter === 'active' && eff !== 'active') return false;
    if (statusFilter === 'pending_review' && eff !== 'pending_review' && eff !== 'rejected') {
      return false;
    }
    if (statusFilter === 'expired' && eff !== 'expired') return false;
    if (statusFilter === 'closed' && eff !== 'sold' && eff !== 'paused') return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const catName = getCategoryById(item.category_id)?.name.toLowerCase() || '';
      if (!item.title.toLowerCase().includes(q) && !catName.includes(q)) return false;
    }
    return true;
  });

  const myReviews = reviews.filter(
    (r) => r.reviewee_id === currentUser.id && isReviewVisible(r, reviews, transactions)
  );
  const stats = computeUserRatingStats(currentUser, reviews, transactions);

  return (
    <div className="mx-auto max-w-5xl px-3 py-5 sm:px-6 sm:py-8">
      {/* Header card */}
      <div className="flex flex-col items-start justify-between gap-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:flex-row sm:items-center">
        <div className="flex items-center gap-3.5">
          {currentUser.avatar_url && !avatarError ? (
            <img
              src={currentUser.avatar_url}
              alt={currentUser.name}
              referrerPolicy="no-referrer"
              onError={() => setAvatarError(true)}
              className="h-16 w-16 shrink-0 rounded-2xl border border-[var(--border)] object-cover"
            />
          ) : (
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[var(--primary-soft)] font-heading text-xl font-extrabold text-[var(--primary)]">
              {getInitials(currentUser.name)}
            </div>
          )}
          <div>
            <h1 className="font-heading text-xl font-extrabold text-[var(--text)]">
              {currentUser.name}
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              {currentUser.email || currentUser.phone} · {currentUser.city}
              {currentUser.county && currentUser.county !== currentUser.city
                ? `, ${currentUser.county}`
                : ''}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
              {currentUser.auth_provider === 'google' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--primary-soft)] px-2.5 py-0.5 font-semibold text-[var(--primary)]">
                  <BadgeCheck className="h-3.5 w-3.5" />
                  Cont verificat prin Google
                </span>
              )}
              {currentUser.auth_provider === 'facebook' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--primary-soft)] px-2.5 py-0.5 font-semibold text-[var(--primary)]">
                  <BadgeCheck className="h-3.5 w-3.5" />
                  Cont verificat prin Facebook
                </span>
              )}
              {currentUser.auth_provider !== 'google' &&
                currentUser.auth_provider !== 'facebook' &&
                currentUser.email_verified && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--primary-soft)] px-2.5 py-0.5 font-semibold text-[var(--primary)]">
                    <BadgeCheck className="h-3.5 w-3.5" />
                    Email verificat
                  </span>
                )}
              {currentUser.phone_verified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--success-bg)] px-2 py-0.5 font-semibold text-[#047857] dark:text-emerald-300">
                  <BadgeCheck className="h-3.5 w-3.5 text-[var(--success)]" />
                  Telefon verificat
                </span>
              )}
              <span className="inline-flex items-center gap-1 font-bold text-[var(--text)]">
                <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                {stats.count > 0 ? (
                  <span>
                    {formatScore10(stats.avg)} / 10 · {stats.count}{' '}
                    {stats.count === 1 ? 'evaluare' : 'evaluări'}
                  </span>
                ) : (
                  <span className="font-medium text-[var(--text-muted)]">
                    Momentan fără evaluare
                  </span>
                )}
              </span>
            </div>
          </div>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <Link
            href="/publica"
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-xs font-bold text-white sm:flex-none"
          >
            <Plus className="h-4 w-4" />
            Anunț nou gratuit
          </Link>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--danger)]"
          >
            <LogOut className="h-4 w-4" />
            Ieși
          </button>
        </div>
      </div>

      {/* Discreet upgrade card for individual accounts */}
      {currentUser.accountType !== 'business' && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 shadow-sm">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)]">
              <Building2 className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xs font-bold text-[var(--text)]">
                Vinzi în numele unei firme?
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                Activează contul de firmă cu verificare automată CUI la ANAF.
              </p>
            </div>
          </div>
          <button
            type="button"
            id="cont-upgrade-business-btn"
            onClick={() => setUpgradeBusinessOpen(true)}
            className="rounded-xl border border-[var(--primary)] bg-[var(--primary-soft)] px-3.5 py-1.5 text-xs font-bold text-[var(--primary)] transition hover:bg-[var(--primary)] hover:text-white"
          >
            Treci la cont de firmă
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="no-scrollbar mt-5 flex gap-2 overflow-x-auto border-b border-[var(--border)] pb-2">
        <button
          type="button"
          onClick={() => setTab('listings')}
          className={`shrink-0 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
            tab === 'listings'
              ? 'bg-[var(--primary)] text-white'
              : 'text-[var(--text-muted)] hover:bg-[var(--surface)]'
          }`}
        >
          Anunțurile mele ({myListings.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('reviews')}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
            tab === 'reviews'
              ? 'bg-[var(--primary)] text-white'
              : 'text-[var(--text-muted)] hover:bg-[var(--surface)]'
          }`}
        >
          <span>Evaluările mele ({myReviews.length})</span>
          {pendingToRateCount > 0 && (
            <span className="rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-extrabold text-white">
              {pendingToRateCount}
            </span>
          )}
        </button>
        {currentUser.accountType === 'business' && (
          <button
            type="button"
            onClick={() => setTab('business')}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
              tab === 'business'
                ? 'bg-[var(--primary)] text-white'
                : 'text-[var(--text-muted)] hover:bg-[var(--surface)]'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            <span>Date firmă</span>
          </button>
        )}
        {currentUser.accountType === 'business' && (
          <button
            type="button"
            onClick={() => setTab('employer_jobs')}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
              tab === 'employer_jobs'
                ? 'bg-[var(--primary)] text-white'
                : 'text-[var(--text-muted)] hover:bg-[var(--surface)]'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Joburi & Candidați</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setTab('notifications')}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
            tab === 'notifications'
              ? 'bg-[var(--primary)] text-white'
              : 'text-[var(--text-muted)] hover:bg-[var(--surface)]'
          }`}
        >
          <Bell className="h-3.5 w-3.5" />
          <span>Notificări</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('jobs')}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
            tab === 'jobs'
              ? 'bg-[var(--primary)] text-white'
              : 'text-[var(--text-muted)] hover:bg-[var(--surface)]'
          }`}
        >
          <Briefcase className="h-3.5 w-3.5" />
          <span>Joburi</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('settings')}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
            tab === 'settings'
              ? 'bg-[var(--primary)] text-white'
              : 'text-[var(--text-muted)] hover:bg-[var(--surface)]'
          }`}
        >
          <Settings className="h-3.5 w-3.5" />
          Setări
        </button>
      </div>

      {/* Tab Content */}
      <div className="mt-5">
        {tab === 'listings' && (
          <div className="space-y-4">
            {/* FINN.no inspired header + search toggle */}
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-heading text-lg font-extrabold text-[var(--text)] sm:text-xl">
                Anunțurile mele
              </h2>
              <button
                type="button"
                onClick={() => setSearchOpen((v) => !v)}
                aria-label="Caută în anunțurile mele"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] transition hover:border-[var(--primary)] hover:text-[var(--primary)]"
              >
                {searchOpen ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
              </button>
            </div>

            {searchOpen && (
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-subtle)]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filtrează după titlu sau categorie..."
                  className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] pl-10 pr-4 text-sm text-[var(--text)]"
                />
              </div>
            )}

            {/* Segmented status bar */}
            <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
              {(
                [
                  { id: 'all', label: `Toate (${counts.all})` },
                  { id: 'active', label: `Active (${counts.active})` },
                  { id: 'pending_review', label: `În verificare (${counts.pending_review})` },
                  { id: 'expired', label: `Expirate (${counts.expired})` },
                  { id: 'closed', label: `Încheiate (${counts.closed})` },
                ] as { id: MyListingsFilter; label: string }[]
              ).map((seg) => (
                <button
                  key={seg.id}
                  type="button"
                  onClick={() => setStatusFilter(seg.id)}
                  className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                    statusFilter === seg.id
                      ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:border-[var(--primary)]'
                  }`}
                >
                  {seg.label}
                </button>
              ))}
            </div>

            {/* Listings list */}
            {filteredListings.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-10 text-center">
                <p className="font-heading text-base font-bold text-[var(--text)]">
                  {myListings.length === 0
                    ? 'Nu ai niciun anunț publicat'
                    : 'Niciun anunț în această categorie de status'}
                </p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Publicarea pe Zoona este 100% gratuită și valabilă 30 de zile.
                </p>
                <Link
                  href="/publica"
                  className="mt-4 inline-block rounded-xl bg-[var(--primary)] px-5 py-2.5 text-sm font-bold text-white"
                >
                  Publică primul anunț gratuit
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredListings.map((item) => {
                  const effStatus = getEffectiveListingStatus(item);
                  const daysLeft = getDaysRemaining(item);
                  const promoted = isListingPromoted(item);
                  const isTop = isListingTopBadge(item);
                  const categoryName = getCategoryById(item.category_id)?.name || 'Anunț';
                  const { primary } = formatDualPrice(item.price, item.currency, currency);
                  const priceLabel =
                    item.priceType === 'free'
                      ? 'Gratuit'
                      : item.priceType === 'exchange'
                      ? 'Schimb'
                      : item.priceType === 'on_request'
                      ? 'La cerere'
                      : primary;

                  const statusBadge =
                    effStatus === 'pending_review'
                      ? {
                          label: 'În verificare',
                          cls: 'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300',
                        }
                      : effStatus === 'rejected'
                      ? {
                          label: 'Respins',
                          cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300',
                        }
                      : effStatus === 'sold'
                      ? {
                          label: 'Vândut',
                          cls: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
                        }
                      : effStatus === 'paused'
                      ? {
                          label: 'Pauză',
                          cls: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
                        }
                      : effStatus === 'expired'
                      ? {
                          label: 'Expirat',
                          cls: 'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300',
                        }
                      : isTop
                      ? {
                          label: 'Top',
                          cls: 'bg-[var(--accent-soft)] text-[var(--accent)]',
                        }
                      : promoted
                      ? {
                          label: 'Promovat',
                          cls: 'bg-[var(--accent-soft)] text-[var(--accent)]',
                        }
                      : {
                          label: 'Activ',
                          cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300',
                        };

                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-sm"
                    >
                      <Link
                        href={`/anunt/${item.slug}-${item.id}`}
                        className="flex items-start gap-3"
                      >
                        <img
                          src={
                            item.thumbnailUrl ||
                            item.imageThumbs?.[0] ||
                            item.images[0]?.thumbUrl ||
                            item.images[0]?.url ||
                            '/images/iphone_14_pro.jpg'
                          }
                          alt={item.title}
                          className="h-[76px] w-[76px] shrink-0 rounded-xl object-cover sm:h-20 sm:w-20"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="line-clamp-2 font-heading text-sm font-bold leading-snug text-[var(--text)]">
                              {item.title}
                            </h3>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${statusBadge.cls}`}
                            >
                              {statusBadge.label}
                            </span>
                          </div>

                          <p className="mt-1 text-xs text-[var(--text-muted)]">
                            {categoryName} ·{' '}
                            <strong className="text-[var(--text)]">{priceLabel}</strong>
                          </p>

                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                            <div className="flex items-center gap-3">
                              <span className="inline-flex items-center gap-1">
                                <Eye className="h-3.5 w-3.5 text-[var(--text-subtle)]" />
                                {item.views_count}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Heart className="h-3.5 w-3.5 text-[var(--text-subtle)]" />
                                {item.favorites_count}
                              </span>
                            </div>

                            {effStatus === 'active' && (
                              <span
                                className={`inline-flex items-center gap-1 font-semibold ${
                                  daysLeft <= 2
                                    ? 'text-[var(--accent)]'
                                    : 'text-[var(--text-muted)]'
                                }`}
                              >
                                <Clock className="h-3 w-3" />
                                {daysLeft <= 1
                                  ? 'Expiră mâine'
                                  : `${daysLeft} zile rămase`}
                              </span>
                            )}
                            {effStatus === 'expired' && (
                              <span className="font-semibold text-amber-700 dark:text-amber-300">
                                Expirat
                              </span>
                            )}
                          </div>

                          {promoted && item.promoted_until && (
                            <p className="mt-1 text-[11px] font-medium text-[var(--accent)]">
                              Promovare activă până la{' '}
                              {new Date(item.promoted_until).toLocaleDateString('ro-RO')}
                            </p>
                          )}
                        </div>
                      </Link>

                      {/* Quick actions */}
                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-2.5">
                        {effStatus === 'active' && (
                          <>
                            <Link
                              href={`/promoveaza/${item.id}`}
                              className="inline-flex items-center gap-1 rounded-xl bg-[var(--accent)] px-3 py-2 text-xs font-bold text-white transition hover:bg-[var(--accent-hover)]"
                            >
                              <TrendingUp className="h-3.5 w-3.5" />
                              Promovează
                            </Link>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingListing(item);
                                setEditTitle(item.title);
                                setEditPrice(String(item.price));
                              }}
                              className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-xs font-semibold text-[var(--text)]"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Editează
                            </button>
                            <button
                              type="button"
                              onClick={() => setMarkSoldListingId(item.id)}
                              className="inline-flex items-center gap-1 rounded-xl border border-[var(--primary)]/30 bg-[var(--primary-soft)] px-3 py-2 text-xs font-bold text-[var(--primary)]"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Marchează vândut
                            </button>
                          </>
                        )}

                        {effStatus === 'expired' && (
                          <>
                            <button
                              type="button"
                              onClick={() => republishListing(item.id)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[var(--primary-hover)]"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              Republică gratuit (+30 zile)
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingListing(item);
                                setEditTitle(item.title);
                                setEditPrice(String(item.price));
                              }}
                              className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-xs font-semibold text-[var(--text)]"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Editează
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteListing(item.id)}
                              aria-label="Șterge anunțul"
                              className="ml-auto rounded-xl border border-[var(--border)] p-2 text-[var(--danger)] hover:bg-[var(--danger-bg)]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}

                        {(effStatus === 'pending_review' || effStatus === 'rejected') && (
                          <>
                            {effStatus === 'rejected' && item.moderationNote && (
                              <p className="w-full rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
                                <strong>Motiv respingere:</strong> {item.moderationNote}
                              </p>
                            )}
                            {effStatus === 'pending_review' && (
                              <p className="w-full rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                                Anunțul este în curs de verificare (de obicei sub câteva ore).
                              </p>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingListing(item);
                                setEditTitle(item.title);
                                setEditPrice(String(item.price));
                              }}
                              className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-xs font-semibold text-[var(--text)]"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              {effStatus === 'rejected' ? 'Editează și retrimite' : 'Editează'}
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteListing(item.id)}
                              aria-label="Șterge anunțul"
                              className="ml-auto rounded-xl border border-[var(--border)] p-2 text-[var(--danger)] hover:bg-[var(--danger-bg)]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}

                        {(effStatus === 'sold' || effStatus === 'paused') && (
                          <>
                            <button
                              type="button"
                              onClick={() => republishListing(item.id)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[var(--primary-hover)]"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              Reactivează (+30 zile)
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteListing(item.id)}
                              aria-label="Șterge anunțul"
                              className="ml-auto rounded-xl border border-[var(--border)] p-2 text-[var(--danger)] hover:bg-[var(--danger-bg)]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Promovările mele history */}
            {promotionOrders.length > 0 && (
              <div className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
                <div className="mb-3 flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[var(--accent)]" />
                  <h3 className="font-heading text-sm font-bold text-[var(--text)]">
                    Promovările mele ({promotionOrders.length})
                  </h3>
                </div>
                <div className="space-y-2">
                  {promotionOrders.slice(0, 10).map((ord) => {
                    const pkg = getPromotionPackage(ord.tier, ord.category);
                    const targetListing = listings.find((l) => l.id === ord.listing_id);
                    return (
                      <div
                        key={ord.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/50 px-3 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-[var(--text)]">
                            {pkg?.name || ord.tier} · {ord.amount_ron} RON
                          </p>
                          <p className="truncate text-[var(--text-muted)]">
                            {targetListing?.title || ord.listing_id} ·{' '}
                            {new Date(ord.created_at).toLocaleDateString('ro-RO')}
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                            ord.status === 'paid'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                              : ord.status === 'failed'
                              ? 'bg-[var(--danger-bg)] text-[var(--danger)]'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                          }`}
                        >
                          {ord.status === 'paid'
                            ? 'Plătit'
                            : ord.status === 'failed'
                            ? 'Eșuat'
                            : 'În așteptare'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'reviews' && <MyReviewsPanel />}

        {tab === 'settings' && (
          <div className="space-y-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const cleaned = editPhone.replace(/\s+/g, ' ').trim();
                if (cleaned && !/^(\+?4?0)?7\d{8}$/.test(cleaned.replace(/\s+/g, ''))) {
                  showToast('Introdu un număr de telefon românesc valid (07xx xxx xxx).');
                  return;
                }
                setSavingProfile(true);
                try {
                  await updateUserProfile({
                    phone: cleaned,
                    county: editCounty,
                    city: editCity,
                  });
                } finally {
                  setSavingProfile(false);
                }
              }}
              className="space-y-4 border-b border-[var(--border)] pb-5"
            >
              <div>
                <h2 className="font-heading text-base font-bold text-[var(--text)]">
                  Date de contact și locație implicită
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Se precompletează automat când publici un anunț nou pe Zoona.
                </p>
              </div>

              <div>
                <label
                  htmlFor="profile-phone-input"
                  className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]"
                >
                  Număr de telefon
                </label>
                <input
                  id="profile-phone-input"
                  type="tel"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="07xx xxx xxx"
                  className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 text-sm text-[var(--text)]"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="profile-county-select"
                    className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]"
                  >
                    Județ
                  </label>
                  <select
                    id="profile-county-select"
                    value={editCounty}
                    onChange={(e) => {
                      const nextCounty = e.target.value;
                      setEditCounty(nextCounty);
                      const first = getCitiesByCounty(nextCounty)[0];
                      setEditCity(first?.name || nextCounty);
                    }}
                    className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-sm font-medium text-[var(--text)]"
                  >
                    {ROMANIAN_COUNTIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="profile-city-select"
                    className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]"
                  >
                    Oraș / Sector
                  </label>
                  <select
                    id="profile-city-select"
                    value={editCity}
                    onChange={(e) => setEditCity(e.target.value)}
                    className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-sm font-medium text-[var(--text)]"
                  >
                    {citiesInEditCounty.map((c) => (
                      <option key={c.slug} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="rounded-xl bg-[var(--primary)] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[var(--primary-hover)] disabled:opacity-60"
              >
                {savingProfile ? 'Se salvează...' : 'Salvează profilul'}
              </button>
            </form>

            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-bold text-[var(--text)]">Monedă preferată</p>
                <p className="text-xs text-[var(--text-muted)]">Conversie orientativă automată</p>
              </div>
              <button
                type="button"
                onClick={() => setCurrency(currency === 'RON' ? 'EUR' : 'RON')}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2 text-xs font-bold text-[var(--primary)]"
              >
                {currency === 'RON' ? 'RON (lei)' : 'EUR (€)'}
              </button>
            </div>
            <div className="flex items-center justify-between border-t border-[var(--border)] pt-4">
              <div>
                <p className="text-sm font-bold text-[var(--text)]">Aspect aplicație</p>
                <p className="text-xs text-[var(--text-muted)]">Luminos (implicit) sau întunecat</p>
              </div>
              <button
                type="button"
                onClick={toggleTheme}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2 text-xs font-bold text-[var(--text)]"
              >
                {theme === 'dark' ? 'Mod întunecat' : 'Mod luminos'}
              </button>
            </div>
          </div>
        )}

        {tab === 'notifications' && <NotificationsSettingsTab />}

        {tab === 'jobs' && <UserJobsTab returnTo={returnTo} />}

        {tab === 'business' && <BusinessAccountTab />}

        {tab === 'employer_jobs' && <EmployerJobsTab />}
      </div>

      {/* Upgrade to Business Modal */}
      {upgradeBusinessOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl sm:max-w-lg sm:rounded-3xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="font-heading text-lg font-extrabold text-[var(--text)]">
                  Treci la cont de firmă
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Verificăm automat CUI-ul la ANAF pentru a activa profilul de firmă.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUpgradeBusinessOpen(false)}
                className="rounded-full p-1.5 text-[var(--text-subtle)] hover:bg-[var(--surface-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <BusinessRegistrationForm
              initialPhone={currentUser.phone || ''}
              onCancel={() => setUpgradeBusinessOpen(false)}
              onSuccess={async ({ businessProfile, phone }) => {
                await updateUserProfile({
                  accountType: 'business',
                  onboardingCompleted: true,
                  phone,
                  businessProfile,
                });
                setUpgradeBusinessOpen(false);
                setTab('business');
                showToast('Contul de firmă a fost activat și trimis spre verificare!');
              }}
            />
          </div>
        </div>
      )}

      {/* Quick Edit Modal */}
      {editingListing && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!editTitle.trim()) return;
              const numPrice = Number(editPrice);
              updateListing(editingListing.id, {
                title: editTitle.trim(),
                price: Number.isNaN(numPrice) ? editingListing.price : Math.max(0, numPrice),
                ...(editingListing.status === 'rejected' ? { status: 'pending_review' } : {}),
              });
              setEditingListing(null);
            }}
            className="w-full max-w-md space-y-4 rounded-t-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-base font-bold text-[var(--text)]">
                Editează rapid anunțul
              </h3>
              <button
                type="button"
                onClick={() => setEditingListing(null)}
                className="rounded-full p-1 text-[var(--text-subtle)] hover:bg-[var(--surface-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--text-subtle)]">
                Titlu
              </label>
              <input
                type="text"
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-sm text-[var(--text)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--text-subtle)]">
                Preț ({editingListing.currency})
              </label>
              <input
                type="number"
                min="0"
                value={editPrice}
                onChange={(e) => setEditPrice(e.target.value)}
                className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-sm text-[var(--text)]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditingListing(null)}
                className="rounded-xl border border-[var(--border)] px-4 py-2 text-xs font-bold text-[var(--text-muted)]"
              >
                Anulează
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[var(--primary)] px-5 py-2 text-xs font-bold text-white"
              >
                Salvează
              </button>
            </div>
          </form>
        </div>
      )}

      <MarkSoldModal
        listingId={markSoldListingId}
        onClose={() => setMarkSoldListingId(null)}
      />
    </div>
  );
}
