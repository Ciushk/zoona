'use client';

import React, { useEffect, useMemo, useState, useSyncExternalStore, useRef } from 'react';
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
  EyeOff,
  Loader2,
  LocateFixed,
  Lock,
  MapPin,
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
import { LocationCombobox, useCountyCities } from './LocationCombobox';
import { useMarketplace } from './MarketplaceProvider';
import { isBusinessUser } from '@/lib/business-account';

const DRAFT_KEY_PREFIX = 'zoona_publish_draft_';

type AttributeValue = string | number | boolean | string[];

interface DraftData {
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
    addListing,
    updateListing,
    updateUserProfile,
    rememberListingPhone,
    selectedCity,
    selectedLocation,
    showToast,
  } = useMarketplace();
  const router = useRouter();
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
  const [draftListingId] = useState<string>(() => {
    const uuid =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    return `lst-${uuid}`;
  });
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
    requestAnimationFrame(() => {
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
        break;
      }
    });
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
    try {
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
        errors.price = 'Introdu un preț valid sau alege altă opțiune (Gratuit / Schimb).';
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

  const ensureListingCreated = async (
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
      id: draftListingId,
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
        listing_id: draftListingId,
        url,
        ...(resolvedThumbs?.[i] ? { thumbUrl: resolvedThumbs[i] } : {}),
        alt: draft.title,
        position: i,
      })),
    });

    // Marchează salvarea ca reușită imediat după scrierea anunțului
    const ref = { id: created.id, slug: created.slug };
    setCreatedListing(ref);
    setPublishedId(created.id);
    setPublishedSlug(created.slug);
    try {
      localStorage.removeItem(draftKey);
      localStorage.removeItem(`${DRAFT_KEY_PREFIX}guest`);
      clearGuestAutoPublishDraft();
      void clearGuestPhotos();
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
    autoPublishConsumedRef.current = true;
    clearGuestAutoPublishDraft();
    const timer = setTimeout(() => {
      if (pending.selectedPromo && pending.selectedPromo !== 'none') {
        void executePublishAndPay(currentUser.id);
      } else {
        void executePublishFree(currentUser.id);
      }
    }, 120);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, currentUser, publishedDone, isSubmittingStep4]);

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
      setActiveSection(2);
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

  const executePublishFree = async (ownerId: string) => {
    if (isSubmittingStep4) return;
    setIsSubmittingStep4(true);
    setCheckoutNotice(null);
    try {
      await ensureListingCreated(ownerId);
      setPublishedDone(true);
      showToast('Anunțul tău a fost publicat gratuit pe Zoona!');
    } catch (err) {
      console.error('[publish] Failed to save listing:', err);
      const errObj = err as { code?: string; message?: string } | null;
      console.error('Publish listing failed:', {
        code: errObj?.code,
        message: errObj?.message,
        error: err,
      });
      setCheckoutNotice('A apărut o eroare la salvarea anunțului. Te rugăm să încerci din nou.');
      showToast('A apărut o eroare la salvarea anunțului. Încearcă din nou.');
    } finally {
      setIsSubmittingStep4(false);
    }
  };

  const handlePublishFree = () => {
    if (!currentUser) {
      saveGuestAutoPublishDraft({
        draft,
        selectedPromo: 'none',
        pendingAutoPublish: true,
      });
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

  const executePublishAndPay = async (ownerId: string) => {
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
          {attrError && <p className="mt-1 text-xs font-medium text-red-600">{attrError}</p>}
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
          {attrError && <p className="mt-1 text-xs font-medium text-red-600">{attrError}</p>}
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
          {attrError && <p className="mt-1 text-xs font-medium text-red-600">{attrError}</p>}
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
          {attrError && <p className="mt-1 text-xs font-medium text-red-600">{attrError}</p>}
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
        {attrError && <p className="mt-1 text-xs font-medium text-red-600">{attrError}</p>}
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
    priceMode === 'adoption' || draft.priceType === 'free'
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
                        <p className="text-xs font-medium text-red-600">{fieldErrors.acceptWaiver}</p>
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

  return (
    <div className="mx-auto max-w-[1240px] px-4 pb-28 pt-5 sm:px-6 lg:pb-16 lg:pt-8">
      {/* Compact Top Bar */}
      <div className="mb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-heading text-2xl font-extrabold tracking-tight text-[var(--text)] sm:text-3xl">
              Publică un anunț gratuit
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--text-muted)] sm:text-sm">
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                100% gratuit în toate categoriile
              </span>
              <span aria-hidden="true">·</span>
              <span>Predare personală</span>
              <span aria-hidden="true">·</span>
              <span>Fără comisioane</span>
            </div>
          </div>
          <span className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-[#2563EB]/25 bg-[var(--primary-soft)] px-3 py-1 text-xs font-bold text-[var(--primary)]">
            <Sparkles className="h-3.5 w-3.5" />
            Publici în sub 60 sec
          </span>
        </div>

        {/* Restored Draft Banner */}
        {draftRestored && (
          <div
            id="draft-restored-banner"
            className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#2563EB]/30 bg-[var(--primary-soft)] px-3.5 py-2.5 text-xs text-[var(--text)]"
          >
            <span className="font-semibold">Am recuperat draftul tău salvat.</span>
            <button
              type="button"
              id="reset-draft-btn"
              onClick={handleResetDraft}
              className="min-h-[36px] rounded-lg bg-[var(--surface)] px-3 py-1.5 text-xs font-bold text-[var(--primary)] shadow-sm transition hover:bg-[#2563EB] hover:text-white"
            >
              Începe un anunț nou
            </button>
          </div>
        )}

        {/* Business Account Mode Banner */}
        {isBusinessUser(currentUser) && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#2563EB]/25 bg-[var(--primary-soft)]/60 px-3.5 py-2.5 text-xs">
            <span className="inline-flex items-center gap-1.5 font-bold text-[var(--text)]">
              {draft.postAs === 'business' ? (
                <>
                  <Building2 className="h-4 w-4 text-[var(--primary)]" />
                  <span>
                    Postezi ca Firmă ({currentUser?.businessProfile?.companyName || currentUser?.name})
                  </span>
                </>
              ) : (
                <>
                  <User className="h-4 w-4 text-[var(--accent)]" />
                  <span>Postezi ca Persoană fizică (doar pentru acest anunț)</span>
                </>
              )}
            </span>
            {draft.categorySlug !== 'locuri-de-munca' && (
              <button
                type="button"
                id="pub-top-post-as-toggle"
                onClick={() =>
                  handleSwitchPostAs(draft.postAs === 'business' ? 'individual' : 'business')
                }
                className="min-h-[36px] rounded-lg bg-[var(--surface)] px-3 py-1.5 text-[11px] font-bold text-[var(--primary)] shadow-sm transition hover:bg-[#2563EB] hover:text-white"
              >
                {draft.postAs === 'business'
                  ? 'Schimbă pe Persoană fizică'
                  : 'Revino la modul Firmă'}
              </button>
            )}
          </div>
        )}

        {/* Bonus primul anunț = 7 zile promovare gratuită */}
        {(!currentUser || !currentUser.firstListingPromoUsed) && (
          <div className="mt-3 flex items-start gap-2.5 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 sm:text-sm">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
            <span>
              <strong>Ai 1 promovare gratuită de 7 zile — o activezi când vrei pe orice anunț</strong>
              <span className="mt-0.5 block text-[11px] font-medium text-emerald-700/80 dark:text-emerald-200/80">
                Din butonul Promovează, fără card
              </span>
            </span>
          </div>
        )}

        {/* 4 Quick Navigation Pills (single row, horizontal scroll on mobile) */}
        <nav
          aria-label="Navigare secțiuni formular"
          className="no-scrollbar mt-4 flex items-center gap-2 overflow-x-auto pb-1"
        >
          {[
            { num: 1 as const, label: '1. Poze & Categorie' },
            { num: 2 as const, label: '2. Titlu, Preț & Detalii' },
            { num: 3 as const, label: '3. Localitate & Contact' },
            { num: 4 as const, label: '4. Promovare' },
          ].map((sec) => {
            const isActive = activeSection === sec.num;
            return (
              <button
                key={sec.num}
                type="button"
                onClick={() => scrollToSection(sec.num)}
                className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-full border px-4 py-2 text-xs font-bold transition sm:text-sm ${
                  isActive
                    ? 'border-[#2563EB] bg-[#2563EB] text-white shadow-sm'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:border-[#2563EB]/50 hover:text-[var(--text)]'
                }`}
              >
                {sec.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Global Alerts */}
      {stepError && (
        <div className="mb-4 rounded-2xl border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-4 py-3 text-xs font-semibold text-[var(--danger)] sm:text-sm">
          {stepError}
        </div>
      )}
      {profanityWarning && (
        <div className="mb-4 flex items-start justify-between gap-2 rounded-2xl border border-[var(--warning)]/40 bg-[var(--warning-bg)] px-4 py-3 text-xs font-semibold text-[#92400E] dark:text-amber-200 sm:text-sm">
          <span>{profanityWarning}</span>
          <button
            type="button"
            onClick={() => setProfanityWarning(null)}
            className="shrink-0 font-bold underline"
          >
            Am înțeles
          </button>
        </div>
      )}

      {/* 2-Column Desktop Grid */}
      <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-[minmax(0,1.45fr)_minmax(320px,1fr)]">
        {/* LEFT COLUMN: 3 Airy Section Cards */}
        <div className="min-w-0 space-y-6">
          {/* SECTION 1: Poze și categorie */}
          <section
            id="pub-sec-1"
            onFocus={() => setActiveSection(1)}
            className="scroll-mt-24 rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:p-6"
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="font-heading text-lg font-extrabold text-[var(--text)] sm:text-xl">
                1. Poze și categorie
              </h2>
              <span className="rounded-full bg-[var(--surface-muted)] px-2.5 py-1 text-xs font-bold text-[var(--text-muted)]">
                {draft.images.length} / 8 poze
              </span>
            </div>

            <div className="space-y-5">
              {/* Photo-first Grid */}
              <div>
                <p className="mb-2.5 text-xs font-semibold text-[var(--text-muted)]">
                  {categoryUx.photosSectionTitle} · trage pentru a reordona (prima poză este coperta)
                </p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {draft.images.map((url, idx) => (
                    <div
                      key={`${idx}-${url.slice(-10)}`}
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
                      onDragEnd={() => setDraggedImageIdx(null)}
                      className={`group relative aspect-[4/3] cursor-grab overflow-hidden rounded-[14px] border bg-[var(--surface-muted)] active:cursor-grabbing ${
                        draggedImageIdx === idx
                          ? 'border-[#2563EB] opacity-60 ring-2 ring-[#2563EB]/30'
                          : 'border-[var(--border)]'
                      }`}
                    >
                      <img
                        src={resolveImagePreviewUrl(url, idx) || url}
                        alt={`Fotografie produs ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                      {idx === 0 && (
                        <span className="absolute left-1.5 top-1.5 rounded-md bg-[#2563EB] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-sm">
                          COPERTĂ
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => removeImage(idx)}
                        aria-label="Șterge poza"
                        className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-white transition hover:bg-[var(--danger)]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => moveImageLeft(idx)}
                          aria-label="Mută poza la stânga"
                          className="absolute bottom-1.5 left-1.5 rounded-md bg-black/65 px-2 py-0.5 text-[10px] font-bold text-white transition hover:bg-black/85"
                        >
                          ← Mută
                        </button>
                      )}
                    </div>
                  ))}

                  {uploadingFiles.map((item) => (
                    <div
                      key={item.id}
                      className="flex aspect-[4/3] flex-col items-center justify-center gap-1.5 rounded-[14px] border border-dashed border-[#2563EB]/50 bg-[var(--primary-soft)]/50 p-2 text-center"
                    >
                      <Loader2 className="h-5 w-5 animate-spin text-[var(--primary)]" />
                      <span className="line-clamp-2 text-[11px] font-semibold leading-tight text-[var(--primary)]">
                        Se încarcă...
                      </span>
                    </div>
                  ))}

                  {draft.images.length + uploadingFiles.length < 8 && (
                    <label
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDragging(true);
                      }}
                      onDragLeave={() => setIsDragging(false)}
                      onDrop={handleDrop}
                      className={`flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[14px] border-2 border-dashed p-3 text-center transition ${
                        draft.images.length === 0 ? 'col-span-2 sm:col-span-4 py-7' : ''
                      } ${
                        isDragging
                          ? 'border-[#2563EB] bg-[var(--primary-soft)]'
                          : 'border-[var(--border)] bg-[var(--surface-muted)] hover:border-[#2563EB]'
                      }`}
                    >
                      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--primary-soft)] text-[var(--primary)]">
                        <Plus className="h-5 w-5" />
                      </span>
                      <span className="text-xs font-bold text-[var(--text)] sm:text-sm">
                        + Adaugă poze
                      </span>
                      {draft.images.length === 0 && (
                        <span className="text-[11px] text-[var(--text-subtle)]">
                          JPG, PNG, WebP · max 8 poze · optimizare automată
                        </span>
                      )}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/*"
                        multiple
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>

                {isAndroid && (
                  <label className="mt-3 flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#2563EB]/40 bg-[var(--primary-soft)] px-4 py-2.5 text-sm font-bold text-[var(--primary)] transition hover:bg-[#2563EB] hover:text-white">
                    <Camera className="h-4 w-4 shrink-0" />
                    <span>Fă o poză</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      disabled={draft.images.length + uploadingFiles.length >= 8}
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>
                )}

                {uploadError && (
                  <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3 py-2 text-xs font-medium text-[var(--danger)]">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{uploadError}</span>
                  </div>
                )}
              </div>

              {/* Title with live X / 70 counter */}
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="pub-title" className="text-sm font-bold text-[var(--text)]">
                    Titlu anunț *
                  </label>
                  <span className="text-xs font-semibold tabular-nums text-[var(--text-subtle)]">
                    {draft.title.length} / 70
                  </span>
                </div>
                <input
                  id="pub-title"
                  type="text"
                  maxLength={70}
                  value={draft.title}
                  onChange={(e) => {
                    updateDraft({ title: e.target.value });
                    clearFieldError('title');
                    if (stepError) setStepError(null);
                  }}
                  placeholder={categoryUx.titlePlaceholder}
                  aria-invalid={Boolean(fieldErrors.title)}
                  className={`min-h-[48px] w-full scroll-mt-24 rounded-xl border bg-[var(--surface-muted)] px-3.5 py-3 text-base text-[var(--text)] ${
                    fieldErrors.title ? 'border-red-500 ring-2 ring-red-500/20' : 'border-[var(--border)]'
                  }`}
                />
                {fieldErrors.title && (
                  <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.title}</p>
                )}
              </div>

              {/* Smart Category + Subcategory Suggestion / Auto-Applied Chip */}
              {autoAppliedCategory ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--primary)]/25 bg-[var(--primary-soft)] px-3.5 py-2 text-xs">
                  <span className="text-[var(--text)]">
                    Categorie aleasă automat:{' '}
                    <strong>
                      {activeCategory.name} › {activeSubcategory.name}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setManualCategoryChosen(true);
                      setAutoAppliedCategory(false);
                      const el = document.getElementById('pub-category');
                      if (el) {
                        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        el.focus();
                      }
                    }}
                    className="min-h-[32px] rounded-lg px-2.5 py-1 font-bold text-[var(--primary)] underline transition hover:bg-[var(--surface)]"
                  >
                    Schimbă
                  </button>
                </div>
              ) : (
                titleSuggestion && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--primary-soft)] px-3.5 py-2.5 text-xs">
                    <span className="text-[var(--text)]">
                      Sugestie: <strong>{titleSuggestion.categoryName} › {titleSuggestion.subcategoryName}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        selectCategoryAndSub(
                          titleSuggestion.categorySlug,
                          titleSuggestion.subcategorySlug
                        )
                      }
                      className="min-h-[36px] rounded-lg bg-[#2563EB] px-3 py-1 font-bold text-white transition hover:bg-[#1D4ED8]"
                    >
                      Aplică
                    </button>
                  </div>
                )
              )}

              {/* Popular Quick Category Pills */}
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]">
                  Categorii populare
                </p>
                <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap">
                  {popularQuickCategories.map((qc) => {
                    const selected = activeCategory.slug === qc.slug;
                    return (
                      <button
                        key={qc.slug}
                        type="button"
                        onClick={() => {
                          selectCategoryAndSub(qc.slug);
                          clearFieldError('category');
                        }}
                        className={`min-h-[44px] shrink-0 rounded-full border px-3.5 py-2 text-xs font-bold transition ${
                          selected
                            ? 'border-[#2563EB] bg-[#2563EB] text-white shadow-sm'
                            : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)] hover:border-[#2563EB]/50'
                        }`}
                      >
                        {qc.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2-Column Category & Subcategory Selectors */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="pub-category" className="mb-1.5 block text-sm font-bold text-[var(--text)]">
                    Categorie *
                  </label>
                  <select
                    id="pub-category"
                    value={activeCategory.slug}
                    onChange={(e) => {
                      selectCategoryAndSub(e.target.value);
                      clearFieldError('category');
                    }}
                    aria-invalid={Boolean(fieldErrors.category)}
                    className={`min-h-[48px] w-full scroll-mt-24 rounded-xl border bg-[var(--surface-muted)] px-3.5 py-2.5 text-base text-[var(--text)] ${
                      fieldErrors.category ? 'border-red-500 ring-2 ring-red-500/20' : 'border-[var(--border)]'
                    }`}
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat.id} value={cat.slug}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.category && (
                    <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.category}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="pub-subcategory" className="mb-1.5 block text-sm font-bold text-[var(--text)]">
                    Subcategorie *
                  </label>
                  <select
                    id="pub-subcategory"
                    value={activeSubcategory.slug}
                    onChange={(e) => selectCategoryAndSub(activeCategory.slug, e.target.value)}
                    className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-base text-[var(--text)]"
                  >
                    {activeCategory.subcategories.map((sub) => (
                      <option key={sub.slug} value={sub.slug}>
                        {sub.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {draft.categorySlug === 'locuri-de-munca' && !isBusinessUser(currentUser) && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50/80 p-3.5 text-xs dark:border-amber-800 dark:bg-amber-950/50">
                  <div className="min-w-0 flex-1 text-amber-950 dark:text-amber-200">
                    <p className="font-bold">
                      Anunțurile de angajare pot fi publicate doar de firme verificate
                    </p>
                    <p className="mt-0.5 text-[11px] opacity-90">
                      Activează contul de firmă gratuit cu CUI-ul ANAF pentru a publica oferte de job și a primi CV-uri.
                    </p>
                  </div>
                  <Link
                    href="/cont"
                    className="flex min-h-[44px] shrink-0 items-center rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white hover:bg-[#1D4ED8]"
                  >
                    Treci la cont de firmă →
                  </Link>
                </div>
              )}
            </div>
          </section>

          {/* SECTION 2: Preț și detalii */}
          <section
            id="pub-sec-2"
            onFocus={() => setActiveSection(2)}
            className="scroll-mt-24 rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:p-6"
          >
            <h2 className="mb-4 font-heading text-lg font-extrabold text-[var(--text)] sm:text-xl">
              2. Preț și detalii
            </h2>

            <div className="space-y-5">
              {draft.categorySlug === 'locuri-de-munca' && (
                <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs leading-relaxed text-blue-950 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-200">
                  <strong>Notă legală (OUG nr. 137/2000):</strong> Anunțurile de angajare nu trebuie să conțină criterii discriminatorii (vârstă, sex, etnie, religie, orientare sau stare civilă) și trebuie să respecte legislația muncii din România.
                </div>
              )}
              {draft.categorySlug === 'animale' && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs leading-relaxed text-emerald-950 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
                  <strong>Notă legală (OUG nr. 155/2001 & CITES):</strong> Sunt interzise anunțurile cu specii protejate sau sălbatice fără documente CITES, animale bolnave sau câini de luptă/agresivi fără respectarea legislației în vigoare (microcipare/sterilizare, după caz).
                </div>
              )}

              {/* Offer Type & Price */}
              <div className="space-y-3">
                {priceMode === 'adoption' ? (
                  <div className="rounded-2xl border border-[var(--success)]/30 bg-[var(--success-bg)] p-3.5 text-xs font-semibold text-[#065F46]">
                    Adopțiile responsabile pe Zoona sunt gratuite (0 lei).
                  </div>
                ) : priceMode === 'salary' ? (
                  <div id="pub-salary-section" className="space-y-3 scroll-mt-24">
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
                          className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                            draft.priceType === opt.id
                              ? 'border-[#2563EB] bg-[#2563EB] text-white shadow-sm'
                              : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-bold text-[var(--text)]">
                          Salariu de la
                        </label>
                        <input
                          type="number"
                          inputMode="numeric"
                          min="0"
                          value={draft.salaryFrom}
                          onChange={(e) => {
                            updateDraft({ salaryFrom: e.target.value });
                            clearFieldError('salary');
                            if (stepError) setStepError(null);
                          }}
                          placeholder="ex. 4000"
                          className={`min-h-[48px] w-full rounded-xl border bg-[var(--surface-muted)] px-3 py-2 text-base text-[var(--text)] ${
                            fieldErrors.salary ? 'border-red-500 ring-2 ring-red-500/20' : 'border-[var(--border)]'
                          }`}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-[var(--text)]">
                          Până la
                        </label>
                        <input
                          type="number"
                          inputMode="numeric"
                          min="0"
                          value={draft.salaryTo}
                          onChange={(e) => {
                            updateDraft({ salaryTo: e.target.value });
                            clearFieldError('salary');
                            if (stepError) setStepError(null);
                          }}
                          placeholder="ex. 6500"
                          className={`min-h-[48px] w-full rounded-xl border bg-[var(--surface-muted)] px-3 py-2 text-base text-[var(--text)] ${
                            fieldErrors.salary ? 'border-red-500 ring-2 ring-red-500/20' : 'border-[var(--border)]'
                          }`}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-[var(--text)]">
                          Monedă
                        </label>
                        <select
                          value={draft.currency}
                          onChange={(e) => updateDraft({ currency: e.target.value as Currency })}
                          className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-base font-semibold text-[var(--text)]"
                        >
                          <option value="RON">RON</option>
                          <option value="EUR">EUR</option>
                        </select>
                      </div>
                    </div>
                    {fieldErrors.salary && (
                      <p className="text-xs font-medium text-red-600">{fieldErrors.salary}</p>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-2">
                      {(
                        [
                          { id: 'negotiable', label: priceMode === 'rent' ? 'Chirie negociabilă' : 'Negociabil' },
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
                          ...(priceMode === 'service'
                            ? [{ id: 'on_request' as PriceType, label: 'Preț la cerere' }]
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
                          className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                            draft.priceType === opt.id
                              ? 'border-[#2563EB] bg-[#2563EB] text-white shadow-sm'
                              : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    {draft.priceType === 'exchange' && (
                      <div>
                        <label htmlFor="pub-exchange-for" className="mb-1.5 block text-sm font-bold text-[var(--text)]">
                          Cu ce ai dori să schimbi?{' '}
                          <span className="font-normal text-[var(--text-muted)]">(opțional)</span>
                        </label>
                        <input
                          id="pub-exchange-for"
                          type="text"
                          maxLength={120}
                          value={draft.exchangeFor}
                          onChange={(e) => updateDraft({ exchangeFor: e.target.value })}
                          placeholder="Ex: alt telefon, bicicletă, laptop sau diferență"
                          className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-base text-[var(--text)]"
                        />
                      </div>
                    )}

                    {draft.priceType !== 'free' &&
                      draft.priceType !== 'on_request' &&
                      draft.priceType !== 'exchange' && (
                        <div>
                          <div className="grid grid-cols-[1fr_110px] gap-3">
                            <div>
                              <label htmlFor="pub-price" className="mb-1.5 block text-sm font-bold text-[var(--text)]">
                                {priceMode === 'rent'
                                  ? 'Chirie / lună *'
                                  : priceMode === 'stay'
                                  ? 'Preț / noapte *'
                                  : priceMode === 'service'
                                  ? 'Tarif orientativ'
                                  : 'Preț *'}
                              </label>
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
                                placeholder="ex. 2500"
                                aria-invalid={Boolean(fieldErrors.price)}
                                className={`min-h-[48px] w-full scroll-mt-24 rounded-xl border bg-[var(--surface-muted)] px-3.5 py-2.5 text-base font-semibold text-[var(--text)] ${
                                  fieldErrors.price ? 'border-red-500 ring-2 ring-red-500/20' : 'border-[var(--border)]'
                                }`}
                              />
                              {fieldErrors.price && (
                                <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.price}</p>
                              )}
                            </div>
                            <div>
                              <label className="mb-1.5 block text-sm font-bold text-[var(--text)]">
                                Monedă
                              </label>
                              <select
                                value={draft.currency}
                                onChange={(e) => updateDraft({ currency: e.target.value as Currency })}
                                className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2.5 text-base font-semibold text-[var(--text)]"
                              >
                                <option value="RON">RON</option>
                                <option value="EUR">EUR</option>
                              </select>
                            </div>
                          </div>
                          {(approxEur !== null || approxRon !== null) && (
                            <p className="mt-1.5 text-xs font-medium text-[var(--text-muted)]">
                              {approxEur !== null
                                ? `≈ ${approxEur.toLocaleString('ro-RO')} EUR (curs orientativ 1 EUR = 4,97 lei)`
                                : `≈ ${approxRon?.toLocaleString('ro-RO')} lei (curs orientativ 1 EUR = 4,97 lei)`}
                            </p>
                          )}
                        </div>
                      )}
                  </div>
                )}
              </div>

              {/* Stoc disponibil (opțional) */}
              {draft.categorySlug !== 'locuri-de-munca' && (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/55 p-4">
                <label className="flex cursor-pointer items-center justify-between gap-3">
                  <div>
                    <span className="block text-sm font-bold text-[var(--text)]">
                      Am mai multe bucăți (stoc)
                    </span>
                    <span className="block text-xs text-[var(--text-muted)]">
                      Opțional: setează stocul disponibil și scade automat când marchezi bucăți vândute.
                    </span>
                  </div>
                  <input
                    id="pub-has-stock"
                    type="checkbox"
                    checked={draft.hasStock}
                    onChange={(e) => updateDraft({ hasStock: e.target.checked })}
                    className="h-5 w-5 shrink-0 accent-[var(--primary)]"
                  />
                </label>
                {draft.hasStock && (
                  <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[var(--border)]/70 pt-3">
                    <label
                      htmlFor="pub-stock-qty"
                      className="text-xs font-bold text-[var(--text)] sm:text-sm"
                    >
                      Stoc disponibil (buc.)
                    </label>
                    <input
                      id="pub-stock-qty"
                      type="number"
                      min={1}
                      max={9999}
                      value={draft.stock}
                      onChange={(e) => updateDraft({ stock: e.target.value })}
                      className="min-h-[44px] w-28 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-base font-bold text-[var(--text)] outline-none focus:border-[var(--primary)]"
                    />
                  </div>
                )}
              </div>
              )}

              {/* Dynamic Subcategory Attributes (2-col grid) */}
              {activeSubcategory.attributes_schema.length > 0 && (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-4">
                  <p className="mb-3 text-xs font-bold uppercase tracking-wide text-[var(--primary)]">
                    Detalii specifice pentru {activeSubcategory.name}
                  </p>
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    {activeSubcategory.attributes_schema.map((field) => renderDynamicField(field))}
                  </div>
                </div>
              )}

              {/* Description with live counter */}
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="pub-desc" className="text-sm font-bold text-[var(--text)]">
                    Descriere
                  </label>
                  <span className="text-xs font-semibold tabular-nums text-[var(--text-subtle)]">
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
                  placeholder={categoryUx.descriptionPlaceholder}
                  className={`min-h-[120px] w-full scroll-mt-24 rounded-xl border bg-[var(--surface-muted)] p-3.5 text-base text-[var(--text)] ${
                    fieldErrors.description
                      ? 'border-red-500 ring-2 ring-red-500/20'
                      : 'border-[var(--border)]'
                  }`}
                />
                {fieldErrors.description && (
                  <p className="mt-1 text-xs font-semibold text-red-600">{fieldErrors.description}</p>
                )}
              </div>
            </div>
          </section>

          {/* SECTION 3: Localitate și contact */}
          <section
            id="pub-sec-3"
            onFocus={() => setActiveSection(3)}
            className="scroll-mt-24 rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:p-6"
          >
            <h2 className="mb-4 font-heading text-lg font-extrabold text-[var(--text)] sm:text-xl">
              3. Localitate și contact
            </h2>

            <div className="space-y-4">
              {/* Switch Firmă / Persoană fizică pentru conturile de firmă */}
              {isBusinessUser(currentUser) && (
                <div className="space-y-2.5 rounded-2xl border border-[#2563EB]/30 bg-[var(--primary-soft)]/50 p-4">
                  <p className="text-xs font-bold uppercase tracking-wide text-[var(--primary)]">
                    Cum vrei să publici acest anunț?
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      id="pub-post-as-business-btn"
                      onClick={() => handleSwitchPostAs('business')}
                      className={`flex min-h-[48px] items-center gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs font-bold transition ${
                        draft.postAs === 'business'
                          ? 'border-[#2563EB] bg-[#2563EB] text-white shadow-sm'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[#2563EB]'
                      }`}
                    >
                      <Building2 className="h-4 w-4 shrink-0" />
                      <span className="truncate">
                        Postează ca Firmă ({currentUser?.businessProfile?.companyName || 'Firmă'})
                      </span>
                    </button>
                    <button
                      type="button"
                      id="pub-post-as-individual-btn"
                      onClick={() => handleSwitchPostAs('individual')}
                      className={`flex min-h-[48px] items-center gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs font-bold transition ${
                        draft.postAs === 'individual'
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] shadow-sm'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)]'
                      }`}
                    >
                      <User className="h-4 w-4 shrink-0" />
                      <span>Postează ca Persoană fizică (doar pentru acest anunț)</span>
                    </button>
                  </div>
                  {draft.postAs === 'individual' && (
                    <p className="rounded-xl bg-[var(--surface)] px-3 py-2 text-[11px] leading-relaxed text-[var(--text-muted)]">
                      Acest anunț va apărea ca persoană fizică, fără numele și insigna firmei.
                      Următorul anunț va reveni automat la modul Firmă.
                    </p>
                  )}
                </div>
              )}

              {/* Location + "Locația mea" */}
              <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-[var(--primary)]" />
                    <p className="text-sm font-bold text-[var(--text)]">Locație în România</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleUseMyLocation}
                    disabled={isLocating}
                    className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border border-[#2563EB]/30 bg-[var(--primary-soft)] px-3.5 py-2 text-xs font-bold text-[var(--primary)] transition hover:bg-[#2563EB] hover:text-white disabled:opacity-60"
                  >
                    {isLocating ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <LocateFixed className="h-4 w-4" />
                    )}
                    <span>Locația mea</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="pub-county" className="mb-1 block text-xs font-bold text-[var(--text)]">
                      1. Județ *
                    </label>
                    <LocationCombobox
                      id="pub-county"
                      title="Alege județul"
                      value={draft.county}
                      placeholder="Alege județul..."
                      searchPlaceholder="Caută județul..."
                      triggerClassName="min-h-[48px] text-base"
                      options={ROMANIAN_COUNTIES.map((c) => ({ value: c, label: c }))}
                      onChange={(nextCounty) => {
                        const nextCities = getCitiesByCounty(nextCounty);
                        updateDraft({
                          county: nextCounty,
                          city: nextCities[0]?.name || nextCounty,
                          customCity: '',
                        });
                      }}
                    />
                  </div>

                  <div>
                    <label htmlFor="pub-city" className="mb-1 block text-xs font-bold text-[var(--text)]">
                      2. {draft.county === 'București' ? 'Sector *' : 'Oraș / Sat / Localitate *'}
                    </label>
                    <LocationCombobox
                      id="pub-city"
                      title={draft.county === 'București' ? 'Alege sectorul (București)' : `Alege orașul / satul (${draft.county})`}
                      value={draft.city}
                      placeholder="Alege orașul / satul..."
                      searchPlaceholder="Caută oraș, comună sau sat..."
                      loading={citiesLoading}
                      triggerClassName="min-h-[48px] text-base"
                      options={[
                        ...citiesInCounty.map((c) => ({ value: c.name, label: c.name })),
                        ...(draft.county !== 'București'
                          ? [{ value: '__custom__', label: 'Altă localitate / comună...' }]
                          : []),
                      ]}
                      onChange={(val) => updateDraft({ city: val })}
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
                      placeholder="Scrie numele localității / comunei"
                      aria-invalid={Boolean(fieldErrors.customCity)}
                      className={`min-h-[48px] w-full scroll-mt-24 rounded-xl border bg-[var(--surface)] px-3.5 py-2 text-base text-[var(--text)] ${
                        fieldErrors.customCity ? 'border-red-500 ring-2 ring-red-500/20' : 'border-[var(--border)]'
                      }`}
                    />
                    {fieldErrors.customCity && (
                      <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.customCity}</p>
                    )}
                  </div>
                )}

                <div>
                  <label htmlFor="pub-street" className="mb-1 block text-xs font-bold text-[var(--text)]">
                    3. Adresă (stradă, bl., nr.) — opțional
                  </label>
                  <input
                    id="pub-street"
                    type="text"
                    value={draft.streetAddress}
                    onChange={(e) => updateDraft({ streetAddress: e.target.value })}
                    placeholder="ex. Str. Unirii, bl. B2, nr. 14"
                    className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-base text-[var(--text)]"
                  />
                  <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
                    Opțional. Dacă o completezi, te ajută să poziționezi anunțul mai precis — implicit
                    pe hartă arătăm doar o zonă aproximativă (~700 m) pentru siguranța ta.
                  </p>
                </div>

                <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-xs font-semibold text-[var(--text)]">
                  <input
                    type="checkbox"
                    checked={draft.approximateOnly}
                    onChange={(e) => updateDraft({ approximateOnly: e.target.checked })}
                    className="h-4 w-4 accent-[var(--primary)]"
                  />
                  <span>Arată doar zona aproximativă (~700 m) pe hartă (recomandat)</span>
                </label>
              </div>

              {/* Personal handover card toggle */}
              {draft.categorySlug !== 'locuri-de-munca' && (
              <label className="flex min-h-[48px] cursor-pointer items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                <input
                  type="checkbox"
                  checked={draft.personalHandover ?? true}
                  onChange={(e) => updateDraft({ personalHandover: e.target.checked })}
                  className="mt-1 h-4 w-4 accent-emerald-600"
                />
                <div>
                  <p className="text-sm font-bold text-[var(--text)]">
                    Predare personală disponibilă
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    Întâlnire directă în {finalCity} pentru verificare și predare fără intermediari.
                  </p>
                </div>
              </label>
              )}

              {/* Honest courier option */}
              {categoryUx.showCourierOption && draft.categorySlug !== 'locuri-de-munca' && (
                <label className="flex min-h-[48px] cursor-pointer items-start gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3.5">
                  <input
                    type="checkbox"
                    checked={draft.shipsByCourier}
                    onChange={(e) => updateDraft({ shipsByCourier: e.target.checked })}
                    className="mt-1 h-4 w-4 accent-[var(--primary)]"
                  />
                  <div>
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text)]">
                      <Truck className="h-4 w-4 text-[var(--primary)]" />
                      {categoryUx.courierOptionLabel}
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      Zoona nu are contract cu curieri și nu oferă plată escrow integrată.
                    </p>
                  </div>
                </label>
              )}

              {/* Seller type */}
              <div>
                <label className="mb-1.5 block text-xs font-bold text-[var(--text)]">
                  {categoryUx.sellerTypeSectionLabel}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'persoana_fizica' as SellerType, label: 'Persoană fizică' },
                    { id: 'firma' as SellerType, label: 'Firmă / PFA' },
                  ].map((opt) => {
                    const isSelected =
                      isBusinessUser(currentUser)
                        ? (draft.postAs === 'business' || draft.sellerType === 'firma' ? 'firma' : 'persoana_fizica') === opt.id
                        : draft.sellerType === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          if (isBusinessUser(currentUser)) {
                            handleSwitchPostAs(opt.id === 'firma' ? 'business' : 'individual');
                          } else {
                            updateDraft({ sellerType: opt.id });
                          }
                        }}
                        className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold transition ${
                          isSelected
                            ? 'border-[#2563EB] bg-[#2563EB] text-white shadow-sm'
                            : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Hidden Seller Profile */}
              {isBusinessUser(currentUser) && draft.postAs === 'business' ? (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 px-4 py-3 text-xs text-[var(--text-muted)]">
                  <strong className="text-[var(--text)]">Anunț de firmă:</strong> Afișează denumirea și
                  CUI-ul conform legislației ANPC / UE. Pentru un anunț personal punctual, comută mai
                  sus pe „Postează ca Persoană fizică”.
                </div>
              ) : (
                <label className="flex min-h-[48px] cursor-pointer items-start gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/40 p-4">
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
                      if (checked) setPhoneError(null);
                    }}
                    className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
                  />
                  <div className="min-w-0 flex-1">
                    <span className="block text-xs font-bold text-[var(--text)] sm:text-sm">
                      Ascunde profilul meu pe anunț
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-relaxed text-[var(--text-muted)]">
                      Numele tău, numărul de telefon și celelalte anunțuri rămân ascunse public.
                      Cumpărătorul îți vede profilul doar după ce îi răspunzi în chat.
                    </span>
                  </div>
                </label>
              )}

              {/* Contact Name, Email, Phone & WhatsApp */}
              <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/40 p-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="pub-contact-name" className="mb-1.5 block text-xs font-bold text-[var(--text)]">
                      {draft.postAs === 'business' && isBusinessUser(currentUser)
                        ? 'Denumire firmă afișată'
                        : 'Nume afișat pe anunț'}
                    </label>
                    <input
                      id="pub-contact-name"
                      type="text"
                      value={draft.contactName}
                      onChange={(e) => updateDraft({ contactName: e.target.value })}
                      placeholder={
                        draft.postAs === 'business' && isBusinessUser(currentUser)
                          ? 'ex. SC Exemplu SRL'
                          : 'ex. Andrei Popescu'
                      }
                      className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-base text-[var(--text)]"
                    />
                  </div>
                  <div>
                    <label htmlFor="pub-contact-email" className="mb-1.5 block text-xs font-bold text-[var(--text)]">
                      Email de contact (opțional)
                    </label>
                    <input
                      id="pub-contact-email"
                      type="email"
                      value={draft.contactEmail}
                      onChange={(e) => updateDraft({ contactEmail: e.target.value })}
                      placeholder="nume@exemplu.ro"
                      className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-base text-[var(--text)]"
                    />
                  </div>
                </div>

                <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--text)]">
                  <input
                    type="checkbox"
                    checked={draft.hidePhone || draft.hideSellerProfile}
                    disabled={draft.hideSellerProfile}
                    onChange={(e) => {
                      updateDraft({ hidePhone: e.target.checked });
                      if (e.target.checked) {
                        setPhoneError(null);
                        clearFieldError('phone');
                        clearFieldError('whatsappPhone');
                      }
                    }}
                    className="h-4 w-4 accent-[var(--primary)]"
                  />
                  <EyeOff className="h-4 w-4 text-[var(--text-muted)]" />
                  <span>Ascunde numărul de telefon — contact doar prin chat Zoona</span>
                </label>

                {!draft.hidePhone && !draft.hideSellerProfile && (
                  <>
                    <div>
                      <label htmlFor="pub-phone" className="mb-1.5 block text-sm font-bold text-[var(--text)]">
                        Telefon pentru apeluri
                      </label>
                      <input
                        id="pub-phone"
                        type="tel"
                        inputMode="tel"
                        value={draft.phone}
                        onChange={(e) => {
                          const val = e.target.value;
                          phoneEditedRef.current = true;
                          updateDraft({ phone: val });
                          clearFieldError('phone');
                          if (phoneError && isValidRomanianPhone(val)) {
                            setPhoneError(null);
                          }
                        }}
                        placeholder="07xx xxx xxx"
                        aria-invalid={Boolean(fieldErrors.phone || phoneError)}
                        className={`min-h-[48px] w-full scroll-mt-24 rounded-xl border bg-[var(--surface)] px-3.5 py-3 text-base text-[var(--text)] ${
                          fieldErrors.phone || phoneError
                            ? 'border-red-500 ring-2 ring-red-500/20'
                            : 'border-[var(--border)]'
                        }`}
                      />
                      {fieldErrors.phone && (
                        <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.phone}</p>
                      )}
                    </div>

                    <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm text-[var(--text)]">
                      <input
                        type="checkbox"
                        checked={draft.whatsappSameAsPhone}
                        onChange={(e) => updateDraft({ whatsappSameAsPhone: e.target.checked })}
                        className="h-4 w-4 accent-[#16A34A]"
                      />
                      <span>
                        Folosește același număr și pentru <strong>WhatsApp</strong>
                      </span>
                    </label>

                    {!draft.whatsappSameAsPhone && (
                      <div>
                        <label htmlFor="pub-whatsapp" className="mb-1.5 block text-sm font-bold text-[var(--text)]">
                          Număr WhatsApp
                        </label>
                        <input
                          id="pub-whatsapp"
                          type="tel"
                          inputMode="tel"
                          value={draft.whatsappPhone}
                          onChange={(e) => {
                            const val = e.target.value;
                            updateDraft({ whatsappPhone: val });
                            clearFieldError('whatsappPhone');
                            if (phoneError && isValidRomanianPhone(val)) {
                              setPhoneError(null);
                            }
                          }}
                          placeholder="07xx xxx xxx"
                          aria-invalid={Boolean(fieldErrors.whatsappPhone)}
                          className={`min-h-[48px] w-full scroll-mt-24 rounded-xl border bg-[var(--surface)] px-3.5 py-3 text-base text-[var(--text)] ${
                            fieldErrors.whatsappPhone
                              ? 'border-red-500 ring-2 ring-red-500/20'
                              : 'border-[var(--border)]'
                          }`}
                        />
                        {fieldErrors.whatsappPhone && (
                          <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.whatsappPhone}</p>
                        )}
                      </div>
                    )}

                    <p className="text-[11px] text-[var(--text-muted)]">
                      Completează cel puțin un număr (pentru apeluri și/sau WhatsApp) ca să poți fi contactat.
                    </p>
                  </>
                )}

                <p className="border-t border-[var(--border)] pt-2.5 text-[11px] text-[var(--text-subtle)]">
                  Modificările de aici se aplică doar acestui anunț. Datele implicite se editează din{' '}
                  <Link href="/cont?tab=setari" className="font-semibold text-[var(--primary)] hover:underline">
                    Cont → Setări
                  </Link>
                  .
                </p>

                {phoneError && (
                  <p className="text-xs font-medium text-[var(--danger)]">{phoneError}</p>
                )}
              </div>

              {/* Unmodified legal note */}
              <p className="text-[11px] leading-relaxed text-[var(--text-subtle)]">
                Prin publicare confirmi că respecți{' '}
                <Link href="/termeni" target="_blank" className="font-semibold text-[var(--primary)] underline">
                  Termenii și condițiile
                </Link>{' '}
                și{' '}
                <Link href="/reguli" target="_blank" className="font-semibold text-[var(--primary)] underline">
                  Regulile de publicare
                </Link>
                .
              </p>

            </div>
          </section>

          {/* SECTION 4: Promovare (opțional) */}
          <section
            id="pub-sec-4"
            className="scroll-mt-24 rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:p-6"
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#2563EB] text-xs font-extrabold text-white">
                  4
                </span>
                <div>
                  <h2 className="font-heading text-lg font-extrabold text-[var(--text)]">
                    Promovare (opțional)
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Publicarea este 100% gratuită. Poți adăuga promovare dacă vrei mai multă vizibilitate.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              {/* Default Free Card */}
              <button
                type="button"
                id="promo-option-none"
                onClick={() => {
                  setSelectedPromo('none');
                  setCheckoutNotice(null);
                  setBillingError(null);
                  clearFieldError('acceptWaiver');
                }}
                className={`flex w-full items-start justify-between gap-3 rounded-2xl border-2 p-4 text-left transition ${
                  selectedPromo === 'none'
                    ? 'border-[#2563EB] bg-[#2563EB]/5 shadow-sm'
                    : 'border-[var(--border)] bg-[var(--surface)] hover:border-[#2563EB]/40'
                }`}
              >
                <div className="flex items-start gap-3">
                  <span
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                      selectedPromo === 'none'
                        ? 'border-[#2563EB] bg-[#2563EB] text-white'
                        : 'border-[var(--border)] bg-[var(--surface)]'
                    }`}
                  >
                    {selectedPromo === 'none' && <Check className="h-3 w-3" />}
                  </span>
                  <div>
                    <p className="font-heading text-sm font-bold text-[var(--text)]">
                      Publicare gratuită — 0 lei
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      Activ 30 de zile, fără comisioane, predare personală.
                    </p>
                  </div>
                </div>
                <span className="shrink-0 font-heading text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                  0 lei
                </span>
              </button>

              {isFreeOrDonation && !showFreeSecondaryPromo ? (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3.5 text-center">
                  <button
                    type="button"
                    onClick={() => setShowFreeSecondaryPromo(true)}
                    className="text-xs font-semibold text-[var(--primary)] underline hover:opacity-80"
                  >
                    Vrei totuși să promovezi acest anunț? Vezi pachetele opționale
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-start gap-2.5 rounded-2xl border border-[var(--accent)]/30 bg-[var(--accent-soft)]/50 p-3.5">
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
                    <div>
                      <p className="text-xs font-bold text-[var(--text)]">
                        {promoRecommendation.headline}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        {promoRecommendation.description}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {promoPackages.map((pkg) => {
                      const isSelected = selectedPromo === pkg.id;
                      const isRecommended = pkg.id === promoRecommendation.recommendedPackageId;
                      return (
                        <button
                          key={pkg.id}
                          type="button"
                          id={`step4-promo-option-${pkg.id}`}
                          onClick={() => {
                            setSelectedPromo(isSelected ? 'none' : pkg.id);
                            setCheckoutNotice(null);
                            setBillingError(null);
                            clearFieldError('acceptWaiver');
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
                              {promoRecommendation.badge}
                            </span>
                          )}
                          <div className="flex w-full items-baseline justify-between gap-2">
                            <span className="font-heading text-sm font-bold text-[var(--text)]">
                              {pkg.shortName}
                            </span>
                            <span className="font-heading text-lg font-extrabold text-[var(--text)]">
                              {getPromoDisplayPrice(pkg)}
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
                </>
              )}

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
                      <p className="text-xs font-medium text-red-600">{fieldErrors.acceptWaiver}</p>
                    )}
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                      <Lock className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span>{isNativeApp ? 'Plată securizată prin Google Play' : 'Plată securizată cu cardul prin Stripe'}</span>
                    </div>
                  </div>
                </>
              )}

              {(stepError || phoneError || billingError || checkoutNotice) && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-2xl border border-red-300 bg-red-50 p-3.5 text-xs font-medium text-red-800 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                  <p>{stepError || phoneError || billingError || checkoutNotice}</p>
                </div>
              )}

              {/* Desktop Action Bar */}
              <div className="hidden items-center justify-between gap-3 border-t border-[var(--border)] pt-4 lg:flex">
                <button
                  type="button"
                  onClick={handleSaveDraftManual}
                  className="flex min-h-[50px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-5 py-3 text-sm font-bold text-[var(--text)] transition hover:border-[var(--primary)]"
                >
                  Salvează ciornă
                </button>
                <button
                  type="button"
                  id="publish-final-btn"
                  onClick={handlePublishAll}
                  disabled={isSubmittingStep4 || uploadingFiles.length > 0}
                  className="flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-6 py-3 text-sm font-bold text-[var(--accent-fg)] shadow-sm transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSubmittingStep4 ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Se publică...</span>
                    </>
                  ) : uploadingFiles.length > 0 ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Se încarcă pozele...</span>
                    </>
                  ) : selectedPromo !== 'none' ? (
                    <>
                      <span>
                        Publică și promovează ·{' '}
                        {chosenPromoPkg ? getPromoDisplayPrice(chosenPromoPkg) : '0 lei'}
                      </span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  ) : (
                    <>
                      <span>Publică gratuit acum</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: Sticky Live Preview Card + Checklist „Sub 60 sec” */}
        <aside className="hidden space-y-5 lg:sticky lg:top-[82px] lg:block">
          {/* Live Preview Card */}
          <div className="overflow-hidden rounded-[20px] border border-[var(--border)] bg-[var(--surface)] shadow-sm">
            <div className="border-b border-[var(--border)] px-4 py-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-subtle)]">
                Previzualizare live
              </p>
            </div>
            <div className="p-4">
              <div className="relative aspect-[4/3] overflow-hidden rounded-[14px] bg-[var(--surface-muted)]">
                {draft.images[0] ? (
                  <img
                    src={(draft.imageThumbs && draft.imageThumbs[0]) || draft.images[0]}
                    alt={draft.title || 'Previzualizare anunț'}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-[var(--text-subtle)]">
                    <CategoryIcon name={activeCategory.icon} className="h-10 w-10 text-[var(--primary)]/60" />
                    <span className="text-xs font-medium">Adaugă prima poză</span>
                  </div>
                )}
                {draft.categorySlug !== 'locuri-de-munca' && (draft.personalHandover ?? true) && (
                  <span className="absolute left-2.5 top-2.5 rounded-full bg-emerald-600/95 px-2.5 py-1 text-[10px] font-bold text-white shadow-sm">
                    Predare personală
                  </span>
                )}
              </div>

              <div className="mt-3.5 space-y-1.5">
                <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                  {activeCategory.name} › {activeSubcategory.name}
                </p>
                <h3 className="line-clamp-2 font-heading text-base font-extrabold text-[var(--text)]">
                  {draft.title.trim() || 'Titlul anunțului tău'}
                </h3>
                <div className="flex flex-wrap items-baseline gap-2 pt-0.5">
                  <span className="font-heading text-lg font-extrabold text-[var(--text)]">
                    {previewPriceDisplay}
                  </span>
                  {approxEur !== null &&
                    draft.priceType !== 'free' &&
                    draft.priceType !== 'exchange' &&
                    draft.priceType !== 'on_request' && (
                      <span className="text-xs font-medium text-[var(--text-muted)]">
                        ~{approxEur.toLocaleString('ro-RO')} €
                      </span>
                    )}
                </div>
                <p className="inline-flex items-center gap-1 pt-1 text-xs text-[var(--text-subtle)]">
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {finalCity}, {draft.county}
                  </span>
                </p>
              </div>
            </div>
          </div>

          {/* Checklist „Sub 60 sec” */}
          <div className="rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <p className="font-heading text-sm font-extrabold text-[var(--text)]">
                Checklist „Sub 60 sec”
              </p>
              <span className="text-xs font-extrabold tabular-nums text-[var(--primary)]">
                {progressPct}%
              </span>
            </div>
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
              <div
                className="h-full rounded-full bg-[#2563EB] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <ul className="mt-4 space-y-2.5">
              {checklistItems.map((item) => (
                <li key={item.id} className="flex items-center gap-2.5 text-xs font-semibold">
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      item.done
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-[var(--border)] bg-[var(--surface-muted)] text-transparent'
                    }`}
                  >
                    <Check className="h-3 w-3" />
                  </span>
                  <span className={item.done ? 'text-[var(--text)]' : 'text-[var(--text-muted)]'}>
                    {item.label}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>

      {/* Mobile Floating GLASS Bottom Bar (< 1024px) */}
      <div className="zoona-glass-dock fixed bottom-[calc(12px+env(safe-area-inset-bottom,0px))] left-3 right-3 z-40 flex items-center justify-between gap-2.5 rounded-full p-1.5 backdrop-blur-[18px] lg:hidden">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            aria-label="Înapoi"
            onClick={() => {
              if (typeof window !== 'undefined' && window.history.length > 1) {
                router.back();
              } else {
                router.push('/');
              }
            }}
            className="flex h-[44px] w-[44px] min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] transition active:scale-95"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="flex flex-col leading-tight">
            <span className="text-[11px] font-bold text-[var(--text)]">
              {completedCount}/4 gata
            </span>
            <span className="text-[10px] font-semibold tabular-nums text-[var(--text-muted)]">
              {progressPct}% completat
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={handlePublishAll}
          disabled={isSubmittingStep4 || uploadingFiles.length > 0}
          className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-bold text-[var(--accent-fg)] shadow-sm transition hover:bg-[var(--accent-hover)] active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmittingStep4 ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Se publică...</span>
            </>
          ) : uploadingFiles.length > 0 ? (
            <span>Se încarcă...</span>
          ) : selectedPromo !== 'none' ? (
            <>
              <span>
                Publică și promovează ·{' '}
                {chosenPromoPkg ? getPromoDisplayPrice(chosenPromoPkg) : '0 lei'}
              </span>
              <ArrowRight className="h-4 w-4" />
            </>
          ) : (
            <>
              <span>Publică gratuit</span>
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </div>
    </div>
  );
}

