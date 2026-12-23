'use client';

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  EyeOff,
  Loader2,
  Lock,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Truck,
  User,
  ArrowLeftRight,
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
import { normalizeRo, slugifyRo } from '@/lib/diacritics';
import {
  containsPhoneNumber,
  LISTING_PHONE_IN_TEXT_ERROR,
  PROFANITY_WARNING_TEXT,
  sanitizeProfanity,
} from '@/lib/content-safety';
import { auth, isFirebaseConfigured } from '@/lib/firebase';
import { trackListingPublished } from '@/lib/analytics';
import { deleteUploadedImages, uploadCompressedImage } from '@/lib/imageUpload';
import {
  findCityByNameOrSlug,
  getCitiesByCounty,
  resolveCityCoords,
  ROMANIAN_COUNTIES,
} from '@/lib/locations';
import {
  getContextualPromoRecommendation,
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
  streetAddress: string;
  approximateOnly: boolean;
  shipsByCourier: boolean;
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

function resolveDefaultsForMode(
  user: UserProfile | null,
  mode: AccountType,
  fallbackCity: string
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
      ? findCityByNameOrSlug(fallbackCity)
      : undefined;

  if (mode === 'business' && user?.businessProfile) {
    const bp = user.businessProfile;
    const county =
      bp.county ||
      user.savedAddress?.county ||
      user.county ||
      headerCityObj?.county ||
      'București';
    const city =
      bp.city ||
      user.savedAddress?.city ||
      user.city ||
      headerCityObj?.name ||
      getCitiesByCounty(county)[0]?.name ||
      'Sector 1';
    return {
      contactName: bp.companyName || user.name || '',
      contactEmail: bp.email || user.email || '',
      phone: bp.phone || user.phone || '',
      county,
      city,
      streetAddress: bp.address || '',
    };
  }

  const county =
    user?.savedAddress?.county ||
    user?.county ||
    headerCityObj?.county ||
    'București';
  const city =
    user?.savedAddress?.city ||
    user?.city ||
    headerCityObj?.name ||
    getCitiesByCounty(county)[0]?.name ||
    'Sector 1';

  return {
    contactName: user?.name || '',
    contactEmail: user?.contactEmail || user?.email || '',
    phone: user?.phone || '',
    county,
    city,
    streetAddress: user?.savedAddress?.streetAddress || '',
  };
}

export function PublishWizardClient() {
  const {
    currentUser,
    openAuthModal,
    addListing,
    updateListing,
    updateUserProfile,
    selectedCity,
    showToast,
  } = useMarketplace();
  const draftKey = `${DRAFT_KEY_PREFIX}${currentUser?.id || 'guest'}`;
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [publishedId, setPublishedId] = useState<string | null>(null);
  const [publishedSlug, setPublishedSlug] = useState<string | null>(null);
  const [publishedDone, setPublishedDone] = useState(false);
  const [publishedPendingNote, setPublishedPendingNote] = useState<string | null>(null);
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
      isBusiness: currentUser?.accountType === 'business',
    })
  );
  const [showFreeSecondaryPromo, setShowFreeSecondaryPromo] = useState(false);
  const [isSubmittingStep4, setIsSubmittingStep4] = useState(false);
  const [checkoutNotice, setCheckoutNotice] = useState<string | null>(null);
  const [stripePendingNotice, setStripePendingNotice] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [catSearch, setCatSearch] = useState('');
  const [stepError, setStepError] = useState<string | null>(null);
  const [profanityWarning, setProfanityWarning] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const isAndroid = useSyncExternalStore(
    () => () => {},
    () => /Android/i.test(navigator.userAgent),
    () => false
  );

  const prevStepRef = useRef(step);
  useEffect(() => {
    if (prevStepRef.current !== step) {
      prevStepRef.current = step;
      if (typeof window !== 'undefined') {
        const scrollTopNow = () => {
          window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
          document.documentElement.scrollTop = 0;
          document.body.scrollTop = 0;
        };
        scrollTopNow();
        requestAnimationFrame(scrollTopNow);
      }
    }
  }, [step]);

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
    currentUser?.accountType === 'business' ? 'business' : 'individual';
  const initialDefaults = resolveDefaultsForMode(currentUser, initialAccountMode, selectedCity);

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
    shipsByCourier: false,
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

  const [prefilledForUserKey, setPrefilledForUserKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      let restored = false;
      let hasSavedLocation = false;
      let hasSavedPhone = false;
      let hasSavedEmail = false;
      let hasSavedName = false;
      let hasSavedStreet = false;
      try {
        const raw = localStorage.getItem(draftKey);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<DraftData>;
          if (hasMeaningfulDraft(parsed)) {
            restored = true;
            hasSavedLocation = Boolean(parsed.county && parsed.city);
            hasSavedPhone = Boolean(parsed.phone);
            hasSavedEmail = Boolean(parsed.contactEmail);
            hasSavedName = Boolean(parsed.contactName);
            hasSavedStreet = Boolean(parsed.streetAddress);
            setDraft((prev) => ({ ...prev, ...parsed }));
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
            currentUser?.accountType === 'business' ? 'business' : 'individual';
          const defs = resolveDefaultsForMode(currentUser, mode, selectedCity);
          setDraft((prev) => ({
            ...prev,
            postAs: mode,
            sellerType: mode === 'business' ? 'firma' : 'persoana_fizica',
            county: hasSavedLocation ? prev.county : defs.county,
            city: hasSavedLocation ? prev.city : defs.city,
            streetAddress: hasSavedStreet ? prev.streetAddress : defs.streetAddress,
            phone: hasSavedPhone ? prev.phone : defs.phone,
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
        currentUser.accountType === 'business' ? 'business' : 'individual';
      const defs = resolveDefaultsForMode(currentUser, mode, selectedCity);
      setDraft((prev) => ({
        ...prev,
        postAs: mode,
        sellerType: mode === 'business' ? 'firma' : 'persoana_fizica',
        contactName: defs.contactName,
        contactEmail: defs.contactEmail,
        phone: defs.phone,
        county: defs.county,
        city: defs.city,
        streetAddress: defs.streetAddress,
        hideSellerProfile: mode === 'business' ? false : prev.hideSellerProfile,
      }));
      setPrefilledForUserKey(key);
    });
    return () => {
      cancelled = true;
    };
  }, [hydrated, currentUser, draftRestored, prefilledForUserKey, selectedCity]);

  useEffect(() => {
    if (!hydrated || !currentUser || draftRestored) return;
    if (!draft.phone && currentUser.phone) {
      let cancelled = false;
      queueMicrotask(() => {
        if (cancelled) return;
        setDraft((prev) => (prev.phone ? prev : { ...prev, phone: currentUser.phone }));
      });
      return () => {
        cancelled = true;
      };
    }
  }, [hydrated, currentUser, draftRestored, draft.phone]);

  useEffect(() => {
    if (!hydrated || publishedId) return;
    try {
      if (hasMeaningfulDraft(draft)) {
        localStorage.setItem(draftKey, JSON.stringify(draft));
      } else {
        localStorage.removeItem(draftKey);
      }
    } catch {
      // ignore quota
    }
  }, [draft, draftKey, hydrated, publishedId]);

  const handleSwitchPostAs = (mode: AccountType) => {
    const defs = resolveDefaultsForMode(currentUser, mode, selectedCity);
    setDraft((prev) => ({
      ...prev,
      postAs: mode,
      sellerType: mode === 'business' ? 'firma' : 'persoana_fizica',
      contactName: defs.contactName,
      contactEmail: defs.contactEmail,
      phone: defs.phone,
      county: defs.county,
      city: defs.city,
      customCity: '',
      streetAddress: defs.streetAddress,
      hideSellerProfile: mode === 'business' ? false : prev.hideSellerProfile,
    }));
    setPhoneError(null);
  };

  const handleResetDraft = () => {
    try {
      localStorage.removeItem(draftKey);
    } catch {
      // ignore
    }
    const mode: AccountType =
      currentUser?.accountType === 'business' ? 'business' : 'individual';
    const defs = resolveDefaultsForMode(currentUser, mode, selectedCity);
    setDraft({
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
      shipsByCourier: false,
      phone: defs.phone,
      whatsappSameAsPhone: true,
      whatsappPhone: '',
      hidePhone: false,
      hideSellerProfile: false,
    });
    setDraftRestored(false);
    setStep(1);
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

  const catSearchResults = useMemo(() => {
    const q = normalizeRo(catSearch);
    if (q.length < 2) return [];
    const results: {
      categorySlug: string;
      categoryName: string;
      subcategorySlug: string;
      subcategoryName: string;
    }[] = [];
    for (const cat of CATEGORIES) {
      for (const sub of cat.subcategories) {
        const hay = normalizeRo(`${cat.name} ${sub.name}`);
        if (hay.includes(q)) {
          results.push({
            categorySlug: cat.slug,
            categoryName: cat.name,
            subcategorySlug: sub.slug,
            subcategoryName: sub.name,
          });
        }
      }
    }
    return results.slice(0, 6);
  }, [catSearch]);

  const { cities: citiesInCounty, loading: citiesLoading } = useCountyCities(draft.county);

  const updateDraft = (patch: Partial<DraftData>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const selectCategoryAndSub = (categorySlug: string, subcategorySlug?: string) => {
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
    setStepError(null);
  };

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

  const moveImageLeft = (idx: number) => {
    if (idx === 0) return;
    const next = [...draft.images];
    [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
    const nextThumbs = Array.isArray(draft.imageThumbs) ? [...draft.imageThumbs] : [];
    if (nextThumbs.length === next.length) {
      [nextThumbs[idx - 1], nextThumbs[idx]] = [nextThumbs[idx], nextThumbs[idx - 1]];
    }
    updateDraft({ images: next, imageThumbs: nextThumbs });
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
    void deleteUploadedImages([removedFull, removedThumb]);
  };

  const validateStep1 = (): boolean => {
    if (uploadingFiles.length > 0) {
      setStepError('Așteaptă finalizarea optimizării și încărcării fotografiilor.');
      return false;
    }

    const errors: Record<string, string> = {};
    const errorIds: string[] = [];

    if (draft.categorySlug === 'locuri-de-munca' && currentUser?.accountType !== 'business') {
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
      if (errors.title === LISTING_PHONE_IN_TEXT_ERROR) {
        showToast(LISTING_PHONE_IN_TEXT_ERROR);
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
      setStepError(Object.values(errors)[0]);
      if (errors.description === LISTING_PHONE_IN_TEXT_ERROR) {
        showToast(LISTING_PHONE_IN_TEXT_ERROR);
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
    const coords = resolveCityCoords(draft.county, finalCity);
    const slug = slugifyRo(sanitizedTitle) || 'anunt-nou';

    const numericPrice =
      priceMode === 'adoption' || draft.priceType === 'free' || draft.priceType === 'exchange'
        ? 0
        : priceMode === 'salary'
        ? Number(draft.salaryFrom || draft.salaryTo || 0)
        : Number(draft.price || 0);

    const isBusinessAccount = currentUser?.accountType === 'business';
    const isPostingAsBusiness = isBusinessAccount && draft.postAs === 'business';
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
      promoted_until: null,
      promotion_tier: 'none',
      market_price_hint: null,
      thumbnailUrl:
        (draft.imageThumbs && draft.imageThumbs[0]) ||
        draft.images[0] ||
        undefined,
      imageThumbs:
        draft.imageThumbs && draft.imageThumbs.length > 0 ? draft.imageThumbs : undefined,
      images: draft.images.map((url, i) => ({
        id: `img-new-${Date.now()}-${i}`,
        listing_id: draftListingId,
        url,
        thumbUrl: draft.imageThumbs?.[i] || undefined,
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
    } catch {
      // ignore storage errors
    }

    // Operații secundare non-critice izolate în propriile try/catch
    if (currentUser) {
      try {
        const profilePatch: Partial<UserProfile> = {};
        if (!isPostingAsBusiness) {
          if (!currentUser.phone?.trim() && contactPhoneSnapshot) {
            profilePatch.phone = contactPhoneSnapshot;
          }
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
          if (!bp.phone?.trim() && contactPhoneSnapshot) bpUpdates.phone = contactPhoneSnapshot;
          if (!bp.email?.trim() && contactEmailSnapshot) bpUpdates.email = contactEmailSnapshot;
          if (!bp.county?.trim() && draft.county) bpUpdates.county = draft.county;
          if (!bp.city?.trim() && finalCity) bpUpdates.city = finalCity;
          if (!bp.address?.trim() && streetSnapshot) bpUpdates.address = streetSnapshot;

          if (Object.keys(bpUpdates).length > 0) {
            profilePatch.businessProfile = { ...bp, ...bpUpdates };
          }
          if (!currentUser.phone?.trim() && contactPhoneSnapshot) {
            profilePatch.phone = contactPhoneSnapshot;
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

  const handleContinueToStep4 = () => {
    if (uploadingFiles.length > 0) {
      const msg = 'Se încarcă fotografiile… așteaptă câteva secunde.';
      setStepError(msg);
      showToast(msg);
      return;
    }
    if (!validateStep1()) {
      setStep(1);
      return;
    }
    if (!validateStep2()) {
      setStep(2);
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
      setFieldErrors((prev) => ({ ...prev, ...errors }));
      if (!errors.phone && !errors.whatsappPhone && errors.customCity) {
        setPhoneError(errors.customCity);
      }
      focusFirstError(errorIds);
      return;
    }

    setPhoneError(null);
    setCheckoutNotice(null);

    if (draft.priceType === 'free' || draft.priceType === 'exchange' || priceMode === 'adoption') {
      setSelectedPromo('none');
      setShowFreeSecondaryPromo(false);
    }

    setStep(4);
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
      const errObj = err as { code?: string; message?: string } | null;
      console.error('Publish listing failed:', {
        code: errObj?.code,
        message: errObj?.message,
        error: err,
      });
      setCheckoutNotice('A apărut o eroare la salvarea anunțului. Te rugăm să încerci din nou.');
    } finally {
      setIsSubmittingStep4(false);
    }
  };

  const handlePublishFree = () => {
    if (!currentUser) {
      openAuthModal((user) => {
        void executePublishFree(user.id);
      });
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
      const errObj = err as { code?: string; message?: string } | null;
      console.error('Publish and pay failed:', {
        code: errObj?.code,
        message: errObj?.message,
        error: err,
      });
      setCheckoutNotice(
        'Eroare de conexiune la inițierea plății. Anunțul tău a fost salvat gratuit — poți reîncerca sau continua fără promovare.'
      );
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
      openAuthModal((user) => {
        void executePublishAndPay(user.id);
      });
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
                      ? 'border-[var(--primary)] bg-[var(--primary)] text-white shadow-sm'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--primary)]/50'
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
                      ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:border-[var(--primary)]/40'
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
            className={`min-h-[44px] w-full scroll-mt-24 rounded-xl border bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] ${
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
            placeholder={field.placeholder || ''}
            value={typeof val === 'string' || typeof val === 'number' ? String(val) : ''}
            onChange={(e) => setAttribute(field.key, e.target.value)}
            className={`min-h-[44px] w-full scroll-mt-24 rounded-xl border bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] ${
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

  if (publishedDone && publishedId) {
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

        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center shadow-sm sm:p-8">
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
              : `„${draft.title}” este acum ${categoryUx.audienceLabel.replace('…', '')} ${
                  draft.city === '__custom__' ? draft.customCity || draft.county : draft.city
                }, ${draft.county}.`}
          </p>

          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <Link
              href={`/anunt/${publishedSlug}-${publishedId}`}
              className="rounded-xl bg-[var(--primary)] px-6 py-3 text-sm font-bold text-white transition hover:bg-[var(--primary-hover)]"
            >
              Vezi anunțul publicat
            </Link>
            <Link
              href="/cont"
              className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-6 py-3 text-sm font-bold text-[var(--text)]"
            >
              Anunțurile mele
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-3 py-5 sm:px-6 sm:py-8">
      {/* Free Publishing Banner */}
      <div className="mb-4 flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-[11.5px] text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/70 dark:text-emerald-200 sm:gap-2.5 sm:px-4 sm:py-3 sm:text-sm">
        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300 sm:h-5 sm:w-5" />
        <p className="min-w-0 font-semibold leading-snug">
          Publicarea este 100% gratuită în toate categoriile.
        </p>
      </div>

      {/* Restored Draft Banner */}
      {draftRestored && (
        <div
          id="draft-restored-banner"
          className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--primary)]/30 bg-[var(--primary-soft)] px-3.5 py-2.5 text-xs text-[var(--text)]"
        >
          <span className="font-semibold">Am recuperat draftul tău salvat.</span>
          <button
            type="button"
            id="reset-draft-btn"
            onClick={handleResetDraft}
            className="rounded-lg bg-[var(--surface)] px-2.5 py-1 text-xs font-bold text-[var(--primary)] shadow-sm transition hover:bg-[var(--primary)] hover:text-white"
          >
            Începe un anunț nou
          </button>
        </div>
      )}

      {/* Header & Stepper */}
      <div className="mb-5">
        <h1 className="font-heading text-2xl font-extrabold text-[var(--text)]">
          Publică un anunț gratuit
        </h1>
        {currentUser?.accountType === 'business' && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--primary)]/25 bg-[var(--primary-soft)]/60 px-3.5 py-2.5 text-xs">
            <span className="inline-flex items-center gap-1.5 font-bold text-[var(--text)]">
              {draft.postAs === 'business' ? (
                <>
                  <Building2 className="h-4 w-4 text-[var(--primary)]" />
                  <span>
                    Postezi ca Firmă ({currentUser.businessProfile?.companyName || currentUser.name})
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
                className="rounded-lg bg-[var(--surface)] px-2.5 py-1 text-[11px] font-bold text-[var(--primary)] shadow-sm transition hover:bg-[var(--primary)] hover:text-white"
              >
                {draft.postAs === 'business'
                  ? 'Schimbă pe Persoană fizică'
                  : 'Revino la modul Firmă'}
              </button>
            )}
          </div>
        )}
        <div className="mt-4 grid grid-cols-1 gap-2 min-[360px]:grid-cols-2 sm:grid-cols-4">
          {(draft.categorySlug === 'locuri-de-munca'
            ? [
                { num: 1, label: 'Categorie & Rol' },
                { num: 2, label: 'Detalii job & Salariu' },
                { num: 3, label: 'Locație & Aplicare' },
                { num: 4, label: 'Publică / Promovează' },
              ]
            : [
                { num: 1, label: 'Poze & Categorie' },
                { num: 2, label: 'Detalii & Preț' },
                { num: 3, label: 'Locație & Contact' },
                { num: 4, label: 'Publică / Promovează' },
              ]
          ).map((s) => (
            <button
              key={s.num}
              type="button"
              onClick={() => {
                setStepError(null);
                if (s.num > 1 && uploadingFiles.length > 0) {
                  const msg = 'Se încarcă fotografiile… așteaptă câteva secunde.';
                  setStepError(msg);
                  showToast(msg);
                  return;
                }
                if (s.num === 4) {
                  handleContinueToStep4();
                  return;
                }
                if (s.num > 1 && !validateStep1()) {
                  setStep(1);
                  return;
                }
                if (s.num > 2 && !validateStep2()) {
                  setStep(2);
                  return;
                }
                setStep(s.num as 1 | 2 | 3 | 4);
              }}
              className={`min-h-[40px] rounded-xl px-2 py-2 text-center text-xs font-bold leading-snug transition ${
                step === s.num
                  ? 'bg-[var(--primary)] text-white shadow-sm'
                  : step > s.num
                  ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
                  : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text-subtle)]'
              }`}
            >
              {s.num}. {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Wizard Card */}
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm sm:p-6">
        {stepError && (
          <div className="mb-4 rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3.5 py-2.5 text-xs font-semibold text-[var(--danger)]">
            {stepError}
          </div>
        )}
        {profanityWarning && (
          <div className="mb-4 flex items-start justify-between gap-2 rounded-xl border border-[var(--warning)]/40 bg-[var(--warning-bg)] px-3.5 py-2.5 text-xs font-semibold text-[#92400E] dark:text-amber-200">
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

        {step === 1 && (
          <div className="space-y-5">
            {/* Photos */}
            <div>
              <label className="mb-2 block text-sm font-bold text-[var(--text)]">
                {categoryUx.photosSectionTitle} (prima poză va fi coperta)
              </label>
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-6 text-center transition ${
                  isDragging
                    ? 'border-[var(--primary)] bg-[var(--primary-soft)]'
                    : 'border-[var(--border)] bg-[var(--surface-muted)] hover:border-[var(--primary)]'
                }`}
              >
                <Camera className="h-7 w-7 text-[var(--primary)]" />
                <span className="mt-2 text-sm font-semibold text-[var(--text)]">
                  Adaugă poze de pe telefon sau computer (sau trage-le aici)
                </span>
                <span className="mt-0.5 text-xs text-[var(--text-subtle)]">
                  JPG, PNG, WebP · optimizare automată · maxim 8 fotografii (max 15 MB/poză)
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/*"
                  multiple
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>

              {isAndroid && (
                <label className="mt-2.5 flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--primary)]/40 bg-[var(--primary-soft)] px-4 py-2.5 text-sm font-bold text-[var(--primary)] transition hover:bg-[var(--primary)] hover:text-white">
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

              {(draft.images.length > 0 || uploadingFiles.length > 0) && (
                <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {draft.images.map((url, idx) => (
                    <div
                      key={`${idx}-${url.slice(-10)}`}
                      className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-[var(--border)]"
                    >
                      <img
                        src={(draft.imageThumbs && draft.imageThumbs[idx]) || url}
                        alt={`Fotografie produs ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                      {idx === 0 && (
                        <span className="absolute left-1 top-1 rounded bg-[var(--primary)] px-1.5 py-0.5 text-[10px] font-bold text-white">
                          Copertă
                        </span>
                      )}
                      <div className="absolute inset-x-1 bottom-1 flex items-center justify-between gap-1">
                        {idx > 0 && (
                          <button
                            type="button"
                            onClick={() => moveImageLeft(idx)}
                            className="rounded bg-black/65 px-1.5 py-0.5 text-[10px] text-white"
                          >
                            ←
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => removeImage(idx)}
                          aria-label="Șterge poza"
                          className="ml-auto rounded bg-[var(--danger)] p-1 text-white"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                  {uploadingFiles.map((item) => (
                    <div
                      key={item.id}
                      className="flex aspect-[4/3] flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--primary)]/50 bg-[var(--primary-soft)]/50 p-2 text-center"
                    >
                      <Loader2 className="h-4 w-4 animate-spin text-[var(--primary)]" />
                      <span className="line-clamp-2 text-[10px] font-semibold leading-tight text-[var(--primary)]">
                        Se optimizează și se încarcă...
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Title */}
            <div>
              <label htmlFor="pub-title" className="mb-1.5 block text-sm font-bold text-[var(--text)]">
                Titlu anunț *
              </label>
              <input
                id="pub-title"
                type="text"
                value={draft.title}
                onChange={(e) => {
                  updateDraft({ title: e.target.value });
                  clearFieldError('title');
                  if (stepError) setStepError(null);
                }}
                placeholder={categoryUx.titlePlaceholder}
                aria-invalid={Boolean(fieldErrors.title)}
                className={`min-h-[44px] w-full scroll-mt-24 rounded-xl border bg-[var(--surface-muted)] px-3.5 py-3 text-sm text-[var(--text)] ${
                  fieldErrors.title ? 'border-red-500 ring-2 ring-red-500/20' : 'border-[var(--border)]'
                }`}
              />
              {fieldErrors.title && (
                <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.title}</p>
              )}
            </div>

            {/* Smart Category + Subcategory Suggestion */}
            {titleSuggestion && (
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
                  className="rounded-lg bg-[var(--primary)] px-3 py-1 font-bold text-white transition hover:bg-[var(--primary-hover)]"
                >
                  Aplică
                </button>
              </div>
            )}

            {/* Quick Category Search */}
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--text-subtle)]">
                Caută categorie rapid
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-subtle)]" />
                <input
                  type="text"
                  value={catSearch}
                  onChange={(e) => setCatSearch(e.target.value)}
                  placeholder="Caută categorie, ex. telefoane, terenuri, electrician"
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] pl-9 pr-3 text-sm text-[var(--text)]"
                />
              </div>
              {catSearchResults.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {catSearchResults.map((res) => (
                    <button
                      key={`${res.categorySlug}-${res.subcategorySlug}`}
                      type="button"
                      onClick={() => {
                        selectCategoryAndSub(res.categorySlug, res.subcategorySlug);
                        setCatSearch('');
                      }}
                      className="rounded-full border border-[var(--primary)]/30 bg-[var(--primary-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--primary)] transition hover:bg-[var(--primary)] hover:text-white"
                    >
                      {res.categoryName} › {res.subcategoryName}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 2-Level Category -> Subcategory selector */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="pub-category" className="mb-1.5 block text-sm font-bold text-[var(--text)]">
                  1. Categorie *
                </label>
                <select
                  id="pub-category"
                  value={activeCategory.slug}
                  onChange={(e) => {
                    selectCategoryAndSub(e.target.value);
                    clearFieldError('category');
                  }}
                  aria-invalid={Boolean(fieldErrors.category)}
                  className={`min-h-[44px] w-full scroll-mt-24 rounded-xl border bg-[var(--surface-muted)] px-3.5 py-2.5 text-sm text-[var(--text)] ${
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
                  2. Subcategorie *
                </label>
                <select
                  id="pub-subcategory"
                  value={activeSubcategory.slug}
                  onChange={(e) => selectCategoryAndSub(activeCategory.slug, e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-sm text-[var(--text)]"
                >
                  {activeCategory.subcategories.map((sub) => (
                    <option key={sub.slug} value={sub.slug}>
                      {sub.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {draft.categorySlug === 'locuri-de-munca' && currentUser?.accountType !== 'business' && (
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
                  className="shrink-0 rounded-xl bg-[var(--primary)] px-3.5 py-2 text-xs font-bold text-white hover:bg-[var(--primary-hover)]"
                >
                  Treci la cont de firmă →
                </Link>
              </div>
            )}

            <button
              type="button"
              disabled={uploadingFiles.length > 0}
              onClick={() => {
                if (validateStep1()) setStep(2);
              }}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary)] py-3.5 text-sm font-bold text-white transition hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {uploadingFiles.length > 0 ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Se optimizează și se încarcă pozele...
                </>
              ) : (
                <>
                  {draft.categorySlug === 'locuri-de-munca'
                    ? 'Continuă la detalii job și salariu'
                    : 'Continuă la detalii și preț'}
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        )}

        {step === 2 && (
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
            {/* Adapted Price Section based on subcategory.priceMode */}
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
                            ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                            : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[var(--text)]">
                        Salariu de la
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={draft.salaryFrom}
                        onChange={(e) => {
                          updateDraft({ salaryFrom: e.target.value });
                          clearFieldError('salary');
                          if (stepError) setStepError(null);
                        }}
                        placeholder="ex. 4000"
                        className={`min-h-[44px] w-full rounded-xl border bg-[var(--surface-muted)] px-3 py-2 text-sm ${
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
                        min="0"
                        value={draft.salaryTo}
                        onChange={(e) => {
                          updateDraft({ salaryTo: e.target.value });
                          clearFieldError('salary');
                          if (stepError) setStepError(null);
                        }}
                        placeholder="ex. 6500"
                        className={`min-h-[44px] w-full rounded-xl border bg-[var(--surface-muted)] px-3 py-2 text-sm ${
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
                        className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-sm font-semibold"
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
                            ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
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
                        className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-sm text-[var(--text)]"
                      />
                    </div>
                  )}

                  {draft.priceType !== 'free' &&
                    draft.priceType !== 'on_request' &&
                    draft.priceType !== 'exchange' && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_110px]">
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
                          min="0"
                          value={draft.price}
                          onChange={(e) => {
                            updateDraft({ price: e.target.value });
                            clearFieldError('price');
                            if (stepError) setStepError(null);
                          }}
                          placeholder="ex. 2500"
                          aria-invalid={Boolean(fieldErrors.price)}
                          className={`min-h-[44px] w-full scroll-mt-24 rounded-xl border bg-[var(--surface-muted)] px-3.5 py-2.5 text-sm font-semibold text-[var(--text)] ${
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
                          className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2.5 text-sm font-semibold"
                        >
                          <option value="RON">RON</option>
                          <option value="EUR">EUR</option>
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Seller type per listing */}
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[var(--text)]">
                {categoryUx.sellerTypeSectionLabel}
              </label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'persoana_fizica' as SellerType, label: 'Persoană fizică' },
                  { id: 'firma' as SellerType, label: 'Firmă / PFA' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      if (currentUser?.accountType === 'business') {
                        handleSwitchPostAs(opt.id === 'firma' ? 'business' : 'individual');
                      } else {
                        updateDraft({ sellerType: opt.id });
                      }
                    }}
                    className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold transition ${
                      (currentUser?.accountType === 'business'
                        ? (draft.postAs === 'business' ? 'firma' : 'persoana_fizica') === opt.id
                        : draft.sellerType === opt.id)
                        ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                        : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Dynamic Subcategory Attributes */}
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-4">
              <p className="mb-3 text-xs font-bold uppercase tracking-wide text-[var(--primary)]">
                Detalii specifice pentru {activeSubcategory.name}
              </p>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                {activeSubcategory.attributes_schema.map((field) => renderDynamicField(field))}
              </div>
            </div>

            <div>
              <label htmlFor="pub-desc" className="mb-1.5 block text-sm font-bold text-[var(--text)]">
                Descriere
              </label>
              <textarea
                id="pub-desc"
                rows={4}
                value={draft.description}
                onChange={(e) => {
                  updateDraft({ description: e.target.value });
                  clearFieldError('description');
                  if (stepError) setStepError(null);
                }}
                placeholder={categoryUx.descriptionPlaceholder}
                className={`w-full scroll-mt-24 rounded-xl border bg-[var(--surface-muted)] p-3 text-sm text-[var(--text)] ${
                  fieldErrors.description
                    ? 'border-red-500 ring-2 ring-red-500/20'
                    : 'border-[var(--border)]'
                }`}
              />
              {fieldErrors.description && (
                <p className="mt-1 text-xs font-semibold text-red-600">{fieldErrors.description}</p>
              )}
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] px-4 py-3 text-sm font-bold text-[var(--text)]"
              >
                <ArrowLeft className="h-4 w-4" />
                Înapoi
              </button>
              <button
                type="button"
                disabled={uploadingFiles.length > 0}
                onClick={() => {
                  if (validateStep2()) setStep(3);
                }}
                className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-3 py-3 text-sm font-bold text-white transition hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {uploadingFiles.length > 0 ? (
                  <>
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                    <span>Se încarcă pozele...</span>
                  </>
                ) : (
                  <>
                    <span>Continuă la locație și contact</span>
                    <ArrowRight className="h-4 w-4 shrink-0" />
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            {/* Switch Firmă / Persoană fizică pentru conturile de firmă */}
            {currentUser?.accountType === 'business' && (
              <div className="space-y-2.5 rounded-2xl border border-[var(--primary)]/30 bg-[var(--primary-soft)]/50 p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-[var(--primary)]">
                  Cum vrei să publici acest anunț?
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    id="pub-post-as-business-btn"
                    onClick={() => handleSwitchPostAs('business')}
                    className={`flex min-h-[46px] items-center gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs font-bold transition ${
                      draft.postAs === 'business'
                        ? 'border-[var(--primary)] bg-[var(--primary)] text-white shadow-sm'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--primary)]'
                    }`}
                  >
                    <Building2 className="h-4 w-4 shrink-0" />
                    <span className="truncate">
                      Postează ca Firmă ({currentUser.businessProfile?.companyName || 'Firmă'})
                    </span>
                  </button>
                  <button
                    type="button"
                    id="pub-post-as-individual-btn"
                    onClick={() => handleSwitchPostAs('individual')}
                    className={`flex min-h-[46px] items-center gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs font-bold transition ${
                      draft.postAs === 'individual'
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-white shadow-sm'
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

            {/* Structured 3-field Romania Location */}
            <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/40 p-4">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[var(--primary)]" />
                <p className="text-sm font-bold text-[var(--text)]">Locație în România</p>
              </div>

              {/* 1. Județ */}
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

              {/* 2. Oraș / Sat / Sector */}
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
                  options={[
                    ...citiesInCounty.map((c) => ({ value: c.name, label: c.name })),
                    ...(draft.county !== 'București'
                      ? [{ value: '__custom__', label: 'Altă localitate / comună...' }]
                      : []),
                  ]}
                  onChange={(val) => updateDraft({ city: val })}
                />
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
                      className={`mt-2 min-h-[44px] w-full scroll-mt-24 rounded-xl border bg-[var(--surface)] px-3.5 py-2 text-sm ${
                        fieldErrors.customCity ? 'border-red-500 ring-2 ring-red-500/20' : 'border-[var(--border)]'
                      }`}
                    />
                    {fieldErrors.customCity && (
                      <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.customCity}</p>
                    )}
                  </div>
                )}
              </div>

              {/* 3. Adresă opțională */}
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
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--text)]"
                />
                <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
                  Opțional. Dacă o completezi, te ajută să poziționezi anunțul mai precis — implicit
                  pe hartă arătăm doar o zonă aproximativă (~700 m) pentru siguranța ta.
                </p>
              </div>

              {/* Approximate ~700m privacy toggle */}
              <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-xs font-semibold text-[var(--text)]">
                <input
                  type="checkbox"
                  checked={draft.approximateOnly}
                  onChange={(e) => updateDraft({ approximateOnly: e.target.checked })}
                  className="h-4 w-4 accent-[var(--primary)]"
                />
                <span>Arată doar zona aproximativă (~700 m) pe hartă (recomandat)</span>
              </label>

              <p className="text-[11px] text-[var(--text-subtle)]">
                Modificările de aici se aplică doar acestui anunț. Datele implicite se editează din{' '}
                <Link href="/cont?tab=setari" className="font-semibold text-[var(--primary)] hover:underline">
                  Cont → Setări
                </Link>
                .
              </p>
            </div>

            {/* Honest handover options */}
            {categoryUx.showCourierOption && (
              <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3.5">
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

            {/* Hidden Seller Profile (only when posting as individual) */}
            {currentUser?.accountType === 'business' && draft.postAs === 'business' ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 px-4 py-3 text-xs text-[var(--text-muted)]">
                <strong className="text-[var(--text)]">Anunț de firmă:</strong> Afișează denumirea și
                CUI-ul conform legislației ANPC / UE. Pentru un anunț personal punctual, comută mai
                sus pe „Postează ca Persoană fizică”.
              </div>
            ) : (
              <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/40 p-4">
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

            {/* Contact Name, Email, Phone & WhatsApp + Hide Phone option */}
            <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/40 p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="pub-contact-name" className="mb-1.5 block text-xs font-bold text-[var(--text)]">
                    {draft.postAs === 'business' && currentUser?.accountType === 'business'
                      ? 'Denumire firmă afișată'
                      : 'Nume afișat pe anunț'}
                  </label>
                  <input
                    id="pub-contact-name"
                    type="text"
                    value={draft.contactName}
                    onChange={(e) => updateDraft({ contactName: e.target.value })}
                    placeholder={
                      draft.postAs === 'business' && currentUser?.accountType === 'business'
                        ? 'ex. SC Exemplu SRL'
                        : 'ex. Andrei Popescu'
                    }
                    className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--text)]"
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
                    className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--text)]"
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
                      value={draft.phone}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateDraft({ phone: val });
                        clearFieldError('phone');
                        if (phoneError && isValidRomanianPhone(val)) {
                          setPhoneError(null);
                        }
                      }}
                      placeholder="07xx xxx xxx"
                      aria-invalid={Boolean(fieldErrors.phone || phoneError)}
                      className={`min-h-[44px] w-full scroll-mt-24 rounded-xl border bg-[var(--surface)] px-3.5 py-3 text-sm ${
                        fieldErrors.phone || phoneError
                          ? 'border-red-500 ring-2 ring-red-500/20'
                          : 'border-[var(--border)]'
                      }`}
                    />
                    {fieldErrors.phone && (
                      <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.phone}</p>
                    )}
                  </div>

                  <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[var(--text)]">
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
                        className={`min-h-[44px] w-full scroll-mt-24 rounded-xl border bg-[var(--surface)] px-3.5 py-3 text-sm ${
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

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] px-4 py-3 text-sm font-bold text-[var(--text)]"
              >
                <ArrowLeft className="h-4 w-4" />
                Înapoi
              </button>
              <button
                type="button"
                id="step3-next-btn"
                disabled={uploadingFiles.length > 0}
                onClick={handleContinueToStep4}
                className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-3 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {uploadingFiles.length > 0 ? (
                  <>
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                    <span>Se încarcă pozele...</span>
                  </>
                ) : (
                  <>
                    <span>Continuă</span>
                    <ArrowRight className="h-4 w-4 shrink-0" />
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {step === 4 && (() => {
          const finalCity =
            draft.city === '__custom__'
              ? draft.customCity.trim() || citiesInCounty[0]?.name || draft.county
              : draft.city;
          const numericPrice =
            priceMode === 'adoption' || draft.priceType === 'free'
              ? 0
              : priceMode === 'salary'
              ? Number(draft.salaryFrom || draft.salaryTo || 0)
              : Number(draft.price || 0);
          const packages = getPromotionPackagesForCategory(draft.categorySlug);
          const recommendation = getContextualPromoRecommendation(
            draft.categorySlug,
            draft.priceType,
            numericPrice
          );
          const chosenPkg = packages.find((p) => p.id === selectedPromo);
          const isFreeOrDonation = draft.priceType === 'free' || priceMode === 'adoption';

          const priceDisplay =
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
              : `${Number(draft.price || 0).toLocaleString('ro-RO')} ${draft.currency === 'EUR' ? '€' : 'lei'}${
                  priceMode === 'rent' ? '/lună' : priceMode === 'stay' ? '/noapte' : ''
                }`;

          return (
            <div className="space-y-5">
              <div>
                <h2 className="font-heading text-lg font-extrabold text-[var(--text)]">
                  Publică gratuit sau promovează
                </h2>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Verifică anunțul tău. Publicarea este 100% gratuită (fără verificare colet sau escrow); promovarea este opțională.
                </p>
              </div>

              {/* Mini-preview */}
              <div className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3">
                {draft.images[0] ? (
                  <img
                    src={draft.images[0]}
                    alt={draft.title || 'Previzualizare anunț'}
                    className="h-16 w-20 shrink-0 rounded-xl object-cover bg-[var(--surface)]"
                  />
                ) : (
                  <span className="flex h-16 w-20 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)]">
                    <CategoryIcon name={activeCategory.icon} className="h-6 w-6" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-heading text-sm font-bold text-[var(--text)]">
                    {draft.title || 'Anunț nou'}
                  </p>
                  <p className="truncate text-[11px] text-[var(--text-muted)]">
                    {activeCategory.name} › {activeSubcategory.name}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-subtle)]">
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span className="truncate">
                        {finalCity}, {draft.county}
                      </span>
                    </span>
                    {draft.priceType === 'exchange' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 font-heading text-xs font-extrabold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                        <ArrowLeftRight className="h-3.5 w-3.5" />
                        Schimb
                      </span>
                    ) : (
                      <span className="font-heading text-sm font-extrabold text-[var(--primary)]">
                        {priceDisplay}
                      </span>
                    )}
                  </div>
                  {draft.priceType === 'exchange' && draft.exchangeFor.trim() && (
                    <p className="mt-1 truncate text-[11px] text-[var(--text-muted)]">
                      Schimb cu: <span className="font-semibold text-[var(--text)]">{draft.exchangeFor.trim()}</span>
                    </p>
                  )}
                </div>
              </div>

              {/* Option 1: Free publishing */}
              <button
                type="button"
                id="promo-option-none"
                onClick={() => {
                  setSelectedPromo('none');
                  setCheckoutNotice(null);
                }}
                className={`w-full rounded-2xl border-2 p-4 text-left transition ${
                  selectedPromo === 'none'
                    ? 'border-[var(--primary)] bg-[var(--primary-soft)]/60 shadow-sm'
                    : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary)]/40'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                        selectedPromo === 'none'
                          ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                          : 'border-[var(--border)] bg-[var(--surface)]'
                      }`}
                    >
                      {selectedPromo === 'none' && <Check className="h-3 w-3" />}
                    </span>
                    <div>
                      <p className="font-heading text-sm font-bold text-[var(--text)]">
                        Publică gratuit · 0 lei
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        Valabil 30 de zile, fără comisioane, cu republicare gratuită după expirare.
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                    0 lei
                  </span>
                </div>
              </button>

              {/* Option 2: Contextual promotions */}
              {isFreeOrDonation && !showFreeSecondaryPromo ? (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/40 p-3.5">
                  <button
                    type="button"
                    onClick={() => setShowFreeSecondaryPromo(true)}
                    className="flex w-full items-center justify-between gap-2 text-left text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)]"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Sparkles className="h-4 w-4 text-[var(--accent)]" />
                      Opțional: vrei mai multă vizibilitate? Vezi pachetele de promovare
                    </span>
                    <span className="font-bold text-[var(--primary)]">Arată</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-[var(--accent)]/30 bg-[var(--accent-soft)]/50 p-3.5">
                    <div className="flex items-start gap-2.5">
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
                            setSelectedPromo(pkg.id);
                            setCheckoutNotice(null);
                          }}
                          className={`relative flex flex-col rounded-2xl border-2 p-3.5 text-left transition ${
                            isSelected
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)]/60 shadow-sm'
                              : isRecommended
                              ? 'border-[var(--accent)]/50 bg-[var(--surface)] hover:border-[var(--accent)]'
                              : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary)]/40'
                          }`}
                        >
                          {isRecommended && (
                            <span className="mb-2 inline-flex w-fit items-center rounded-full bg-[var(--accent)] px-2.5 py-0.5 text-[10px] font-bold text-white">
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
                </div>
              )}

              {selectedPromo !== 'none' && (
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
              )}

              {selectedPromo !== 'none' && (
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
                    <span>Plată securizată cu cardul prin Stripe</span>
                  </div>
                </div>
              )}

              {checkoutNotice && (
                <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <p>{checkoutNotice}</p>
                </div>
              )}

              <div className="space-y-2.5 pt-1">
                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    disabled={isSubmittingStep4}
                    className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] px-4 py-3 text-sm font-bold text-[var(--text)] disabled:opacity-50"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Înapoi
                  </button>

                  {selectedPromo === 'none' ? (
                    <button
                      type="button"
                      id="publish-final-btn"
                      onClick={handlePublishFree}
                      disabled={isSubmittingStep4}
                      className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--primary)] py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--primary-hover)] disabled:opacity-60"
                    >
                      {isSubmittingStep4 ? 'Se publică...' : 'Publică gratuit · 0 lei'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      id="publish-pay-btn"
                      onClick={handlePublishAndPay}
                      disabled={isSubmittingStep4}
                      className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isSubmittingStep4
                        ? 'Se pregătește plata...'
                        : `Publică și plătește ${chosenPkg?.priceRon ?? 0} lei`}
                    </button>
                  )}
                </div>

                {selectedPromo !== 'none' && (
                  <button
                    type="button"
                    onClick={handlePublishFree}
                    disabled={isSubmittingStep4}
                    className="w-full py-1.5 text-center text-xs font-semibold text-[var(--text-muted)] underline hover:text-[var(--text)] disabled:opacity-50"
                  >
                    Sau publică fără promovare (0 lei)
                  </button>
                )}
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
}
