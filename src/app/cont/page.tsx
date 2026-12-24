'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  BadgeCheck,
  Bell,
  Bookmark,
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  EyeOff,
  Heart,
  KeyRound,
  LogOut,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Sparkles,
  Star,
  Trash2,
  TrendingUp,
  User,
  Users,
  X,
} from 'lucide-react';
import { getCategoryById } from '@/lib/categories';
import { formatListingPriceText, getInitials } from '@/lib/diacritics';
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
import { auth, isFirebaseConfigured } from '@/lib/firebase';
import type { BusinessProfile, Listing } from '@/lib/types';
import { useMarketplace } from '@/components/MarketplaceProvider';
import { AdminAccountTab } from '@/components/AdminAccountTab';
import { BusinessAccountTab } from '@/components/BusinessAccountTab';
import { BusinessRegistrationForm } from '@/components/BusinessRegistrationForm';
import { DeleteListingModal } from '@/components/DeleteListingModal';
import { EmployerJobsTab } from '@/components/EmployerJobsTab';
import { ListingCard } from '@/components/ListingCard';
import { LocationCombobox, useCountyCities } from '@/components/LocationCombobox';
import { MarkSoldModal } from '@/components/MarkSoldModal';
import { MyReviewsPanel } from '@/components/MyReviewsPanel';
import { NotificationsSettingsTab } from '@/components/NotificationsSettingsTab';
import { SavedSearchesTab } from '@/components/SavedSearchesTab';
import { UserJobsTab } from '@/components/UserJobsTab';

type MyListingsFilter = 'all' | 'active' | 'pending_review' | 'expired' | 'closed';

export default function AccountPage() {
  const router = useRouter();
  const {
    currentUser,
    authResolved,
    openAuthModal,
    logout,
    listings,
    favorites,
    savedSearches,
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
    largeText,
    toggleLargeText,
    updateUserProfile,
    sendVerificationEmail,
    refreshEmailVerificationStatus,
    changePassword,
    deleteAccount,
    showToast,
  } = useMarketplace();
  const [tab, setTab] = useState<
    | 'listings'
    | 'salvari'
    | 'reviews'
    | 'business'
    | 'employer_jobs'
    | 'notifications'
    | 'jobs'
    | 'admin'
    | 'settings'
  >('listings');
  const [openAdminReportsCount, setOpenAdminReportsCount] = useState(0);
  const [highlightNew, setHighlightNew] = useState(false);
  const [returnTo, setReturnTo] = useState<string | null>(null);
  const [upgradeBusinessOpen, setUpgradeBusinessOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<MyListingsFilter>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [markSoldListingId, setMarkSoldListingId] = useState<string | null>(null);
  const [deleteConfirmListing, setDeleteConfirmListing] = useState<Listing | null>(null);

  const [avatarError, setAvatarError] = useState(false);
  const [editName, setEditName] = useState(currentUser?.name || '');
  const [editPhone, setEditPhone] = useState(currentUser?.phone || '');
  const [editContactEmail, setEditContactEmail] = useState(
    currentUser?.contactEmail || currentUser?.email || ''
  );
  const [editCounty, setEditCounty] = useState(
    currentUser?.savedAddress?.county || currentUser?.county || 'Constanța'
  );
  const [editCity, setEditCity] = useState(
    currentUser?.savedAddress?.city || currentUser?.city || 'Constanța'
  );
  const [editStreetAddress, setEditStreetAddress] = useState(
    currentUser?.savedAddress?.streetAddress || ''
  );
  const [savingProfile, setSavingProfile] = useState(false);

  // Business defaults state (for business accounts)
  const [bizCompanyName, setBizCompanyName] = useState(
    currentUser?.businessProfile?.companyName || ''
  );
  const [bizCui, setBizCui] = useState(currentUser?.businessProfile?.cui || '');
  const [bizRegCom, setBizRegCom] = useState(currentUser?.businessProfile?.regCom || '');
  const [bizPhone, setBizPhone] = useState(currentUser?.businessProfile?.phone || '');
  const [bizEmail, setBizEmail] = useState(
    currentUser?.businessProfile?.email || currentUser?.email || ''
  );
  const [bizWebsite, setBizWebsite] = useState(currentUser?.businessProfile?.website || '');
  const [bizCounty, setBizCounty] = useState(
    currentUser?.businessProfile?.county || currentUser?.county || 'Constanța'
  );
  const [bizCity, setBizCity] = useState(
    currentUser?.businessProfile?.city || currentUser?.city || 'Constanța'
  );
  const [bizAddress, setBizAddress] = useState(currentUser?.businessProfile?.address || '');
  const [savingBusiness, setSavingBusiness] = useState(false);
  const [verifyingAnaf, setVerifyingAnaf] = useState(false);
  const [anafNotice, setAnafNotice] = useState<string | null>(null);

  // Email verification resend state (60s cooldown)
  const [sendingVerification, setSendingVerification] = useState(false);
  const [checkingVerification, setCheckingVerification] = useState(false);
  const [verificationCooldown, setVerificationCooldown] = useState(0);
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  // Account deletion modal state
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  React.useEffect(() => {
    if (verificationCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setVerificationCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [verificationCooldown]);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab')?.toLowerCase();
      const highlightParam = params.get('highlight')?.toLowerCase();
      const ret = params.get('returnTo');
      if (ret && ret.startsWith('/')) {
        setReturnTo(ret);
      }
      if (highlightParam === 'new') {
        setHighlightNew(true);
      }
      if (
        tabParam === 'salvari' ||
        tabParam === 'saved_searches' ||
        tabParam === 'cautari' ||
        tabParam === 'favorite' ||
        tabParam === 'anunturi_salvate'
      ) {
        setTab('salvari');
      } else if (!tabParam && highlightParam === 'new') {
        setTab('salvari');
      } else if (tabParam === 'joburi' || tabParam === 'jobs') {
        setTab('jobs');
      } else if (tabParam === 'angajator' || tabParam === 'employer_jobs') {
        setTab('employer_jobs');
      } else if (tabParam === 'notificari' || tabParam === 'notifications') {
        setTab('notifications');
      } else if (tabParam === 'evaluari' || tabParam === 'reviews') {
        setTab('reviews');
      } else if (tabParam === 'firma' || tabParam === 'business') {
        setTab('business');
      } else if (tabParam === 'admin') {
        setTab('admin');
      } else if (tabParam === 'setari' || tabParam === 'settings') {
        setTab('settings');
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setAvatarError(false);
      setEditName(currentUser?.name || '');
      setEditPhone(currentUser?.phone || '');
      setEditContactEmail(currentUser?.contactEmail || currentUser?.email || '');
      setEditCounty(currentUser?.savedAddress?.county || currentUser?.county || 'Constanța');
      setEditCity(currentUser?.savedAddress?.city || currentUser?.city || 'Constanța');
      setEditStreetAddress(currentUser?.savedAddress?.streetAddress || '');

      const bp = currentUser?.businessProfile;
      setBizCompanyName(bp?.companyName || '');
      setBizCui(bp?.cui || '');
      setBizRegCom(bp?.regCom || '');
      setBizPhone(bp?.phone || '');
      setBizEmail(bp?.email || currentUser?.email || '');
      setBizWebsite(bp?.website || '');
      setBizCounty(bp?.county || currentUser?.county || 'Constanța');
      setBizCity(bp?.city || currentUser?.city || 'Constanța');
      setBizAddress(bp?.address || '');
    });
    return () => {
      cancelled = true;
    };
  }, [currentUser]);

  const { cities: citiesInEditCounty, loading: editCitiesLoading } = useCountyCities(editCounty);
  const { cities: citiesInBizCounty, loading: bizCitiesLoading } = useCountyCities(bizCounty);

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

  if (!authResolved) {
    return (
      <div className="mx-auto max-w-[1240px] px-4 py-5 pb-[calc(96px+env(safe-area-inset-bottom,0px))] sm:px-6 sm:py-8 lg:pb-[104px]">
        <div className="mb-6 flex items-center gap-4 rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
          <div className="h-[58px] w-[58px] shrink-0 animate-pulse rounded-full bg-[var(--surface-muted)] motion-reduce:animate-none" />
          <div className="flex-1 space-y-2.5">
            <div className="h-5 w-44 animate-pulse rounded bg-[var(--surface-muted)] motion-reduce:animate-none" />
            <div className="h-3.5 w-64 animate-pulse rounded bg-[var(--surface-muted)] motion-reduce:animate-none" />
          </div>
        </div>
        <div className="mb-6 flex gap-2 overflow-hidden">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-11 w-28 shrink-0 animate-pulse rounded-xl bg-[var(--surface-muted)] motion-reduce:animate-none"
            />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.72fr)_minmax(310px,1fr)]">
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="h-32 animate-pulse rounded-[18px] border border-[var(--border)] bg-[var(--surface)] motion-reduce:animate-none"
              />
            ))}
          </div>
          <div className="hidden h-52 animate-pulse rounded-[20px] border border-[var(--border)] bg-[var(--surface)] motion-reduce:animate-none lg:block" />
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-[1040px] px-4 py-8 pb-[calc(96px+env(safe-area-inset-bottom,0px))] sm:px-6 sm:py-12 lg:pb-[104px]">
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(300px,1fr)]">
          <div className="rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-6 text-center shadow-sm sm:p-8">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[#2563EB] dark:text-[#60A5FA]">
              <User className="h-7 w-7" />
            </span>
            <h1 className="mt-4 font-heading text-2xl font-extrabold text-[var(--text)]">
              Contul meu Zoona
            </h1>
            <p className="mt-2 text-sm text-[var(--text-muted)]">
              Intră în cont pentru a gestiona anunțurile tale gratuite, mesajele și alertele salvate.
            </p>

            <ul className="mt-6 space-y-2.5 text-left text-sm text-[var(--text)]">
              <li className="flex items-center gap-3 rounded-xl bg-[var(--surface-muted)]/70 px-3.5 py-2.5">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>Publici și administrezi anunțuri 100% gratuit</span>
              </li>
              <li className="flex items-center gap-3 rounded-xl bg-[var(--surface-muted)]/70 px-3.5 py-2.5">
                <Bell className="h-5 w-5 shrink-0 text-[#2563EB] dark:text-[#60A5FA]" />
                <span>Alerte instant pentru mesaje și scăderi de preț</span>
              </li>
              <li className="flex items-center gap-3 rounded-xl bg-[var(--surface-muted)]/70 px-3.5 py-2.5">
                <Shield className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>Evaluări reale și profil verificat</span>
              </li>
            </ul>

            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={() => openAuthModal()}
                className="flex min-h-[48px] flex-1 items-center justify-center rounded-xl bg-[#2563EB] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1D4ED8]"
              >
                Intră în cont
              </button>
              <button
                type="button"
                onClick={() => openAuthModal(undefined, 'email-register')}
                className="flex min-h-[48px] flex-1 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-5 py-3 text-sm font-bold text-[var(--text)] transition hover:border-[#2563EB]"
              >
                Creează cont gratuit
              </button>
            </div>
          </div>

          {/* Preferințe rapide fără cont */}
          <div className="rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
            <h2 className="font-heading text-base font-extrabold text-[var(--text)]">
              Preferințe rapide fără cont
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Personalizează modul în care vezi anunțurile pe acest dispozitiv.
            </p>
            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-bold text-[var(--text)]">Monedă</span>
                <div className="flex gap-1.5">
                  {(['RON', 'EUR'] as const).map((curr) => (
                    <button
                      key={curr}
                      type="button"
                      onClick={() => setCurrency(curr)}
                      className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                        currency === curr
                          ? 'border-[#2563EB] bg-[#2563EB] text-white'
                          : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)]'
                      }`}
                    >
                      {curr === 'RON' ? 'lei' : '€'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] pt-3">
                <span className="text-xs font-bold text-[var(--text)]">Aspect</span>
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2 text-xs font-bold text-[var(--text)] transition hover:border-[#2563EB]"
                >
                  {theme === 'dark' ? 'Noapte' : 'Zi'}
                </button>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] pt-3">
                <span className="text-xs font-bold text-[var(--text)]">Text mare</span>
                <button
                  type="button"
                  onClick={toggleLargeText}
                  aria-pressed={largeText}
                  className={`min-h-[44px] rounded-xl border px-4 py-2 text-xs font-bold transition ${
                    largeText
                      ? 'border-[#2563EB] bg-[#2563EB] text-white'
                      : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)]'
                  }`}
                >
                  A+
                </button>
              </div>
            </div>
          </div>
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
  const totalViewsCount = myListings.reduce((sum, item) => sum + (item.views_count || 0), 0);
  const totalSavesCount = favorites.length + savedSearches.length;
  const isVerifiedAccount = Boolean(
    currentUser.email_verified ||
      currentUser.phone_verified ||
      currentUser.auth_provider === 'google' ||
      currentUser.auth_provider === 'facebook'
  );
  const locationParts = [
    currentUser.city?.trim(),
    currentUser.county && currentUser.county !== currentUser.city
      ? currentUser.county.trim()
      : '',
  ].filter(Boolean);
  const locationStr = locationParts.join(', ');
  const metaParts = [currentUser.email || currentUser.phone, locationStr].filter(Boolean);

  return (
    <div className="mx-auto max-w-[1240px] px-4 py-5 pb-[calc(96px+env(safe-area-inset-bottom,0px))] sm:px-6 sm:py-8 lg:pb-[104px]">
      {/* Compact „Min FINN” Profile Header */}
      <div className="rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="relative shrink-0">
              {currentUser.avatar_url && !avatarError ? (
                <img
                  src={currentUser.avatar_url}
                  alt={currentUser.name}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarError(true)}
                  className="h-[52px] w-[52px] rounded-full border border-[var(--border)] object-cover sm:h-[58px] sm:w-[58px]"
                />
              ) : (
                <div className="flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[var(--primary-soft)] font-heading text-lg font-extrabold text-[#2563EB] dark:text-[#60A5FA] sm:h-[58px] sm:w-[58px] sm:text-xl">
                  {getInitials(currentUser.name)}
                </div>
              )}
              {isVerifiedAccount && (
                <span
                  title="Cont verificat"
                  className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-[var(--surface)] bg-emerald-500"
                />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate font-heading text-lg font-extrabold text-[var(--text)] sm:text-xl">
                  {currentUser.name}
                </h1>
                {isVerifiedAccount && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                    <BadgeCheck className="h-3.5 w-3.5" />
                    Cont verificat
                  </span>
                )}
              </div>

              {metaParts.length > 0 && (
                <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                  {metaParts.join(' · ')}
                </p>
              )}

              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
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

          {/* 3 Quick Indicators + Actions */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center lg:gap-4">
            <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-2 text-center sm:min-w-[270px]">
              <div className="px-2 py-1">
                <p className="font-heading text-base font-extrabold tabular-nums text-[var(--text)]">
                  {counts.active}
                </p>
                <p className="text-[10px] font-semibold text-[var(--text-muted)]">
                  Anunțuri active
                </p>
              </div>
              <div className="border-x border-[var(--border)] px-2 py-1">
                <p className="font-heading text-base font-extrabold tabular-nums text-[var(--text)]">
                  {totalViewsCount}
                </p>
                <p className="text-[10px] font-semibold text-[var(--text-muted)]">
                  Vizualizări
                </p>
              </div>
              <div className="px-2 py-1">
                <p className="font-heading text-base font-extrabold tabular-nums text-[var(--text)]">
                  {totalSavesCount}
                </p>
                <p className="text-[10px] font-semibold text-[var(--text-muted)]">
                  Salvări
                </p>
              </div>
            </div>

            <div className="flex w-full items-center gap-2 sm:w-auto">
              <Link
                href="/publica"
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-xs font-bold text-[var(--accent-fg)] shadow-sm transition hover:bg-[var(--accent-hover)] sm:flex-none"
              >
                <Plus className="h-4 w-4" />
                <span>Anunț nou gratuit</span>
              </Link>
              <button
                type="button"
                onClick={logout}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text-muted)] transition hover:text-[var(--danger)]"
              >
                <LogOut className="h-4 w-4" />
                <span>Ieși</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Email verification reminder banner (for email/password accounts with emailVerified === false) */}
      {currentUser.auth_provider !== 'google' &&
        currentUser.auth_provider !== 'facebook' &&
        Boolean(currentUser.email) &&
        !currentUser.email_verified && (
          <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-amber-300/80 bg-amber-50/90 p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between dark:border-amber-700/60 dark:bg-amber-950/35">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300">
                <Mail className="h-4 w-4" />
              </span>
              <div>
                <p className="text-xs font-extrabold text-amber-950 sm:text-sm dark:text-amber-100">
                  Confirmă-ți adresa de email
                </p>
                <p className="mt-0.5 text-xs text-amber-900/90 dark:text-amber-200/90">
                  Adresa <strong>{currentUser.email}</strong> nu este încă verificată. Verifică
                  inbox-ul (și folderul Spam) sau solicită un nou email de confirmare.
                </p>
                {verificationNotice && (
                  <p className="mt-1.5 text-xs font-semibold text-amber-950 dark:text-amber-100">
                    {verificationNotice}
                  </p>
                )}
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                id="cont-resend-verification-btn"
                disabled={sendingVerification || verificationCooldown > 0}
                onClick={async () => {
                  setSendingVerification(true);
                  setVerificationNotice(null);
                  try {
                    const res = await sendVerificationEmail();
                    setVerificationNotice(res.message);
                    if (res.ok && !res.alreadyVerified) {
                      setVerificationCooldown(60);
                    } else if (res.retryAfterSeconds) {
                      setVerificationCooldown(res.retryAfterSeconds);
                    }
                  } finally {
                    setSendingVerification(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Mail className="h-3.5 w-3.5" />
                {sendingVerification
                  ? 'Se trimite...'
                  : verificationCooldown > 0
                  ? `Retrimite în ${verificationCooldown}s`
                  : 'Retrimite emailul de confirmare'}
              </button>
              <button
                type="button"
                disabled={checkingVerification}
                onClick={async () => {
                  setCheckingVerification(true);
                  try {
                    const verified = await refreshEmailVerificationStatus();
                    if (verified) {
                      showToast('Adresa de email este confirmată!');
                    } else {
                      setVerificationNotice(
                        'Emailul nu apare încă confirmat. Apasă pe linkul din mesaj și încearcă din nou.'
                      );
                    }
                  } finally {
                    setCheckingVerification(false);
                  }
                }}
                className="rounded-xl border border-amber-400/70 bg-white/80 px-3 py-2 text-xs font-bold text-amber-950 transition hover:bg-white disabled:opacity-60 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-100"
              >
                {checkingVerification ? 'Se verifică...' : 'Am confirmat deja'}
              </button>
            </div>
          </div>
        )}

      {/* Discreet upgrade card for individual accounts */}
      {(() => {
        const hasBusinessAccount =
          currentUser.accountType === 'business' ||
          Boolean(
            currentUser.businessProfile?.companyName?.trim() ||
              currentUser.businessProfile?.cui?.trim()
          );
        if (hasBusinessAccount) return null;
        return (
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
        );
      })()}

      {/* Tabs */}
      <div className="no-scrollbar mt-5 flex gap-1.5 overflow-x-auto border-b border-[var(--border)] pb-2.5 md:flex-wrap md:gap-2">
        <button
          type="button"
          onClick={() => setTab('listings')}
          className={`min-h-[44px] shrink-0 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
            tab === 'listings'
              ? 'bg-[#2563EB] text-white shadow-sm'
              : 'text-[var(--text-muted)] hover:bg-[var(--surface)]'
          }`}
        >
          Anunțurile mele ({myListings.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('salvari')}
          className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
            tab === 'salvari'
              ? 'bg-[#2563EB] text-white shadow-sm'
              : 'text-[var(--text-muted)] hover:bg-[var(--surface)]'
          }`}
        >
          <Bookmark className="h-3.5 w-3.5" />
          <span>Salvări ({favorites.length + savedSearches.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('reviews')}
          className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
            tab === 'reviews'
              ? 'bg-[#2563EB] text-white shadow-sm'
              : 'text-[var(--text-muted)] hover:bg-[var(--surface)]'
          }`}
        >
          <span>Evaluările mele ({myReviews.length})</span>
          {pendingToRateCount > 0 && (
            <span className="rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent-fg)]">
              {pendingToRateCount}
            </span>
          )}
        </button>
        {(currentUser.accountType === 'business' ||
          Boolean(
            currentUser.businessProfile?.companyName?.trim() ||
              currentUser.businessProfile?.cui?.trim()
          )) && (
          <button
            type="button"
            onClick={() => setTab('business')}
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
              tab === 'business'
                ? 'bg-[#2563EB] text-white shadow-sm'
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
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
              tab === 'employer_jobs'
                ? 'bg-[#2563EB] text-white shadow-sm'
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
          className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
            tab === 'notifications'
              ? 'bg-[#2563EB] text-white shadow-sm'
              : 'text-[var(--text-muted)] hover:bg-[var(--surface)]'
          }`}
        >
          <Bell className="h-3.5 w-3.5" />
          <span>Notificări</span>
        </button>
        {currentUser.accountType !== 'business' && (
          <button
            type="button"
            onClick={() => setTab('jobs')}
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
              tab === 'jobs'
                ? 'bg-[#2563EB] text-white shadow-sm'
                : 'text-[var(--text-muted)] hover:bg-[var(--surface)]'
            }`}
          >
            <Briefcase className="h-3.5 w-3.5" />
            <span>Joburi</span>
          </button>
        )}
        {(currentUser.role === 'admin' ||
          currentUser.email?.toLowerCase() === 'eu.andrei89@gmail.com') && (
          <button
            type="button"
            onClick={() => setTab('admin')}
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
              tab === 'admin'
                ? 'bg-[#2563EB] text-white shadow-sm'
                : 'text-[var(--text-muted)] hover:bg-[var(--surface)]'
            }`}
          >
            <Shield className="h-3.5 w-3.5" />
            <span>Admin</span>
            {openAdminReportsCount > 0 && (
              <span className="rounded-full bg-[var(--danger)] px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                {openAdminReportsCount}
              </span>
            )}
          </button>
        )}
        <button
          type="button"
          onClick={() => setTab('settings')}
          className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
            tab === 'settings'
              ? 'bg-[#2563EB] text-white shadow-sm'
              : 'text-[var(--text-muted)] hover:bg-[var(--surface)]'
          }`}
        >
          <Settings className="h-3.5 w-3.5" />
          <span>Setări</span>
        </button>
      </div>

      {/* 2-Column Desktop Grid: Left = Active Tab, Right = Preferințe rapide + Favorite & Alerte preview */}
      <div className="mt-5 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.72fr)_minmax(310px,1fr)]">
        <div className="min-w-0">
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
                className="inline-flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] transition hover:border-[#2563EB] hover:text-[#2563EB]"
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
                  className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] pl-10 pr-4 text-base text-[var(--text)]"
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
                  className={`min-h-[44px] shrink-0 rounded-full border px-4 py-2 text-xs font-bold transition ${
                    statusFilter === seg.id
                      ? 'border-[#2563EB] bg-[#2563EB] text-white shadow-sm'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:border-[#2563EB]'
                  }`}
                >
                  {seg.label}
                </button>
              ))}
            </div>

            {/* Listings list */}
            {filteredListings.length === 0 ? (
              <div className="rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-10 text-center shadow-sm">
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
                  className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#1D4ED8]"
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
                  const priceLabel = formatListingPriceText(item, currency);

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
                      className="rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm"
                    >
                      <Link
                        href={`/anunt/${item.slug}-${item.id}`}
                        className="flex items-start gap-3.5"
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
                          className="h-[78px] w-[96px] shrink-0 rounded-xl object-cover sm:h-[96px] sm:w-[128px]"
                          loading="lazy"
                          decoding="async"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="line-clamp-2 font-heading text-sm font-bold leading-snug text-[var(--text)] sm:text-base">
                              {item.title}
                            </h3>
                            <span
                              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${statusBadge.cls}`}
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
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <Eye className="h-3.5 w-3.5 text-[var(--text-subtle)]" />
                                {item.views_count}
                              </span>
                              <span className="inline-flex items-center gap-1 tabular-nums">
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

                      {/* 1-tap Quick Actions (all >= 44px) */}
                      <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3">
                        {effStatus === 'active' && (
                          <div className="w-full space-y-2">
                            <div className="grid grid-cols-3 gap-2">
                              <Link
                                href={`/promoveaza/${item.id}`}
                                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[var(--accent)] px-2.5 py-2 text-xs font-bold text-[var(--accent-fg)] transition hover:bg-[var(--accent-hover)]"
                              >
                                <TrendingUp className="h-3.5 w-3.5 shrink-0" />
                                <span>Promovează</span>
                              </Link>
                              <Link
                                href={`/editeaza/${item.id}`}
                                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-2.5 py-2 text-xs font-semibold text-[var(--text)] transition hover:border-[#2563EB]"
                              >
                                <Edit3 className="h-3.5 w-3.5 shrink-0" />
                                <span>Editează</span>
                              </Link>
                              <button
                                type="button"
                                onClick={() => setMarkSoldListingId(item.id)}
                                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#2563EB]/30 bg-[var(--primary-soft)] px-2.5 py-2 text-xs font-bold text-[#2563EB] transition hover:bg-[#2563EB] hover:text-white dark:text-[#60A5FA]"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                <span>Vândut</span>
                              </button>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  updateListing(item.id, { status: 'paused' });
                                  showToast('Anunțul a fost pus în pauză.');
                                }}
                                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2 text-xs font-bold text-[var(--text-muted)] transition hover:border-[#2563EB] hover:text-[var(--text)]"
                              >
                                <EyeOff className="h-3.5 w-3.5" />
                                <span>Pauză</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteConfirmListing(item)}
                                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-4 py-2 text-xs font-bold text-[var(--danger)] transition hover:bg-[var(--danger)] hover:text-white"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Șterge</span>
                              </button>
                            </div>
                          </div>
                        )}

                        {effStatus === 'expired' && (
                          <>
                            <button
                              type="button"
                              onClick={() => republishListing(item.id)}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#1D4ED8]"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              <span>Republică gratuit (+30 zile)</span>
                            </button>
                            <Link
                              href={`/editeaza/${item.id}`}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2 text-xs font-semibold text-[var(--text)]"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              <span>Editează</span>
                            </Link>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmListing(item)}
                              aria-label="Șterge anunțul"
                              className="ml-auto inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] px-3.5 py-2 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-bg)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Șterge</span>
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
                            <Link
                              href={`/editeaza/${item.id}`}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2 text-xs font-semibold text-[var(--text)]"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              <span>{effStatus === 'rejected' ? 'Editează și retrimite' : 'Editează'}</span>
                            </Link>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmListing(item)}
                              aria-label="Șterge anunțul"
                              className="ml-auto inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] px-3.5 py-2 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-bg)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Șterge</span>
                            </button>
                          </>
                        )}

                        {(effStatus === 'sold' || effStatus === 'paused') && (
                          <>
                            <button
                              type="button"
                              onClick={() => republishListing(item.id)}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#1D4ED8]"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              <span>Reactivează (+30 zile)</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmListing(item)}
                              aria-label="Șterge anunțul"
                              className="ml-auto inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] px-3.5 py-2 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-bg)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Șterge</span>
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
            {(() => {
              const visiblePromotionOrders = promotionOrders.filter((ord) => {
                const targetListing = listings.find((l) => l.id === ord.listing_id);
                if (ord.status === 'paid') return true;
                return Boolean(targetListing);
              });
              if (visiblePromotionOrders.length === 0) return null;
              return (
                <div className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
                  <div className="mb-3 flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[var(--accent)]" />
                    <h3 className="font-heading text-sm font-bold text-[var(--text)]">
                      Promovările mele ({visiblePromotionOrders.length})
                    </h3>
                  </div>
                  <div className="space-y-2">
                    {visiblePromotionOrders.slice(0, 10).map((ord) => {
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
                              {targetListing?.title || 'Anunț șters'} ·{' '}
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
              );
            })()}
          </div>
        )}

        {tab === 'reviews' && <MyReviewsPanel />}

        {tab === 'settings' && (
          <div className="space-y-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            {/* Secțiune 1: Date personale implicite pentru anunțuri */}
            <form
              id="settings-personal-form"
              onSubmit={async (e) => {
                e.preventDefault();
                const cleanedPhone = editPhone.replace(/\s+/g, ' ').trim();
                if (cleanedPhone && !/^(\+?4?0)?7\d{8}$/.test(cleanedPhone.replace(/\s+/g, ''))) {
                  showToast('Introdu un număr de telefon românesc valid (07xx xxx xxx).');
                  return;
                }
                const cleanedName = editName.trim();
                const cleanedEmail = editContactEmail.trim();
                const cleanedStreet = editStreetAddress.trim();
                setSavingProfile(true);
                try {
                  await updateUserProfile({
                    ...(cleanedName ? { name: cleanedName } : {}),
                    phone: cleanedPhone,
                    contactEmail: cleanedEmail || undefined,
                    county: editCounty,
                    city: editCity,
                    savedAddress: {
                      county: editCounty,
                      city: editCity,
                      ...(cleanedStreet ? { streetAddress: cleanedStreet } : {}),
                    },
                  });
                } finally {
                  setSavingProfile(false);
                }
              }}
              className="space-y-4 border-b border-[var(--border)] pb-5"
            >
              <div>
                <h2 className="font-heading text-base font-bold text-[var(--text)]">
                  Date personale implicite pentru anunțuri
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Se precompletează automat când publici un anunț nou ca persoană fizică.
                  Modificările făcute direct în formularul de publicare nu suprascriu aceste date.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="profile-name-input"
                    className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]"
                  >
                    Nume afișat
                  </label>
                  <input
                    id="profile-name-input"
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="Nume și prenume"
                    className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 text-base text-[var(--text)]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="profile-phone-input"
                    className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]"
                  >
                    Telefon implicit
                  </label>
                  <input
                    id="profile-phone-input"
                    type="tel"
                    inputMode="tel"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="07xx xxx xxx"
                    className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 text-base text-[var(--text)]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="profile-contact-email-input"
                  className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]"
                >
                  Email de contact
                </label>
                <input
                  id="profile-contact-email-input"
                  type="email"
                  value={editContactEmail}
                  onChange={(e) => setEditContactEmail(e.target.value)}
                  placeholder={currentUser.email || 'nume@exemplu.ro'}
                  className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 text-base text-[var(--text)]"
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
                  <LocationCombobox
                    id="profile-county-select"
                    title="Alege județul"
                    value={editCounty}
                    placeholder="Alege județul..."
                    searchPlaceholder="Caută județul..."
                    options={ROMANIAN_COUNTIES.map((c) => ({ value: c, label: c }))}
                    onChange={(nextCounty) => {
                      setEditCounty(nextCounty);
                      const first = getCitiesByCounty(nextCounty)[0];
                      setEditCity(first?.name || nextCounty);
                    }}
                    triggerClassName="min-h-[48px] text-base bg-[var(--surface-muted)]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="profile-city-select"
                    className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]"
                  >
                    Oraș / Sat / Sector
                  </label>
                  <LocationCombobox
                    id="profile-city-select"
                    title={`Alege orașul / satul (${editCounty})`}
                    value={editCity}
                    placeholder="Alege orașul / satul..."
                    searchPlaceholder="Caută oraș, comună sau sat..."
                    loading={editCitiesLoading}
                    options={citiesInEditCounty.map((c) => ({ value: c.name, label: c.name }))}
                    onChange={(val) => setEditCity(val)}
                    triggerClassName="min-h-[48px] text-base bg-[var(--surface-muted)]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="profile-street-input"
                  className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]"
                >
                  Stradă, bl., nr. (opțional)
                </label>
                <input
                  id="profile-street-input"
                  type="text"
                  value={editStreetAddress}
                  onChange={(e) => setEditStreetAddress(e.target.value)}
                  placeholder="ex. Str. Exemplu nr. 10, bl. A1"
                  className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 text-base text-[var(--text)]"
                />
              </div>

              <button
                type="submit"
                id="settings-save-personal-btn"
                disabled={savingProfile}
                className="min-h-[48px] rounded-xl bg-[#2563EB] px-6 py-2.5 text-sm font-bold text-white transition hover:bg-[#1D4ED8] disabled:opacity-60"
              >
                {savingProfile ? 'Se salvează...' : 'Salvează datele'}
              </button>
            </form>

            {/* Secțiune 2: Date firmă salvate (doar pentru conturile de firmă) */}
            {(currentUser.accountType === 'business' ||
              Boolean(
                currentUser.businessProfile?.companyName?.trim() ||
                  currentUser.businessProfile?.cui?.trim()
              )) && (
              <form
                id="settings-business-form"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const cleanedPhone = bizPhone.replace(/\s+/g, ' ').trim();
                  if (cleanedPhone && cleanedPhone.replace(/\D/g, '').length < 9) {
                    showToast('Introdu un număr de telefon valid pentru firmă.');
                    return;
                  }
                  const cleanedCompanyName = bizCompanyName.trim();
                  if (!cleanedCompanyName) {
                    showToast('Denumirea firmei este obligatorie.');
                    return;
                  }
                  setSavingBusiness(true);
                  setAnafNotice(null);
                  try {
                    const baseBp: BusinessProfile = currentUser.businessProfile || {
                      cui: bizCui.trim(),
                      companyName: cleanedCompanyName,
                      address: bizAddress.trim(),
                      county: bizCounty,
                      city: bizCity,
                      phone: cleanedPhone,
                      vatPayer: false,
                      anafStatus: 'active',
                      anafCheckedAt: new Date().toISOString(),
                      verificationStatus: 'pending',
                    };
                    const localUpdatedBp: BusinessProfile = {
                      ...baseBp,
                      companyName: cleanedCompanyName,
                      cui: bizCui.trim() || baseBp.cui,
                      regCom: bizRegCom.trim(),
                      phone: cleanedPhone,
                      email: bizEmail.trim(),
                      website: bizWebsite.trim(),
                      county: bizCounty,
                      city: bizCity,
                      address: bizAddress.trim(),
                    };

                    if (isFirebaseConfigured) {
                      const token = await auth?.currentUser?.getIdToken().catch(() => null);
                      if (token) {
                        const res = await fetch('/api/account/business-profile', {
                          method: 'POST',
                          headers: {
                            'Content-Type': 'application/json',
                            Authorization: `Bearer ${token}`,
                          },
                          body: JSON.stringify({
                            mode: 'update_details',
                            companyName: localUpdatedBp.companyName,
                            cui: localUpdatedBp.cui,
                            regCom: localUpdatedBp.regCom,
                            phone: localUpdatedBp.phone,
                            email: localUpdatedBp.email,
                            website: localUpdatedBp.website,
                            county: localUpdatedBp.county,
                            city: localUpdatedBp.city,
                            address: localUpdatedBp.address,
                          }),
                        });
                        const data = (await res.json().catch(() => ({}))) as {
                          ok?: boolean;
                          error?: string;
                          businessProfile?: BusinessProfile;
                        };
                        if (!res.ok) {
                          throw new Error(data.error || 'Nu am putut salva datele firmei.');
                        }
                        await updateUserProfile({
                          businessProfile: data.businessProfile || localUpdatedBp,
                        });
                        showToast('Datele firmei au fost salvate.');
                        return;
                      }
                    }

                    await updateUserProfile({ businessProfile: localUpdatedBp });
                    showToast('Datele firmei au fost salvate.');
                  } catch (err) {
                    showToast(
                      err instanceof Error ? err.message : 'Eroare la salvarea datelor firmei.'
                    );
                  } finally {
                    setSavingBusiness(false);
                  }
                }}
                className="space-y-4 border-b border-[var(--border)] pb-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="flex items-center gap-2 font-heading text-base font-bold text-[var(--text)]">
                      <Building2 className="h-4 w-4 text-[var(--primary)]" />
                      Date firmă salvate (implicite pentru anunțuri)
                    </h2>
                    <p className="text-xs text-[var(--text-muted)]">
                      Se precompletează automat la fiecare anunț nou postat în modul Firmă.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="biz-company-name-input"
                      className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]"
                    >
                      Denumire firmă
                    </label>
                    <input
                      id="biz-company-name-input"
                      type="text"
                      value={bizCompanyName}
                      onChange={(e) => setBizCompanyName(e.target.value)}
                      placeholder="S.C. Exemplu S.R.L."
                      className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 text-base text-[var(--text)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="biz-cui-input"
                      className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]"
                    >
                      CUI
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="biz-cui-input"
                        type="text"
                        value={bizCui}
                        onChange={(e) => setBizCui(e.target.value)}
                        placeholder="ex. 12345678"
                        className="min-h-[48px] min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 text-base text-[var(--text)]"
                      />
                      <button
                        type="button"
                        disabled={verifyingAnaf || !bizCui.trim()}
                        onClick={async () => {
                          setVerifyingAnaf(true);
                          setAnafNotice(null);
                          try {
                            const res = await fetch('/api/company/lookup-cui', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ cui: bizCui.trim() }),
                            });
                            const data = (await res.json().catch(() => ({}))) as {
                              found?: boolean;
                              companyName?: string;
                              regCom?: string;
                              address?: string;
                              county?: string;
                              error?: string;
                            };
                            if (!res.ok || !data.found) {
                              setAnafNotice(
                                data.error || 'Firma nu a fost găsită automat în registrul ANAF.'
                              );
                              return;
                            }
                            if (data.companyName) setBizCompanyName(data.companyName);
                            if (data.regCom) setBizRegCom(data.regCom);
                            if (data.address) setBizAddress(data.address);
                            if (data.county) setBizCounty(data.county);
                            setAnafNotice('Datele au fost preluate din ANAF. Apasă „Salvează datele firmei” pentru confirmare.');
                          } catch {
                            setAnafNotice('Nu am putut interoga ANAF acum. Încearcă din nou.');
                          } finally {
                            setVerifyingAnaf(false);
                          }
                        }}
                        className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-xs font-bold text-[var(--primary)] transition hover:border-[var(--primary)] disabled:opacity-60"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${verifyingAnaf ? 'animate-spin' : ''}`} />
                        {verifyingAnaf ? 'Verifică...' : 'ANAF'}
                      </button>
                    </div>
                  </div>
                </div>

                {anafNotice && (
                  <p className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-xs text-[var(--text-muted)]">
                    {anafNotice}
                  </p>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="biz-regcom-input"
                      className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]"
                    >
                      Nr. ORC
                    </label>
                    <input
                      id="biz-regcom-input"
                      type="text"
                      value={bizRegCom}
                      onChange={(e) => setBizRegCom(e.target.value)}
                      placeholder="ex. J13/1234/2024"
                      className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 text-base text-[var(--text)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="biz-phone-input"
                      className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]"
                    >
                      Telefon firmă
                    </label>
                    <input
                      id="biz-phone-input"
                      type="tel"
                      value={bizPhone}
                      onChange={(e) => setBizPhone(e.target.value)}
                      placeholder="07xx xxx xxx"
                      className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 text-base text-[var(--text)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="biz-email-input"
                      className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]"
                    >
                      Email firmă
                    </label>
                    <input
                      id="biz-email-input"
                      type="email"
                      value={bizEmail}
                      onChange={(e) => setBizEmail(e.target.value)}
                      placeholder="office@firma.ro"
                      className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 text-base text-[var(--text)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="biz-website-input"
                      className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]"
                    >
                      Website (opțional)
                    </label>
                    <input
                      id="biz-website-input"
                      type="url"
                      value={bizWebsite}
                      onChange={(e) => setBizWebsite(e.target.value)}
                      placeholder="https://firma.ro"
                      className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 text-base text-[var(--text)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="biz-county-select"
                      className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]"
                    >
                      Județ sediu
                    </label>
                    <LocationCombobox
                      id="biz-county-select"
                      title="Alege județul sediului"
                      value={bizCounty}
                      placeholder="Alege județul..."
                      searchPlaceholder="Caută județul..."
                      options={ROMANIAN_COUNTIES.map((c) => ({ value: c, label: c }))}
                      onChange={(nextCounty) => {
                        setBizCounty(nextCounty);
                        const first = getCitiesByCounty(nextCounty)[0];
                        setBizCity(first?.name || nextCounty);
                      }}
                      triggerClassName="bg-[var(--surface-muted)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="biz-city-select"
                      className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]"
                    >
                      Oraș / Sat sediu
                    </label>
                    <LocationCombobox
                      id="biz-city-select"
                      title={`Alege orașul / satul sediului (${bizCounty})`}
                      value={bizCity}
                      placeholder="Alege orașul / satul..."
                      searchPlaceholder="Caută oraș, comună sau sat..."
                      loading={bizCitiesLoading}
                      options={citiesInBizCounty.map((c) => ({ value: c.name, label: c.name }))}
                      onChange={(val) => setBizCity(val)}
                      triggerClassName="bg-[var(--surface-muted)]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="biz-address-input"
                    className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]"
                  >
                    Sediu / Adresă firmă
                  </label>
                  <input
                    id="biz-address-input"
                    type="text"
                    value={bizAddress}
                    onChange={(e) => setBizAddress(e.target.value)}
                    placeholder="Stradă, nr., bloc, ap."
                    className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 text-base text-[var(--text)]"
                  />
                </div>

                <button
                  type="submit"
                  id="settings-save-business-btn"
                  disabled={savingBusiness}
                  className="min-h-[48px] rounded-xl bg-[#2563EB] px-6 py-2.5 text-sm font-bold text-white transition hover:bg-[#1D4ED8] disabled:opacity-60"
                >
                  {savingBusiness ? 'Se salvează...' : 'Salvează datele firmei'}
                </button>
              </form>
            )}

            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-[var(--text)]">Monedă preferată</p>
                <p className="text-xs text-[var(--text-muted)]">Conversie orientativă automată</p>
              </div>
              <button
                type="button"
                onClick={() => setCurrency(currency === 'RON' ? 'EUR' : 'RON')}
                className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2 text-xs font-bold text-[#2563EB] dark:text-[#60A5FA]"
              >
                {currency === 'RON' ? 'RON (lei)' : 'EUR (€)'}
              </button>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
              <div>
                <p className="text-sm font-bold text-[var(--text)]">Aspect aplicație</p>
                <p className="text-xs text-[var(--text-muted)]">Luminos (implicit) sau întunecat</p>
              </div>
              <button
                type="button"
                onClick={toggleTheme}
                className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2 text-xs font-bold text-[var(--text)]"
              >
                {theme === 'dark' ? 'Mod întunecat' : 'Mod luminos'}
              </button>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
              <div>
                <p className="text-sm font-bold text-[var(--text)]">Text mare (A+)</p>
                <p className="text-xs text-[var(--text-muted)]">Mărește fontul și butoanele pentru citire ușoară</p>
              </div>
              <button
                type="button"
                onClick={toggleLargeText}
                aria-pressed={largeText}
                className={`min-h-[44px] rounded-xl border px-4 py-2 text-xs font-bold transition ${
                  largeText
                    ? 'border-[#2563EB] bg-[#2563EB] text-white'
                    : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)]'
                }`}
              >
                {largeText ? 'Activat (A+)' : 'Normal'}
              </button>
            </div>

            {/* Schimbare parolă (pentru conturile cu email și parolă) */}
            {currentUser.auth_provider !== 'google' &&
              currentUser.auth_provider !== 'facebook' &&
              Boolean(currentUser.email) && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setPasswordError(null);
                    setPasswordSuccess(null);
                    if (newPassword.length < 6) {
                      setPasswordError('Noua parolă trebuie să aibă cel puțin 6 caractere.');
                      return;
                    }
                    if (newPassword !== confirmNewPassword) {
                      setPasswordError('Parolele noi introduse nu coincid.');
                      return;
                    }
                    if (newPassword === currentPassword) {
                      setPasswordError('Noua parolă trebuie să fie diferită de cea curentă.');
                      return;
                    }
                    setChangingPassword(true);
                    try {
                      await changePassword(currentPassword, newPassword);
                      setCurrentPassword('');
                      setNewPassword('');
                      setConfirmNewPassword('');
                      setPasswordSuccess(
                        'Parola a fost modificată cu succes. Ți-am trimis un email de confirmare.'
                      );
                    } catch (err) {
                      setPasswordError(
                        err instanceof Error ? err.message : 'Nu am putut modifica parola.'
                      );
                    } finally {
                      setChangingPassword(false);
                    }
                  }}
                  className="space-y-3 border-t border-[var(--border)] pt-5"
                >
                  <div className="flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-[var(--primary)]" />
                    <div>
                      <h3 className="font-heading text-sm font-bold text-[var(--text)]">
                        Securitate și schimbare parolă
                      </h3>
                      <p className="text-xs text-[var(--text-muted)]">
                        După modificare vei primi automat un email de confirmare din motive de
                        securitate.
                      </p>
                    </div>
                  </div>

                  {passwordError && (
                    <div className="rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3 py-2 text-xs font-medium text-[var(--danger)]">
                      {passwordError}
                    </div>
                  )}
                  {passwordSuccess && (
                    <div className="rounded-xl border border-[var(--success)]/30 bg-[var(--success-bg)] px-3 py-2 text-xs font-medium text-[#047857] dark:text-emerald-300">
                      {passwordSuccess}
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor="settings-current-password"
                        className="mb-1 block text-xs font-bold text-[var(--text-subtle)]"
                      >
                        Parola curentă
                      </label>
                      <input
                        id="settings-current-password"
                        type="password"
                        required
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="••••••••"
                        className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-sm text-[var(--text)]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="settings-new-password"
                        className="mb-1 block text-xs font-bold text-[var(--text-subtle)]"
                      >
                        Parola nouă
                      </label>
                      <input
                        id="settings-new-password"
                        type="password"
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Minim 6 caractere"
                        className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-sm text-[var(--text)]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="settings-confirm-new-password"
                        className="mb-1 block text-xs font-bold text-[var(--text-subtle)]"
                      >
                        Confirmă parola nouă
                      </label>
                      <input
                        id="settings-confirm-new-password"
                        type="password"
                        required
                        minLength={6}
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        placeholder="Reintrodu parola"
                        className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-sm text-[var(--text)]"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={changingPassword}
                    className="rounded-xl bg-[var(--primary)] px-4 py-2 text-xs font-bold text-white transition hover:bg-[var(--primary-hover)] disabled:opacity-60"
                  >
                    {changingPassword ? 'Se actualizează...' : 'Actualizează parola'}
                  </button>
                </form>
              )}

            {/* Zonă periculoasă: Ștergere cont GDPR */}
            <div className="space-y-3 border-t border-[var(--border)] pt-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--danger)]/30 bg-[var(--danger-bg)]/60 p-4">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--danger)]" />
                  <div>
                    <p className="text-sm font-bold text-[var(--text)]">
                      Ștergere cont și date personale (GDPR)
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
                      Șterge definitiv contul, anunțurile, căutările salvate, profilul CV și
                      subscripțiile Push. Vei primi un email de confirmare GDPR.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  id="cont-open-delete-account-btn"
                  onClick={() => {
                    setDeleteConfirmText('');
                    setDeleteError(null);
                    setDeleteModalOpen(true);
                  }}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[var(--danger)] bg-[var(--surface)] px-3.5 py-2 text-xs font-bold text-[var(--danger)] transition hover:bg-[var(--danger)] hover:text-white"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Șterge contul
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === 'salvari' && (
          <div className="space-y-6">
            {/* Anunțuri salvate (Favorite) */}
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Heart className="h-4 w-4 text-[var(--danger)]" />
                  <h2 className="font-heading text-base font-bold text-[var(--text)]">
                    Anunțuri salvate ({listings.filter((l) => favorites.includes(l.id)).length})
                  </h2>
                </div>
                <Link
                  href="/favorite"
                  className="text-xs font-semibold text-[var(--primary)] hover:underline"
                >
                  Deschide pagina Favorite →
                </Link>
              </div>

              {(() => {
                const favListings = listings.filter((l) => favorites.includes(l.id));
                if (favListings.length === 0) {
                  return (
                    <div className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-muted)]/50 p-6 text-center">
                      <p className="text-sm font-semibold text-[var(--text)]">
                        Nu ai niciun anunț salvat încă
                      </p>
                      <p className="mt-1 text-xs text-[var(--text-muted)]">
                        Apasă pe inimă la anunțurile care te interesează pentru a le păstra aici.
                      </p>
                      <Link
                        href="/anunturi"
                        className="mt-3 inline-block rounded-xl bg-[var(--primary)] px-4 py-2 text-xs font-bold text-white"
                      >
                        Explorează anunțuri
                      </Link>
                    </div>
                  );
                }
                return (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                    {favListings.map((item) => (
                      <ListingCard key={item.id} listing={item} />
                    ))}
                  </div>
                );
              })()}
            </section>

            {/* Căutări salvate */}
            <SavedSearchesTab highlightNew={highlightNew} />
          </div>
        )}

        {tab === 'notifications' && <NotificationsSettingsTab />}

        {tab === 'jobs' && <UserJobsTab returnTo={returnTo} />}

        {tab === 'business' && <BusinessAccountTab />}

        {tab === 'employer_jobs' && <EmployerJobsTab />}

        {tab === 'admin' &&
          (currentUser.role === 'admin' ||
            currentUser.email?.toLowerCase() === 'eu.andrei89@gmail.com') && (
            <AdminAccountTab onOpenReportsCountChange={setOpenAdminReportsCount} />
          )}
        </div>

        {/* Right Column: Preferințe rapide + Favorite & Alerte preview */}
        <aside className="min-w-0 space-y-4 lg:sticky lg:top-[82px] lg:self-start">
          {/* Preferințe rapide */}
          <div className="rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
            <h2 className="font-heading text-sm font-extrabold text-[var(--text)]">
              Preferințe rapide
            </h2>
            <div className="mt-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-muted)]">Monedă</span>
                <div className="flex gap-1.5">
                  {(['RON', 'EUR'] as const).map((curr) => (
                    <button
                      key={curr}
                      type="button"
                      onClick={() => setCurrency(curr)}
                      className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                        currency === curr
                          ? 'border-[#2563EB] bg-[#2563EB] text-white shadow-sm'
                          : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)]'
                      }`}
                    >
                      {curr === 'RON' ? 'lei' : '€'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
                <span className="text-xs font-semibold text-[var(--text-muted)]">Aspect</span>
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2 text-xs font-bold text-[var(--text)] transition hover:border-[#2563EB]"
                >
                  {theme === 'dark' ? 'Noapte' : 'Zi'}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
                <span className="text-xs font-semibold text-[var(--text-muted)]">Text mare</span>
                <button
                  type="button"
                  onClick={toggleLargeText}
                  aria-pressed={largeText}
                  className={`min-h-[44px] rounded-xl border px-4 py-2 text-xs font-bold transition ${
                    largeText
                      ? 'border-[#2563EB] bg-[#2563EB] text-white shadow-sm'
                      : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)]'
                  }`}
                >
                  A+
                </button>
              </div>
            </div>
          </div>

          {/* Favorite & Alerte preview */}
          <div className="rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-heading text-sm font-extrabold text-[var(--text)]">
                Favorite & Alerte
              </h2>
              <Link
                href="/favorite"
                className="text-xs font-bold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
              >
                Vezi toate →
              </Link>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <Link
                href="/favorite"
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3 transition hover:border-[#2563EB]/50"
              >
                <p className="font-heading text-base font-extrabold tabular-nums text-[var(--text)]">
                  {favorites.length}
                </p>
                <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                  Anunțuri salvate
                </p>
              </Link>
              <button
                type="button"
                onClick={() => setTab('salvari')}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3 text-left transition hover:border-[#2563EB]/50"
              >
                <p className="font-heading text-base font-extrabold tabular-nums text-[var(--text)]">
                  {savedSearches.length}
                </p>
                <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                  Căutări salvate
                </p>
              </button>
            </div>

            {(() => {
              const previewFavs = listings
                .filter((l) => favorites.includes(l.id))
                .slice(0, 2);
              if (previewFavs.length === 0) return null;
              return (
                <div className="mt-3 space-y-2 border-t border-[var(--border)] pt-3">
                  {previewFavs.map((fav) => (
                    <Link
                      key={fav.id}
                      href={`/anunt/${fav.slug}-${fav.id}`}
                      className="flex items-center gap-2.5 rounded-xl p-1.5 transition hover:bg-[var(--surface-muted)]"
                    >
                      <img
                        src={
                          fav.thumbnailUrl ||
                          fav.imageThumbs?.[0] ||
                          fav.images[0]?.thumbUrl ||
                          fav.images[0]?.url ||
                          '/images/iphone_14_pro.jpg'
                        }
                        alt={fav.title}
                        className="h-11 w-11 shrink-0 rounded-lg object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-[var(--text)]">{fav.title}</p>
                        <p className="text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                          {formatListingPriceText(fav, currency)}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              );
            })()}

            <button
              type="button"
              onClick={() => setTab('notifications')}
              className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2 text-xs font-bold text-[var(--text)] transition hover:border-[#2563EB]"
            >
              <Bell className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
              <span>Gestionează alertele</span>
            </button>
          </div>
        </aside>
      </div>

      {/* Delete Account GDPR Confirmation Modal */}
      {deleteModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-modal-title"
        >
          <div className="w-full max-w-md space-y-4 rounded-t-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl sm:rounded-3xl">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--danger-bg)] text-[var(--danger)]">
                  <AlertTriangle className="h-5 w-5" />
                </span>
                <div>
                  <h3
                    id="delete-account-modal-title"
                    className="font-heading text-base font-extrabold text-[var(--text)]"
                  >
                    Ștergi definitiv contul Zoona?
                  </h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    Această acțiune este ireversibilă.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeleteModalOpen(false)}
                aria-label="Închide"
                className="rounded-full p-1 text-[var(--text-subtle)] hover:bg-[var(--surface-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3 text-xs leading-relaxed text-[var(--text-muted)]">
              <p>
                Vor fi șterse definitiv: profilul tău, toate anunțurile publicate, căutările
                salvate, profilul CV / aplicările la joburi și subscripțiile Push.
              </p>
              <p>
                Doar eventualele documente financiar-contabile pentru promovări plătite (dacă au
                existat) se păstrează strict pe durata impusă de legislația fiscală din România.
              </p>
            </div>

            {deleteError && (
              <div className="rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3 py-2 text-xs font-medium text-[var(--danger)]">
                {deleteError}
              </div>
            )}

            <div>
              <label
                htmlFor="delete-confirm-input"
                className="mb-1 block text-xs font-bold text-[var(--text)]"
              >
                Tastează <span className="text-[var(--danger)]">STERGE</span> pentru a confirma
              </label>
              <input
                id="delete-confirm-input"
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="STERGE"
                className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-base font-bold uppercase text-[var(--text)]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => setDeleteModalOpen(false)}
                className="rounded-xl border border-[var(--border)] px-4 py-2 text-xs font-bold text-[var(--text-muted)]"
              >
                Anulează
              </button>
              <button
                type="button"
                id="cont-confirm-delete-account-btn"
                disabled={
                  deletingAccount || deleteConfirmText.trim().toUpperCase() !== 'STERGE'
                }
                onClick={async () => {
                  setDeletingAccount(true);
                  setDeleteError(null);
                  try {
                    await deleteAccount();
                    setDeleteModalOpen(false);
                    router.push('/');
                  } catch (err) {
                    setDeleteError(
                      err instanceof Error
                        ? err.message
                        : 'Nu am putut șterge contul. Încearcă din nou.'
                    );
                  } finally {
                    setDeletingAccount(false);
                  }
                }}
                className="rounded-xl bg-[var(--danger)] px-4 py-2 text-xs font-bold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {deletingAccount ? 'Se șterge...' : 'Șterge definitiv contul'}
              </button>
            </div>
          </div>
        </div>
      )}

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

      <DeleteListingModal
        open={Boolean(deleteConfirmListing)}
        listingTitle={deleteConfirmListing?.title || ''}
        onCancel={() => setDeleteConfirmListing(null)}
        onConfirm={() => {
          if (deleteConfirmListing) {
            deleteListing(deleteConfirmListing.id);
          }
          setDeleteConfirmListing(null);
        }}
      />

      <MarkSoldModal
        listingId={markSoldListingId}
        onClose={() => setMarkSoldListingId(null)}
      />
    </div>
  );
}
