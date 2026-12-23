'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BadgeCheck,
  Bell,
  BellRing,
  Briefcase,
  ArrowLeftRight,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Eye,
  FileText,
  Flag,
  Heart,
  Loader2,
  MapPin,
  Maximize2,
  MessageCircle,
  Phone,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Star,
  TrendingUp,
  Truck,
  User,
  X,
} from 'lucide-react';
import {
  getCategoryById,
  getSubcategoryBySlug,
  getSubcategorySchema,
} from '@/lib/categories';
import { getCategoryUx } from '@/lib/category-ux';
import { trackContactSeller } from '@/lib/analytics';
import {
  conditionLabel,
  formatMemberSinceRo,
  formatRelativeTimeRo,
  formatResponseTimeRo,
  formatWhatsAppUrl,
  getInitials,
  getListingPriceDisplay,
  maskPhone,
  normalizeRo,
  sellerTypeLabel,
  slugifyRo,
} from '@/lib/diacritics';
import localitatiIndex from '@/data/localitati-index.json';
import { findCityByNameOrSlug } from '@/lib/locations';
import { auth, isFirebaseConfigured } from '@/lib/firebase';
import {
  createJobApplication,
  fetchJobProfile,
  fetchMyJobApplications,
} from '@/lib/jobs-service';
import { getEffectiveListingStatus } from '@/lib/listing-lifecycle';
import { isListingPromoted } from '@/lib/search';
import { computeUserRatingStats, formatScore10 } from '@/lib/ratings';
import type { JobApplication, JobProfile } from '@/lib/types';
import { CategoryIcon } from './CategoryIcon';
import { useMarketplace } from './MarketplaceProvider';
import { ListingCard } from './ListingCard';

export function ListingDetailClient({ listingId }: { listingId: string }) {
  const router = useRouter();
  const {
    ready,
    listingsLoaded,
    currency,
    currentUser,
    openAuthModal,
    getListingById,
    getUserById,
    listings,
    reviews,
    transactions,
    isFavorite,
    toggleFavorite,
    sendMessage,
    addReport,
    patchListingViewsLocal,
    showToast,
  } = useMarketplace();

  const listing = getListingById(listingId);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const didSwipeRef = useRef(false);
  const [phoneRevealed, setPhoneRevealed] = useState(false);
  const [revealedPhone, setRevealedPhone] = useState<string | null>(null);
  const [revealedWhatsapp, setRevealedWhatsapp] = useState<string | null>(null);
  const [revealingPhone, setRevealingPhone] = useState(false);
  const [phoneAuthPrompt, setPhoneAuthPrompt] = useState(false);
  const [phoneRevealError, setPhoneRevealError] = useState<{
    message: string;
    code?: string;
  } | null>(null);

  const resolvedCoords = useMemo(() => {
    let lat = Number(listing?.lat);
    let lng = Number(listing?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
      const cityNorm = normalizeRo(listing?.city || '');
      const countyNorm = normalizeRo(listing?.county || '');
      const rows = localitatiIndex as Array<[string, string, string, number, number, number]>;
      const exact =
        rows.find(
          ([name, , cty]) =>
            normalizeRo(name) === cityNorm && (!countyNorm || normalizeRo(cty) === countyNorm)
        ) ||
        rows.find(([name]) => normalizeRo(name) === cityNorm) ||
        rows.find(([, , cty]) => countyNorm && normalizeRo(cty) === countyNorm);
      if (exact) {
        lat = Number(exact[3]);
        lng = Number(exact[4]);
      } else {
        const fallbackCity =
          findCityByNameOrSlug(listing?.city) || findCityByNameOrSlug(listing?.county);
        lat = fallbackCity?.lat ?? 44.4268;
        lng = fallbackCity?.lng ?? 26.1025;
      }
    }
    return { lat, lng };
  }, [listing?.lat, listing?.lng, listing?.city, listing?.county]);

  useEffect(() => {
    if (!listing?.id || !currentUser?.id || typeof window === 'undefined') return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const raw = window.localStorage.getItem('zoona_revealed_phones_v1');
        if (!raw) return;
        const parsed = JSON.parse(raw) as Record<
          string,
          { phone?: string | null; whatsappPhone?: string | null }
        >;
        const entry = parsed[`${currentUser.id}:${listing.id}`];
        if (entry) {
          setRevealedPhone(entry.phone || null);
          setRevealedWhatsapp(entry.whatsappPhone || null);
          setPhoneRevealed(true);
        }
      } catch {
        // Ignore storage errors
      }
    });
    return () => {
      cancelled = true;
    };
  }, [listing?.id, currentUser?.id]);

  const [msgModalOpen, setMsgModalOpen] = useState(false);
  const [msgText, setMsgText] = useState(() =>
    listing?.priceType === 'exchange'
      ? 'Bună! Ce te-ar interesa la schimb pentru acest anunț?'
      : getCategoryUx(listing?.category_id, listing?.subcategorySlug || listing?.subcategory).defaultChatMessage
  );
  const [sendingMsg, setSendingMsg] = useState(false);
  const [msgError, setMsgError] = useState<{ message: string; code?: string } | null>(null);

  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Preț sau descriere suspectă');
  const [reportDetails, setReportDetails] = useState('');

  const isJob = listing?.category_id === 'cat-munca';
  const [jobProfile, setJobProfile] = useState<JobProfile | null>(null);
  const [existingApplication, setExistingApplication] = useState<JobApplication | null>(null);
  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [attachPdf, setAttachPdf] = useState(true);
  const [coverNote, setCoverNote] = useState('');
  const [submittingApply, setSubmittingApply] = useState(false);

  const [priceAlertActive, setPriceAlertActive] = useState(false);
  const [priceAlertBusy, setPriceAlertBusy] = useState(false);
  const [priceAlertModalOpen, setPriceAlertModalOpen] = useState(false);
  const [priceAlertNotifyPush, setPriceAlertNotifyPush] = useState(true);
  const [priceAlertNotifyEmail, setPriceAlertNotifyEmail] = useState(true);

  useEffect(() => {
    if (!ready || !listing || !currentUser || currentUser.id === listing.user_id) return;
    if (!isFirebaseConfigured || !auth?.currentUser) return;
    let active = true;
    auth.currentUser
      .getIdToken()
      .then((token) =>
        fetch(`/api/listings/${encodeURIComponent(listing.id)}/price-alert`, {
          headers: { Authorization: `Bearer ${token}` },
        })
      )
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; active?: boolean; notifyPush?: boolean; notifyEmail?: boolean } | null) => {
        if (active && data?.ok) {
          setPriceAlertActive(Boolean(data.active));
          if (typeof data.notifyPush === 'boolean') setPriceAlertNotifyPush(data.notifyPush);
          if (typeof data.notifyEmail === 'boolean') setPriceAlertNotifyEmail(data.notifyEmail);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [ready, listing?.id, listing?.user_id, currentUser?.id]);

  useEffect(() => {
    let active = true;
    if (!isJob || !currentUser || !listing) {
      queueMicrotask(() => {
        if (!active) return;
        setJobProfile(null);
        setExistingApplication(null);
      });
      return () => {
        active = false;
      };
    }
    Promise.all([
      fetchJobProfile(currentUser.id),
      fetchMyJobApplications(currentUser.id),
    ]).then(([prof, apps]) => {
      if (!active) return;
      setJobProfile(prof);
      const found = apps.find((a) => a.jobId === listing.id) || null;
      setExistingApplication(found);
    });
    return () => {
      active = false;
    };
  }, [isJob, currentUser, listing?.id]);

  useEffect(() => {
    if (!ready || !listing) return;
    if (listing.status !== 'active') return;
    if (currentUser?.id && currentUser.id === listing.user_id) return;

    const storageKey = `zoona_viewed_${listing.id}`;
    try {
      if (typeof window !== 'undefined' && window.sessionStorage.getItem(storageKey) === '1') {
        return;
      }
      if (typeof window !== 'undefined') {
        window.sessionStorage.setItem(storageKey, '1');
      }
    } catch {
      // sessionStorage may be blocked in private browsing
    }

    fetch(`/api/listings/${encodeURIComponent(listing.id)}/view`, {
      method: 'POST',
      keepalive: true,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; views_count?: number } | null) => {
        if (data?.ok && typeof data.views_count === 'number') {
          patchListingViewsLocal(listing.id, data.views_count);
        }
      })
      .catch(() => {
        // Ignore transient network errors
      });
  }, [ready, listing?.id, listing?.status, listing?.user_id, currentUser?.id, patchListingViewsLocal]);

  const similar = useMemo(() => {
    if (!listing) return [];
    return listings
      .filter(
        (l) =>
          l.id !== listing.id &&
          l.status === 'active' &&
          getEffectiveListingStatus(l) === 'active' &&
          l.category_id === listing.category_id &&
          l.is_accessory === listing.is_accessory
      )
      .slice(0, 4);
  }, [listings, listing]);

  useEffect(() => {
    if (!fullscreen || !listing) return;
    const imgCount = listing.images.length > 0 ? listing.images.length : 1;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFullscreen(false);
      } else if (e.key === 'ArrowRight' && imgCount > 1) {
        setActiveImageIdx((i) => (i + 1) % imgCount);
      } else if (e.key === 'ArrowLeft' && imgCount > 1) {
        setActiveImageIdx((i) => (i - 1 + imgCount) % imgCount);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullscreen, listing]);

  if (!listing && !listingsLoaded) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
          <div className="space-y-4">
            <div className="aspect-[4/3] w-full animate-pulse rounded-3xl bg-[var(--surface-muted)]" />
            <div className="h-8 w-2/3 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
            <div className="h-24 w-full animate-pulse rounded-2xl bg-[var(--surface-muted)]" />
          </div>
          <div className="h-80 animate-pulse rounded-3xl bg-[var(--surface-muted)]" />
        </div>
      </div>
    );
  }

  if (!listing) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="font-heading text-2xl font-extrabold text-[var(--text)]">
          Anunțul nu a fost găsit
        </h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          Este posibil să fi fost șters sau vândut între timp.
        </p>
        <Link
          href="/anunturi"
          className="mt-6 inline-block rounded-xl bg-[var(--primary)] px-6 py-3 text-sm font-bold text-white"
        >
          Vezi alte anunțuri
        </Link>
      </div>
    );
  }

  const category = getCategoryById(listing.category_id);
  const subSlug = listing.subcategorySlug || listing.subcategory;
  const subcategory = getSubcategoryBySlug(category?.slug, subSlug);
  const subSchema = getSubcategorySchema(category?.slug, subSlug);
  const categoryUx = getCategoryUx(listing.category_id, subSlug);
  const seller = getUserById(listing.user_id);
  const fav = isFavorite(listing.id);
  const promoted = isListingPromoted(listing);
  const priceDisplay = getListingPriceDisplay(listing, currency);
  const isExchange = priceDisplay.kind === 'exchange';
  const isOwner = Boolean(currentUser && currentUser.id === listing.user_id);
  const isHiddenSeller = Boolean(listing.hideSellerProfile && !isOwner);
  const isBusinessSeller =
    listing.sellerType === 'business' ||
    (!listing.sellerType && listing.seller_type === 'firma');
  const isVerifiedBiz = Boolean(
    isBusinessSeller &&
      (listing.sellerVerifiedBusiness ||
        seller?.businessProfile?.verificationStatus === 'verified')
  );
  const displayCompanyName = isBusinessSeller
    ? listing.company_name ||
      listing.contact_name ||
      seller?.businessProfile?.companyName ||
      seller?.name ||
      'Firmă'
    : '';
  const displayCompanyCui = isBusinessSeller
    ? listing.company_cui || seller?.businessProfile?.cui || undefined
    : undefined;
  const displaySellerName = isBusinessSeller
    ? displayCompanyName
    : listing.contact_name || seller?.name || categoryUx.sellerLabel;
  const hasExplicitContact =
    listing.contact_phone !== undefined || listing.whatsapp_phone !== undefined;
  const callPhone =
    isHiddenSeller || listing.hidePhone
      ? undefined
      : hasExplicitContact
      ? listing.contact_phone
      : seller?.phone;
  const whatsappPhone =
    isHiddenSeller || listing.hidePhone ? undefined : listing.whatsapp_phone;
  const contactEmail = isHiddenSeller ? undefined : listing.contact_email;

  const images = listing.images;
  const currentImg = images[activeImageIdx] || images[0];

  const specRows: { label: string; value: string }[] = [
    ...(categoryUx.showGenericCondition && listing.condition
      ? [{ label: 'Stare', value: conditionLabel(listing.condition) }]
      : []),
    { label: categoryUx.sellerLabel, value: sellerTypeLabel(isBusinessSeller ? 'firma' : 'persoana_fizica') },
  ];

  if (subSchema.length > 0) {
    subSchema.forEach((field) => {
      const val = listing.attributes[field.key];
      if (val !== undefined && val !== '' && (!Array.isArray(val) || val.length > 0)) {
        const formatted = Array.isArray(val)
          ? val.join(', ')
          : typeof val === 'boolean'
          ? val
            ? 'Da'
            : 'Nu'
          : field.type === 'number' && !Number.isNaN(Number(val)) && field.unit === 'km'
          ? `${new Intl.NumberFormat('ro-RO').format(Number(val))} ${field.unit}`
          : field.unit
          ? `${val}${field.unit === '%' ? '%' : ` ${field.unit}`}`
          : String(val);
        specRows.push({
          label: field.label,
          value: formatted,
        });
      }
    });
  } else {
    Object.entries(listing.attributes).forEach(([k, v]) => {
      specRows.push({ label: k, value: Array.isArray(v) ? v.join(', ') : String(v) });
    });
  }

  const handleShare = async () => {
    const url = typeof window !== 'undefined' ? window.location.href : '';
    try {
      if (navigator.share) {
        await navigator.share({ title: listing.title, url });
      } else {
        await navigator.clipboard.writeText(url);
        showToast('Linkul anunțului a fost copiat!');
      }
    } catch {
      // cancelled
    }
  };

  const handleRevealPhone = async () => {
    setPhoneRevealError(null);
    setPhoneAuthPrompt(false);

    if (!currentUser) {
      setPhoneAuthPrompt(true);
      showToast('Autentifică-te pentru a vedea numărul de telefon.');
      return;
    }

    if (isOwner) {
      setRevealedPhone(callPhone || null);
      setRevealedWhatsapp(whatsappPhone || null);
      setPhoneRevealed(true);
      return;
    }

    if (isFirebaseConfigured && auth?.currentUser) {
      setRevealingPhone(true);
      try {
        const token = await auth.currentUser.getIdToken();
        const res = await fetch('/api/listings/reveal-phone', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ listingId: listing.id }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          phone?: string | null;
          whatsappPhone?: string | null;
          error?: string;
          code?: string;
        };
        if (!res.ok || !data.ok) {
          const errMsg = data.error || 'Nu am putut afișa numărul de telefon.';
          setPhoneRevealError({ message: errMsg, code: data.code });
          showToast(errMsg);
          return;
        }
        const finalPhone = data.phone || callPhone || null;
        const finalWa = data.whatsappPhone || whatsappPhone || null;
        setRevealedPhone(finalPhone);
        setRevealedWhatsapp(finalWa);
        setPhoneRevealed(true);
        try {
          const raw = window.localStorage.getItem('zoona_revealed_phones_v1');
          const parsed = raw
            ? (JSON.parse(raw) as Record<string, { phone?: string | null; whatsappPhone?: string | null }>)
            : {};
          parsed[`${currentUser.id}:${listing.id}`] = {
            phone: finalPhone,
            whatsappPhone: finalWa,
          };
          window.localStorage.setItem('zoona_revealed_phones_v1', JSON.stringify(parsed));
        } catch {
          // Ignore storage errors
        }
        trackContactSeller({
          method: 'phone',
          listingId: listing.id,
          category: listing.category_id,
        });
      } catch {
        const errMsg = 'Eroare de rețea. Încearcă din nou.';
        setPhoneRevealError({ message: errMsg });
        showToast(errMsg);
      } finally {
        setRevealingPhone(false);
      }
      return;
    }

    // Demo fallback
    setRevealedPhone(callPhone || null);
    setRevealedWhatsapp(whatsappPhone || null);
    setPhoneRevealed(true);
    try {
      const raw = window.localStorage.getItem('zoona_revealed_phones_v1');
      const parsed = raw
        ? (JSON.parse(raw) as Record<string, { phone?: string | null; whatsappPhone?: string | null }>)
        : {};
      parsed[`${currentUser.id}:${listing.id}`] = {
        phone: callPhone || null,
        whatsappPhone: whatsappPhone || null,
      };
      window.localStorage.setItem('zoona_revealed_phones_v1', JSON.stringify(parsed));
    } catch {
      // Ignore storage errors
    }
    trackContactSeller({
      method: 'phone',
      listingId: listing.id,
      category: listing.category_id,
    });
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgText.trim() || sendingMsg) return;
    setMsgError(null);
    if (!currentUser) {
      openAuthModal();
      return;
    }
    setSendingMsg(true);
    try {
      const res = await sendMessage(listing.id, listing.user_id, msgText);
      if (res.ok && res.conversationId) {
        setMsgModalOpen(false);
        router.push(`/mesaje?c=${res.conversationId}`);
      } else if (res.error) {
        setMsgError({ message: res.error, code: res.code });
      }
    } finally {
      setSendingMsg(false);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const idToken = auth?.currentUser ? await auth.currentUser.getIdToken() : '';
      const res = await fetch('/api/reports/dsa', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({
          target: `https://zoona.ro/anunt/${listing.slug}-${listing.id}`,
          listingId: listing.id,
          reason: reportReason,
          details: reportDetails.trim() || reportReason,
          reporterName: currentUser?.name || '',
          reporterEmail: currentUser?.email || '',
          goodFaithConfirmed: true,
          source: 'listing_modal',
        }),
      });
      const data = (await res.json()) as { ok?: boolean; id?: string };
      if (data.ok && data.id) {
        showToast(`Raportare înregistrată (${data.id}). Mulțumim!`);
      } else {
        addReport({
          listing_id: listing.id,
          reporter_id: currentUser?.id || null,
          reason: reportReason,
          details: reportDetails,
        });
      }
    } catch {
      addReport({
        listing_id: listing.id,
        reporter_id: currentUser?.id || null,
        reason: reportReason,
        details: reportDetails,
      });
    } finally {
      setReportModalOpen(false);
      setReportDetails('');
    }
  };

  const handleApplyClick = () => {
    if (!currentUser) {
      openAuthModal();
      return;
    }
    if (existingApplication) return;
    if (!jobProfile) {
      const returnPath = `/anunt/${listing.slug}-${listing.id}`;
      router.push(`/cont?tab=joburi&returnTo=${encodeURIComponent(returnPath)}`);
      return;
    }
    setAttachPdf(Boolean(jobProfile.cvPdfKey));
    setApplyModalOpen(true);
  };

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !jobProfile) return;
    setSubmittingApply(true);
    try {
      const now = new Date().toISOString();
      const app: JobApplication = {
        id: `app-${listing.id}-${currentUser.id}`,
        jobId: listing.id,
        jobSlug: `${listing.slug}-${listing.id}`,
        jobTitle: listing.title,
        employerId: listing.user_id,
        employerName: seller?.businessProfile?.companyName || seller?.name || 'Angajator',
        applicantId: currentUser.id,
        applicantSnapshot: jobProfile,
        attachOriginalPdf: Boolean(attachPdf && jobProfile.cvPdfKey),
        cvPdfKey: attachPdf ? jobProfile.cvPdfKey || null : null,
        cvPdfName: attachPdf ? jobProfile.cvPdfName || null : null,
        coverNote: coverNote.trim() || undefined,
        status: 'new',
        createdAt: now,
        updatedAt: now,
      };
      await createJobApplication(app);
      setExistingApplication(app);
      setApplyModalOpen(false);
      setCoverNote('');
      showToast('Ai aplicat cu succes! Angajatorul a primit CV-ul tău.');
    } catch {
      showToast('Nu am putut trimite aplicarea. Încearcă din nou.');
    } finally {
      setSubmittingApply(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-3 py-4 pb-28 sm:px-6 sm:py-6 md:pb-10">
      {/* Local SEO Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1 text-xs text-[var(--text-muted)]">
        <Link href="/" className="hover:text-[var(--primary)]">Acasă</Link>
        {category && (
          <>
            <ChevronRight className="h-3.5 w-3.5 text-[var(--text-subtle)]" />
            <Link href={`/anunturi/${category.slug}`} className="hover:text-[var(--primary)]">
              {category.name}
            </Link>
          </>
        )}
        {subcategory && (
          <>
            <ChevronRight className="h-3.5 w-3.5 text-[var(--text-subtle)]" />
            <Link
              href={`/anunturi/${category?.slug || 'toate'}?subcategorie=${subcategory.slug}`}
              className="hover:text-[var(--primary)]"
            >
              {subcategory.name}
            </Link>
          </>
        )}
        <ChevronRight className="h-3.5 w-3.5 text-[var(--text-subtle)]" />
        <Link
          href={`/anunturi/${category?.slug || 'toate'}/${slugifyRo(listing.county)}`}
          className="hover:text-[var(--primary)]"
        >
          {listing.county}
        </Link>
        <ChevronRight className="h-3.5 w-3.5 text-[var(--text-subtle)]" />
        <span className="font-medium text-[var(--text)]">{listing.city}</span>
      </nav>

      {/* Owner-Only Action Bar (NEVER visible to logged-out visitors or other users) */}
      {isOwner && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--primary)]/30 bg-[var(--primary-soft)] p-3.5">
          <div className="text-sm">
            <span className="font-bold text-[var(--primary)]">Acesta este anunțul tău</span>
            {promoted && (
              <span className="ml-2 rounded-full bg-[var(--accent)] px-2 py-0.5 text-[11px] font-bold text-white">
                Promovat activ
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={`/promoveaza/${listing.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-bold text-white transition hover:bg-[var(--accent-hover)]"
            >
              <TrendingUp className="h-3.5 w-3.5" />
              Promovează
            </Link>
            <Link
              href={`/editeaza/${listing.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-bold text-[var(--text)] transition hover:border-[var(--primary)]"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Editează
            </Link>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
        {/* Left column: Gallery + Main info + Specs + Handover & Safety + Map */}
        <div className="space-y-5">
          {/* Gallery */}
          <div className="overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-1.5 sm:p-3">
            <div
              className="relative h-[340px] w-full touch-pan-y overflow-hidden rounded-2xl bg-[var(--surface-muted)] select-none sm:h-[440px] lg:h-[500px]"
              onTouchStart={(e) => {
                didSwipeRef.current = false;
                if (images.length <= 1 || e.touches.length !== 1) return;
                touchStartRef.current = {
                  x: e.touches[0].clientX,
                  y: e.touches[0].clientY,
                };
              }}
              onTouchEnd={(e) => {
                if (images.length <= 1 || !touchStartRef.current || e.changedTouches.length === 0) {
                  touchStartRef.current = null;
                  return;
                }
                const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
                const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
                touchStartRef.current = null;
                if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy)) {
                  didSwipeRef.current = true;
                  if (dx < 0) {
                    setActiveImageIdx((i) => (i + 1) % images.length);
                  } else {
                    setActiveImageIdx((i) => (i - 1 + images.length) % images.length);
                  }
                }
              }}
            >
              {currentImg ? (
                <img
                  src={currentImg.url}
                  alt={currentImg.alt || listing.title}
                  draggable={false}
                  onClick={() => {
                    if (didSwipeRef.current) {
                      didSwipeRef.current = false;
                      return;
                    }
                    setFullscreen(true);
                  }}
                  className="h-full w-full cursor-zoom-in object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[var(--primary-soft)]/50 p-6 text-center">
                  <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--surface)] text-[var(--primary)] shadow-sm">
                    <CategoryIcon name={category?.icon || 'package'} className="h-8 w-8" />
                  </span>
                  <div className="space-y-0.5">
                    <p className="font-heading text-sm font-bold text-[var(--text)]">
                      {category?.name || 'Anunț'}
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">Fără fotografii atașate</p>
                  </div>
                </div>
              )}
              {promoted && (
                <span className="absolute left-3 top-3 rounded-lg bg-[var(--accent)] px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-white shadow">
                  Promovat
                </span>
              )}
              {currentImg && (
                <button
                  type="button"
                  onClick={() => setFullscreen(true)}
                  aria-label="Deschide galeria pe tot ecranul"
                  className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-black/60 text-white shadow-md backdrop-blur-sm transition hover:bg-black/80"
                >
                  <Maximize2 className="h-4 w-4" />
                </button>
              )}

              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveImageIdx((i) => (i - 1 + images.length) % images.length)}
                    aria-label="Imaginea anterioară"
                    className="absolute left-2.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 bg-black/60 text-white shadow-lg backdrop-blur-sm transition hover:bg-black/80 active:scale-95"
                  >
                    <ChevronLeft className="h-5 w-5 stroke-[2.5]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveImageIdx((i) => (i + 1) % images.length)}
                    aria-label="Imaginea următoare"
                    className="absolute right-2.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 bg-black/60 text-white shadow-lg backdrop-blur-sm transition hover:bg-black/80 active:scale-95"
                  >
                    <ChevronRight className="h-5 w-5 stroke-[2.5]" />
                  </button>
                  <span className="absolute bottom-3 right-3 rounded-full bg-black/65 px-2.5 py-0.5 text-xs font-semibold text-white backdrop-blur-sm">
                    {activeImageIdx + 1} / {images.length}
                  </span>
                </>
              )}
            </div>

            {images.length > 1 && (
              <div className="mt-2.5 flex gap-2 overflow-x-auto pb-1">
                {images.map((img, idx) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    className={`h-16 w-20 shrink-0 overflow-hidden rounded-xl border-2 transition ${
                      idx === activeImageIdx ? 'border-[var(--primary)]' : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={img.url}
                      alt={img.alt || `${listing.title} — imagine ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Mobile Title + Price Block */}
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-subtle)]">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                Publicat {formatRelativeTimeRo(listing.bumped_at)}
              </span>
              <span className="inline-flex items-center gap-1">
                <Eye className="h-3.5 w-3.5" />
                {listing.views_count} vizualizări
              </span>
            </div>

            <h1 className="mt-2 font-heading text-xl font-extrabold leading-snug text-[var(--text)] sm:text-2xl">
              {listing.title}
            </h1>

            {isExchange ? (
              <div className="mt-3 space-y-2">
                <span className="inline-flex items-center gap-2 font-heading text-2xl font-extrabold text-[var(--text)] sm:text-3xl">
                  <ArrowLeftRight className="h-5 w-5 text-[var(--primary)]" />
                  Schimb
                </span>
                {priceDisplay.subtext && (
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-sm text-[var(--text)]">
                    <span className="text-[var(--text-muted)]">Acceptă schimb cu: </span>
                    <span className="font-semibold">{priceDisplay.subtext}</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-3 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-heading text-3xl font-extrabold text-[var(--text)]">
                    {priceDisplay.primary}
                  </span>
                  {!isJob && priceDisplay.secondary && (
                    <span className="text-sm font-medium text-[var(--text-subtle)]">
                      {priceDisplay.secondary}
                    </span>
                  )}
                  {priceDisplay.acceptsExchange && (
                    <span className="inline-flex items-center rounded-full bg-[var(--primary-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--primary)]">
                      Acceptă schimb
                    </span>
                  )}
                </div>
                {priceDisplay.acceptsExchange && priceDisplay.subtext && (
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-sm text-[var(--text)]">
                    <span className="text-[var(--text-muted)]">Acceptă schimb cu: </span>
                    <span className="font-semibold">{priceDisplay.subtext}</span>
                  </div>
                )}
              </div>
            )}

            {isJob && (
              <div className="mt-3 flex flex-wrap gap-2">
                {Boolean(listing.attributes?.job_type) && (
                  <span className="rounded-xl bg-[var(--surface-muted)] px-2.5 py-1 text-xs font-semibold text-[var(--text)]">
                    Program: {String(listing.attributes.job_type)}
                  </span>
                )}
                {Boolean(listing.attributes?.work_mode) && (
                  <span className="rounded-xl bg-[var(--surface-muted)] px-2.5 py-1 text-xs font-semibold text-[var(--text)]">
                    Mod lucru: {String(listing.attributes.work_mode)}
                  </span>
                )}
                {Boolean(listing.attributes?.contract_type) && (
                  <span className="rounded-xl bg-[var(--surface-muted)] px-2.5 py-1 text-xs font-semibold text-[var(--text)]">
                    Contract: {String(listing.attributes.contract_type)}
                  </span>
                )}
                {Boolean(listing.attributes?.experience) && (
                  <span className="rounded-xl bg-[var(--surface-muted)] px-2.5 py-1 text-xs font-semibold text-[var(--text)]">
                    Experiență: {String(listing.attributes.experience)}
                  </span>
                )}
                {Array.isArray(listing.attributes?.benefits) &&
                  listing.attributes.benefits.length > 0 && (
                    <div className="mt-1 flex w-full flex-wrap gap-1.5">
                      {listing.attributes.benefits.map((b) => (
                        <span
                          key={String(b)}
                          className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                        >
                          ✓ {String(b)}
                        </span>
                      ))}
                    </div>
                  )}
              </div>
            )}

            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              {listing.negotiable && (
                <span className="rounded-full bg-[var(--warning-bg)] px-3 py-1 text-xs font-bold text-[#B45309]">
                  Negociabil
                </span>
              )}
              {listing.market_price_hint === 'pret_bun' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--success-bg)] px-3 py-1 text-xs font-bold text-[#047857]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[var(--success)]" />
                  Preț bun față de piață
                </span>
              )}
              <button
                type="button"
                onClick={() => toggleFavorite(listing.id)}
                className={`ml-auto inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  fav
                    ? 'border-[var(--danger)]/40 bg-[var(--danger-bg)] text-[var(--danger)]'
                    : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)] hover:border-[var(--primary)]'
                }`}
              >
                <Heart className={`h-3.5 w-3.5 ${fav ? 'fill-[var(--danger)]' : ''}`} />
                {listing.favorites_count >= 1 && (
                  <span className="font-bold tabular-nums">{listing.favorites_count}</span>
                )}
                <span>{fav ? 'Salvat' : 'Salvează'}</span>
              </button>
              {Number(listing.price) > 0 &&
                listing.priceType !== 'free' &&
                listing.priceType !== 'on_request' &&
                !isOwner && (
                  <button
                    type="button"
                    disabled={priceAlertBusy}
                    onClick={() => {
                      if (!currentUser || !auth?.currentUser) {
                        showToast('Conectează-te pentru a activa alerta de preț.');
                        openAuthModal();
                        return;
                      }
                      setPriceAlertModalOpen(true);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-60 ${
                      currentUser && !isOwner && priceAlertActive
                        ? 'border-[var(--primary)]/40 bg-[var(--primary-soft)] text-[var(--primary)]'
                        : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)] hover:border-[var(--primary)]'
                    }`}
                  >
                    {currentUser && !isOwner && priceAlertActive ? (
                      <BellRing className="h-3.5 w-3.5" />
                    ) : (
                      <Bell className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {currentUser && !isOwner && priceAlertActive ? 'Alertă activă' : 'Alertă preț'}
                    </span>
                  </button>
                )}
              <button
                type="button"
                onClick={handleShare}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] transition hover:border-[var(--primary)]"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Distribuie</span>
              </button>
            </div>
          </div>

          {/* Specs Table */}
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6">
            <h2 className="mb-3 font-heading text-lg font-bold text-[var(--text)]">
              Specificații
            </h2>
            <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {specRows.map((row) => (
                <div
                  key={row.label}
                  className="flex items-center justify-between gap-3 rounded-xl bg-[var(--surface-muted)] px-3.5 py-2.5 text-sm"
                >
                  <dt className="shrink-0 text-[var(--text-muted)]">{row.label}</dt>
                  <dd className="text-right font-semibold text-[var(--text)]">{row.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Description */}
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6">
            <h2 className="mb-2.5 font-heading text-lg font-bold text-[var(--text)]">
              Descriere
            </h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--text-muted)] sm:text-[15px]">
              {listing.description}
            </p>
          </div>

          {/* Handover / Viewing / Safety Block (category-specific + dark-mode readable) */}
          {(() => {
            const safety = categoryUx.getSafetySection({
              city: listing.city,
              workMode:
                typeof listing.attributes?.work_mode === 'string'
                  ? listing.attributes.work_mode
                  : undefined,
              shipsByCourier: listing.ships_by_courier,
            });
            return (
              <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6">
                <h2 className="mb-3 font-heading text-lg font-bold text-[var(--text)]">
                  {safety.title}
                </h2>
                <div className="space-y-2.5">
                  <div className="flex items-start gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-50 p-3.5 dark:bg-emerald-950/40">
                    <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <div>
                      <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                        {safety.greenTitle}
                      </p>
                      <p className="text-xs text-emerald-800 dark:text-emerald-300/90">
                        {safety.greenBody}
                      </p>
                    </div>
                  </div>

                  {categoryUx.showCourierOption && listing.ships_by_courier && (
                    <div className="flex items-start gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-3.5">
                      <Truck className="mt-0.5 h-5 w-5 shrink-0 text-[var(--primary)]" />
                      <div>
                        <p className="text-sm font-semibold text-[var(--text)]">
                          {categoryUx.courierOptionLabel}
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">
                          {safety.courierBody ||
                            `Zoona nu intermediază transportul sau plata — stabiliți direct cu ${categoryUx.sellerLabel.toLowerCase()} condițiile de expediere.`}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <ul className="space-y-1">
                      {safety.tips.map((tip, idx) => (
                        <li key={idx}>• {tip}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Approximate Location Map */}
          <div className="overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-heading text-lg font-bold text-[var(--text)]">
                {listing.showExactAddress ? 'Locație' : 'Zonă aproximativă (~700 m)'}
              </h2>
              <span className="text-xs font-medium text-[var(--text-muted)]">
                {listing.showExactAddress && listing.streetAddress
                  ? `${listing.streetAddress}, `
                  : ''}
                {listing.city}, {listing.county}
              </span>
            </div>
            <div className="h-52 w-full overflow-hidden rounded-2xl bg-[var(--surface-muted)]">
              <iframe
                title={`Hartă aproximativă pentru ${listing.city}`}
                className="h-full w-full border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                src={`https://maps.google.com/maps?q=${resolvedCoords.lat.toFixed(5)},${resolvedCoords.lng.toFixed(5)}&z=13&hl=ro&output=embed`}
              />
            </div>
            <div className="mt-2 flex justify-end">
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${resolvedCoords.lat.toFixed(5)},${resolvedCoords.lng.toFixed(5)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline"
              >
                Deschide în Google Maps ↗
              </a>
            </div>
          </div>
        </div>

        {/* Right column: Sticky CTA + Trusted Seller Card */}
        <aside className="space-y-4">
          <div className="lg:sticky lg:top-20 lg:space-y-4">
            {/* Desktop Action Card */}
            <div className="hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm lg:block">
              {isJob && !isOwner && (
                existingApplication ? (
                  <Link
                    href="/cont?tab=joburi"
                    className="mb-2.5 flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-700 transition hover:opacity-90 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Ai aplicat deja pe{' '}
                    {new Date(existingApplication.createdAt).toLocaleDateString('ro-RO')}
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={handleApplyClick}
                    className="mb-2.5 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-3.5 text-sm font-bold text-white shadow-sm transition hover:opacity-95"
                  >
                    <Briefcase className="h-4 w-4" />
                    Aplică cu CV-ul tău
                  </button>
                )
              )}
              <button
                type="button"
                onClick={() => setMsgModalOpen(true)}
                className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-bold transition ${
                  isJob && !isOwner
                    ? 'border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)] hover:border-[var(--primary)]'
                    : 'bg-[var(--primary)] text-white shadow-sm hover:bg-[var(--primary-hover)]'
                }`}
              >
                <MessageCircle className="h-4 w-4" />
                {isExchange ? 'Propune un schimb' : 'Trimite mesaj'}
              </button>

              {(callPhone || whatsappPhone) && (
                phoneRevealed ? (
                  <>
                    {(revealedPhone || callPhone) && (
                      <a
                        href={`tel:${(revealedPhone || callPhone || '').replace(/\s+/g, '')}`}
                        className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--primary)] bg-[var(--primary-soft)] px-4 py-3 text-sm font-bold text-[var(--primary)] transition hover:bg-[var(--primary)] hover:text-white"
                      >
                        <Phone className="h-4 w-4 shrink-0" />
                        <span className="whitespace-nowrap">{revealedPhone || callPhone}</span>
                      </a>
                    )}
                    {(revealedWhatsapp || whatsappPhone) && (
                      <a
                        href={formatWhatsAppUrl(revealedWhatsapp || whatsappPhone || '', listing.title)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#16A34A] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#15803D]"
                      >
                        <MessageCircle className="h-4 w-4" />
                        <span>Scrie pe WhatsApp</span>
                      </a>
                    )}
                  </>
                ) : (
                  <div className="mt-2.5 space-y-2">
                    <button
                      type="button"
                      disabled={revealingPhone}
                      onClick={() => void handleRevealPhone()}
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-3 text-sm font-bold text-[var(--text)] transition hover:border-[var(--primary)] disabled:opacity-60"
                    >
                      {revealingPhone ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--primary)]" />
                      ) : (
                        <Phone className="h-4 w-4 shrink-0 text-[var(--primary)]" />
                      )}
                      <span className="whitespace-nowrap">
                        {revealingPhone ? 'Se verifică...' : 'Arată numărul de telefon'}
                      </span>
                    </button>

                    {phoneAuthPrompt && !currentUser && (
                      <div className="rounded-xl border border-[var(--primary)]/30 bg-[var(--primary-soft)] px-3 py-2.5 text-xs text-[var(--text)]">
                        <p className="font-semibold">
                          Autentifică-te pentru a vedea numărul de telefon
                        </p>
                        <button
                          type="button"
                          onClick={() => openAuthModal()}
                          className="mt-1.5 inline-flex rounded-lg bg-[var(--primary)] px-3 py-1.5 text-xs font-bold text-white hover:bg-[var(--primary-hover)]"
                        >
                          Intră în cont
                        </button>
                      </div>
                    )}

                    {phoneRevealError && (
                      <div className="rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3 py-2 text-xs font-medium text-[var(--danger)]">
                        <p>{phoneRevealError.message}</p>
                        {phoneRevealError.code === 'email_unverified' && (
                          <Link
                            href="/cont"
                            className="mt-1 inline-block font-bold text-[var(--primary)] underline"
                          >
                            Confirmă emailul în Contul meu →
                          </Link>
                        )}
                      </div>
                    )}
                  </div>
                )
              )}

              <button
                type="button"
                onClick={() => setReportModalOpen(true)}
                className="mt-3 flex w-full items-center justify-center gap-1.5 text-xs font-medium text-[var(--danger)] transition hover:underline"
              >
                <Flag className="h-3.5 w-3.5" />
                Raportează acest anunț
              </button>
            </div>

            {/* Trusted Seller Card */}
            {(seller || displaySellerName) && (
              <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[var(--primary-soft)] font-heading text-lg font-extrabold text-[var(--primary)]">
                    {isHiddenSeller ? (
                      <User className="h-6 w-6" />
                    ) : isBusinessSeller && seller?.businessProfile?.logoUrl ? (
                      <img
                        src={seller.businessProfile.logoUrl}
                        alt={displayCompanyName}
                        className="h-full w-full object-cover"
                      />
                    ) : isBusinessSeller ? (
                      <Building2 className="h-6 w-6" />
                    ) : (
                      getInitials(displaySellerName)
                    )}
                  </div>
                  <div className="min-w-0">
                    {isHiddenSeller ? (
                      <p className="truncate font-heading text-base font-bold text-[var(--text)]">
                        {categoryUx.sellerLabel} privat
                      </p>
                    ) : seller ? (
                      <Link
                        href={isBusinessSeller ? `/vanzator/${seller.id}` : `/profil/${seller.id}`}
                        className="block truncate font-heading text-base font-bold text-[var(--text)] hover:text-[var(--primary)]"
                      >
                        {displaySellerName}
                      </Link>
                    ) : (
                      <p className="truncate font-heading text-base font-bold text-[var(--text)]">
                        {displaySellerName}
                      </p>
                    )}
                    {!isHiddenSeller && isBusinessSeller && displayCompanyCui && (
                      <p className="text-[11px] font-medium text-[var(--text-muted)]">
                        CUI: <strong>{displayCompanyCui}</strong>
                      </p>
                    )}
                    {seller && (
                      <p className="text-xs text-[var(--text-muted)]">
                        Pe Zoona din {formatMemberSinceRo(seller.created_at)}
                      </p>
                    )}
                    {seller && (
                      <div className="mt-1 flex items-center gap-1 text-xs">
                        <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                        {(() => {
                          const stats = computeUserRatingStats(seller, reviews, transactions);
                          if (stats.count === 0) {
                            return (
                              <span className="text-[var(--text-muted)]">
                                Momentan fără evaluare
                              </span>
                            );
                          }
                          return (
                            <>
                              <span className="font-bold text-[var(--text)]">
                                {formatScore10(stats.avg)} / 10
                              </span>
                              <span className="text-[var(--text-subtle)]">
                                · {stats.count} {stats.count === 1 ? 'evaluare' : 'evaluări'}
                              </span>
                            </>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {!isHiddenSeller && isBusinessSeller && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--primary-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--primary)]">
                      <Building2 className="h-3.5 w-3.5" />
                      Firmă
                    </span>
                  )}
                  {!isHiddenSeller && isVerifiedBiz && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Firmă verificată
                    </span>
                  )}
                  {!isHiddenSeller && seller?.phone_verified && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--success-bg)] px-2.5 py-1 text-[11px] font-semibold text-[#047857]">
                      <BadgeCheck className="h-3.5 w-3.5 text-[var(--success)]" />
                      Telefon verificat
                    </span>
                  )}
                  {(() => {
                    const responseLabel = formatResponseTimeRo(seller);
                    if (!responseLabel) return null;
                    return (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-muted)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)]">
                        <Clock className="h-3 w-3" />
                        {responseLabel}
                      </span>
                    );
                  })()}
                </div>

                {!isHiddenSeller && seller && (
                  <Link
                    href={isBusinessSeller ? `/vanzator/${seller.id}` : `/profil/${seller.id}`}
                    className="mt-4 block w-full rounded-xl border border-[var(--border)] py-2.5 text-center text-xs font-bold text-[var(--primary)] transition hover:bg-[var(--primary-soft)]"
                  >
                    {isBusinessSeller
                      ? 'Vezi pagina firmei și toate anunțurile →'
                      : 'Vezi celelalte anunțuri ale vânzătorului →'}
                  </Link>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Similar listings */}
      {similar.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3.5 font-heading text-lg font-bold text-[var(--text)] sm:text-xl">
            Anunțuri similare
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {similar.map((item) => (
              <ListingCard key={item.id} listing={item} />
            ))}
          </div>
        </section>
      )}

      {/* Mobile Sticky Bottom CTAs */}
      <div className="fixed inset-x-0 bottom-16 z-30 border-t border-[var(--border)] bg-[var(--surface)]/95 px-3 py-2.5 backdrop-blur-md md:hidden">
        {phoneAuthPrompt && !currentUser && (
          <div className="mx-auto mb-2 flex max-w-md items-center justify-between gap-2 rounded-xl border border-[var(--primary)]/30 bg-[var(--primary-soft)] px-3 py-2 text-xs text-[var(--text)]">
            <span className="font-semibold">Autentifică-te pentru a vedea numărul de telefon</span>
            <button
              type="button"
              onClick={() => openAuthModal()}
              className="shrink-0 rounded-lg bg-[var(--primary)] px-2.5 py-1 text-[11px] font-bold text-white"
            >
              Intră în cont
            </button>
          </div>
        )}
        {phoneRevealError && (
          <div className="mx-auto mb-2 flex max-w-md flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3 py-2 text-xs font-medium text-[var(--danger)]">
            <span>{phoneRevealError.message}</span>
            {phoneRevealError.code === 'email_unverified' && (
              <Link href="/cont" className="font-bold text-[var(--primary)] underline">
                Confirmă emailul →
              </Link>
            )}
          </div>
        )}
        <div className="mx-auto flex max-w-md items-center gap-2">
          {isJob && !isOwner ? (
            existingApplication ? (
              <Link
                href="/cont?tab=joburi"
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-3 text-xs font-bold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                Aplicat
              </Link>
            ) : (
              <button
                type="button"
                onClick={handleApplyClick}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-3 text-xs font-bold text-white"
              >
                <Briefcase className="h-4 w-4 shrink-0" />
                Aplică cu CV
              </button>
            )
          ) : null}
          <button
            type="button"
            onClick={() => {
              setMsgError(null);
              setMsgModalOpen(true);
            }}
            className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-3 text-xs font-bold ${
              isJob && !isOwner
                ? 'border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)]'
                : 'bg-[var(--primary)] text-white'
            }`}
          >
            <MessageCircle className="h-4 w-4 shrink-0" />
            <span>Mesaj</span>
          </button>
          {(callPhone || whatsappPhone) && (
            phoneRevealed ? (
              <>
                {(revealedPhone || callPhone) && (
                  <a
                    href={`tel:${(revealedPhone || callPhone || '').replace(/\s+/g, '')}`}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--primary)] bg-[var(--primary-soft)] px-2.5 py-3 text-xs font-bold text-[var(--primary)]"
                  >
                    <Phone className="h-4 w-4 shrink-0" />
                    <span className="truncate">{revealedPhone || callPhone}</span>
                  </a>
                )}
                {(revealedWhatsapp || whatsappPhone) && (
                  <a
                    href={formatWhatsAppUrl(revealedWhatsapp || whatsappPhone || '', listing.title)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#16A34A] px-2.5 py-3 text-xs font-bold text-white"
                  >
                    <MessageCircle className="h-4 w-4 shrink-0" />
                    <span>WhatsApp</span>
                  </a>
                )}
              </>
            ) : (
              <button
                type="button"
                disabled={revealingPhone}
                onClick={() => void handleRevealPhone()}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-2.5 py-3 text-xs font-bold text-[var(--text)] disabled:opacity-60"
              >
                {revealingPhone ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--primary)]" />
                ) : (
                  <Phone className="h-4 w-4 shrink-0 text-[var(--primary)]" />
                )}
                <span>Telefon</span>
              </button>
            )
          )}
          <button
            type="button"
            onClick={() => setReportModalOpen(true)}
            aria-label="Raportează anunțul"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--danger-bg)] text-[var(--danger)]"
          >
            <Flag className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Fullscreen Lightbox */}
      {fullscreen && currentImg && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/95 select-none">
          {/* Top bar */}
          <div className="flex shrink-0 items-center justify-between px-4 py-3">
            {images.length > 1 ? (
              <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white">
                {activeImageIdx + 1} / {images.length}
              </span>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={() => setFullscreen(false)}
              aria-label="Închide galeria"
              className="rounded-full border border-white/25 bg-black/60 p-2 text-white transition hover:bg-black/80"
            >
              <X className="h-6 w-6" />
            </button>
          </div>

          {/* Main swipable stage */}
          <div
            className="relative flex min-h-0 flex-1 touch-pan-y items-center justify-center px-3 py-1"
            onTouchStart={(e) => {
              if (images.length <= 1 || e.touches.length !== 1) return;
              touchStartRef.current = {
                x: e.touches[0].clientX,
                y: e.touches[0].clientY,
              };
            }}
            onTouchEnd={(e) => {
              if (images.length <= 1 || !touchStartRef.current || e.changedTouches.length === 0) {
                touchStartRef.current = null;
                return;
              }
              const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
              const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
              touchStartRef.current = null;
              if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy)) {
                if (dx < 0) {
                  setActiveImageIdx((i) => (i + 1) % images.length);
                } else {
                  setActiveImageIdx((i) => (i - 1 + images.length) % images.length);
                }
              }
            }}
          >
            {images.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveImageIdx((i) => (i - 1 + images.length) % images.length)}
                  aria-label="Imaginea anterioară"
                  className="absolute left-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 bg-black/60 text-white shadow-lg backdrop-blur-sm transition hover:bg-black/80 active:scale-95"
                >
                  <ChevronLeft className="h-6 w-6 stroke-[2.5]" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveImageIdx((i) => (i + 1) % images.length)}
                  aria-label="Imaginea următoare"
                  className="absolute right-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 bg-black/60 text-white shadow-lg backdrop-blur-sm transition hover:bg-black/80 active:scale-95"
                >
                  <ChevronRight className="h-6 w-6 stroke-[2.5]" />
                </button>
              </>
            )}
            <img
              src={currentImg.url}
              alt={currentImg.alt || listing.title}
              draggable={false}
              className="max-h-full max-w-full rounded-xl object-contain"
            />
          </div>

          {/* Bottom thumbnails strip */}
          {images.length > 1 && (
            <div className="shrink-0 border-t border-white/10 bg-black/70 px-3 py-3">
              <div className="no-scrollbar mx-auto flex max-w-3xl items-center justify-start gap-2 overflow-x-auto sm:justify-center">
                {images.map((img, idx) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    aria-label={`Imaginea ${idx + 1}`}
                    className={`h-14 w-18 shrink-0 overflow-hidden rounded-xl border-2 transition sm:h-16 sm:w-20 ${
                      idx === activeImageIdx
                        ? 'border-[var(--primary)] opacity-100 ring-2 ring-[var(--primary)]/50'
                        : 'border-transparent opacity-55 hover:opacity-90'
                    }`}
                  >
                    <img
                      src={img.url}
                      alt={img.alt || `${listing.title} — imagine ${idx + 1}`}
                      draggable={false}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Send Message Modal */}
      {msgModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
          <form
            onSubmit={(e) => void handleSendMessage(e)}
            className="w-full max-w-md rounded-t-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl sm:rounded-3xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-heading text-lg font-bold text-[var(--text)]">
                Trimite mesaj către{' '}
                {isHiddenSeller
                  ? `${categoryUx.sellerLabel.toLowerCase()} privat`
                  : isBusinessSeller && seller?.businessProfile
                  ? seller.businessProfile.companyName
                  : seller?.name || categoryUx.sellerLabel.toLowerCase()}
              </h3>
              <button type="button" onClick={() => setMsgModalOpen(false)}>
                <X className="h-5 w-5 text-[var(--text-subtle)]" />
              </button>
            </div>
            {msgError && (
              <div className="mb-3 rounded-xl border border-[var(--danger)]/35 bg-[var(--danger-bg)] px-3 py-2 text-xs font-medium text-[var(--danger)]">
                <p>{msgError.message}</p>
                {msgError.code === 'email_unverified' && (
                  <Link
                    href="/cont"
                    onClick={() => setMsgModalOpen(false)}
                    className="mt-1 inline-block font-bold text-[var(--primary)] underline"
                  >
                    Confirmă adresa de email în Contul meu →
                  </Link>
                )}
              </div>
            )}
            <textarea
              rows={4}
              value={msgText}
              disabled={sendingMsg}
              onChange={(e) => {
                setMsgText(e.target.value);
                if (msgError) setMsgError(null);
              }}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-sm text-[var(--text)]"
            />
            <button
              type="submit"
              disabled={sendingMsg || !msgText.trim()}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary)] py-3 text-sm font-bold text-white transition hover:bg-[var(--primary-hover)] disabled:opacity-60"
            >
              {sendingMsg && <Loader2 className="h-4 w-4 animate-spin" />}
              {sendingMsg ? 'Se trimite...' : 'Trimite mesajul'}
            </button>
          </form>
        </div>
      )}

      {/* Report Modal */}
      {reportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
          <form
            onSubmit={handleReportSubmit}
            className="w-full max-w-md rounded-t-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl sm:rounded-3xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-heading text-lg font-bold text-[var(--danger)]">
                Raportează anunțul
              </h3>
              <button type="button" onClick={() => setReportModalOpen(false)}>
                <X className="h-5 w-5 text-[var(--text-subtle)]" />
              </button>
            </div>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="mb-3 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2.5 text-sm"
            >
              <option>Preț sau descriere suspectă</option>
              <option>Tentativă de înșelătorie</option>
              <option>Produs deja vândut</option>
              <option>Categorie greșită / spam</option>
            </select>
            <textarea
              rows={3}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Detalii opționale..."
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-sm"
            />
            <button
              type="submit"
              className="mt-3 w-full rounded-xl bg-[var(--danger)] py-3 text-sm font-bold text-white"
            >
              Trimite raportarea
            </button>
          </form>
        </div>
      )}

      {/* Quick Apply with CV Modal */}
      {applyModalOpen && jobProfile && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={() => setApplyModalOpen(false)}
        >
          <form
            onSubmit={(e) => void handleSubmitApplication(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl sm:rounded-3xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="font-heading text-lg font-extrabold text-[var(--text)]">
                  Aplică cu CV-ul tău
                </h3>
                <p className="text-xs text-[var(--text-muted)]">{listing.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setApplyModalOpen(false)}
                className="rounded-xl p-1 text-[var(--text-subtle)] hover:bg-[var(--surface-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-[var(--text)]">{jobProfile.fullName}</p>
                  <p className="text-[var(--primary)] font-semibold">
                    {jobProfile.desiredTitle || 'Profil CV Zoona'}
                  </p>
                  <p className="mt-0.5 text-[var(--text-muted)]">
                    {jobProfile.phone} · {jobProfile.email}
                  </p>
                </div>
                <Link
                  href={`/cont?tab=joburi&returnTo=${encodeURIComponent(`/anunt/${listing.slug}-${listing.id}`)}`}
                  className="shrink-0 font-bold text-[var(--primary)] hover:underline"
                >
                  Editează CV
                </Link>
              </div>
            </div>

            {jobProfile.cvPdfKey && (
              <label className="mt-3 flex cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-xs font-semibold text-[var(--text)]">
                <input
                  type="checkbox"
                  checked={attachPdf}
                  onChange={(e) => setAttachPdf(e.target.checked)}
                  className="h-4 w-4 rounded accent-[var(--primary)]"
                />
                <FileText className="h-4 w-4 shrink-0 text-[var(--primary)]" />
                <span className="truncate">
                  Atașează și CV-ul PDF original ({jobProfile.cvPdfName || 'CV.pdf'})
                </span>
              </label>
            )}

            <div className="mt-3">
              <div className="mb-1 flex items-center justify-between text-xs">
                <label className="font-bold text-[var(--text)]">
                  Mesaj scurt către angajator (opțional)
                </label>
                <span className="text-[var(--text-muted)]">{coverNote.length}/300</span>
              </div>
              <textarea
                rows={3}
                maxLength={300}
                value={coverNote}
                onChange={(e) => setCoverNote(e.target.value)}
                placeholder="Ex: Am experiență 3 ani pe un post similar și pot începe imediat."
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-xs text-[var(--text)] outline-none focus:border-[var(--primary)] sm:text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submittingApply}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] py-3 text-sm font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-60"
            >
              {submittingApply ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Se trimite aplicarea...
                </>
              ) : (
                <>
                  <Briefcase className="h-4 w-4" />
                  Trimite aplicarea
                </>
              )}
            </button>
          </form>
        </div>
      )}

      {/* Price Alert Channel Selection Modal */}
      {priceAlertModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="price-alert-modal-title"
          onClick={() => setPriceAlertModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-t-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)]">
                  <BellRing className="h-4 w-4" />
                </span>
                <div>
                  <h2
                    id="price-alert-modal-title"
                    className="font-heading text-base font-extrabold text-[var(--text)]"
                  >
                    {priceAlertActive ? 'Preferințe alertă preț' : 'Activează alerta de preț'}
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Alege cum vrei să fii anunțat când vânzătorul scade prețul.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPriceAlertModalOpen(false)}
                aria-label="Închide"
                className="rounded-full p-1 text-[var(--text-subtle)] hover:bg-[var(--surface-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/60 px-3.5 py-2.5 text-sm font-semibold text-[var(--text)]">
                <input
                  type="checkbox"
                  checked={priceAlertNotifyPush}
                  onChange={(e) => setPriceAlertNotifyPush(e.target.checked)}
                  className="h-4 w-4 rounded accent-[var(--primary)]"
                />
                <span>Notificare (push & în site)</span>
              </label>
              <label className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/60 px-3.5 py-2.5 text-sm font-semibold text-[var(--text)]">
                <input
                  type="checkbox"
                  checked={priceAlertNotifyEmail}
                  onChange={(e) => setPriceAlertNotifyEmail(e.target.checked)}
                  className="h-4 w-4 rounded accent-[var(--primary)]"
                />
                <span>Email</span>
              </label>
              {!priceAlertNotifyPush && !priceAlertNotifyEmail && (
                <p className="text-xs font-semibold text-[var(--danger)]">
                  Alege cel puțin un canal: notificare sau email.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              {priceAlertActive && (
                <button
                  type="button"
                  disabled={priceAlertBusy}
                  onClick={async () => {
                    if (priceAlertBusy || !auth?.currentUser) return;
                    setPriceAlertBusy(true);
                    try {
                      const token = await auth.currentUser.getIdToken();
                      const res = await fetch(
                        `/api/listings/${encodeURIComponent(listing.id)}/price-alert`,
                        {
                          method: 'DELETE',
                          headers: { Authorization: `Bearer ${token}` },
                        }
                      );
                      const data = (await res.json().catch(() => ({}))) as {
                        ok?: boolean;
                        error?: string;
                      };
                      if (!res.ok || !data.ok) {
                        showToast(data.error || 'Nu am putut dezactiva alerta.');
                        return;
                      }
                      setPriceAlertActive(false);
                      setPriceAlertModalOpen(false);
                      showToast('Alerta de preț a fost dezactivată.');
                    } catch {
                      showToast('Eroare de rețea la dezactivarea alertei.');
                    } finally {
                      setPriceAlertBusy(false);
                    }
                  }}
                  className="mr-auto min-h-[44px] rounded-xl border border-[var(--danger)]/40 px-3.5 py-2 text-xs font-bold text-[var(--danger)] transition hover:bg-[var(--danger-bg)] disabled:opacity-60"
                >
                  Dezactivează alerta
                </button>
              )}
              <button
                type="button"
                disabled={priceAlertBusy}
                onClick={() => setPriceAlertModalOpen(false)}
                className="min-h-[44px] rounded-xl border border-[var(--border)] px-4 py-2 text-xs font-bold text-[var(--text-muted)]"
              >
                Anulează
              </button>
              <button
                type="button"
                disabled={priceAlertBusy || (!priceAlertNotifyPush && !priceAlertNotifyEmail)}
                onClick={async () => {
                  if (priceAlertBusy || !auth?.currentUser) return;
                  if (!priceAlertNotifyPush && !priceAlertNotifyEmail) {
                    showToast('Alege cel puțin un canal: notificare sau email.');
                    return;
                  }
                  setPriceAlertBusy(true);
                  try {
                    const token = await auth.currentUser.getIdToken();
                    const res = await fetch(
                      `/api/listings/${encodeURIComponent(listing.id)}/price-alert`,
                      {
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                          Authorization: `Bearer ${token}`,
                        },
                        body: JSON.stringify({
                          notifyPush: priceAlertNotifyPush,
                          notifyEmail: priceAlertNotifyEmail,
                        }),
                      }
                    );
                    const data = (await res.json().catch(() => ({}))) as {
                      ok?: boolean;
                      active?: boolean;
                      error?: string;
                    };
                    if (!res.ok || !data.ok) {
                      showToast(data.error || 'Nu am putut salva alerta de preț.');
                      return;
                    }
                    const wasActive = priceAlertActive;
                    setPriceAlertActive(true);
                    setPriceAlertModalOpen(false);
                    showToast(
                      wasActive
                        ? 'Preferințele alertei de preț au fost salvate!'
                        : 'Alertă de preț activată! Te anunțăm imediat dacă scade prețul.'
                    );
                  } catch {
                    showToast('Eroare de rețea la salvarea alertei de preț.');
                  } finally {
                    setPriceAlertBusy(false);
                  }
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 py-2 text-xs font-bold text-white transition hover:bg-[var(--primary-hover)] disabled:opacity-60"
              >
                {priceAlertBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {priceAlertActive ? 'Salvează preferințele' : 'Activează alerta'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
