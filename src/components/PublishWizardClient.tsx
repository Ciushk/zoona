'use client';
import { getListingTitleExample } from '@/lib/listing-title-examples';
import { evaluateFreePromo, formatFreePromoExpiry } from '@/lib/free-promo';
import { useFreePromoNow } from '@/components/useFreePromoNow';

import React, { useEffect, useMemo, useState, useSyncExternalStore, useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  EyeOff,
  Heart,
  Home,
  Lightbulb,
  MessageCircle,
  Phone,
  Loader2,
  LocateFixed,
  Lock,
  MapPin,
  Package,
  Plus,
  ShieldCheck,
  Sparkles,
  Truck,
  User,
  X,
} from 'lucide-react';
import {
  BillingInfoFields,
  createInitialBillingInfo,
  getOug34WaiverText,
  validateBillingInfo,
  type BillingInfo,
} from '@/components/BillingInfoFields';
import { getCategoryUx } from '@/lib/category-ux';
import {
  CATEGORIES,
  getCategoryBySlug,
  getSubcategoryBySlug,
  suggestCategoryFromTitle,
} from '@/lib/categories';
import { slugifyRo, normalizeRo } from '@/lib/diacritics';
import {
  containsPhoneNumber,
  LISTING_PHONE_IN_TEXT_ERROR,
  PROFANITY_WARNING_TEXT,
  sanitizeProfanity,
} from '@/lib/content-safety';
import { auth, isFirebaseConfigured } from '@/lib/firebase';
import {
  clearPublishId,
  completedPublishes,
  newPublishId,
  publishFlights,
  rememberPublishId,
  restorePublishId,
  setPublishOnboardingHold,
} from '@/lib/publish-state';
import { checkPublishStatus } from '@/lib/publish-status-client';
import { trackListingPublished } from '@/lib/analytics';
import { compressListingImage } from '@/lib/imageCompression';
import { deleteUploadedImages, uploadCompressedBlobs, uploadCompressedImage } from '@/lib/imageUpload';
import {
  clearGuestAutoPublishDraft,
  clearGuestPhotos,
  deleteGuestPhoto,
  getGuestPhoto,
  getLocalPhotoId,
  isLocalPhotoRef,
  loadGuestAutoPublishDraft,
  saveGuestAutoPublishDraft,
  saveGuestPhoto,
  toLocalPhotoRef,
} from '@/lib/guest-publish-draft';
import {
  findCityByNameOrSlug,
  getCitiesByCounty,
  ROMANIAN_COUNTIES,
  normalizeRomanianCounty,
  countyFromRomanianAddress,
} from '@/lib/locations';
import { detectNearestLocality, resolveListingCoords, type ResolvedLocality } from '@/lib/localities-client';
import {
  getCurrentPositionWithFallback,
  getGooglePlayProducts,
  isNativeAndroidApp,
  purchaseGooglePlayProduct,
  type PlayProductInfo,
} from '@/lib/capacitor';
import {
  GOOGLE_PLAY_SKU_PRICES_RON,
  getCategoryPriceTier,
  getContextualPromoRecommendation,
  getGooglePlayPriceRon,
  getGooglePlaySku,
  getPromotionPackagesForCategory,
  type ActivePromotionTier,
} from '@/lib/pricing';
import type {
  AccountType,
  AttributeField,
  Currency,
  ListingCondition,
  PriceType,
  SellerType,
  UserProfile,
} from '@/lib/types';
import { CategoryIcon } from './CategoryIcon';
import { PriceDisplay } from './PriceDisplay';
import { PriceOnRequestSwitch } from './PriceOnRequestSwitch';
import { PriceEntryCollapse } from './PriceEntryCollapse';
import { LocationCombobox, useCountyCities } from './LocationCombobox';
import { useMarketplace } from './MarketplaceProvider';
import { isBusinessUser } from '@/lib/business-account';
import { normalizeListingWebsite, rememberListingWebsite, resolveListingWebsite } from '@/lib/listing-website';

const DRAFT_KEY_PREFIX = 'zoona_publish_draft_';

type AttributeValue = string | number | boolean | string[];

interface DraftData {
  website?: string;
  websiteEdited?: boolean;
  title: string;
  categorySlug: string;
  subcategorySlug: string;
  isAccessory: boolean;
  images: string[];
  imageThumbs: string[];
  condition: ListingCondition;
  sellerType: SellerType;
  postAs: AccountType;
  contactName: string;
  contactEmail: string;
  price: string;
  priceType: PriceType;
  exchangeFor: string;
  salaryFrom: string;
  salaryTo: string;
  currency: Currency;
  description: string;
  attributes: Record<string, AttributeValue>;
  county: string;
  city: string;
  customCity: string;
  locationEdited?: boolean;
  streetAddress: string;
  approximateOnly: boolean;
  personalHandover?: boolean;
  shipsByCourier: boolean;
  hasStock: boolean;
  stock: string;
  phone: string;
  whatsappSameAsPhone: boolean;
  whatsappPhone: string;
  hidePhone: boolean;
  hideSellerProfile: boolean;
}

function isValidRomanianPhone(raw: string): boolean {
  const digits = raw.replace(/[\s.-]/g, '');
  return /^07\d{8}$/.test(digits);
}

const LAST_USED_PHONE_PREFIX = 'zoona_publish_last_phone_';

function cleanPhone(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function getProfilePhone(user: UserProfile | null, mode: AccountType): string {
  if (!user) return '';
  const personal = cleanPhone(user.phone);
  const business = cleanPhone(user.businessProfile?.phone);
  return mode === 'business' ? business || personal : personal || business;
}

function readLastUsedPhone(userId: string): string {
  if (typeof window === 'undefined') return '';
  try {
    const value = cleanPhone(localStorage.getItem(LAST_USED_PHONE_PREFIX + userId));
    return value && isValidRomanianPhone(value) ? value : '';
  } catch {
    return '';
  }
}

function getSavedPublishLocation(
  user: UserProfile | null,
  mode: AccountType
): { county: string; city: string } | null {
  if (!user) return null;
  const bp = user.businessProfile;
  const personal = [user.savedAddress, { county: user.county, city: user.city }];
  const business = bp
    ? { county: bp.county || countyFromRomanianAddress(bp.address), city: bp.city }
    : undefined;
  const candidates = mode === 'business' ? [business, ...personal] : [...personal, business];

  for (const candidate of candidates) {
    if (!candidate) continue;
    const rawCounty = (candidate.county || '').trim();
    const rawCity = (candidate.city || '').trim();
    if (!rawCounty && !rawCity) continue;
    const lookedUp = rawCity ? findCityByNameOrSlug(rawCity) : undefined;
    const county = normalizeRomanianCounty(rawCounty) || lookedUp?.county || '';
    if (!county) continue;

    let city = rawCity;
    if (!city) {
      for (const other of candidates) {
        if (!other?.city?.trim()) continue;
        const otherCity = findCityByNameOrSlug(other.city);
        const otherCounty = normalizeRomanianCounty(other.county) || otherCity?.county;
        if (otherCounty === county) {
          city = other.city.trim();
          break;
        }
      }
    }
    const cityList = getCitiesByCounty(county);
    const exact = cityList.find((c) => normalizeRo(c.name) === normalizeRo(city));
    if (exact) {
      city = exact.name;
    } else if (county === 'București') {
      const n = normalizeRo(city);
      const sector = n.match(/^(?:bucuresti\s*)?sector\s*([1-6])$/);
      if (sector) city = 'Sector ' + sector[1];
      else if (!n || n === 'bucuresti') city = 'Sector 1';
    }
    if (!city) city = cityList[0]?.name || county;
    return { county, city };
  }
  return null;
}

function resolveDefaultsForMode(
  user: UserProfile | null,
  mode: AccountType,
  fallbackCity: string,
  fallbackLocation?: ResolvedLocality | null
): {
  contactName: string;
  contactEmail: string;
  phone: string;
  county: string;
  city: string;
  streetAddress: string;
} {
  const headerCityObj =
    fallbackCity && fallbackCity !== 'Toată țara'
      ? (fallbackLocation && fallbackLocation.name === fallbackCity
          ? fallbackLocation
          : findCityByNameOrSlug(fallbackCity))
      : undefined;

  if (mode === 'business' && user?.businessProfile) {
    const bp = user.businessProfile;
    const saved = getSavedPublishLocation(user, mode);
    const county = saved?.county || headerCityObj?.county || 'București';
    const city =
      saved?.city ||
      headerCityObj?.name ||
      getCitiesByCounty(county)[0]?.name ||
      'Sector 1';
    return {
      contactName: bp.companyName || user.name || '',
      contactEmail: bp.email || user.email || '',
      phone: getProfilePhone(user, mode),
      county,
      city,
      streetAddress: bp.address || '',
    };
  }

  const saved = getSavedPublishLocation(user, mode);
  const county = saved?.county || headerCityObj?.county || 'București';
  const city =
    saved?.city ||
    headerCityObj?.name ||
    getCitiesByCounty(county)[0]?.name ||
    'Sector 1';

  return {
    contactName: user?.name || '',
    contactEmail: user?.contactEmail || user?.email || '',
    phone: getProfilePhone(user, mode),
    county,
    city,
    streetAddress: user?.savedAddress?.streetAddress || '',
  };
}

export function PublishWizardClient() {
  const {
    currentUser,
    listings,
    openAuthModal,
    authModalOpen,
    addListing,
    updateListing,
    updateUserProfile,
    rememberListingPhone,
    selectedCity,
    selectedLocation,
    showToast,
  } = useMarketplace();
  const router = useRouter();
  const freePromoNow = useFreePromoNow(currentUser);
  const freePromo =
    freePromoNow === null ? null : evaluateFreePromo(currentUser || {}, { now: freePromoNow });
  const draftKey = `${DRAFT_KEY_PREFIX}${currentUser?.id || 'guest'}`;
  const [activeSection, setActiveSection] = useState<1 | 2 | 3 | 4>(1);
  const [publishedId, setPublishedId] = useState<string | null>(null);
  const [publishedSlug, setPublishedSlug] = useState<string | null>(null);
  const [publishedDone, setPublishedDone] = useState(false);
  const [publishedPendingNote, setPublishedPendingNote] = useState<string | null>(null);
  const [guestPhotoPreviews, setGuestPhotoPreviews] = useState<Record<string, string>>({});
  const guestPhotoPreviewsRef = useRef<Record<string, string>>({});
  const autoPublishConsumedRef = useRef(false);
  const [createdListing, setCreatedListing] = useState<{ id: string; slug: string } | null>(null);
  const [publishAttempt] = useState(() => restorePublishId());
  const draftListingIdRef = useRef<string>(publishAttempt.id);
  const checkPreviousPublishRef = useRef<boolean>(publishAttempt.restored);
  const publishExecutionRef = useRef<Promise<void> | null>(null);
  const publishFailureCheckRef = useRef<'missing' | 'unknown'>('unknown');
  const onboardingHoldOwnerRef = useRef<object>({});

  const holdOnboardingForPublish = () => {
    setPublishOnboardingHold(onboardingHoldOwnerRef.current, true);
  };
  const releaseOnboardingAfterPublish = () => {
    setPublishOnboardingHold(onboardingHoldOwnerRef.current, false);
  };

  const [selectedPromo, setSelectedPromo] = useState<'none' | ActivePromotionTier>('none');
  const [acceptWaiver, setAcceptWaiver] = useState(false);
  const [billingError, setBillingError] = useState<string | null>(null);
  const [billingInfo, setBillingInfo] = useState<BillingInfo>(() =>
    createInitialBillingInfo({
      fullName: currentUser?.name,
      companyName: currentUser?.businessProfile?.companyName,
      cui: currentUser?.businessProfile?.cui,
      address: currentUser?.savedAddress?.streetAddress
        ? `${currentUser.savedAddress.streetAddress}, ${currentUser.city || ''}`
        : currentUser?.city
          ? `${currentUser.city}${currentUser.county ? `, jud. ${currentUser.county}` : ''}`
          : '',
      isBusiness: isBusinessUser(currentUser),
    })
  );
  const [showFreeSecondaryPromo, setShowFreeSecondaryPromo] = useState(false);
  const [isSubmittingStep4, setIsSubmittingStep4] = useState(false);
  const [checkoutNotice, setCheckoutNotice] = useState<string | null>(null);
  const [stripePendingNotice, setStripePendingNotice] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [draggedImageIdx, setDraggedImageIdx] = useState<number | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);
  const [profanityWarning, setProfanityWarning] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [manualCategoryChosen, setManualCategoryChosen] = useState(false);
  const [autoAppliedCategory, setAutoAppliedCategory] = useState(false);
  const [maxVisitedStep, setMaxVisitedStep] = useState<1 | 2 | 3 | 4>(1);
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
  const [specsOpen, setSpecsOpen] = useState(true);

  const isAndroid = useSyncExternalStore(
    () => () => {},
    () => /Android/i.test(navigator.userAgent),
    () => false
  );

  const scrollToSection = (sec: 1 | 2 | 3 | 4) => {
    setActiveSection(sec);
    if (typeof document === 'undefined') return;
    const el = document.getElementById(`pub-sec-${sec}`);
    if (!el) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  };

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const focusFirstError = (elementIds: string[]) => {
    if (typeof document === 'undefined') return;
    const tryFocus = (attempt = 0) => {
      for (const id of elementIds) {
        const el = document.getElementById(id);
        if (!el) continue;
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (
          el instanceof HTMLInputElement ||
          el instanceof HTMLTextAreaElement ||
          el instanceof HTMLSelectElement
        ) {
          el.focus({ preventScroll: true });
        } else {
          const focusable = el.querySelector<HTMLElement>('input, textarea, select, button');
          focusable?.focus({ preventScroll: true });
        }
        return;
      }
      if (attempt < 2) {
        setTimeout(() => tryFocus(attempt + 1), 60);
      }
    };
    requestAnimationFrame(() => tryFocus(0));
  };

  const initialAccountMode: AccountType =
    isBusinessUser(currentUser) ? 'business' : 'individual';
  const initialDefaults = resolveDefaultsForMode(currentUser, initialAccountMode, selectedCity, selectedLocation);

  const [draft, setDraft] = useState<DraftData>({
    title: '',
    categorySlug: 'electronice-telefoane',
    subcategorySlug: 'telefoane',
    isAccessory: false,
    images: [],
    imageThumbs: [],
    condition: 'ca_nou',
    sellerType: initialAccountMode === 'business' ? 'firma' : 'persoana_fizica',
    postAs: initialAccountMode,
    contactName: initialDefaults.contactName,
    contactEmail: initialDefaults.contactEmail,
    price: '',
    priceType: 'negotiable',
    exchangeFor: '',
    salaryFrom: '',
    salaryTo: '',
    currency: 'RON',
    description: '',
    attributes: {},
    county: initialDefaults.county,
    city: initialDefaults.city,
    customCity: '',
    streetAddress: initialDefaults.streetAddress,
    approximateOnly: true,
    personalHandover: true,
    shipsByCourier: false,
    hasStock: false,
    stock: '2',
    phone: initialDefaults.phone,
    whatsappSameAsPhone: true,
    whatsappPhone: '',
    hidePhone: false,
    hideSellerProfile: false,
  });

  const hasMeaningfulDraft = (d: Partial<DraftData>) =>
    Boolean(
      (d.title && d.title.trim()) ||
        (d.description && d.description.trim()) ||
        (d.price && d.price.trim()) ||
        (d.images && d.images.length > 0) ||
        (d.attributes && Object.keys(d.attributes).length > 0)
    );

  const phoneEditedRef = useRef(false);
  const websiteEditedRef = useRef(false);
  const [websiteResetCount, setWebsiteResetCount] = useState(0);
  const locationEditedRef = useRef(false);

  const resolvePublishPhone = (mode: AccountType): string => {
    if (!currentUser) return '';
    const profilePhone = getProfilePhone(currentUser, mode);
    if (profilePhone) return profilePhone;
    const localPhone = readLastUsedPhone(currentUser.id);
    if (localPhone) return localPhone;

    let latestPhone = '';
    let latestDate = '';
    for (const listing of listings) {
      if (listing.user_id !== currentUser.id || listing.hidePhone || listing.hideSellerProfile) continue;
      const phone = cleanPhone(listing.contact_phone) || cleanPhone(listing.whatsapp_phone);
      if (!phone || !isValidRomanianPhone(phone)) continue;
      const date = listing.created_at || '';
      if (!latestPhone || date > latestDate) {
        latestPhone = phone;
        latestDate = date;
      }
    }
    return latestPhone;
  };

  const [prefilledForUserKey, setPrefilledForUserKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      let restored = false;
      let hasSavedLocation = false;
      let hasSavedEmail = false;
      let hasSavedName = false;
      let hasSavedStreet = false;
      try {
        const guestAuto = loadGuestAutoPublishDraft<Partial<DraftData>>();
        const raw =
          localStorage.getItem(draftKey) ||
          (currentUser ? localStorage.getItem(`${DRAFT_KEY_PREFIX}guest`) : null);
        const parsed: Partial<DraftData> | null = guestAuto?.draft
          ? guestAuto.draft
          : raw
            ? (JSON.parse(raw) as Partial<DraftData>)
            : null;
        if (guestAuto?.selectedPromo && guestAuto.selectedPromo !== 'none') {
          setSelectedPromo(guestAuto.selectedPromo as 'none' | ActivePromotionTier);
        }
        if (parsed) {
          if (hasMeaningfulDraft(parsed)) {
            restored = true;
            hasSavedLocation = Boolean(parsed.county && parsed.city);
            // Preserve explicit choices and meaningful legacy locations.
            // Legacy drafts left at the old default (București / Sector 1) take the profile location.
            locationEditedRef.current =
              parsed.locationEdited === true ||
              (parsed.locationEdited === undefined &&
                hasSavedLocation &&
                !(
                  normalizeRomanianCounty(parsed.county) === 'București' &&
                  parsed.city === 'Sector 1'
                ));
            hasSavedEmail = Boolean(parsed.contactEmail);
            hasSavedName = Boolean(parsed.contactName);
            hasSavedStreet = Boolean(parsed.streetAddress);
            if (parsed.websiteEdited === true) websiteEditedRef.current = true;
            const restoredPhone = cleanPhone(parsed.phone);
            if (restoredPhone) phoneEditedRef.current = true;
            const restoredMode: AccountType =
              isBusinessUser(currentUser) &&
              (parsed.postAs ?? draft.postAs) === 'business'
                ? 'business'
                : 'individual';
            setDraft((prev) => ({
              ...prev,
              ...parsed,
              phone:
                restoredPhone ||
                resolvePublishPhone(restoredMode) ||
                cleanPhone(prev.phone),
              whatsappSameAsPhone:
                typeof parsed.whatsappSameAsPhone === 'boolean'
                  ? parsed.whatsappSameAsPhone
                  : true,
            }));
          } else {
            localStorage.removeItem(draftKey);
          }
        }
      } catch {
        // ignore
      } finally {
        setDraftRestored(restored);
        if (!restored) {
          const mode: AccountType =
            isBusinessUser(currentUser) ? 'business' : 'individual';
          const defs = resolveDefaultsForMode(currentUser, mode, selectedCity, selectedLocation);
          setDraft((prev) => ({
            ...prev,
            postAs: mode,
            sellerType: mode === 'business' ? 'firma' : 'persoana_fizica',
            county: hasSavedLocation ? prev.county : defs.county,
            city: hasSavedLocation ? prev.city : defs.city,
            streetAddress: hasSavedStreet ? prev.streetAddress : defs.streetAddress,
            phone: phoneEditedRef.current
              ? prev.phone
              : resolvePublishPhone(mode) || cleanPhone(prev.phone),
            contactEmail: hasSavedEmail ? prev.contactEmail : defs.contactEmail,
            contactName: hasSavedName ? prev.contactName : defs.contactName,
          }));
        }
        if (typeof window !== 'undefined') {
          const catParam = new URLSearchParams(window.location.search).get('categorie');
          if (catParam) {
            const matchedCat = getCategoryBySlug(catParam);
            if (matchedCat) {
              setDraft((prev) => ({
                ...prev,
                categorySlug: matchedCat.slug,
                subcategorySlug: matchedCat.subcategories[0]?.slug || '',
              }));
            }
          }
        }
        setHydrated(true);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pre-completează automat datele din profil când utilizatorul este autentificat / se încarcă asincron
  useEffect(() => {
    if (!hydrated || !currentUser || draftRestored) return;
    const key = `${currentUser.id}:${currentUser.accountType || 'individual'}`;
    if (prefilledForUserKey === key) return;

    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const mode: AccountType =
        isBusinessUser(currentUser) ? 'business' : 'individual';
      const defs = resolveDefaultsForMode(currentUser, mode, selectedCity, selectedLocation);
      setDraft((prev) => ({
        ...prev,
        postAs: mode,
        sellerType: mode === 'business' ? 'firma' : 'persoana_fizica',
        contactName: defs.contactName,
        contactEmail: defs.contactEmail,
        phone: phoneEditedRef.current
          ? prev.phone
          : resolvePublishPhone(mode) || cleanPhone(prev.phone),
        county: locationEditedRef.current ? prev.county : defs.county,
        city: locationEditedRef.current ? prev.city : defs.city,
        streetAddress: defs.streetAddress,
        hideSellerProfile: mode === 'business' ? false : prev.hideSellerProfile,
      }));
      setPrefilledForUserKey(key);
    });
    return () => {
      cancelled = true;
    };
  }, [hydrated, currentUser, draftRestored, prefilledForUserKey, selectedCity]);

  // Profilul complet din Firestore poate sosi după prima precompletare.
  // Actualizează localitatea implicită dacă utilizatorul nu a ales alta manual.
  const savedLocationMode: AccountType =
    isBusinessUser(currentUser) && draft.postAs === 'business' ? 'business' : 'individual';
  const savedPublishLocation = getSavedPublishLocation(currentUser, savedLocationMode);
  const savedPublishCounty = savedPublishLocation?.county || '';
  const savedPublishCity = savedPublishLocation?.city || '';
  useEffect(() => {
    if (!hydrated || !currentUser || publishedId || !savedPublishCounty || !savedPublishCity) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled || locationEditedRef.current) return;
      setDraft((prev) => {
        if (locationEditedRef.current || prev.locationEdited) return prev;
        if (prev.county === savedPublishCounty && prev.city === savedPublishCity) return prev;
        return {
          ...prev,
          county: savedPublishCounty,
          city: savedPublishCity,
          customCity: '',
          locationEdited: false,
        };
      });
    });
    return () => {
      cancelled = true;
    };
    // The resolved saved location already reflects the current user profile.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, currentUser?.id, publishedId, draftRestored, savedPublishCounty, savedPublishCity]);

  // MarketplaceProvider setează inițial un profil temporar din Firebase Auth.
  // Sincronizează telefonul și când sosește profilul complet, inclusiv pentru ciorne goale.
  useEffect(() => {
    if (!hydrated || !currentUser || publishedId || phoneEditedRef.current) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setDraft((prev) => {
        if (phoneEditedRef.current) return prev;
        const mode: AccountType =
          isBusinessUser(currentUser) && prev.postAs === 'business'
            ? 'business'
            : 'individual';
        const phone = resolvePublishPhone(mode);
        if (!phone || prev.phone === phone) return prev;
        return { ...prev, phone };
      });
    });
    return () => {
      cancelled = true;
    };
    // The helper reads only the current user, listings and that user's local storage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, currentUser, listings, draftRestored, draft.phone, draft.postAs, publishedId]);

  useEffect(() => {
    if (!hydrated || !currentUser || publishedId || websiteEditedRef.current) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setDraft((prev) => {
        if (websiteEditedRef.current) return prev;
        const business =
          isBusinessUser(currentUser) &&
          (prev.postAs === 'business' || prev.categorySlug === 'locuri-de-munca');
        if (!business) return prev;
        const website = resolveListingWebsite(currentUser, listings);
        if ((prev.website || '') === website) return prev;
        return { ...prev, website };
      });
    });
    return () => {
      cancelled = true;
    };
  }, [hydrated, currentUser, listings, draftRestored, draft.postAs, draft.categorySlug, publishedId, websiteResetCount]);

  // Redirecționare la Zoona Joburi când utilizatorul alege categoria Locuri de muncă
  useEffect(() => {
    if (!hydrated || publishedId) return;
    if (draft.categorySlug === 'locuri-de-munca') {
      router.replace('/joburi/publica?from=publica');
    }
  }, [hydrated, publishedId, draft.categorySlug, router]);

  // Firmele (inclusiv cele verificate ANAF) publică joburile întotdeauna ca Firmă / PFA.
  useEffect(() => {
    if (!hydrated || !currentUser || publishedId) return;
    if (draft.categorySlug !== 'locuri-de-munca' || !isBusinessUser(currentUser)) return;
    if (draft.postAs === 'business' && draft.sellerType === 'firma') return;
    setDraft((prev) =>
      prev.categorySlug === 'locuri-de-munca' && (prev.postAs !== 'business' || prev.sellerType !== 'firma')
        ? { ...prev, postAs: 'business', sellerType: 'firma', hideSellerProfile: false }
        : prev
    );
  }, [hydrated, currentUser, publishedId, draft.categorySlug, draft.postAs, draft.sellerType]);

  useEffect(() => {
    if (!hydrated || publishedId) return;
    try {
      if (hasMeaningfulDraft(draft)) {
        localStorage.setItem(
          draftKey,
          JSON.stringify({ ...draft, locationEdited: locationEditedRef.current })
        );
      } else {
        localStorage.removeItem(draftKey);
      }
    } catch {
      // ignore quota
    }
  }, [draft, draftKey, hydrated, publishedId]);

  const handleSwitchPostAs = (mode: AccountType) => {
    const defs = resolveDefaultsForMode(currentUser, mode, selectedCity, selectedLocation);
    setDraft((prev) => ({
      ...prev,
      postAs: mode,
      sellerType: mode === 'business' ? 'firma' : 'persoana_fizica',
      contactName: defs.contactName,
      contactEmail: defs.contactEmail,
      phone: resolvePublishPhone(mode) || cleanPhone(prev.phone),
      county: locationEditedRef.current ? prev.county : defs.county,
      city: locationEditedRef.current ? prev.city : defs.city,
      customCity: locationEditedRef.current ? prev.customCity : '',
      streetAddress: defs.streetAddress,
      hideSellerProfile: mode === 'business' ? false : prev.hideSellerProfile,
    }));
    if (resolvePublishPhone(mode)) phoneEditedRef.current = false;
    setPhoneError(null);
  };

  useEffect(() => {
    const localIds = draft.images
      .filter((u) => isLocalPhotoRef(u))
      .map((u) => getLocalPhotoId(u))
      .filter((id) => !guestPhotoPreviewsRef.current[id]);
    if (localIds.length === 0) return;
    let active = true;
    Promise.all(
      localIds.map(async (id) => {
        const rec = await getGuestPhoto(id);
        if (!rec) return null;
        return { id, url: URL.createObjectURL(rec.thumbBlob || rec.fullBlob) };
      })
    )
      .then((entries) => {
        if (!active) return;
        const additions: Record<string, string> = {};
        for (const entry of entries) {
          if (entry) additions[entry.id] = entry.url;
        }
        if (Object.keys(additions).length > 0) {
          guestPhotoPreviewsRef.current = { ...guestPhotoPreviewsRef.current, ...additions };
          setGuestPhotoPreviews((prev) => ({ ...prev, ...additions }));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [draft.images]);

  useEffect(() => {
    return () => {
      for (const url of Object.values(guestPhotoPreviewsRef.current) as string[]) {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const resolveImagePreviewUrl = (url: string, idx: number): string => {
    const thumb = draft.imageThumbs && draft.imageThumbs[idx];
    const candidate = thumb || url;
    if (isLocalPhotoRef(candidate)) {
      const id = getLocalPhotoId(candidate);
      return guestPhotoPreviews[id] || '';
    }
    return candidate;
  };

  const handleResetDraft = () => {
    if (publishExecutionRef.current) return;
    try {
      clearPublishId(draftListingIdRef.current);
      draftListingIdRef.current = newPublishId();
      checkPreviousPublishRef.current = false;
      localStorage.removeItem(draftKey);
      localStorage.removeItem(`${DRAFT_KEY_PREFIX}guest`);
      clearGuestAutoPublishDraft();
      void clearGuestPhotos();
    } catch {
      // ignore
    }
    const mode: AccountType =
      isBusinessUser(currentUser) ? 'business' : 'individual';
    const defs = resolveDefaultsForMode(currentUser, mode, selectedCity, selectedLocation);
    phoneEditedRef.current = false;
    websiteEditedRef.current = false;
    setWebsiteResetCount((n) => n + 1);
    locationEditedRef.current = false;
    setDraft((prev) => ({
      locationEdited: false,
      title: '',
      categorySlug: 'electronice-telefoane',
      subcategorySlug: 'telefoane',
      isAccessory: false,
      images: [],
      imageThumbs: [],
      condition: 'ca_nou',
      sellerType: mode === 'business' ? 'firma' : 'persoana_fizica',
      postAs: mode,
      contactName: defs.contactName,
      contactEmail: defs.contactEmail,
      price: '',
      priceType: 'negotiable',
      exchangeFor: '',
      salaryFrom: '',
      salaryTo: '',
      currency: 'RON',
      description: '',
      attributes: {},
      county: defs.county,
      city: defs.city,
      customCity: '',
      streetAddress: defs.streetAddress,
      approximateOnly: true,
      personalHandover: true,
      shipsByCourier: false,
    hasStock: false,
    stock: '2',
      phone: resolvePublishPhone(mode) || cleanPhone(prev.phone),
      whatsappSameAsPhone: true,
      whatsappPhone: '',
      hidePhone: false,
      hideSellerProfile: false,
    }));
    setDraftRestored(false);
    setActiveSection(1);
    setStepError(null);
    setPhoneError(null);
    showToast('Am curățat draftul. Poți începe un anunț nou.');
  };

  const activeCategory = getCategoryBySlug(draft.categorySlug) || CATEGORIES[2];
  const activeSubcategory =
    getSubcategoryBySlug(activeCategory.slug, draft.subcategorySlug) ||
    activeCategory.subcategories[0];

  const categoryUx = getCategoryUx(activeCategory.slug, activeSubcategory.slug);
  const rawPriceMode = activeSubcategory.priceMode || 'sale';
  const priceMode =
    rawPriceMode === 'property_mixed'
      ? draft.attributes.transaction_type === 'Închiriere'
        ? 'rent'
        : 'sale'
      : rawPriceMode;

  const activeSubcategorySlug = activeSubcategory.slug;
  const titleSuggestion = (() => {
    if (draft.title.trim().length < 10) return null;
    const s = suggestCategoryFromTitle(draft.title);
    if (
      s &&
      (s.categorySlug !== draft.categorySlug || s.subcategorySlug !== activeSubcategorySlug)
    ) {
      return s;
    }
    return null;
  })();

  const { cities: citiesInCounty, loading: citiesLoading } = useCountyCities(draft.county);

  const updateDraft = (patch: Partial<DraftData>) => {
    const changesLocation =
      patch.county !== undefined || patch.city !== undefined || patch.customCity !== undefined;
    if (changesLocation) locationEditedRef.current = true;
    setDraft((prev) => ({
      ...prev,
      ...patch,
      ...(changesLocation ? { locationEdited: true } : {}),
    }));
  };

  const selectCategoryAndSub = (
    categorySlug: string,
    subcategorySlug?: string,
    options?: { isAuto?: boolean }
  ) => {
    const cat = getCategoryBySlug(categorySlug) || CATEGORIES[0];
    const sub =
      (subcategorySlug && cat.subcategories.find((s) => s.slug === subcategorySlug)) ||
      cat.subcategories[0];

    const defaultPriceType: PriceType =
      sub.priceMode === 'adoption'
        ? 'free'
        : sub.priceMode === 'service'
        ? 'on_request'
        : 'negotiable';

    const nextUx = getCategoryUx(cat.slug, sub.slug);
    updateDraft({
      categorySlug: cat.slug,
      subcategorySlug: sub.slug,
      isAccessory: sub.slug === 'accesorii-telefoane' || sub.slug === 'accesorii-auto' || sub.slug === 'accesorii-animale',
      priceType: defaultPriceType,
      ...(!nextUx.showCourierOption ? { shipsByCourier: false } : {}),
      attributes: {},
    });
    if (options?.isAuto) {
      setAutoAppliedCategory(true);
    } else {
      setManualCategoryChosen(true);
      setAutoAppliedCategory(false);
    }
    setStepError(null);
  };

  useEffect(() => {
    if (manualCategoryChosen) return;
    const trimmed = draft.title.trim();
    if (trimmed.length < 5) return;
    const timer = setTimeout(() => {
      const s = suggestCategoryFromTitle(trimmed);
      if (s && (s.categorySlug !== draft.categorySlug || s.subcategorySlug !== activeSubcategorySlug)) {
        selectCategoryAndSub(s.categorySlug, s.subcategorySlug, { isAuto: true });
      }
    }, 180);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.title, manualCategoryChosen]);

  const setAttribute = (key: string, value: AttributeValue) => {
    clearFieldError(`attr_${key}`);
    setDraft((prev) => ({
      ...prev,
      attributes: { ...prev.attributes, [key]: value },
    }));
  };

  const toggleMultiselectOption = (key: string, option: string) => {
    const current = Array.isArray(draft.attributes[key])
      ? (draft.attributes[key] as string[])
      : [];
    const next = current.includes(option)
      ? current.filter((o) => o !== option)
      : [...current, option];
    setAttribute(key, next);
  };

  const [uploadingFiles, setUploadingFiles] = useState<Array<{ id: string; name: string }>>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const processImageFiles = async (files: File[]) => {
    setUploadError(null);
    const availableSlots = Math.max(0, 8 - draft.images.length - uploadingFiles.length);
    const selected = files.slice(0, availableSlots);
    if (selected.length === 0) return;

    const batchItems = selected.map((file, i) => ({
      id: `up-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      name: file.name,
      file,
    }));

    setUploadingFiles((prev) => [
      ...prev,
      ...batchItems.map(({ id, name }) => ({ id, name })),
    ]);

    await Promise.all(
      batchItems.map(async ({ id, file }) => {
        try {
          if (!currentUser || !auth?.currentUser) {
            const compressed = await compressListingImage(file);
            const photoId = `gp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
            const saved = await saveGuestPhoto({
              id: photoId,
              fullBlob: compressed.fullBlob,
              thumbBlob: compressed.thumbBlob,
              contentType: compressed.contentType,
              fullSizeBytes: compressed.fullSizeBytes,
              thumbSizeBytes: compressed.thumbSizeBytes,
              createdAt: Date.now(),
            });
            if (saved) {
              const previewUrl = URL.createObjectURL(compressed.thumbBlob || compressed.fullBlob);
              guestPhotoPreviewsRef.current = {
                ...guestPhotoPreviewsRef.current,
                [photoId]: previewUrl,
              };
              setGuestPhotoPreviews((prev) => ({ ...prev, [photoId]: previewUrl }));
              const localRef = toLocalPhotoRef(photoId);
              setDraft((prev) => {
                if (prev.images.length >= 8) return prev;
                const prevThumbs = Array.isArray(prev.imageThumbs) ? prev.imageThumbs : [];
                return {
                  ...prev,
                  images: [...prev.images, localRef].slice(0, 8),
                  imageThumbs: [...prevThumbs, localRef].slice(0, 8),
                };
              });
              return;
            }
          }
          const uploaded = await uploadCompressedImage(file, { kind: 'listing' });
          setDraft((prev) => {
            if (prev.images.length >= 8) return prev;
            const prevThumbs = Array.isArray(prev.imageThumbs) ? prev.imageThumbs : [];
            return {
              ...prev,
              images: [...prev.images, uploaded.fullUrl].slice(0, 8),
              imageThumbs: [...prevThumbs, uploaded.thumbUrl].slice(0, 8),
            };
          });
        } catch (err) {
          const message =
            err instanceof Error
              ? err.message
              : `Nu am putut procesa imaginea „${file.name}”.`;
          setUploadError(message);
        } finally {
          setUploadingFiles((prev) => prev.filter((item) => item.id !== id));
        }
      })
    );
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    void processImageFiles(Array.from(e.target.files || []));
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragging(false);
    void processImageFiles(Array.from(e.dataTransfer.files || []));
  };

  const reorderImages = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0) return;
    if (fromIdx >= draft.images.length || toIdx >= draft.images.length) return;
    const next = [...draft.images];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    const nextThumbs = Array.isArray(draft.imageThumbs) ? [...draft.imageThumbs] : [];
    if (nextThumbs.length === draft.images.length) {
      const [movedThumb] = nextThumbs.splice(fromIdx, 1);
      nextThumbs.splice(toIdx, 0, movedThumb);
    }
    updateDraft({ images: next, imageThumbs: nextThumbs });
  };

  const moveImageLeft = (idx: number) => {
    if (idx === 0) return;
    reorderImages(idx, idx - 1);
  };

  const removeImage = (idx: number) => {
    const removedFull = draft.images[idx];
    const removedThumb = Array.isArray(draft.imageThumbs) ? draft.imageThumbs[idx] : undefined;
    updateDraft({
      images: draft.images.filter((_, i) => i !== idx),
      imageThumbs: Array.isArray(draft.imageThumbs)
        ? draft.imageThumbs.filter((_, i) => i !== idx)
        : [],
    });
    if (isLocalPhotoRef(removedFull)) {
      const id = getLocalPhotoId(removedFull);
      void deleteGuestPhoto(id);
      const previewUrl = guestPhotoPreviewsRef.current[id];
      if (previewUrl) {
        try {
          URL.revokeObjectURL(previewUrl);
        } catch {
          // ignore
        }
        delete guestPhotoPreviewsRef.current[id];
        setGuestPhotoPreviews((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
      }
      return;
    }
    void deleteUploadedImages([removedFull, removedThumb]);
  };

  const validateStep1 = (): boolean => {
    if (uploadingFiles.length > 0) {
      const msg = 'Așteaptă finalizarea optimizării și încărcării fotografiilor.';
      setStepError(msg);
      showToast(msg);
      return false;
    }

    const errors: Record<string, string> = {};
    const errorIds: string[] = [];

    if (draft.categorySlug === 'locuri-de-munca' && !isBusinessUser(currentUser)) {
      errors.category =
        'Anunțurile de angajare pot fi publicate doar de firme verificate. Treci la cont de firmă din Contul meu.';
      errorIds.push('pub-category');
    }
    if (draft.title.trim().length < 5) {
      errors.title = 'Scrie un titlu clar de cel puțin 5 caractere.';
      errorIds.push('pub-title');
    } else if (containsPhoneNumber(draft.title)) {
      errors.title = LISTING_PHONE_IN_TEXT_ERROR;
      errorIds.push('pub-title');
    }

    if (errorIds.length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errors }));
      const firstErr = Object.values(errors)[0];
      setStepError(firstErr);
      showToast(firstErr);
      if (Object.keys(errors).some((k) => k.startsWith('attr_'))) {
        setSpecsOpen(true);
      }
      focusFirstError(errorIds);
      return false;
    }

    const titleCheck = sanitizeProfanity(draft.title);
    if (titleCheck.hadProfanity) {
      updateDraft({ title: titleCheck.sanitized });
      setProfanityWarning(PROFANITY_WARNING_TEXT);
      showToast(PROFANITY_WARNING_TEXT);
    }

    setStepError(null);
    return true;
  };

  const validateStep2 = (): boolean => {
    const errors: Record<string, string> = {};
    const errorIds: string[] = [];

    if (priceMode === 'salary') {
      if (draft.priceType !== 'negotiable' && !draft.salaryFrom && !draft.salaryTo) {
        errors.salary = 'Introdu salariul orientativ sau alege „Negociabil / Confidențial”.';
        errorIds.push('pub-salary-section');
      }
    } else if (
      priceMode !== 'adoption' &&
      draft.priceType !== 'free' &&
      draft.priceType !== 'on_request' &&
      draft.priceType !== 'exchange'
    ) {
      if (!draft.price || Number(draft.price) <= 0) {
        errors.price = 'Introdu un preț valid sau alege altă opțiune (Gratuit / Schimb / Preț la cerere).';
        errorIds.push('pub-price');
      }
    }

    for (const field of activeSubcategory.attributes_schema) {
      if (!field.required) continue;
      if (field.conditionalOn) {
        const parentVal = draft.attributes[field.conditionalOn.key];
        if (!field.conditionalOn.values.includes(String(parentVal || ''))) {
          continue;
        }
      }
      const val = draft.attributes[field.key];
      const missing =
        val === undefined ||
        val === '' ||
        (Array.isArray(val) && val.length === 0);
      if (missing) {
        errors[`attr_${field.key}`] = `Completează câmpul obligatoriu: „${field.label}”.`;
        errorIds.push(`pub-attr-${field.key}`);
      }
    }

    if (containsPhoneNumber(draft.description)) {
      errors.description = LISTING_PHONE_IN_TEXT_ERROR;
      errorIds.push('pub-desc');
    }

    if (errorIds.length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errors }));
      const firstErr = Object.values(errors)[0];
      setStepError(firstErr);
      showToast(firstErr);
      if (Object.keys(errors).some((k) => k.startsWith('attr_'))) {
        setSpecsOpen(true);
      }
      focusFirstError(errorIds);
      return false;
    }

    const descCheck = sanitizeProfanity(draft.description);
    if (descCheck.hadProfanity) {
      updateDraft({ description: descCheck.sanitized });
      setProfanityWarning(PROFANITY_WARNING_TEXT);
      showToast(PROFANITY_WARNING_TEXT);
    }

    setStepError(null);
    return true;
  };

  const createListingInternal = async (
    ownerId: string
  ): Promise<{ id: string; slug: string }> => {
    if (createdListing) {
      return createdListing;
    }

    const finalCity =
      draft.city === '__custom__'
        ? draft.customCity.trim() || citiesInCounty[0]?.name || draft.county
        : draft.city;
    const sanitizedTitle = sanitizeProfanity(draft.title.trim()).sanitized;
    const sanitizedDescription = sanitizeProfanity(
      draft.description.trim() || categoryUx.autoDescriptionFallback(sanitizedTitle, finalCity)
    ).sanitized;
    const coords = await resolveListingCoords(draft.county, finalCity);
    const slug = slugifyRo(sanitizedTitle) || 'anunt-nou';

    const numericPrice =
      priceMode === 'adoption' || draft.priceType === 'free' || draft.priceType === 'exchange'
        ? 0
        : priceMode === 'salary'
        ? Number(draft.salaryFrom || draft.salaryTo || 0)
        : draft.priceType === 'on_request'
        ? 0
        : Number(draft.price || 0);

    const isBusinessAccount = isBusinessUser(currentUser);
    const isJobDraft = draft.categorySlug === 'locuri-de-munca';
    // Conturile de firmă (inclusiv cele verificate ANAF rămase cu accountType 'individual')
    // pot posta ca Firmă / PFA; joburile se publică întotdeauna ca firmă.
    const wantsBusinessPost =
      isJobDraft || draft.postAs === 'business' || draft.sellerType === 'firma';
    const isPostingAsBusiness = isBusinessAccount && wantsBusinessPost;
    const effectiveSellerType: AccountType = isPostingAsBusiness ? 'business' : 'individual';
    const effectiveHideSellerProfile = isPostingAsBusiness ? false : Boolean(draft.hideSellerProfile);
    const effectiveHidePhone = effectiveHideSellerProfile ? true : draft.hidePhone;
    const initialStatus = isFirebaseConfigured && auth?.currentUser ? 'pending_review' : 'active';

    const companyNameSnapshot = isPostingAsBusiness
      ? (draft.contactName.trim() || currentUser?.businessProfile?.companyName || undefined)
      : undefined;
    const companyCuiSnapshot = isPostingAsBusiness
      ? currentUser?.businessProfile?.cui || undefined
      : undefined;
    const contactNameSnapshot = isPostingAsBusiness
      ? companyNameSnapshot
      : (draft.contactName.trim() || currentUser?.name || undefined);
    const contactEmailSnapshot = draft.contactEmail.trim() || undefined;
    const contactPhoneSnapshot = effectiveHidePhone ? undefined : draft.phone.trim() || undefined;
    const streetSnapshot = draft.streetAddress.trim() || undefined;

    // Încarcă pe R2 eventualele fotografii salvate local (IndexedDB) din modul vizitator (fără cont)
    let resolvedImages = [...draft.images];
    let resolvedThumbs = Array.isArray(draft.imageThumbs) ? [...draft.imageThumbs] : [];
    const hasLocalPhotos = resolvedImages.some((u) => isLocalPhotoRef(u));
    if (hasLocalPhotos) {
      const uploadedPairs = await Promise.all(
        resolvedImages.map(async (url, idx) => {
          if (!isLocalPhotoRef(url)) {
            return { fullUrl: url, thumbUrl: resolvedThumbs[idx] || url };
          }
          const rec = await getGuestPhoto(getLocalPhotoId(url));
          if (!rec) return null;
          const uploaded = await uploadCompressedBlobs(
            {
              fullBlob: rec.fullBlob,
              thumbBlob: rec.thumbBlob,
              contentType: rec.contentType,
              fullSizeBytes: rec.fullSizeBytes,
              thumbSizeBytes: rec.thumbSizeBytes,
            },
            { kind: 'listing' }
          );
          return { fullUrl: uploaded.fullUrl, thumbUrl: uploaded.thumbUrl };
        })
      );
      const validPairs = uploadedPairs.filter(
        (pair): pair is { fullUrl: string; thumbUrl: string } => pair !== null
      );
      resolvedImages = validPairs.map((p) => p.fullUrl);
      resolvedThumbs = validPairs.map((p) => p.thumbUrl);
      setDraft((prev) => ({
        ...prev,
        images: resolvedImages,
        imageThumbs: resolvedThumbs,
      }));
    }

    const parsedStock = !isJobDraft && draft.hasStock
      ? Math.max(1, Math.min(9999, Math.round(Number(draft.stock) || 1)))
      : undefined;

    const created = await addListing({
      id: draftListingIdRef.current,
      user_id: ownerId,
      category_id: activeCategory.id,
      subcategory: activeSubcategory.slug,
      subcategorySlug: activeSubcategory.slug,
      title: sanitizedTitle,
      slug,
      description: sanitizedDescription,
      price: numericPrice,
      currency: draft.currency,
      priceType: draft.priceType,
      exchange_for: draft.priceType === 'exchange' ? draft.exchangeFor.trim() || undefined : undefined,
      salaryFrom: draft.salaryFrom ? Number(draft.salaryFrom) : undefined,
      salaryTo: draft.salaryTo ? Number(draft.salaryTo) : undefined,
      negotiable: draft.priceType === 'negotiable',
      ...(categoryUx.showGenericCondition ? { condition: draft.condition } : {}),
      seller_type: isPostingAsBusiness ? 'firma' : 'persoana_fizica',
      sellerType: effectiveSellerType,
      sellerVerifiedBusiness: false,
      hideSellerProfile: effectiveHideSellerProfile,
      is_accessory: draft.isAccessory,
      attributes: draft.attributes,
      county: draft.county,
      city: finalCity,
      streetAddress: streetSnapshot,
      showExactAddress: !draft.approximateOnly,
      lat: coords.lat,
      lng: coords.lng,
      local_pickup_only: categoryUx.showCourierOption ? !draft.shipsByCourier : true,
      ships_by_courier: categoryUx.showCourierOption ? draft.shipsByCourier : false,
      contact_phone: contactPhoneSnapshot,
      contact_email: contactEmailSnapshot,
      contact_name: contactNameSnapshot,
      ...(isPostingAsBusiness
        ? {
            company_name: companyNameSnapshot,
            company_cui: companyCuiSnapshot,
            ...(normalizeListingWebsite(draft.website)
              ? { website: normalizeListingWebsite(draft.website) as string }
              : {}),
          }
        : {}),
      whatsapp_phone: effectiveHidePhone
        ? undefined
        : (draft.whatsappSameAsPhone ? draft.phone : draft.whatsappPhone).trim() || undefined,
      hidePhone: effectiveHidePhone,
      status: initialStatus,
      ...(parsedStock !== undefined ? { stock: parsedStock } : {}),
      promoted_until: null,
      promotion_tier: 'none',
      market_price_hint: null,
      thumbnailUrl:
        (resolvedThumbs && resolvedThumbs[0]) ||
        resolvedImages[0] ||
        undefined,
      imageThumbs:
        resolvedThumbs && resolvedThumbs.length > 0 ? resolvedThumbs : undefined,
      images: resolvedImages.map((url, i) => ({
        id: `img-new-${Date.now()}-${i}`,
        listing_id: draftListingIdRef.current,
        url,
        ...(resolvedThumbs?.[i] ? { thumbUrl: resolvedThumbs[i] } : {}),
        alt: draft.title,
        position: i,
      })),
    });

    // Marchează salvarea ca reușită imediat după scrierea anunțului
    const ref = { id: created.id, slug: created.slug };
    completedPublishes.set(ownerId + ':' + created.id, ref);
    setCreatedListing(ref);
    setPublishedId(created.id);
    setPublishedSlug(created.slug);
    try {
      localStorage.removeItem(draftKey);
      localStorage.removeItem(`${DRAFT_KEY_PREFIX}guest`);
      clearGuestAutoPublishDraft();
      void clearGuestPhotos().catch(() => {});
    } catch {
      // ignore storage errors
    }

    // Păstrează telefonul privat pentru următoarele anunțuri, fără a schimba vizibilitatea anunțului.
    if (currentUser && currentUser.id === ownerId) {
      const enteredPhone = cleanPhone(draft.phone);
      const separateWhatsappPhone =
        draft.whatsappSameAsPhone === false ? cleanPhone(draft.whatsappPhone) : '';
      const rememberedPhone =
        enteredPhone && isValidRomanianPhone(enteredPhone)
          ? enteredPhone
          : !enteredPhone && separateWhatsappPhone && isValidRomanianPhone(separateWhatsappPhone)
            ? separateWhatsappPhone
            : '';
      if (rememberedPhone) {
        try {
          localStorage.setItem(LAST_USED_PHONE_PREFIX + currentUser.id, rememberedPhone);
        } catch {
          // ignore storage errors
        }
      }
    }

    if (currentUser && currentUser.id === ownerId && isPostingAsBusiness && created.website) {
      rememberListingWebsite(currentUser.id, created.website);
    }

    // Operații secundare non-critice izolate în propriile try/catch
    if (currentUser) {
      try {
        const profilePatch: Partial<UserProfile> = {};
        if (!isPostingAsBusiness) {
          if (
            !currentUser.contactEmail?.trim() &&
            contactEmailSnapshot &&
            contactEmailSnapshot !== currentUser.email
          ) {
            profilePatch.contactEmail = contactEmailSnapshot;
          }
          if (
            (!currentUser.savedAddress?.county || !currentUser.savedAddress?.city) &&
            draft.county &&
            finalCity
          ) {
            profilePatch.savedAddress = {
              county: draft.county,
              city: finalCity,
              ...(streetSnapshot ? { streetAddress: streetSnapshot } : {}),
            };
            if (!currentUser.county) profilePatch.county = draft.county;
            if (!currentUser.city) profilePatch.city = finalCity;
          }
        } else if (currentUser.businessProfile) {
          const bp = currentUser.businessProfile;
          const bpUpdates: Partial<typeof bp> = {};
          if (!bp.email?.trim() && contactEmailSnapshot) bpUpdates.email = contactEmailSnapshot;
          if (!bp.county?.trim() && draft.county) bpUpdates.county = draft.county;
          if (!bp.city?.trim() && finalCity) bpUpdates.city = finalCity;
          if (!bp.address?.trim() && streetSnapshot) bpUpdates.address = streetSnapshot;
          if (!bp.website?.trim() && created.website) bpUpdates.website = created.website;

          if (Object.keys(bpUpdates).length > 0) {
            profilePatch.businessProfile = { ...bp, ...bpUpdates };
          }
          if (
            (!currentUser.savedAddress?.county || !currentUser.savedAddress?.city) &&
            draft.county &&
            finalCity
          ) {
            profilePatch.savedAddress = {
              county: draft.county,
              city: finalCity,
              ...(streetSnapshot ? { streetAddress: streetSnapshot } : {}),
            };
          }
        }

        if (Object.keys(profilePatch).length > 0) {
          await updateUserProfile(profilePatch);
        }
      } catch (profileErr) {
        console.warn('Non-critical profile auto-save failed:', profileErr);
      }
    }

    // După celelalte actualizări de profil, pentru ca un profil local vechi să nu suprascrie telefonul.
    if (currentUser && currentUser.id === ownerId) {
      const enteredPhone = cleanPhone(draft.phone);
      const separateWhatsappPhone =
        draft.whatsappSameAsPhone === false ? cleanPhone(draft.whatsappPhone) : '';
      const rememberedPhone =
        enteredPhone && isValidRomanianPhone(enteredPhone)
          ? enteredPhone
          : !enteredPhone && separateWhatsappPhone && isValidRomanianPhone(separateWhatsappPhone)
            ? separateWhatsappPhone
            : '';
      if (rememberedPhone) {
        try {
          await rememberListingPhone(rememberedPhone, isPostingAsBusiness);
        } catch (phoneErr) {
          console.warn('Non-critical phone auto-save failed:', phoneErr);
        }
      }
    }

    if (isFirebaseConfigured) {
      try {
        const token = await auth?.currentUser?.getIdToken().catch(() => null);
        if (token) {
          const checkRes = await fetch('/api/listings/publish-check', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ listingId: created.id }),
          });
          if (!checkRes.ok) {
            // publish-check did not run: the listing stays pending_review, so notify the admin bot.
            void fetch('/api/listings/review-notify', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ listingId: created.id, source: 'publish_fallback' }),
              keepalive: true,
            }).catch(() => {});
          }
          if (checkRes.ok) {
            const checkData = (await checkRes.json()) as {
              status: 'active' | 'pending_review';
              moderationNote?: string;
              sellerType?: 'individual' | 'business';
              seller_type?: 'persoana_fizica' | 'firma';
              sellerVerifiedBusiness?: boolean;
              hideSellerProfile?: boolean;
              company_name?: string;
              company_cui?: string;
            };
            updateListing(created.id, {
              status: checkData.status,
              moderationNote: checkData.moderationNote || '',
              sellerType: checkData.sellerType,
              seller_type: checkData.seller_type,
              sellerVerifiedBusiness: checkData.sellerVerifiedBusiness,
              hideSellerProfile: checkData.hideSellerProfile,
              company_name: checkData.company_name,
              company_cui: checkData.company_cui,
            });
            if (checkData.status === 'pending_review') {
              setPublishedPendingNote(
                checkData.moderationNote ||
                  'Anunțul a fost trimis în verificare și va fi publicat în curând.'
              );
            } else {
              setPublishedPendingNote(null);
            }
          }
        }
      } catch (checkErr) {
        console.warn('Non-critical publish-check failed:', checkErr);
      }
    }

    try {
      trackListingPublished({
        category: created.category_id,
        value: created.price ?? undefined,
        currency: created.currency || 'RON',
      });
    } catch (analyticsErr) {
      console.warn('Non-critical analytics tracking failed:', analyticsErr);
    }

    return ref;
  };

  const ensureListingCreated = async (
    ownerId: string
  ): Promise<{ id: string; slug: string }> => {
    if (createdListing) return createdListing;
    const id = draftListingIdRef.current;
    const key = ownerId + ':' + id;
    const syncPublishedResult = (listing: { id: string; slug: string }) => {
      setCreatedListing(listing);
      setPublishedId(listing.id);
      setPublishedSlug(listing.slug);
      return listing;
    };
    const completed = completedPublishes.get(key);
    if (completed) return syncPublishedResult(completed);
    const running = publishFlights.get(key);
    if (running) return running.then(syncPublishedResult);

    const recoverAndModerate = async (listing: { id: string; slug: string; status: string }) => {
      const ref = { id: listing.id, slug: listing.slug };
      completedPublishes.set(key, ref);
      setCreatedListing(ref);
      setPublishedId(ref.id);
      setPublishedSlug(ref.slug);
      try {
        localStorage.removeItem(draftKey);
        localStorage.removeItem(DRAFT_KEY_PREFIX + 'guest');
        clearGuestAutoPublishDraft();
        void clearGuestPhotos().catch(() => {});
      } catch {
        // ignore storage errors
      }
      if (listing.status === 'pending_review') {
        setPublishedPendingNote('Anunțul a fost trimis în verificare și va fi publicat în curând.');
        try {
          const token = await auth?.currentUser?.getIdToken();
          if (token) {
            const res = await fetch('/api/listings/publish-check', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
              body: JSON.stringify({ listingId: listing.id }),
            });
            if (res.ok) {
              const data = (await res.json()) as { status: string; moderationNote?: string };
              setPublishedPendingNote(
                data.status === 'pending_review'
                  ? data.moderationNote || 'Anunțul a fost trimis în verificare și va fi publicat în curând.'
                  : null
              );
            }
          }
        } catch (error) {
          console.warn('Non-critical publish-check failed:', error);
        }
      }
      return ref;
    };

    const promise = (async () => {
      try {
        const previous = checkPreviousPublishRef.current;
        checkPreviousPublishRef.current = true;
        rememberPublishId(id);

        if (previous && isFirebaseConfigured) {
          const status = await checkPublishStatus(id, 1);
          if (status.state === 'exists') return await recoverAndModerate(status.listing);
          // The transactional write below still prevents duplicates if this check is unavailable.
        }

        return await createListingInternal(ownerId);
      } catch (error) {
        const saved = completedPublishes.get(key);
        if (saved) {
          console.warn('[publish] Non-critical error after saving listing:', error);
          return saved;
        }
        if (isFirebaseConfigured) {
          const status = await checkPublishStatus(id);
          if (status.state === 'exists') {
            console.warn('[publish] Listing exists after interrupted save:', error);
            return await recoverAndModerate(status.listing);
          }
          publishFailureCheckRef.current = status.state === 'missing' ? 'missing' : 'unknown';
        } else {
          publishFailureCheckRef.current = 'missing';
        }
        throw error;
      }
    })();

    publishFlights.set(key, promise);
    try {
      const result = await promise;
      clearPublishId(id);
      checkPreviousPublishRef.current = false;
      return result;
    } finally {
      if (publishFlights.get(key) === promise) publishFlights.delete(key);
    }
  };

  const handleUseMyLocation = async () => {
    if (
      typeof navigator === 'undefined' ||
      (!isNativeAndroidApp() && !navigator.geolocation)
    ) {
      showToast('Browserul nu suportă localizarea automată.');
      return;
    }
    setIsLocating(true);
    try {
      const pos = await getCurrentPositionWithFallback();
      if (!pos.ok) {
        showToast('Nu am putut accesa locația. Alege manual județul și localitatea.');
        return;
      }
      const nearest = await detectNearestLocality(pos.lat, pos.lng);
      updateDraft({
        county: nearest.county,
        city: nearest.name,
        customCity: '',
      });
      clearFieldError('customCity');
      showToast('Locație actualizată: ' + nearest.name + ', ' + nearest.county);
    } catch {
      showToast('Nu am putut accesa locația. Alege manual județul și localitatea.');
    } finally {
      setIsLocating(false);
    }
  };

  const handleSaveDraftManual = () => {
    try {
      localStorage.setItem(draftKey, JSON.stringify(draft));
      showToast('Ciorna a fost salvată local.');
    } catch {
      showToast('Nu am putut salva ciorna în acest browser.');
    }
  };

  // Auto-publicare imediată după revenirea din signInWithRedirect (mobil) cu ciorna salvată
  useEffect(() => {
    if (!hydrated || !currentUser || publishedDone || isSubmittingStep4 || autoPublishConsumedRef.current) {
      return;
    }
    const pending = loadGuestAutoPublishDraft<Partial<DraftData>>();
    if (!pending?.pendingAutoPublish) return;
    setPublishOnboardingHold(onboardingHoldOwnerRef.current, true);
    const timer = setTimeout(() => {
      const current = loadGuestAutoPublishDraft<Partial<DraftData>>();
      if (!current?.pendingAutoPublish || autoPublishConsumedRef.current) return;
      autoPublishConsumedRef.current = true;
      clearGuestAutoPublishDraft();
      if (current.selectedPromo && current.selectedPromo !== 'none') {
        void executePublishAndPay(currentUser.id);
      } else {
        void executePublishFree(currentUser.id);
      }
    }, 120);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, currentUser, publishedDone, isSubmittingStep4]);

  const wasAuthModalOpenRef = useRef(false);
  useEffect(() => {
    const wasOpen = wasAuthModalOpenRef.current;
    wasAuthModalOpenRef.current = authModalOpen;
    if (wasOpen && !authModalOpen && !currentUser && !auth?.currentUser) {
      setPublishOnboardingHold(onboardingHoldOwnerRef.current, false);
    }
  }, [authModalOpen, currentUser]);

  useEffect(() => {
    const owner = onboardingHoldOwnerRef.current;
    return () => setPublishOnboardingHold(owner, false);
  }, []);

  const handlePublishAll = () => {
    if (uploadingFiles.length > 0) {
      const msg = 'Se încarcă fotografiile… așteaptă câteva secunde.';
      setStepError(msg);
      showToast(msg);
      return;
    }
    if (!validateStep1()) {
      setActiveSection(1);
      return;
    }
    if (!validateStep2()) {
      setActiveSection(1);
      return;
    }

    const errors: Record<string, string> = {};
    const errorIds: string[] = [];

    if (draft.city === '__custom__' && !draft.customCity.trim()) {
      errors.customCity = 'Introdu numele localității sau alege un oraș din listă.';
      errorIds.push('pub-custom-city');
    }

    if (!draft.hidePhone && !draft.hideSellerProfile) {
      const callVal = draft.phone.trim();
      const waVal = (draft.whatsappSameAsPhone ? draft.phone : draft.whatsappPhone).trim();

      if (!callVal && !waVal) {
        const msg =
          'Introdu cel puțin un număr pentru apeluri/WhatsApp sau bifează „Ascunde telefonul”.';
        errors.phone = msg;
        errorIds.push('pub-phone');
        setPhoneError(msg);
        showToast('Completează un număr de contact sau ascunde telefonul.');
      } else {
        if (callVal && !isValidRomanianPhone(callVal)) {
          errors.phone =
            'Numărul de telefon trebuie să fie în format românesc valid (07xx xxx xxx).';
          errorIds.push('pub-phone');
        }
        if (waVal && !isValidRomanianPhone(waVal)) {
          const targetKey = draft.whatsappSameAsPhone ? 'phone' : 'whatsappPhone';
          const targetId = draft.whatsappSameAsPhone ? 'pub-phone' : 'pub-whatsapp';
          errors[targetKey] =
            'Numărul de WhatsApp trebuie să fie în format românesc valid (07xx xxx xxx).';
          if (!errorIds.includes(targetId)) {
            errorIds.push(targetId);
          }
        }
        if (errors.phone || errors.whatsappPhone) {
          setPhoneError(errors.phone || errors.whatsappPhone);
          showToast('Verifică formatul numărului de telefon (07xx xxx xxx).');
        }
      }
    }

    if (
      isBusinessUser(currentUser) &&
      (draft.postAs === 'business' || draft.categorySlug === 'locuri-de-munca') &&
      (draft.website || '').trim() &&
      !normalizeListingWebsite(draft.website)
    ) {
      errors.website = 'Introdu un site web valid (ex. https://www.firma.ro).';
      errorIds.push('pub-company-website');
    }

    if (errorIds.length > 0) {
      setActiveSection(3);
      setFieldErrors((prev) => ({ ...prev, ...errors }));
      if (!errors.phone && !errors.whatsappPhone && errors.customCity) {
        setPhoneError(errors.customCity);
      }
      focusFirstError(errorIds);
      return;
    }

    setPhoneError(null);
    setCheckoutNotice(null);

    if (selectedPromo !== 'none') {
      handlePublishAndPay();
    } else {
      handlePublishFree();
    }
  };

  const executePublishFreeInternal = async (ownerId: string) => {
    if (isSubmittingStep4) return;
    setIsSubmittingStep4(true);
    setCheckoutNotice(null);
    try {
      await ensureListingCreated(ownerId);
      setPublishedDone(true);
      try {
        showToast('Anunțul tău a fost publicat gratuit pe Zoona!');
      } catch (toastError) {
        console.warn('Non-critical publish notification failed:', toastError);
      }
    } catch (err) {
      console.error('[publish] Failed to save listing:', err);
      const errObj = err as { code?: string; message?: string } | null;
      console.error('Publish listing failed:', {
        code: errObj?.code,
        message: errObj?.message,
        error: err,
      });
      const message =
        publishFailureCheckRef.current === 'missing'
          ? 'Anunțul nu a fost creat. Te rugăm să încerci din nou.'
          : 'Nu am putut confirma salvarea anunțului. Verifică anunțurile din cont înainte să încerci din nou; același anunț nu va fi creat de două ori.';
      setCheckoutNotice(message);
      showToast(message);
    } finally {
      setIsSubmittingStep4(false);
    }
  };

  const executePublishFree = (ownerId: string): Promise<void> => {
    if (publishExecutionRef.current) return publishExecutionRef.current;
    if (publishedDone) return Promise.resolve();
    holdOnboardingForPublish();
    publishFailureCheckRef.current = 'unknown';
    const promise = executePublishFreeInternal(ownerId).finally(() => {
      publishExecutionRef.current = null;
      releaseOnboardingAfterPublish();
    });
    publishExecutionRef.current = promise;
    return promise;
  };

  const handlePublishFree = () => {
    if (!currentUser) {
      saveGuestAutoPublishDraft({
        draft,
        selectedPromo: 'none',
        pendingAutoPublish: true,
      });
      rememberPublishId(draftListingIdRef.current);
      holdOnboardingForPublish();
      autoPublishConsumedRef.current = false;
      openAuthModal(
        (user) => {
          autoPublishConsumedRef.current = true;
          clearGuestAutoPublishDraft();
          void executePublishFree(user.id);
        },
        'options',
        {
          title: 'Un singur click ca să publici anunțul!',
          subtitle: 'Pozele și detaliile sunt salvate. Imediat după conectare anunțul se publică automat.',
        }
      );
      return;
    }
    void executePublishFree(currentUser.id);
  };

  const executePublishAndPayInternal = async (ownerId: string) => {
    if (selectedPromo === 'none') {
      await executePublishFree(ownerId);
      return;
    }
    if (isSubmittingStep4) return;

    setIsSubmittingStep4(true);
    setCheckoutNotice(null);
    try {
      const { id: listingId } = await ensureListingCreated(ownerId);
      const idToken = auth?.currentUser ? await auth.currentUser.getIdToken() : '';

      if (isNativeApp) {
        const priceTier = getCategoryPriceTier(draft.categorySlug);
        const sku = getGooglePlaySku(selectedPromo, priceTier);
        const playRes = await purchaseGooglePlayProduct(sku);
        if (!playRes.ok || !playRes.purchaseToken) {
          setCheckoutNotice(
            playRes.error ||
              'Plata prin Google Play a fost anulată. Anunțul tău a fost salvat gratuit — poți reîncerca sau continua fără promovare.'
          );
          return;
        }

        const verifyRes = await fetch('/api/payments/google-play/verify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
          },
          body: JSON.stringify({
            purchaseToken: playRes.purchaseToken,
            productId: sku,
            listingId,
            orderId: playRes.orderId,
          }),
        });
        const verifyData = (await verifyRes.json()) as { ok?: boolean; error?: string };
        if (!verifyRes.ok || !verifyData.ok) {
          setCheckoutNotice(
            verifyData.error ||
              'Nu am putut confirma achiziția Google Play. Anunțul tău a fost salvat gratuit.'
          );
          return;
        }
        setPublishedDone(true);
        showToast('Anunț publicat și promovat cu succes!');
        return;
      }

      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({
          listingId,
          tier: selectedPromo,
          acceptWaiver: true,
          acceptedWithdrawalWaiver: true,
          billingInfo,
        }),
      });
      const data = (await res.json()) as {
        mode?: string;
        url?: string;
        message?: string;
        error?: string;
      };

      if (data.url) {
        window.location.assign(data.url);
        return;
      }

      if (data.mode === 'stripe_not_configured') {
        setStripePendingNotice(
          'Anunțul tău a fost publicat gratuit! Plățile online prin Stripe sunt în curs de activare — vei putea promova anunțul din Contul meu imediat ce se activează.'
        );
        setPublishedDone(true);
        return;
      }

      setCheckoutNotice(
        data.error ||
          'Nu am putut iniția plata pe Stripe. Anunțul tău a fost salvat gratuit — poți reîncerca sau continua fără promovare.'
      );
    } catch (err) {
      console.error('[publish] Failed to save listing:', err);
      const errObj = err as { code?: string; message?: string } | null;
      console.error('Publish and pay failed:', {
        code: errObj?.code,
        message: errObj?.message,
        error: err,
      });
      setCheckoutNotice(
        'Eroare de conexiune la inițierea plății. Anunțul tău a fost salvat gratuit — poți reîncerca sau continua fără promovare.'
      );
      showToast('A apărut o eroare la salvarea anunțului. Încearcă din nou.');
    } finally {
      setIsSubmittingStep4(false);
    }
  };

  const executePublishAndPay = (ownerId: string): Promise<void> => {
    if (selectedPromo === 'none') return executePublishFree(ownerId);
    if (publishExecutionRef.current) return publishExecutionRef.current;
    holdOnboardingForPublish();
    const promise = executePublishAndPayInternal(ownerId).finally(() => {
      publishExecutionRef.current = null;
      releaseOnboardingAfterPublish();
    });
    publishExecutionRef.current = promise;
    return promise;
  };

  const handlePublishAndPay = () => {
    if (selectedPromo === 'none') {
      handlePublishFree();
      return;
    }
    const bErr = validateBillingInfo(billingInfo);
    if (bErr) {
      setBillingError(bErr);
      setCheckoutNotice(bErr);
      showToast(bErr);
      focusFirstError(['step4-billing-box']);
      return;
    }
    setBillingError(null);
    if (!acceptWaiver) {
      const msg = 'Bifează acordul OUG 34/2014 pentru activarea imediată a promovării.';
      setFieldErrors((prev) => ({ ...prev, acceptWaiver: msg }));
      setCheckoutNotice(msg);
      showToast('Bifează acordul OUG 34/2014 pentru a continua spre plată.');
      focusFirstError(['step4-waiver-box']);
      return;
    }
    if (!currentUser) {
      saveGuestAutoPublishDraft({
        draft,
        selectedPromo,
        pendingAutoPublish: true,
      });
      rememberPublishId(draftListingIdRef.current);
      holdOnboardingForPublish();
      autoPublishConsumedRef.current = false;
      openAuthModal(
        (user) => {
          autoPublishConsumedRef.current = true;
          clearGuestAutoPublishDraft();
          void executePublishAndPay(user.id);
        },
        'options',
        {
          title: 'Un singur click ca să publici anunțul!',
          subtitle: 'Pozele și detaliile sunt salvate. Imediat după conectare continuăm automat publicarea.',
        }
      );
      return;
    }
    void executePublishAndPay(currentUser.id);
  };

  const renderDynamicField = (field: AttributeField) => {
    if (field.conditionalOn) {
      const parentVal = draft.attributes[field.conditionalOn.key];
      if (!field.conditionalOn.values.includes(String(parentVal || ''))) {
        return null;
      }
    }
    const val = draft.attributes[field.key];
    const attrError = fieldErrors[`attr_${field.key}`];

    if (field.type === 'chips' && field.options) {
      return (
        <div key={field.key} id={`pub-attr-${field.key}`} className="sm:col-span-2 scroll-mt-24">
          <label className="mb-1.5 block text-xs font-bold text-[var(--text)]">
            {field.label}
            {field.required ? ' *' : ''}
          </label>
          <div
            className={`flex flex-wrap gap-2 ${
              attrError ? 'rounded-2xl border border-red-500 p-2 ring-2 ring-red-500/20' : ''
            }`}
          >
            {field.options.map((opt) => {
              const selected = val === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setAttribute(field.key, selected ? '' : opt)}
                  className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                    selected
                      ? 'border-[#2563EB] bg-[#2563EB] text-white shadow-sm'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[#2563EB]/50'
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
          {attrError && <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{attrError}</p>}
        </div>
      );
    }

    if (field.type === 'multiselect' && field.options) {
      const selectedArr = Array.isArray(val) ? (val as string[]) : [];
      return (
        <div key={field.key} id={`pub-attr-${field.key}`} className="sm:col-span-2 scroll-mt-24">
          <label className="mb-1.5 block text-xs font-bold text-[var(--text)]">
            {field.label}
            {field.required ? ' *' : ''}
          </label>
          <div
            className={`flex flex-wrap gap-2 ${
              attrError ? 'rounded-2xl border border-red-500 p-2 ring-2 ring-red-500/20' : ''
            }`}
          >
            {field.options.map((opt) => {
              const active = selectedArr.includes(opt);
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    clearFieldError(`attr_${field.key}`);
                    toggleMultiselectOption(field.key, opt);
                  }}
                  className={`min-h-[44px] rounded-full border px-3.5 py-2 text-xs font-semibold transition ${
                    active
                      ? 'border-[#2563EB] bg-[#2563EB] text-white shadow-sm'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:border-[#2563EB]/40'
                  }`}
                >
                  {active ? `✓ ${opt}` : opt}
                </button>
              );
            })}
          </div>
          {attrError && <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{attrError}</p>}
        </div>
      );
    }

    if (field.type === 'boolean') {
      return (
        <div key={field.key} id={`pub-attr-${field.key}`} className="sm:col-span-2 scroll-mt-24">
          <label
            className={`flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border bg-[var(--surface)] px-3.5 py-2.5 text-sm font-medium text-[var(--text)] ${
              attrError ? 'border-red-500 ring-2 ring-red-500/20' : 'border-[var(--border)]'
            }`}
          >
            <input
              type="checkbox"
              checked={Boolean(val)}
              onChange={(e) => setAttribute(field.key, e.target.checked)}
              className="h-4 w-4 accent-[var(--primary)]"
            />
            <span>{field.label}</span>
          </label>
          {attrError && <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{attrError}</p>}
        </div>
      );
    }

    if (field.type === 'select') {
      return (
        <div key={field.key} className="scroll-mt-24">
          <label className="mb-1 block text-xs font-bold text-[var(--text)]">
            {field.label}
            {field.required ? ' *' : ''}
          </label>
          <select
            id={`pub-attr-${field.key}`}
            value={typeof val === 'string' ? val : ''}
            onChange={(e) => setAttribute(field.key, e.target.value)}
            className={`min-h-[48px] w-full scroll-mt-24 rounded-xl border bg-[var(--surface)] px-3 py-2 text-base text-[var(--text)] ${
              attrError ? 'border-red-500 ring-2 ring-red-500/20' : 'border-[var(--border)]'
            }`}
          >
            <option value="">Selectează</option>
            {field.options?.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
          {attrError && <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{attrError}</p>}
        </div>
      );
    }

    return (
      <div key={field.key} className="scroll-mt-24">
        <label className="mb-1 block text-xs font-bold text-[var(--text)]">
          {field.label}
          {field.required ? ' *' : ''}
        </label>
        <div className="relative flex items-center">
          <input
            id={`pub-attr-${field.key}`}
            type={field.type === 'number' ? 'number' : 'text'}
            inputMode={field.type === 'number' ? 'numeric' : undefined}
            placeholder={field.placeholder || ''}
            value={typeof val === 'string' || typeof val === 'number' ? String(val) : ''}
            onChange={(e) => setAttribute(field.key, e.target.value)}
            className={`min-h-[48px] w-full scroll-mt-24 rounded-xl border bg-[var(--surface)] px-3 py-2 text-base text-[var(--text)] ${
              attrError ? 'border-red-500 ring-2 ring-red-500/20' : 'border-[var(--border)]'
            } ${field.unit ? 'pr-14' : ''}`}
          />
          {field.unit && (
            <span className="pointer-events-none absolute right-3 text-xs font-bold text-[var(--text-subtle)]">
              {field.unit}
            </span>
          )}
        </div>
        {attrError && <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{attrError}</p>}
      </div>
    );
  };

  const finalCity =
    draft.city === '__custom__'
      ? draft.customCity.trim() || citiesInCounty[0]?.name || draft.county
      : draft.city;

  const numericPriceVal = Number(draft.price || 0);
  const approxEur =
    draft.currency === 'RON' && numericPriceVal > 0 ? Math.round(numericPriceVal / 4.97) : null;
  const approxRon =
    draft.currency === 'EUR' && numericPriceVal > 0 ? Math.round(numericPriceVal * 4.97) : null;

  const requiredAttrsDone = (activeSubcategory?.attributes_schema || []).every((field) => {
    if (!field.required) return true;
    if (field.conditionalOn) {
      const parentVal = draft.attributes[field.conditionalOn.key];
      if (!field.conditionalOn.values.includes(String(parentVal || ''))) return true;
    }
    const raw = draft.attributes[field.key];
    return raw !== undefined && raw !== null && String(raw).trim() !== '';
  });

  const checklistItems = [
    {
      id: 'photos',
      label: 'Poze',
      done: draft.images.length > 0,
    },
    {
      id: 'title',
      label: 'Titlu & Categorie',
      done: draft.title.trim().length >= 5 && Boolean(draft.categorySlug),
    },
    {
      id: 'price',
      label: 'Preț & Detalii',
      done:
        requiredAttrsDone &&
        (priceMode === 'adoption' ||
          draft.priceType === 'free' ||
          draft.priceType === 'on_request' ||
          draft.priceType === 'exchange' ||
          (priceMode === 'salary'
            ? draft.priceType === 'negotiable' || Boolean(draft.salaryFrom || draft.salaryTo)
            : numericPriceVal > 0)),
    },
    {
      id: 'location',
      label: 'Localitate',
      done: draft.city === '__custom__' ? Boolean(draft.customCity.trim()) : Boolean(draft.city),
    },
  ];
  const completedCount = checklistItems.filter((item) => item.done).length;
  const progressPct = Math.round((completedCount / checklistItems.length) * 100);

  const previewPriceDisplay =
    priceMode === 'adoption' || draft.priceType === 'free'
      ? 'Gratuit'
      : draft.priceType === 'exchange'
      ? 'Schimb'
      : draft.priceType === 'on_request'
      ? 'Preț la cerere'
      : priceMode === 'salary'
      ? draft.salaryFrom || draft.salaryTo
        ? `${draft.salaryFrom || '...'} – ${draft.salaryTo || '...'} ${draft.currency === 'EUR' ? '€' : 'lei'}`
        : 'Salariu negociabil'
      : numericPriceVal > 0
      ? `${numericPriceVal.toLocaleString('ro-RO')} ${draft.currency === 'EUR' ? '€' : 'lei'}${
          priceMode === 'rent' ? '/lună' : priceMode === 'stay' ? '/noapte' : ''
        }`
      : 'Preț necompletat';

  const popularQuickCategories = [
    { slug: 'auto-moto', label: 'Auto' },
    { slug: 'imobiliare', label: 'Imobiliare' },
    { slug: 'electronice-telefoane', label: 'Electronice' },
    { slug: 'casa-gradina', label: 'Casă & Grădină' },
    { slug: 'servicii-meseriasi', label: 'Servicii' },
    { slug: 'locuri-de-munca', label: 'Joburi' },
  ];

  const promoPackages = getPromotionPackagesForCategory(draft.categorySlug);
  const numericPriceForPromo =
    priceMode === 'adoption' ||
    draft.priceType === 'free' ||
    (priceMode !== 'salary' && draft.priceType === 'on_request')
      ? 0
      : priceMode === 'salary'
      ? Number(draft.salaryFrom || draft.salaryTo || 0)
      : Number(draft.price || 0);
  const promoRecommendation = getContextualPromoRecommendation(
    draft.categorySlug,
    draft.priceType,
    numericPriceForPromo
  );
  const chosenPromoPkg = promoPackages.find((p) => p.id === selectedPromo);
  const isFreeOrDonation = draft.priceType === 'free' || priceMode === 'adoption';
  const [isNativeApp, setIsNativeApp] = useState(false);
  const [playProducts, setPlayProducts] = useState<Record<string, PlayProductInfo>>({});

  useEffect(() => {
    const native = isNativeAndroidApp();
    setIsNativeApp(native);
    if (native) {
      const tier = getCategoryPriceTier(draft.categorySlug);
      const skus = (['bump', 'start_3d', 'standard_7d', 'pro_30d'] as const).map((t) =>
        getGooglePlaySku(t, tier)
      );
      void getGooglePlayProducts(skus).then(setPlayProducts);
    }
  }, [draft.categorySlug]);

  const getPromoDisplayPrice = (pkg: { id: ActivePromotionTier; priceRon: number }) => {
    if (!isNativeApp) return `${pkg.priceRon} lei`;
    const priceTier = getCategoryPriceTier(draft.categorySlug);
    const sku = getGooglePlaySku(pkg.id, priceTier);
    return (
      playProducts[sku]?.priceString ||
      `${GOOGLE_PLAY_SKU_PRICES_RON[sku] || getGooglePlayPriceRon(pkg.priceRon)} lei`
    );
  };

  if (publishedDone && publishedId) {
    const packages = promoPackages;
    const recommendation = promoRecommendation;
    const chosenPkg = chosenPromoPkg;

    return (
      <div className="mx-auto max-w-2xl px-4 py-8 sm:py-12">
        {stripePendingNotice && (
          <div className="mb-5 flex items-start gap-3 rounded-2xl border border-[var(--primary)]/30 bg-[var(--primary-soft)] p-4 text-sm text-[var(--text)]">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--primary)]" />
            <div>
              <p className="font-bold">Anunț publicat · Plăți online în curs de activare</p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">{stripePendingNotice}</p>
            </div>
          </div>
        )}

        <div className="rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-6 text-center shadow-sm sm:p-8">
          <span
            className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${
              publishedPendingNote
                ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                : 'bg-[var(--success-bg)] text-[var(--success)]'
            }`}
          >
            {publishedPendingNote ? (
              <AlertCircle className="h-8 w-8" />
            ) : (
              <CheckCircle2 className="h-8 w-8" />
            )}
          </span>
          <h1 className="mt-4 font-heading text-2xl font-extrabold text-[var(--text)]">
            {publishedPendingNote
              ? 'Anunțul a fost trimis în verificare'
              : 'Anunțul tău este live gratuit!'}
          </h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            {publishedPendingNote
              ? publishedPendingNote
              : `„${draft.title}” este acum ${categoryUx.audienceLabel.replace('…', '')} ${finalCity}, ${draft.county}.`}
          </p>

          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <Link
              href={`/anunt/${publishedSlug}-${publishedId}`}
              className="flex min-h-[48px] items-center justify-center rounded-xl bg-[#2563EB] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#1D4ED8]"
            >
              Vezi anunțul publicat
            </Link>
            <Link
              href="/cont"
              className="flex min-h-[48px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-6 py-3 text-sm font-bold text-[var(--text)]"
            >
              Anunțurile mele
            </Link>
          </div>
        </div>

        {/* Optional promotion after free publishing */}
        {!publishedPendingNote && !stripePendingNotice && (
          <div className="mt-6 rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:p-6">
            {isFreeOrDonation && !showFreeSecondaryPromo ? (
              <button
                type="button"
                onClick={() => setShowFreeSecondaryPromo(true)}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 text-left text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)]"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-[var(--accent)]" />
                  Opțional: vrei mai multă vizibilitate? Vezi pachetele de promovare
                </span>
                <span className="font-bold text-[var(--primary)]">Arată</span>
              </button>
            ) : (
              <div className="space-y-4">
                <div className="flex items-start gap-2.5 rounded-2xl border border-[var(--accent)]/30 bg-[var(--accent-soft)]/50 p-3.5">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
                  <div>
                    <p className="text-xs font-bold text-[var(--text)]">
                      {recommendation.headline}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      {recommendation.description}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {packages.map((pkg) => {
                    const isSelected = selectedPromo === pkg.id;
                    const isRecommended = pkg.id === recommendation.recommendedPackageId;
                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        id={`promo-option-${pkg.id}`}
                        onClick={() => {
                          setSelectedPromo(isSelected ? 'none' : pkg.id);
                          setCheckoutNotice(null);
                        }}
                        className={`relative flex flex-col rounded-2xl border-2 p-3.5 text-left transition ${
                          isSelected
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)]/60 shadow-sm'
                            : isRecommended
                            ? 'border-[var(--accent)]/50 bg-[var(--surface)] hover:border-[var(--accent)]'
                            : 'border-[var(--border)] bg-[var(--surface)] hover:border-[#2563EB]/40'
                        }`}
                      >
                        {isRecommended && (
                          <span className="mb-2 inline-flex w-fit items-center rounded-full bg-[var(--accent)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--accent-fg)]">
                            {recommendation.badge}
                          </span>
                        )}
                        <div className="flex w-full items-baseline justify-between gap-2">
                          <span className="font-heading text-sm font-bold text-[var(--text)]">
                            {pkg.shortName}
                          </span>
                          <span className="font-heading text-lg font-extrabold text-[var(--text)]">
                            {pkg.priceRon}{' '}
                            <span className="text-xs font-semibold text-[var(--text-muted)]">
                              lei
                            </span>
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          {pkg.tagline}
                        </p>
                        <ul className="mt-2 space-y-1">
                          {pkg.features.slice(0, 3).map((feat) => (
                            <li
                              key={feat}
                              className="flex items-start gap-1.5 text-[11px] text-[var(--text-muted)]"
                            >
                              <Check className="mt-0.5 h-3 w-3 shrink-0 text-[var(--accent)]" />
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                      </button>
                    );
                  })}
                </div>

                <p className="text-[11px] text-[var(--text-subtle)]">
                  Preț final în RON (PIXEL WEBAPP S.R.L. – Neînregistrată în scopuri de TVA).
                </p>

                {selectedPromo !== 'none' && (
                  <>
                    <div id="step4-billing-box" className="scroll-mt-24">
                      <BillingInfoFields
                        value={billingInfo}
                        onChange={(next) => {
                          setBillingInfo(next);
                          if (billingError) setBillingError(null);
                        }}
                        error={billingError}
                      />
                    </div>

                    <div
                      id="step4-waiver-box"
                      className={`space-y-3 scroll-mt-24 rounded-2xl border bg-[var(--surface-muted)]/60 p-3.5 ${
                        fieldErrors.acceptWaiver
                          ? 'border-red-500 ring-2 ring-red-500/20'
                          : 'border-[var(--border)]'
                      }`}
                    >
                      <label className="flex cursor-pointer items-start gap-2.5 text-xs text-[var(--text)]">
                        <input
                          type="checkbox"
                          id="step4-waiver-checkbox"
                          checked={acceptWaiver}
                          onChange={(e) => {
                            setAcceptWaiver(e.target.checked);
                            if (e.target.checked) {
                              setCheckoutNotice(null);
                              clearFieldError('acceptWaiver');
                            }
                          }}
                          className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]"
                        />
                        <span>
                          Sunt de acord cu{' '}
                          <Link href="/termeni" target="_blank" className="font-bold text-[var(--primary)] underline">
                            Termenii și condițiile
                          </Link>
                          , {getOug34WaiverText(selectedPromo)}
                        </span>
                      </label>
                      {fieldErrors.acceptWaiver && (
                        <p className="text-xs font-medium text-red-600 dark:text-red-400">{fieldErrors.acceptWaiver}</p>
                      )}
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                        <Lock className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        <span>{isNativeApp ? 'Plată securizată prin Google Play' : 'Plată securizată cu cardul prin Stripe'}</span>
                      </div>
                    </div>

                    {checkoutNotice && (
                      <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-200">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                        <p>{checkoutNotice}</p>
                      </div>
                    )}

                    <button
                      type="button"
                      id="publish-pay-btn"
                      onClick={handlePublishAndPay}
                      disabled={isSubmittingStep4}
                      className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] py-3.5 text-sm font-bold text-[var(--accent-fg)] shadow-sm transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isSubmittingStep4
                        ? 'Se pregătește plata...'
                        : `Promovează acum · ${chosenPkg?.priceRon ?? 0} lei`}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  const goToStep = (nextStep: 1 | 2 | 3 | 4) => {
    setActiveSection(nextStep);
    setMaxVisitedStep((prev) => (nextStep > prev ? nextStep : prev));
    setStepError(null);
    if (typeof window !== 'undefined') {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
    }
  };

  const handleExitHome = () => {
    try {
      if (hasMeaningfulDraft(draft)) {
        localStorage.setItem(draftKey, JSON.stringify(draft));
      }
    } catch {
      // ignore storage errors
    }
    router.push('/');
  };

  const validateStep3Contact = (): boolean => {
    const errors: Record<string, string> = {};
    const errorIds: string[] = [];

    if (draft.city === '__custom__' && !draft.customCity.trim()) {
      errors.customCity = 'Introdu numele localității sau alege un oraș din listă.';
      errorIds.push('pub-custom-city');
    }

    if (!draft.hidePhone && !draft.hideSellerProfile) {
      const callVal = draft.phone.trim();
      const waVal = (draft.whatsappSameAsPhone ? draft.phone : draft.whatsappPhone).trim();

      if (!callVal && !waVal) {
        const msg = 'Introdu un număr de telefon sau dezactivează comutatorul „Telefon”.';
        errors.phone = msg;
        errorIds.push('pub-phone');
        setPhoneError(msg);
        showToast(msg);
      } else {
        if (callVal && !isValidRomanianPhone(callVal)) {
          errors.phone = 'Numărul de telefon trebuie să fie în format românesc valid (07xx xxx xxx).';
          errorIds.push('pub-phone');
        }
        if (waVal && !isValidRomanianPhone(waVal)) {
          const targetKey = draft.whatsappSameAsPhone ? 'phone' : 'whatsappPhone';
          const targetId = draft.whatsappSameAsPhone ? 'pub-phone' : 'pub-whatsapp';
          errors[targetKey] = 'Numărul de WhatsApp trebuie să fie în format românesc valid (07xx xxx xxx).';
          if (!errorIds.includes(targetId)) {
            errorIds.push(targetId);
          }
        }
        if (errors.phone || errors.whatsappPhone) {
          setPhoneError(errors.phone || errors.whatsappPhone);
          showToast('Verifică formatul numărului de telefon (07xx xxx xxx).');
        }
      }
    }

    if (
      isBusinessUser(currentUser) &&
      (draft.postAs === 'business' || draft.categorySlug === 'locuri-de-munca') &&
      (draft.website || '').trim() &&
      !normalizeListingWebsite(draft.website)
    ) {
      errors.website = 'Introdu un site web valid (ex. https://www.firma.ro).';
      errorIds.push('pub-company-website');
    }

    if (errorIds.length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errors }));
      if (!errors.phone && !errors.whatsappPhone && errors.customCity) {
        setPhoneError(errors.customCity);
      }
      focusFirstError(errorIds);
      return false;
    }

    setPhoneError(null);
    return true;
  };

  const handleNextStep = () => {
    if (activeSection === 1) {
      if (!validateStep1()) return;
      if (!validateStep2()) return;
      goToStep(2);
      return;
    }
    if (activeSection === 2) {
      if (uploadingFiles.length > 0) {
        const msg = 'Se încarcă fotografiile… așteaptă câteva secunde.';
        setStepError(msg);
        showToast(msg);
        return;
      }
      goToStep(3);
      return;
    }
    if (activeSection === 3) {
      if (!validateStep3Contact()) return;
      goToStep(4);
      return;
    }
    handlePublishAll();
  };

  const handleBackStep = () => {
    if (activeSection === 1) {
      handleExitHome();
      return;
    }
    goToStep((activeSection - 1) as 1 | 2 | 3);
  };

  const photoTip = (() => {
    if (draft.categorySlug === 'auto-moto') {
      return { prefix: 'Pentru Auto:', text: 'arată exteriorul din 4 unghiuri, bordul și kilometrajul.' };
    }
    if (draft.categorySlug === 'imobiliare') {
      return { prefix: 'Pentru Imobiliare:', text: 'fotografiază camerele la lumină naturală, bucătăria și baia.' };
    }
    if (activeSubcategory.slug === 'telefoane') {
      return { prefix: 'Pentru Telefoane:', text: 'arată ecranul aprins, spatele și sănătatea bateriei.' };
    }
    if (draft.categorySlug === 'sport-timp-liber') {
      return { prefix: 'Pentru Sport:', text: 'arată produsul întreg și detaliile de uzură.' };
    }
    if (draft.categorySlug === 'locuri-de-munca') {
      return { prefix: 'Pentru Joburi:', text: 'poți adăuga logo-ul firmei sau o imagine din sediu (opțional).' };
    }
    return { prefix: 'Sfat foto:', text: 'arată produsul din mai multe unghiuri, la lumină naturală.' };
  })();

  const isJobCategory = draft.categorySlug === 'locuri-de-munca';
  const showPhoneEnabled = !draft.hidePhone && !draft.hideSellerProfile;
  const whatsappEnabled = draft.whatsappSameAsPhone || Boolean(draft.whatsappPhone.trim());

  const dynamicFields = activeSubcategory.attributes_schema || [];
  const requiredDynamicCount = dynamicFields.filter((f) => {
    if (!f.required) return false;
    if (f.conditionalOn) {
      const parentVal = draft.attributes[f.conditionalOn.key];
      if (!f.conditionalOn.values.includes(String(parentVal || ''))) return false;
    }
    return true;
  }).length;
  const filledDynamicCount = dynamicFields.filter((f) => {
    const val = draft.attributes[f.key];
    return val !== undefined && val !== '' && (!Array.isArray(val) || val.length > 0);
  }).length;

  const stepLabels: Record<1 | 2 | 3 | 4, string> = {
    1: 'Ce vinzi',
    2: 'Poze',
    3: 'Contact',
    4: 'Promovare',
  };

  const previewCityDisplay =
    draft.city === '__custom__'
      ? draft.customCity.trim() || draft.county || 'România'
      : draft.city || draft.county || 'România';

  const previewFirstImg = draft.images[0] ? resolveImagePreviewUrl(draft.images[0], 0) : '';
  const previewStockBadge =
    !isJobCategory && draft.hasStock && Number(draft.stock) > 0
      ? `În stoc: ${Math.max(1, Math.round(Number(draft.stock)))} buc.`
      : null;

  const isPaidPromoSelected = selectedPromo !== 'none';
  const paidPriceLabel = chosenPromoPkg ? getPromoDisplayPrice(chosenPromoPkg) : '0 lei';
  const step4CtaLabel = isSubmittingStep4
    ? 'Se publică...'
    : uploadingFiles.length > 0
    ? 'Se încarcă...'
    : isPaidPromoSelected
    ? `Publică & Promovează · ${paidPriceLabel}`
    : 'Publică gratuit';

  return (
    <div className="min-h-[100dvh] bg-[var(--bg)] text-[var(--text)]">
      {/* Minimalist 1-row /publica Header + 2px Tricolor Hairline */}
      <header className="sticky top-0 z-30 bg-[var(--bg)]/95 backdrop-blur-md">
        <div className="mx-auto flex h-[54px] max-w-[1200px] items-center justify-between px-4 sm:px-6 lg:h-[64px]">
          <button
            type="button"
            onClick={handleExitHome}
            aria-label="Zoona — Acasă"
            className="flex min-h-[44px] items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
          >
            <Image
              src="/logo/zoona-logo-horizontal.png"
              alt="Zoona"
              width={126}
              height={32}
              priority
              className="block h-[26px] w-auto object-contain lg:h-[30px] dark:hidden"
            />
            <Image
              src="/logo/zoona-logo-horizontal-dark.png"
              alt="Zoona"
              width={126}
              height={32}
              priority
              className="hidden h-[26px] w-auto object-contain lg:h-[30px] dark:block"
            />
          </button>

          <div className="flex items-center gap-1">
            <span className="inline-flex items-center gap-1.5 pr-1 text-[13px] font-medium text-[var(--text-muted)]">
              <span className="h-[7px] w-[7px] rounded-full bg-emerald-500 dark:bg-emerald-400" />
              <span>Ciornă salvată</span>
            </span>
            <button
              type="button"
              onClick={handleExitHome}
              aria-label="Închide și salvează ciorna"
              className="flex h-[44px] w-[44px] min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[var(--text)] transition hover:bg-[var(--surface-muted)] active:scale-95"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
        <div
          aria-hidden="true"
          className="h-[2px] w-full"
          style={{
            background:
              'linear-gradient(90deg, #002B7F 0% 33.33%, #FCD116 33.33% 66.66%, #CE1126 66.66% 100%)',
          }}
        />
      </header>

      {/* Main Content Area: Single column on mobile, Form (640px) + Sticky Live Preview (316px) on Desktop */}
      <main className="mx-auto max-w-[1080px] px-4 pb-[calc(7.5rem+env(safe-area-inset-bottom,0px))] pt-5 sm:px-6 lg:grid lg:grid-cols-[minmax(0,640px)_316px] lg:items-start lg:justify-center lg:gap-16 lg:pb-[124px] lg:pt-9">
        <div className="min-w-0">
          {/* Discrete Draft Restored Notice */}
          {draftRestored && (
            <div
              id="draft-restored-banner"
              className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs text-[var(--text-muted)]"
            >
              <span>Am restaurat ciorna salvată anterior.</span>
              <button
                type="button"
                id="reset-draft-btn"
                onClick={handleResetDraft}
                className="min-h-[36px] shrink-0 rounded-full px-3 text-xs font-semibold text-[var(--primary)] transition hover:bg-[var(--primary-soft)]"
              >
                Începe de la zero
              </button>
            </div>
          )}

          {/* Global Alerts */}
          {profanityWarning && (
            <div className="mb-4 flex items-start justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-3 text-xs font-medium text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
              <span>{profanityWarning}</span>
              <button
                type="button"
                onClick={() => setProfanityWarning(null)}
                aria-label="Închide avertismentul"
                className="shrink-0 font-bold"
              >
                ✕
              </button>
            </div>
          )}

          {stepError && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-2xl border border-red-300 bg-red-50 px-3.5 py-3 text-xs font-medium text-red-800 dark:border-red-800/70 dark:bg-red-950/50 dark:text-red-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
              <p>{stepError}</p>
            </div>
          )}

          {/* ============================================================
              PAS 1 — CE VINZI?
             ============================================================ */}
          {activeSection === 1 && (
            <section className="space-y-5">
              <div>
                <p className="text-[13px] font-semibold text-[var(--text-muted)]">Pasul 1 din 4</p>
                <h1 className="mt-1 font-heading text-[26px] font-bold leading-[32px] tracking-[-0.03em] text-[var(--text)] lg:text-[32px] lg:leading-[38px]">
                  Ce vinzi?
                </h1>
              </div>

              {/* Verified Business Mode Switch (clean monochrome 1-row bar) */}
              {isBusinessUser(currentUser) && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text)]">
                    <Building2 className="h-4 w-4 text-[var(--primary)]" />
                    <span>
                      {draft.postAs === 'business'
                        ? `Publici ca firmă: ${currentUser?.businessProfile?.companyName || 'Firmă / PFA'}`
                        : 'Publici ca persoană fizică'}
                    </span>
                  </div>
                  {!isJobCategory && (
                    <button
                      type="button"
                      id="pub-top-post-as-toggle"
                      onClick={() =>
                        handleSwitchPostAs(draft.postAs === 'business' ? 'individual' : 'business')
                      }
                      className="min-h-[36px] rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-xs font-semibold text-[var(--text)] transition hover:border-[var(--text)]"
                    >
                      {draft.postAs === 'business' ? 'Treci pe personal' : 'Treci pe firmă'}
                    </button>
                  )}
                </div>
              )}

              {/* Title + Auto-detected Category Pill */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-sm font-semibold text-[var(--text)]">
                  <label htmlFor="pub-title">Titlu anunț</label>
                  <span className="text-[13px] font-medium tabular-nums text-[var(--text-muted)]">
                    {draft.title.length} / 80
                  </span>
                </div>
                <input
                  id="pub-title"
                  type="text"
                  maxLength={80}
                  value={draft.title}
                  onChange={(e) => {
                    updateDraft({ title: e.target.value });
                    clearFieldError('title');
                    if (stepError) setStepError(null);
                  }}
                  placeholder={'Ex: ' + getListingTitleExample(draft.categorySlug, draft.subcategorySlug)}
                  aria-invalid={Boolean(fieldErrors.title)}
                  className={`h-[52px] w-full rounded-[14px] border bg-[var(--surface)] px-3.5 text-base font-medium text-[var(--text)] outline-none transition focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/15 ${
                    fieldErrors.title ? 'border-red-500 ring-2 ring-red-500/20' : 'border-[var(--border)]'
                  }`}
                />
                {fieldErrors.title && (
                  <p className="text-xs font-medium text-red-600 dark:text-red-400">{fieldErrors.title}</p>
                )}

                {/* Auto-detected Monochrome Category Pill */}
                <div className="flex min-h-[44px] items-center justify-between gap-2 rounded-[14px] border border-[var(--border)] bg-[var(--surface-muted)]/80 px-3.5 py-2">
                  <div className="flex min-w-0 items-center gap-2 text-[13px]">
                    <span className="h-[7px] w-[7px] shrink-0 rounded-full bg-emerald-500 dark:bg-emerald-400" />
                    <span className="min-w-0 break-words font-semibold text-[var(--text)]">
                      {activeCategory.name}
                      <span className="mx-1 font-normal text-[var(--text-muted)]">›</span>
                      {activeSubcategory.name}
                    </span>
                    {autoAppliedCategory && (
                      <span className="hidden text-xs text-[var(--text-muted)] sm:inline">
                        · aleasă automat
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setCategoryPickerOpen((o) => !o)}
                    className="min-h-[36px] shrink-0 rounded-full px-2.5 text-[13px] font-semibold text-[var(--primary)] transition hover:bg-[var(--primary-soft)]"
                  >
                    {categoryPickerOpen ? 'Ascunde' : 'Schimbă'}
                  </button>
                </div>

                {/* Live suggestion if title suggests another category */}
                {titleSuggestion && !categoryPickerOpen && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs">
                    <span className="truncate text-[var(--text-muted)]">
                      Sugestie din titlu:{' '}
                      <strong className="text-[var(--text)]">
                        {getCategoryBySlug(titleSuggestion.categorySlug)?.name} ›{' '}
                        {getSubcategoryBySlug(titleSuggestion.categorySlug, titleSuggestion.subcategorySlug)?.name}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        selectCategoryAndSub(
                          titleSuggestion.categorySlug,
                          titleSuggestion.subcategorySlug,
                          { isAuto: true }
                        )
                      }
                      className="min-h-[32px] shrink-0 rounded-full bg-[#0F172A] px-3 text-xs font-semibold text-white dark:bg-[#F8FAFC] dark:text-[#0B1120]"
                    >
                      Aplică
                    </button>
                  </div>
                )}

                {/* Collapsible Full Category & Subcategory Picker */}
                {categoryPickerOpen && (
                  <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
                    <div className="flex flex-wrap gap-1.5">
                      {popularQuickCategories.map((qc) => {
                        const isActive = draft.categorySlug === qc.slug;
                        return (
                          <button
                            key={qc.slug}
                            type="button"
                            onClick={() => selectCategoryAndSub(qc.slug)}
                            className={`min-h-[38px] rounded-full px-3 text-xs font-semibold transition ${
                              isActive
                                ? 'bg-[#0F172A] text-white dark:bg-[#F8FAFC] dark:text-[#0B1120]'
                                : 'border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)] hover:border-[var(--text)]'
                            }`}
                          >
                            {qc.label}
                          </button>
                        );
                      })}
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label htmlFor="pub-category" className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                          Categorie
                        </label>
                        <select
                          id="pub-category"
                          value={draft.categorySlug}
                          onChange={(e) => selectCategoryAndSub(e.target.value)}
                          className="h-[46px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)] outline-none focus:border-[var(--primary)]"
                        >
                          {CATEGORIES.map((cat) => (
                            <option key={cat.slug} value={cat.slug}>
                              {cat.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="pub-subcategory" className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                          Subcategorie
                        </label>
                        <select
                          id="pub-subcategory"
                          value={activeSubcategory.slug}
                          onChange={(e) => selectCategoryAndSub(draft.categorySlug, e.target.value)}
                          className="h-[46px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)] outline-none focus:border-[var(--primary)]"
                        >
                          {activeCategory.subcategories.map((sub) => (
                            <option key={sub.slug} value={sub.slug}>
                              {sub.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {/* Business-only warning ONLY for non-business accounts on locuri-de-munca */}
                {isJobCategory && !isBusinessUser(currentUser) && (
                  <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
                    <p className="font-bold">
                      Anunțurile de angajare pot fi publicate doar de firme verificate.
                    </p>
                    <p className="mt-1">
                      Activează gratuit profilul de Firmă / PFA cu CUI-ul ANAF din{' '}
                      <Link href="/cont?tab=firma" className="font-bold underline">
                        Contul meu
                      </Link>
                      .
                    </p>
                  </div>
                )}
              </div>

              {/* Legal notes for jobs / animals */}
              {isJobCategory && (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--text-muted)]">
                  <strong className="text-[var(--text)]">Notă legală (OUG nr. 137/2000):</strong> Anunțurile de angajare nu trebuie să conțină criterii discriminatorii și trebuie să respecte legislația muncii.
                </div>
              )}
              {draft.categorySlug === 'animale' && (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--text-muted)]">
                  <strong className="text-[var(--text)]">Notă legală (OUG nr. 155/2001 &amp; CITES):</strong> Sunt interzise speciile protejate fără acte CITES sau animalele bolnave.
                </div>
              )}

              {/* Price Block */}
              <div className="space-y-3 border-t border-[var(--border)] pt-5">
                {priceMode === 'adoption' ? (
                  <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-3 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                    Adopțiile responsabile pe Zoona sunt gratuite (0 lei).
                  </div>
                ) : priceMode === 'salary' ? (
                  <div id="pub-salary-section" className="space-y-3 scroll-mt-24">
                    <div className="text-sm font-semibold text-[var(--text)]">Salariu</div>
                    <div className="flex flex-wrap gap-2">
                      {[
                        { id: 'fixed' as PriceType, label: 'Salariu fix / interval' },
                        { id: 'negotiable' as PriceType, label: 'Negociabil / Confidențial' },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            updateDraft({ priceType: opt.id });
                            clearFieldError('salary');
                            if (stepError) setStepError(null);
                          }}
                          className={`min-h-[44px] rounded-full px-4 text-sm font-semibold transition ${
                            draft.priceType === opt.id
                              ? 'bg-[#0F172A] text-white dark:bg-[#F8FAFC] dark:text-[#0B1120]'
                              : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <input
                        type="number"
                        inputMode="numeric"
                        min="0"
                        value={draft.salaryFrom}
                        onChange={(e) => {
                          updateDraft({ salaryFrom: e.target.value });
                          clearFieldError('salary');
                        }}
                        placeholder="De la (ex. 4000)"
                        className="h-[52px] w-full rounded-[14px] border border-[var(--border)] bg-[var(--surface)] px-3.5 text-base font-semibold tabular-nums text-[var(--text)] outline-none focus:border-[var(--primary)]"
                      />
                      <input
                        type="number"
                        inputMode="numeric"
                        min="0"
                        value={draft.salaryTo}
                        onChange={(e) => {
                          updateDraft({ salaryTo: e.target.value });
                          clearFieldError('salary');
                        }}
                        placeholder="Până la (ex. 6500)"
                        className="h-[52px] w-full rounded-[14px] border border-[var(--border)] bg-[var(--surface)] px-3.5 text-base font-semibold tabular-nums text-[var(--text)] outline-none focus:border-[var(--primary)]"
                      />
                      <div className="inline-flex h-[52px] items-center rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-1">
                        {(['RON', 'EUR'] as Currency[]).map((cur) => (
                          <button
                            key={cur}
                            type="button"
                            onClick={() => updateDraft({ currency: cur })}
                            className={`h-[44px] flex-1 rounded-[10px] text-sm font-bold transition ${
                              draft.currency === cur
                                ? 'bg-[#0F172A] text-white dark:bg-[#F8FAFC] dark:text-[#0B1120]'
                                : 'text-[var(--text-muted)]'
                            }`}
                          >
                            {cur === 'RON' ? 'lei' : '€'}
                          </button>
                        ))}
                      </div>
                    </div>
                    {fieldErrors.salary && (
                      <p className="text-xs font-medium text-red-600 dark:text-red-400">{fieldErrors.salary}</p>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                  <PriceEntryCollapse collapsed={draft.priceType === 'on_request'}>
                    {draft.priceType !== 'free' &&
                      draft.priceType !== 'exchange' && (
                        <div>
                          <label htmlFor="pub-price" className="mb-2 block text-sm font-semibold text-[var(--text)]">
                            {priceMode === 'rent'
                              ? 'Chirie / lună'
                              : priceMode === 'stay'
                              ? 'Preț / noapte'
                              : priceMode === 'service'
                              ? 'Tarif orientativ'
                              : 'Preț'}
                          </label>
                          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2.5">
                            <input
                              id="pub-price"
                              type="number"
                              inputMode="numeric"
                              min="0"
                              value={draft.price}
                              onChange={(e) => {
                                updateDraft({ price: e.target.value });
                                clearFieldError('price');
                                if (stepError) setStepError(null);
                              }}
                              placeholder="0"
                              disabled={draft.priceType === 'on_request'}
                              aria-invalid={Boolean(fieldErrors.price)}
                              className={`h-[56px] w-full rounded-[14px] border bg-[var(--surface)] px-4 text-[22px] font-bold tabular-nums tracking-[-0.02em] text-[var(--text)] outline-none transition focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/15 ${
                                fieldErrors.price ? 'border-red-500 ring-2 ring-red-500/20' : 'border-[var(--border)]'
                              }`}
                            />
                            <div
                              role="group"
                              aria-label="Monedă"
                              className="inline-flex h-[56px] items-center rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-1"
                            >
                              {(['RON', 'EUR'] as Currency[]).map((cur) => (
                                <button
                                  key={cur}
                                  type="button"
                                  onClick={() => updateDraft({ currency: cur })}
                                  className={`h-[46px] min-w-[52px] rounded-[10px] px-3 text-sm font-bold transition ${
                                    draft.currency === cur
                                      ? 'bg-[#0F172A] text-white dark:bg-[#F8FAFC] dark:text-[#0B1120]'
                                      : 'text-[var(--text-muted)]'
                                  }`}
                                >
                                  {cur === 'RON' ? 'lei' : '€'}
                                </button>
                              ))}
                            </div>
                          </div>
                          {fieldErrors.price && (
                            <p className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">{fieldErrors.price}</p>
                          )}
                        </div>
                      )}

                    {/* 1-row Monochrome Price Type Pills */}
                    <div className="flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                      {(
                        [
                          { id: 'negotiable', label: priceMode === 'rent' ? 'Negociabilă' : 'Negociabil' },
                          { id: 'fixed', label: 'Preț fix' },
                          ...(priceMode === 'sale' ||
                          priceMode === 'sale_or_free' ||
                          (priceMode as string) === 'property_mixed'
                            ? [
                                ...(priceMode === 'sale' || priceMode === 'sale_or_free'
                                  ? [{ id: 'free' as PriceType, label: 'Gratuit' }]
                                  : []),
                                { id: 'exchange' as PriceType, label: 'Schimb' },
                              ]
                            : []),
                        ] as { id: PriceType; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            updateDraft({
                              priceType: opt.id,
                              ...(opt.id === 'free' || opt.id === 'exchange' ? { price: '0' } : {}),
                            });
                            clearFieldError('price');
                            if (stepError) setStepError(null);
                          }}
                          className={`min-h-[44px] shrink-0 rounded-full px-4 text-sm font-semibold transition ${
                            draft.priceType === opt.id
                              ? 'bg-[#0F172A] text-white dark:bg-[#F8FAFC] dark:text-[#0B1120]'
                              : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--text-muted)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    {draft.priceType === 'exchange' && (
                      <input
                        id="pub-exchange-for"
                        type="text"
                        maxLength={120}
                        value={draft.exchangeFor}
                        onChange={(e) => updateDraft({ exchangeFor: e.target.value })}
                        placeholder="Cu ce ai dori să schimbi? (opțional)"
                        className="h-[48px] w-full rounded-[14px] border border-[var(--border)] bg-[var(--surface)] px-3.5 text-base text-[var(--text)] outline-none focus:border-[var(--primary)]"
                      />
                    )}
                  </PriceEntryCollapse>
                  </div>
                )}
              </div>

              {/* Price on request toggle (hidden on locuri-de-munca and adoption) */}
              {!isJobCategory && priceMode !== 'salary' && priceMode !== 'adoption' && (
                <div className="border-t border-[var(--border)] pt-4">
                  <PriceOnRequestSwitch
                    id="pub-price-on-request"
                    priceType={draft.priceType}
                    price={draft.price}
                    priceMode={rawPriceMode}
                    fallbackPriceType="negotiable"
                    onChange={(next) => {
                      updateDraft({ priceType: next.priceType, price: next.price });
                      clearFieldError('price');
                      if (stepError) setStepError(null);
                    }}
                  />
                </div>
              )}

              {/* Stock toggle (hidden on locuri-de-munca) */}
              {!isJobCategory && (
                <div className="border-t border-[var(--border)] pt-4">
                  <button
                    id="pub-has-stock"
                    type="button"
                    role="switch"
                    aria-checked={draft.hasStock}
                    aria-label="Ai mai multe bucăți în stoc?"
                    aria-describedby="pub-stock-description"
                    onClick={() => {
                      if (draft.hasStock) {
                        updateDraft({ hasStock: false });
                      } else {
                        const current = Number(draft.stock);
                        updateDraft({
                          hasStock: true,
                          stock:
                            !Number.isFinite(current) || current < 2
                              ? '2'
                              : current > 9999
                                ? '9999'
                                : draft.stock,
                        });
                      }
                    }}
                    className="flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-3 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                  >
                    <span className="flex min-w-0 flex-1 items-center gap-3">
                      <Package className="h-5 w-5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-semibold text-[var(--text)]">
                          Ai mai multe bucăți în stoc?
                        </span>
                        <span id="pub-stock-description" className="block text-xs text-[var(--text-muted)]">
                          Afișează cantitatea disponibilă pe anunț
                        </span>
                      </span>
                    </span>
                    <span aria-hidden="true" className={`relative inline-flex h-[30px] w-[52px] shrink-0 items-center rounded-full p-[3px] transition-colors ${draft.hasStock ? 'bg-[#0F172A] dark:bg-[#F8FAFC]' : 'bg-[var(--border)]'}`}>
                      <span aria-hidden="true" className={`h-[24px] w-[24px] rounded-full bg-white transition-transform dark:bg-[#0B1120] ${draft.hasStock ? 'translate-x-[22px]' : 'translate-x-0'}`} />
                    </span>
                  </button>
                  {draft.hasStock && (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-3 sm:pl-8">
                      <label htmlFor="pub-stock-qty" className="text-xs font-medium text-[var(--text-muted)]">
                        Cantitate disponibilă (buc.)
                      </label>
                      <div className="inline-flex shrink-0 items-center rounded-[14px] border border-[var(--border)] bg-[var(--surface)]">
                        <button
                          type="button"
                          aria-label="Scade cantitatea"
                          disabled={Number(draft.stock) === 2}
                          onClick={() => {
                            const current = Math.round(Number(draft.stock));
                            updateDraft({
                              stock: String(
                                !Number.isFinite(current) || current < 2
                                  ? 2
                                  : Math.max(2, Math.min(9999, current - 1))
                              ),
                            });
                          }}
                          className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[13px] text-xl text-[var(--text)] transition hover:bg-[var(--surface-muted)] focus-visible:outline-2 focus-visible:outline-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          −
                        </button>
                        <input
                          id="pub-stock-qty"
                          type="number"
                          inputMode="numeric"
                          min={2}
                          max={9999}
                          step={1}
                          value={draft.stock}
                          onChange={(e) => {
                            const value = e.target.value;
                            updateDraft({ stock: Number(value) > 9999 ? '9999' : value });
                          }}
                          onBlur={() => {
                            const current = Number(draft.stock);
                            const normalized = String(
                              !Number.isFinite(current) || current < 2
                                ? 2
                                : Math.min(9999, Math.round(current))
                            );
                            if (draft.stock !== normalized) updateDraft({ stock: normalized });
                          }}
                          className="h-[44px] w-16 min-w-0 border-x border-[var(--border)] bg-transparent px-1 text-center text-base font-bold tabular-nums text-[var(--text)] outline-none focus:bg-[var(--surface-muted)] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                          style={{ fontSize: 16 }}
                        />
                        <button
                          type="button"
                          aria-label="Crește cantitatea"
                          disabled={Number(draft.stock) >= 9999}
                          onClick={() => {
                            const current = Math.round(Number(draft.stock));
                            updateDraft({
                              stock: String(
                                !Number.isFinite(current) || current < 2
                                  ? 2
                                  : Math.min(9999, current + 1)
                              ),
                            });
                          }}
                          className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[13px] text-xl text-[var(--text)] transition hover:bg-[var(--surface-muted)] focus-visible:outline-2 focus-visible:outline-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Condition on 1 row */}
              {categoryUx.showGenericCondition && (
                <div className="space-y-2.5 border-t border-[var(--border)] pt-5">
                  <div className="text-sm font-semibold text-[var(--text)]">Stare</div>
                  <div className="flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {(
                      [
                        { id: 'nou', label: 'Nou' },
                        { id: 'ca_nou', label: 'Ca nou' },
                        { id: 'buna', label: 'Bună' },
                        { id: 'folosit', label: 'Folosit' },
                      ] as { id: ListingCondition; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updateDraft({ condition: opt.id })}
                        className={`min-h-[44px] shrink-0 rounded-full px-4 text-sm font-semibold transition ${
                          draft.condition === opt.id
                            ? 'bg-[#0F172A] text-white dark:bg-[#F8FAFC] dark:text-[#0B1120]'
                            : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--text-muted)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Description */}
              <div className="space-y-2 border-t border-[var(--border)] pt-5">
                <div className="flex items-center justify-between text-sm font-semibold text-[var(--text)]">
                  <label htmlFor="pub-desc">Descriere</label>
                  <span className="text-[13px] font-medium tabular-nums text-[var(--text-muted)]">
                    {draft.description.length} / 2000
                  </span>
                </div>
                <textarea
                  id="pub-desc"
                  rows={4}
                  maxLength={2000}
                  value={draft.description}
                  onChange={(e) => {
                    updateDraft({ description: e.target.value });
                    clearFieldError('description');
                    if (stepError) setStepError(null);
                  }}
                  placeholder={
                    isJobCategory
                      ? 'Descrie rolul, programul, cerințele și beneficiile...'
                      : 'Descrie pe scurt produsul: stare, accesorii incluse, motivul vânzării...'
                  }
                  aria-invalid={Boolean(fieldErrors.description)}
                  className={`min-h-[104px] w-full resize-y rounded-[14px] border bg-[var(--surface)] px-3.5 py-3 text-base leading-relaxed text-[var(--text)] outline-none transition focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/15 ${
                    fieldErrors.description ? 'border-red-500 ring-2 ring-red-500/20' : 'border-[var(--border)]'
                  }`}
                />
                {fieldErrors.description && (
                  <p className="text-xs font-medium text-red-600 dark:text-red-400">{fieldErrors.description}</p>
                )}
              </div>

              {/* Expanded-by-default Accordion: Detalii tehnice */}
              {dynamicFields.length > 0 && (
                <div className="border-t border-[var(--border)] pt-3">
                  <button
                    type="button"
                    aria-expanded={specsOpen}
                    onClick={() => setSpecsOpen((v) => !v)}
                    className="flex min-h-[48px] w-full items-center justify-between gap-3 py-1 text-left"
                  >
                    <span className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
                      <span>
                        {specsOpen ? '−' : '+'} Detalii tehnice{' '}
                        <span className="font-normal text-[var(--text-muted)]">
                          {requiredDynamicCount > 0 ? `(${requiredDynamicCount} obligatorii)` : '(opțional)'}
                        </span>
                      </span>
                      {filledDynamicCount > 0 && (
                        <span className="rounded-full bg-[var(--surface-muted)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--text-muted)]">
                          {filledDynamicCount}
                        </span>
                      )}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-200 ${
                        specsOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {specsOpen && (
                    <div className="mt-3 space-y-4 pb-2">
                      {dynamicFields.length > 0 && (
                        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                          {dynamicFields.map((field) => renderDynamicField(field))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* ============================================================
              PAS 2 — POZE
             ============================================================ */}
          {activeSection === 2 && (
            <section className="space-y-5">
              <div>
                <p className="text-[13px] font-semibold text-[var(--text-muted)]">Pasul 2 din 4</p>
                <div className="mt-1 flex items-baseline justify-between gap-3">
                  <h1 className="font-heading text-[26px] font-bold leading-[32px] tracking-[-0.03em] text-[var(--text)] lg:text-[32px] lg:leading-[38px]">
                    Adaugă poze
                  </h1>
                  <span className="text-sm font-medium tabular-nums text-[var(--text-muted)]">
                    {draft.images.length} / 8 poze
                  </span>
                </div>
                <p className="mt-1.5 text-[15px] text-[var(--text-muted)]">
                  Anunțurile cu poze clare primesc mult mai multe mesaje.
                </p>
              </div>

              {/* 1-line Category-adapted Photo Tip */}
              <div className="flex items-start gap-2.5 rounded-[14px] border border-[var(--border)] bg-[var(--surface-muted)]/80 px-3.5 py-3 text-[13px] leading-snug text-[var(--text-muted)]">
                <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />
                <span>
                  <strong className="font-semibold text-[var(--text)]">{photoTip.prefix}</strong> {photoTip.text}
                </span>
              </div>

              {uploadError && (
                <div className="flex items-start gap-2 rounded-2xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-800/70 dark:bg-red-950/50 dark:text-red-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{uploadError}</span>
                </div>
              )}

              {/* Tactile Add Photos + Rounded-[16px] Thumbnails */}
              <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                {draft.images.length < 8 && (
                  <label
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDrop}
                    className={`flex aspect-square cursor-pointer flex-col items-center justify-center gap-2 rounded-[16px] border-[1.5px] border-dashed transition ${
                      isDragging
                        ? 'border-[var(--primary)] bg-[var(--primary-soft)]'
                        : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary)]'
                    }`}
                  >
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleFileUpload}
                      className="sr-only"
                    />
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface-muted)] text-[var(--text)]">
                      {uploadingFiles.length > 0 ? (
                        <Loader2 className="h-5 w-5 animate-spin text-[var(--primary)]" />
                      ) : (
                        <Plus className="h-5 w-5" />
                      )}
                    </span>
                    <span className="px-2 text-center text-xs font-semibold text-[var(--text)]">
                      {uploadingFiles.length > 0 ? 'Se încarcă...' : 'Adaugă poze'}
                    </span>
                  </label>
                )}

                {draft.images.map((imgUrl, idx) => {
                  const previewSrc = resolveImagePreviewUrl(imgUrl, idx);
                  return (
                    <div
                      key={`${imgUrl}-${idx}`}
                      draggable
                      onDragStart={() => setDraggedImageIdx(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (draggedImageIdx !== null && draggedImageIdx !== idx) {
                          reorderImages(draggedImageIdx, idx);
                        }
                        setDraggedImageIdx(null);
                      }}
                      className="group relative aspect-square overflow-hidden rounded-[16px] border border-[var(--border)] bg-[var(--surface-muted)]"
                    >
                      {previewSrc ? (
                        <img
                          src={previewSrc}
                          alt={`Poză ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[var(--text-subtle)]">
                          <Camera className="h-6 w-6" />
                        </div>
                      )}

                      {idx === 0 && (
                        <span className="absolute bottom-2 left-2 rounded-full bg-[#0F172A]/85 px-2.5 py-0.5 text-[11px] font-bold text-white backdrop-blur-sm">
                          Copertă
                        </span>
                      )}

                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => moveImageLeft(idx)}
                          aria-label={`Mută poza ${idx + 1} la stânga`}
                          className="absolute bottom-2 left-2 flex h-7 w-7 items-center justify-center rounded-full bg-[#0F172A]/75 text-white opacity-90 transition hover:bg-[#0F172A]"
                        >
                          <ArrowLeft className="h-3.5 w-3.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => removeImage(idx)}
                        aria-label={`Șterge poza ${idx + 1}`}
                        className="absolute right-1 top-1 flex h-[44px] w-[44px] items-start justify-end p-1.5"
                      >
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#0F172A]/80 text-white backdrop-blur-sm transition hover:bg-red-600">
                          <X className="h-3.5 w-3.5" />
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>

              <p className="text-xs text-[var(--text-muted)]">
                Prima poză este coperta anunțului · Poți schimba ordinea cu săgeata sau prin tragere.
              </p>
            </section>
          )}

          {/* ============================================================
              PAS 3 — CONTACT & LOCALITATE
             ============================================================ */}
          {activeSection === 3 && (
            <section className="space-y-6">
              <div>
                <p className="text-[13px] font-semibold text-[var(--text-muted)]">Pasul 3 din 4</p>
                <h1 className="mt-1 font-heading text-[26px] font-bold leading-[32px] tracking-[-0.03em] text-[var(--text)] lg:text-[32px] lg:leading-[38px]">
                  Unde și cum te contactează?
                </h1>
              </div>

              {/* Locality + GPS */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[var(--text)]">Localitate</span>
                  <button
                    type="button"
                    onClick={handleUseMyLocation}
                    disabled={isLocating}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--text)] transition hover:border-[var(--primary)] hover:text-[var(--primary)] disabled:opacity-60"
                  >
                    {isLocating ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <LocateFixed className="h-3.5 w-3.5 text-[var(--primary)]" />
                    )}
                    <span>{isLocating ? 'Se detectează...' : 'Locația mea'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="pub-county" className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                      Județ
                    </label>
                    <select
                      id="pub-county"
                      value={draft.county}
                      onChange={(e) => {
                        const nextCounty = e.target.value;
                        const countyCities = getCitiesByCounty(nextCounty);
                        updateDraft({
                          county: nextCounty,
                          city: countyCities[0]?.name || '',
                          customCity: '',
                        });
                        clearFieldError('customCity');
                      }}
                      className="h-[52px] w-full rounded-[14px] border border-[var(--border)] bg-[var(--surface)] px-3.5 text-base text-[var(--text)] outline-none focus:border-[var(--primary)]"
                    >
                      {ROMANIAN_COUNTIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="pub-city" className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                      Oraș / Comună / Sat
                    </label>
                    <LocationCombobox
                      id="pub-city"
                      title={`Alege localitatea (${draft.county})`}
                      value={draft.city}
                      loading={citiesLoading}
                      placeholder="Alege oraș, comună sau sat"
                      searchPlaceholder="Caută localitate..."
                      triggerClassName="h-[52px] rounded-[14px] border-[var(--border)] bg-[var(--surface)] text-base"
                      options={[
                        ...citiesInCounty.map((c) => ({ value: c.name, label: c.name })),
                        { value: '__custom__', label: 'Altă localitate (introduc manual)...' },
                      ]}
                      onChange={(val) => {
                        updateDraft({ city: val, ...(val !== '__custom__' ? { customCity: '' } : {}) });
                        clearFieldError('customCity');
                      }}
                    />
                  </div>
                </div>

                {draft.city === '__custom__' && (
                  <div>
                    <input
                      id="pub-custom-city"
                      type="text"
                      value={draft.customCity}
                      onChange={(e) => {
                        updateDraft({ customCity: e.target.value });
                        clearFieldError('customCity');
                      }}
                      placeholder="Introdu numele localității"
                      className="h-[48px] w-full rounded-[14px] border border-[var(--border)] bg-[var(--surface)] px-3.5 text-base text-[var(--text)] outline-none focus:border-[var(--primary)]"
                    />
                    {fieldErrors.customCity && (
                      <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{fieldErrors.customCity}</p>
                    )}
                  </div>
                )}

                {/* Delivery options (hidden on locuri-de-munca) */}
                {categoryUx.showCourierOption && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => updateDraft({ personalHandover: !draft.personalHandover })}
                      className={`inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-xs font-semibold transition ${
                        draft.personalHandover
                          ? 'bg-[#0F172A] text-white dark:bg-[#F8FAFC] dark:text-[#0B1120]'
                          : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
                      }`}
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      <span>Predare personală</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => updateDraft({ shipsByCourier: !draft.shipsByCourier })}
                      className={`inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-xs font-semibold transition ${
                        draft.shipsByCourier
                          ? 'bg-[#0F172A] text-white dark:bg-[#F8FAFC] dark:text-[#0B1120]'
                          : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
                      }`}
                    >
                      <Truck className="h-3.5 w-3.5" />
                      <span>Trimit și prin curier</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Clean Contact Switches */}
              <div className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                {/* 1. Mesaje pe Zoona — always active, free */}
                <div className="flex min-h-[64px] items-center justify-between gap-3 py-3.5">
                  <div className="flex items-center gap-3">
                    <MessageCircle className="h-5 w-5 shrink-0 text-[var(--text-muted)]" />
                    <div>
                      <p className="text-[15px] font-semibold text-[var(--text)]">Mesaje pe Zoona</p>
                      <p className="text-xs text-[var(--text-muted)]">Chat direct în aplicație, mereu activ</p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-emerald-500/12 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    Gratuit
                  </span>
                </div>

                {/* 2. Telefon switch + WhatsApp sub-switch */}
                <div className="py-3.5">
                  <div className="flex min-h-[48px] items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <Phone className="h-5 w-5 shrink-0 text-[var(--text-muted)]" />
                      <div>
                        <p className="text-[15px] font-semibold text-[var(--text)]">Telefon</p>
                        <p className="text-xs text-[var(--text-muted)]">
                          {showPhoneEnabled ? 'Afișat pe anunț pentru apeluri rapide' : 'Ascuns pe anunț'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={showPhoneEnabled}
                      aria-label="Afișează numărul de telefon"
                      onClick={() => {
                        const nextEnable = !showPhoneEnabled;
                        updateDraft({
                          hidePhone: !nextEnable,
                          ...(nextEnable ? { hideSellerProfile: false } : {}),
                        });
                        if (!nextEnable) {
                          setPhoneError(null);
                          clearFieldError('phone');
                          clearFieldError('whatsappPhone');
                        }
                      }}
                      className={`relative inline-flex h-[30px] w-[52px] shrink-0 items-center rounded-full p-[3px] transition-colors ${
                        showPhoneEnabled
                          ? 'bg-[#0F172A] dark:bg-[#F8FAFC]'
                          : 'bg-[var(--border)]'
                      }`}
                    >
                      <span
                        className={`h-[24px] w-[24px] rounded-full transition-transform ${
                          showPhoneEnabled
                            ? 'translate-x-[22px] bg-white dark:bg-[#0B1120]'
                            : 'translate-x-0 bg-white dark:bg-[#0B1120]'
                        }`}
                      />
                    </button>
                  </div>

                  {showPhoneEnabled ? (
                    <div className="mt-4 space-y-3.5 pl-0 sm:pl-8">
                      <div>
                        <label htmlFor="pub-phone" className="mb-1.5 block text-xs font-semibold text-[var(--text-muted)]">
                          Număr de telefon
                        </label>
                        <input
                          id="pub-phone"
                          type="tel"
                          inputMode="tel"
                          autoComplete="tel"
                          value={draft.phone}
                          onChange={(e) => {
                            updateDraft({ phone: e.target.value });
                            setPhoneError(null);
                            clearFieldError('phone');
                          }}
                          placeholder="07xx xxx xxx"
                          aria-invalid={Boolean(fieldErrors.phone)}
                          className={`h-[52px] w-full rounded-[14px] border bg-[var(--surface)] px-3.5 text-base font-medium tabular-nums text-[var(--text)] outline-none focus:border-[var(--primary)] ${
                            fieldErrors.phone ? 'border-red-500 ring-2 ring-red-500/20' : 'border-[var(--border)]'
                          }`}
                        />
                        {fieldErrors.phone && (
                          <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{fieldErrors.phone}</p>
                        )}
                      </div>

                      {/* Sub-switch: Accept și WhatsApp */}
                      <div className="flex min-h-[44px] items-center justify-between gap-3">
                        <span className="text-sm font-medium text-[var(--text)]">Accept și WhatsApp</span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={whatsappEnabled}
                          aria-label="Accept și WhatsApp"
                          onClick={() => {
                            if (whatsappEnabled) {
                              updateDraft({ whatsappSameAsPhone: false, whatsappPhone: '' });
                            } else {
                              updateDraft({ whatsappSameAsPhone: true, whatsappPhone: '' });
                            }
                            clearFieldError('whatsappPhone');
                          }}
                          className={`relative inline-flex h-[28px] w-[48px] shrink-0 items-center rounded-full p-[3px] transition-colors ${
                            whatsappEnabled
                              ? 'bg-[#0F172A] dark:bg-[#F8FAFC]'
                              : 'bg-[var(--border)]'
                          }`}
                        >
                          <span
                            className={`h-[22px] w-[22px] rounded-full transition-transform ${
                              whatsappEnabled
                                ? 'translate-x-[20px] bg-white dark:bg-[#0B1120]'
                                : 'translate-x-0 bg-white dark:bg-[#0B1120]'
                            }`}
                          />
                        </button>
                      </div>

                      {/* Contact Name */}
                      <div>
                        <label htmlFor="pub-contact-name" className="mb-1.5 block text-xs font-semibold text-[var(--text-muted)]">
                          {draft.postAs === 'business' && isBusinessUser(currentUser)
                            ? 'Nume firmă afișat'
                            : 'Nume afișat pe anunț'}
                        </label>
                        <input
                          id="pub-contact-name"
                          type="text"
                          maxLength={60}
                          value={draft.contactName}
                          readOnly={draft.postAs === 'business' && isBusinessUser(currentUser)}
                          onChange={(e) => updateDraft({ contactName: e.target.value })}
                          placeholder="Ex: Andrei"
                          className="h-[48px] w-full rounded-[14px] border border-[var(--border)] bg-[var(--surface)] px-3.5 text-base text-[var(--text)] outline-none focus:border-[var(--primary)] read-only:opacity-80"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 flex items-start gap-2.5 rounded-[14px] border border-[var(--border)] bg-[var(--surface-muted)]/80 px-3.5 py-3 text-[13px] text-[var(--text-muted)]">
                      <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                      <span>Numărul tău rămâne ascuns. Cumpărătorii îți scriu doar pe Mesaje.</span>
                    </div>
                  )}
                </div>

                {isBusinessUser(currentUser) && (draft.postAs === 'business' || isJobCategory) && (
                  <div className="mt-3">
                    <label htmlFor="pub-company-website" className="mb-1.5 block text-xs font-semibold text-[var(--text-muted)]">
                      Site web (opțional)
                    </label>
                    <input
                      id="pub-company-website"
                      type="text"
                      inputMode="url"
                      autoComplete="url"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      maxLength={2048}
                      value={draft.website || ''}
                      onChange={(e) => {
                        websiteEditedRef.current = true;
                        updateDraft({ website: e.target.value, websiteEdited: true });
                        clearFieldError('website');
                      }}
                      placeholder="www.firma.ro"
                      aria-invalid={Boolean(fieldErrors.website)}
                      aria-describedby={fieldErrors.website ? 'pub-company-website-error' : undefined}
                      className={`h-[48px] w-full rounded-[14px] border bg-[var(--surface)] px-3.5 text-base text-[var(--text)] outline-none focus:border-[var(--primary)] ${fieldErrors.website ? 'border-red-500 ring-2 ring-red-500/20' : 'border-[var(--border)]'}`}
                    />
                    {fieldErrors.website && (
                      <p id="pub-company-website-error" className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                        {fieldErrors.website}
                      </p>
                    )}
                  </div>
                )}

                {/* Optional: Hide business profile for verified business accounts */}
                {isBusinessUser(currentUser) && draft.postAs === 'business' && !isJobCategory && (
                  <div className="flex min-h-[56px] items-center justify-between gap-3 py-3.5">
                    <div>
                      <p className="text-sm font-semibold text-[var(--text)]">Ascunde profilul public al firmei</p>
                      <p className="text-xs text-[var(--text-muted)]">Ascunde telefonul și linkul către pagina firmei.</p>
                    </div>
                    <input
                      id="pub-hide-seller-profile"
                      type="checkbox"
                      checked={draft.hideSellerProfile}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        updateDraft({
                          hideSellerProfile: checked,
                          ...(checked ? { hidePhone: true } : {}),
                        });
                      }}
                      className="h-5 w-5 shrink-0 accent-[#0F172A] dark:accent-[#F8FAFC]"
                    />
                  </div>
                )}
              </div>

              {phoneError && (
                <div className="flex items-start gap-2 rounded-2xl border border-red-300 bg-red-50 px-3.5 py-3 text-xs font-medium text-red-800 dark:border-red-800/70 dark:bg-red-950/50 dark:text-red-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{phoneError}</span>
                </div>
              )}
            </section>
          )}

          {/* ============================================================
              PAS 4 — PROMOVARE & PUBLICĂ
             ============================================================ */}
          {activeSection === 4 && (
            <section className="space-y-5">
              <div>
                <p className="text-[13px] font-semibold text-[var(--text-muted)]">Pasul 4 din 4</p>
                <h1 className="mt-1 font-heading text-[26px] font-bold leading-[32px] tracking-[-0.03em] text-[var(--text)] lg:text-[32px] lg:leading-[38px]">
                  Promovează anunțul
                </h1>
                <p className="mt-1.5 text-[15px] text-[var(--text-muted)]">
                  Publicarea este 100% gratuită. Opțional, poți crește vizibilitatea.
                </p>
              </div>

              {freePromo?.eligible && freePromo.expiresAt !== null && (
                <div className="flex items-center gap-2.5 rounded-[14px] border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-300">
                  <Sparkles className="h-4 w-4 shrink-0" />
                  <span>
                    Ai 1 promovare gratuită de 7 zile inclusă — o poți activa din Contul meu.
                    Valabilă până la {formatFreePromoExpiry(freePromo.expiresAt)}.
                  </span>
                </div>
              )}

              {/* Minimalist Radio-Selectable Package Rows */}
              <div className="space-y-2.5">
                {/* Free 0 lei row */}
                <button
                  type="button"
                  id="promo-option-none"
                  onClick={() => {
                    setSelectedPromo('none');
                    setCheckoutNotice(null);
                    setBillingError(null);
                    clearFieldError('acceptWaiver');
                  }}
                  className={`flex min-h-[68px] w-full items-center justify-between gap-3 rounded-[16px] border px-4 py-3.5 text-left transition ${
                    selectedPromo === 'none'
                      ? 'border-[#0F172A] bg-[var(--surface)] ring-1 ring-[#0F172A] dark:border-[#F8FAFC] dark:ring-[#F8FAFC]'
                      : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--text-muted)]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                        selectedPromo === 'none'
                          ? 'border-[#0F172A] bg-[#0F172A] text-white dark:border-[#F8FAFC] dark:bg-[#F8FAFC] dark:text-[#0B1120]'
                          : 'border-[var(--border)]'
                      }`}
                    >
                      {selectedPromo === 'none' && <Check className="h-3 w-3 stroke-[3]" />}
                    </span>
                    <div>
                      <p className="text-[15px] font-bold text-[var(--text)]">Publicare gratuită</p>
                      <p className="text-xs text-[var(--text-muted)]">Activ 30 de zile · fără comisioane</p>
                    </div>
                  </div>
                  <span className="shrink-0 text-[15px] font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                    0 lei
                  </span>
                </button>

                {/* Real Paid Promotion Packages */}
                {(!isFreeOrDonation || showFreeSecondaryPromo) ? (
                  <>
                    {promoPackages.map((pkg) => {
                      const isSelected = selectedPromo === pkg.id;
                      const isRecommended = promoRecommendation.recommendedPackageId === pkg.id;
                      return (
                        <button
                          key={pkg.id}
                          type="button"
                          onClick={() => {
                            setSelectedPromo(pkg.id);
                            setCheckoutNotice(null);
                          }}
                          className={`flex min-h-[68px] w-full items-center justify-between gap-3 rounded-[16px] border px-4 py-3.5 text-left transition ${
                            isSelected
                              ? 'border-[#0F172A] bg-[var(--surface)] ring-1 ring-[#0F172A] dark:border-[#F8FAFC] dark:ring-[#F8FAFC]'
                              : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--text-muted)]'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                                isSelected
                                  ? 'border-[#0F172A] bg-[#0F172A] text-white dark:border-[#F8FAFC] dark:bg-[#F8FAFC] dark:text-[#0B1120]'
                                  : 'border-[var(--border)]'
                              }`}
                            >
                              {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                            </span>
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[15px] font-bold text-[var(--text)]">{pkg.shortName}</span>
                                {isRecommended && (
                                  <span className="rounded-full bg-[var(--surface-muted)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
                                    Recomandat
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-[var(--text-muted)]">{pkg.tagline}</p>
                            </div>
                          </div>
                          <span className="shrink-0 text-[15px] font-bold tabular-nums text-[var(--text)]">
                            {getPromoDisplayPrice(pkg)}
                          </span>
                        </button>
                      );
                    })}

                    <p className="pt-1 text-[11px] text-[var(--text-subtle)]">
                      Preț final în RON (PIXEL WEBAPP S.R.L. – Neînregistrată în scopuri de TVA).
                    </p>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowFreeSecondaryPromo(true)}
                    className="w-full py-2 text-center text-xs font-semibold text-[var(--primary)] hover:underline"
                  >
                    Opțional: vrei mai multă vizibilitate? Vezi pachetele de promovare
                  </button>
                )}
              </div>

              {/* Billing & OUG 34 Waiver (only when paid package selected) */}
              {selectedPromo !== 'none' && (
                <div className="space-y-4 border-t border-[var(--border)] pt-5">
                  <div id="step4-billing-box" className="scroll-mt-24">
                    <BillingInfoFields
                      value={billingInfo}
                      onChange={(next) => {
                        setBillingInfo(next);
                        if (billingError) setBillingError(null);
                      }}
                      error={billingError}
                    />
                  </div>

                  <div
                    id="step4-waiver-box"
                    className={`space-y-3 scroll-mt-24 rounded-2xl border bg-[var(--surface)] p-3.5 ${
                      fieldErrors.acceptWaiver
                        ? 'border-red-500 ring-2 ring-red-500/20'
                        : 'border-[var(--border)]'
                    }`}
                  >
                    <label className="flex cursor-pointer items-start gap-2.5 text-xs text-[var(--text)]">
                      <input
                        type="checkbox"
                        id="step4-waiver-checkbox"
                        checked={acceptWaiver}
                        onChange={(e) => {
                          setAcceptWaiver(e.target.checked);
                          if (e.target.checked) {
                            setCheckoutNotice(null);
                            clearFieldError('acceptWaiver');
                          }
                        }}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]"
                      />
                      <span>
                        Sunt de acord cu{' '}
                        <Link href="/termeni" target="_blank" className="font-bold text-[var(--primary)] underline">
                          Termenii și condițiile
                        </Link>
                        , {getOug34WaiverText(selectedPromo)}
                      </span>
                    </label>
                    {fieldErrors.acceptWaiver && (
                      <p className="text-xs font-medium text-red-600 dark:text-red-400">{fieldErrors.acceptWaiver}</p>
                    )}
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                      <Lock className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span>
                        {isNativeApp
                          ? 'Plată securizată prin Google Play'
                          : 'Plată securizată cu cardul prin Stripe'}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {(billingError || checkoutNotice) && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-2xl border border-red-300 bg-red-50 p-3.5 text-xs font-medium text-red-800 dark:border-red-800/70 dark:bg-red-950/50 dark:text-red-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                  <p>{billingError || checkoutNotice}</p>
                </div>
              )}

              <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                Prin publicare confirmi că respecți{' '}
                <Link href="/reguli" target="_blank" className="underline hover:text-[var(--text)]">
                  Regulile de publicare
                </Link>{' '}
                și{' '}
                <Link href="/termeni" target="_blank" className="underline hover:text-[var(--text)]">
                  Termenii și condițiile
                </Link>{' '}
                Zoona.
              </p>
            </section>
          )}
        </div>

        {/* ============================================================
            DESKTOP STICKY LIVE PREVIEW (Nordic Clean 4:5 Card)
           ============================================================ */}
        <aside className="hidden lg:sticky lg:top-[88px] lg:block">
          <div className="mb-3 flex items-center justify-between text-xs font-semibold text-[var(--text-muted)]">
            <span>Previzualizare live</span>
            <span className="tabular-nums text-[var(--text-subtle)]">{progressPct}% completat</span>
          </div>

          <div className="w-[316px]">
            {/* 4:5 Nordic Clean Image Frame */}
            <div className="relative aspect-[4/5] w-full overflow-hidden rounded-[18px] bg-[#ECEEF2] dark:bg-[#111827]">
              {previewFirstImg ? (
                <img
                  src={previewFirstImg}
                  alt={draft.title || 'Previzualizare anunț'}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-6 text-center text-[var(--text-subtle)]">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface)] text-[var(--text-muted)] shadow-sm">
                    <Camera className="h-6 w-6" />
                  </span>
                  <span className="text-xs font-medium">
                    Poza de copertă va apărea aici
                  </span>
                </div>
              )}

              <span
                aria-hidden="true"
                className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/85 text-[#0F172A] shadow-sm backdrop-blur-md dark:bg-[#0B1120]/75 dark:text-white"
              >
                <Heart className="h-4 w-4" />
              </span>

              {draft.images.length >= 2 && (
                <div className="absolute bottom-2.5 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/35 px-2 py-1 backdrop-blur-sm">
                  {draft.images.slice(0, 5).map((_, idx) => (
                    <span
                      key={idx}
                      className={`h-1.5 rounded-full ${
                        idx === 0 ? 'w-3 bg-white' : 'w-1.5 bg-white/55'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* 3 Clean Lines Directly on Background */}
            <div className="mt-3 space-y-1 px-0.5">
              <p className="truncate text-[15px] font-medium text-[var(--text)]">
                {draft.title.trim() || 'Titlul anunțului tău'}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {previewPriceDisplay === 'Preț la cerere' ? (
                  <PriceDisplay priceType="on_request" />
                ) : (
                  <p className="text-[17px] font-bold tabular-nums text-[var(--text)]">
                    {previewPriceDisplay}
                  </p>
                )}
                {previewStockBadge && (
                  <span className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                    {previewStockBadge}
                  </span>
                )}
              </div>
              <p className="truncate text-[13px] text-[var(--text-muted)]">
                {previewCityDisplay} · acum
              </p>
            </div>

            {/* Subtle completeness checklist */}
            <div className="mt-5 flex flex-wrap gap-1.5 border-t border-[var(--border)] pt-4">
              {checklistItems.map((item) => (
                <span
                  key={item.id}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                    item.done
                      ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                      : 'bg-[var(--surface-muted)] text-[var(--text-muted)]'
                  }`}
                >
                  {item.done && <Check className="h-3 w-3" />}
                  {item.label}
                </span>
              ))}
            </div>
          </div>
        </aside>
      </main>

      {/* ============================================================
          MOBILE (< 1024px) FLOATING GLASS 4-STEP BAR
         ============================================================ */}
      <nav
        aria-label="Pași publicare anunț"
        className="zoona-glass-dock fixed bottom-[calc(12px+env(safe-area-inset-bottom,0px))] left-3 right-3 z-40 mx-auto flex h-[64px] max-w-[440px] items-center justify-between gap-1.5 rounded-full p-1.5 backdrop-blur-[18px] lg:hidden"
      >
        {/* Left: Home on Step 1, Back arrow on Steps 2-4 */}
        <button
          type="button"
          onClick={handleBackStep}
          aria-label={activeSection === 1 ? 'Acasă (salvează ciorna)' : 'Pasul anterior'}
          className="flex h-[48px] w-[48px] min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)]/90 text-[var(--text)] transition active:scale-95"
        >
          {activeSection === 1 ? <Home className="h-5 w-5" /> : <ArrowLeft className="h-5 w-5" />}
        </button>

        {/* Middle: Clickable dots 1..4 + Active step label (hidden on Step 4 paid CTA to avoid overlap) */}
        <div className="flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5">
          <div className="flex items-center gap-1">
            {([1, 2, 3, 4] as const).map((s) => {
              const isCur = s === activeSection;
              const isDone = s < activeSection;
              const canClick = s <= maxVisitedStep && s !== activeSection;
              return (
                <button
                  key={s}
                  type="button"
                  disabled={!canClick}
                  onClick={() => canClick && goToStep(s)}
                  aria-label={`Pasul ${s}: ${stepLabels[s]}`}
                  aria-current={isCur ? 'step' : undefined}
                  className="flex h-[24px] w-[20px] items-center justify-center disabled:cursor-default"
                >
                  <span
                    className={`block h-[6px] rounded-full transition-all duration-200 ${
                      isCur
                        ? 'w-[18px] bg-[#0F172A] dark:bg-[#F8FAFC]'
                        : isDone
                        ? 'w-[6px] bg-emerald-500 dark:bg-emerald-400'
                        : 'w-[6px] bg-[var(--border)]'
                    }`}
                  />
                </button>
              );
            })}
          </div>
          {!(activeSection === 4 && isPaidPromoSelected) && (
            <span className="truncate text-[11px] font-semibold tabular-nums text-[var(--text-muted)]">
              {activeSection}/4 · {stepLabels[activeSection]}
            </span>
          )}
        </div>

        {/* Right: Primary CTA */}
        <button
          type="button"
          id="publish-mobile-cta"
          onClick={handleNextStep}
          disabled={isSubmittingStep4 || (activeSection === 2 && uploadingFiles.length > 0)}
          className={`inline-flex h-[52px] min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-full font-bold whitespace-nowrap transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 ${
            activeSection === 4
              ? isPaidPromoSelected
                ? 'bg-[var(--accent)] px-3.5 text-[13px] text-[var(--accent-fg)]'
                : 'bg-[var(--accent)] px-4 text-[14px] text-[var(--accent-fg)]'
              : 'bg-[#0F172A] px-4 text-[15px] text-white dark:bg-[#F8FAFC] dark:text-[#0B1120]'
          }`}
        >
          {activeSection < 4 ? (
            <>
              <span>Continuă</span>
              <ArrowRight className="h-4 w-4" />
            </>
          ) : (
            <>
              {isSubmittingStep4 && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{step4CtaLabel}</span>
            </>
          )}
        </button>
      </nav>

      {/* ============================================================
          DESKTOP (>= 1024px) FLOATING GLASS 4-STEP DOCK
         ============================================================ */}
      <nav
        aria-label="Pași publicare anunț desktop"
        className="zoona-glass-dock fixed bottom-5 left-1/2 z-40 hidden h-[60px] w-max -translate-x-1/2 items-center gap-1 rounded-full p-1.5 pl-2 backdrop-blur-[18px] lg:flex"
      >
        <button
          type="button"
          onClick={handleExitHome}
          aria-label="Acasă (salvează ciorna)"
          className="inline-flex h-[46px] items-center gap-2 rounded-full px-3.5 text-sm font-semibold text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
        >
          <Home className="h-4 w-4" />
          <span>Acasă</span>
        </button>

        <span aria-hidden="true" className="mx-1 h-7 w-px bg-[var(--border)]" />

        <div className="flex items-center gap-1">
          {([1, 2, 3, 4] as const).map((s) => {
            const isCur = s === activeSection;
            const isDone = s < activeSection;
            const canClick = s <= maxVisitedStep && s !== activeSection;
            return (
              <button
                key={s}
                type="button"
                disabled={!canClick}
                onClick={() => canClick && goToStep(s)}
                aria-current={isCur ? 'step' : undefined}
                className={`inline-flex h-[46px] items-center gap-2 rounded-full px-3 text-sm font-semibold whitespace-nowrap transition ${
                  isCur
                    ? 'bg-[var(--surface-muted)] text-[var(--text)]'
                    : isDone
                    ? 'text-[var(--text)] hover:bg-[var(--surface-muted)]/60'
                    : 'cursor-default text-[var(--text-muted)]'
                }`}
              >
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                    isCur
                      ? 'bg-[#0F172A] text-white dark:bg-[#F8FAFC] dark:text-[#0B1120]'
                      : isDone
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'border border-[var(--border)] text-[var(--text-muted)]'
                  }`}
                >
                  {isDone ? <Check className="h-3.5 w-3.5 stroke-[2.5]" /> : s}
                </span>
                <span>{stepLabels[s]}</span>
              </button>
            );
          })}
        </div>

        <span aria-hidden="true" className="mx-1.5 h-7 w-px bg-[var(--border)]" />

        {activeSection > 1 && (
          <button
            type="button"
            onClick={handleBackStep}
            className="inline-flex h-[46px] items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--surface-muted)]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Înapoi</span>
          </button>
        )}

        <button
          type="button"
          id="publish-final-btn"
          onClick={handleNextStep}
          disabled={isSubmittingStep4 || uploadingFiles.length > 0}
          className={`inline-flex h-[48px] items-center justify-center gap-2 rounded-full px-5 text-sm font-bold whitespace-nowrap transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 ${
            activeSection === 4
              ? 'bg-[var(--accent)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]'
              : 'bg-[#0F172A] text-white hover:opacity-90 dark:bg-[#F8FAFC] dark:text-[#0B1120]'
          }`}
        >
          {activeSection < 4 ? (
            <>
              <span>Continuă</span>
              <ArrowRight className="h-4 w-4" />
            </>
          ) : (
            <>
              {isSubmittingStep4 && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{step4CtaLabel}</span>
            </>
          )}
        </button>
      </nav>
    </div>
  );
}
