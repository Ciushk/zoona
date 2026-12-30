'use client';

import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Camera,
  Check,
  Loader2,
  MapPin,
  Save,
  Star,
  Trash2,
  Truck,
} from 'lucide-react';
import { getCategoryUx } from '@/lib/category-ux';
import {
  CATEGORIES,
  getCategoryById,
  getCategoryBySlug,
  getSubcategoryBySlug,
  resolveListingCategory,
} from '@/lib/categories';
import { slugifyRo } from '@/lib/diacritics';
import {
  containsPhoneNumber,
  LISTING_PHONE_IN_TEXT_ERROR,
  PROFANITY_WARNING_TEXT,
  sanitizeProfanity,
} from '@/lib/content-safety';
import { fetchFirestoreListingById } from '@/lib/firestore-service';
import { deleteUploadedImages, uploadCompressedImage } from '@/lib/imageUpload';
import { auth, isFirebaseConfigured } from '@/lib/firebase';
import {
  getCitiesByCounty,
  ROMANIAN_COUNTIES,
} from '@/lib/locations';
import { resolveListingCoords } from '@/lib/localities-client';
import type {
  AttributeField,
  Currency,
  Listing,
  ListingCondition,
  ListingImage,
  PriceType,
} from '@/lib/types';
import { DeleteListingModal } from './DeleteListingModal';
import { isBusinessUser } from '@/lib/business-account';
import { normalizeListingWebsite, rememberListingWebsite, resolveListingWebsite } from '@/lib/listing-website';
import { PriceOnRequestSwitch } from './PriceOnRequestSwitch';
import { PriceEntryCollapse } from './PriceEntryCollapse';
import { LocationCombobox, useCountyCities } from './LocationCombobox';
import { useMarketplace } from './MarketplaceProvider';

const subscribeNoop = () => () => {};

interface EditListingClientProps {
  listingId: string;
  initialListing?: Listing | null;
}

const CONDITION_OPTIONS: { value: ListingCondition; label: string }[] = [
  { value: 'nou', label: 'Nou' },
  { value: 'ca_nou', label: 'Ca nou' },
  { value: 'folosit', label: 'Folosit' },
  { value: 'defect', label: 'Pentru piese' },
];

export function EditListingClient({ listingId, initialListing }: EditListingClientProps) {
  const router = useRouter();
  const isAndroid = useSyncExternalStore(
    subscribeNoop,
    () => /Android/i.test(navigator.userAgent),
    () => false
  );
  const {
    ready,
    currentUser,
    listings,
    updateListing,
    updateUserProfile,
    deleteListing,
    openAuthModal,
    showToast,
  } = useMarketplace();

  const [fetchedFullListing, setFetchedFullListing] = useState<Listing | null>(null);
  const contextListing = useMemo(
    () => listings.find((l) => l.id === listingId) || null,
    [listings, listingId]
  );

  const listing = useMemo(() => {
    const base = contextListing || fetchedFullListing || initialListing || null;
    if (!base) return null;
    const fullImagesSource =
      (fetchedFullListing?.images?.length ? fetchedFullListing.images : null) ||
      (initialListing?.images?.length ? initialListing.images : null) ||
      (contextListing?.images?.length ? contextListing.images : null) ||
      base.images;
    return {
      ...base,
      images: fullImagesSource,
    };
  }, [contextListing, fetchedFullListing, initialListing]);

  const needsFullFetch = Boolean(
    listing &&
      listing.images.length === 0 &&
      ((listing.imagesCount ?? 0) > 0 || Boolean(listing.thumbnailUrl))
  );

  useEffect(() => {
    if (!needsFullFetch || !listingId || fetchedFullListing) return;
    let active = true;
    fetchFirestoreListingById(listingId)
      .then((doc) => {
        if (active && doc) setFetchedFullListing(doc);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [needsFullFetch, listingId, fetchedFullListing]);

  const isOwner = Boolean(currentUser && listing && listing.user_id === currentUser.id);

  const [initializedId, setInitializedId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categorySlug, setCategorySlug] = useState('');
  const [subcategorySlug, setSubcategorySlug] = useState('');
  const [condition, setCondition] = useState<ListingCondition>('folosit');
  const [price, setPrice] = useState('');
  const [salaryFrom, setSalaryFrom] = useState('');
  const [salaryTo, setSalaryTo] = useState('');
  const [currency, setCurrency] = useState<Currency>('RON');
  const [priceType, setPriceType] = useState<PriceType>('fixed');
  const [exchangeFor, setExchangeFor] = useState('');
  const [shipsByCourier, setShipsByCourier] = useState(false);
  const [hasStock, setHasStock] = useState(false);
  const [stock, setStock] = useState('2');
  const [county, setCounty] = useState('Constanța');
  const [city, setCity] = useState('Constanța');
  const [streetAddress, setStreetAddress] = useState('');
  const [contactName, setContactName] = useState('');
  const [website, setWebsite] = useState('');
  const [websiteEdited, setWebsiteEdited] = useState(false);
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [hidePhone, setHidePhone] = useState(false);
  const [images, setImages] = useState<ListingImage[]>([]);
  const [attributes, setAttributes] = useState<
    Record<string, string | number | boolean | string[]>
  >({});

  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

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

  useEffect(() => {
    if (!listing || needsFullFetch || initializedId === listing.id) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const resolvedCat = resolveListingCategory(
        listing.category_id,
        listing.subcategorySlug || listing.subcategory
      );
      setInitializedId(listing.id);
      setTitle(listing.title || '');
      setDescription(listing.description || '');
      setCategorySlug(resolvedCat.categorySlug || listing.category_id || '');
      setSubcategorySlug(resolvedCat.subcategorySlug || listing.subcategorySlug || '');
      setCondition(listing.condition || 'folosit');
      setPrice(listing.price !== null && listing.price !== undefined ? String(listing.price) : '');
      setSalaryFrom(listing.salaryFrom !== undefined ? String(listing.salaryFrom) : '');
      setSalaryTo(listing.salaryTo !== undefined ? String(listing.salaryTo) : '');
      setCurrency(listing.currency || 'RON');
      setPriceType(listing.priceType || (listing.negotiable ? 'negotiable' : 'fixed'));
      setExchangeFor(listing.exchange_for || '');
      setShipsByCourier(Boolean(listing.ships_by_courier));
      const initialHasStock = typeof listing.stock === 'number' && listing.stock > 0;
      setHasStock(initialHasStock);
      setStock(initialHasStock ? String(listing.stock) : '2');
      setCounty(listing.county || 'Constanța');
      setCity(listing.city || 'Constanța');
      setStreetAddress(listing.streetAddress || '');
      setContactName(listing.contact_name || '');
      setWebsite(listing.website || '');
      setWebsiteEdited(false);
      setContactPhone(listing.contact_phone || '');
      setContactEmail(listing.contact_email || '');
      setWhatsapp(listing.whatsapp_phone || '');
      setHidePhone(Boolean(listing.hidePhone));
      setImages(listing.images || []);
      setAttributes({ ...(listing.attributes || {}) });
    });
    return () => {
      cancelled = true;
    };
  }, [listing, needsFullFetch, initializedId]);

  const activeCategory = useMemo(() => getCategoryBySlug(categorySlug), [categorySlug]);
  const activeSubcategory = useMemo(
    () =>
      activeCategory
        ? getSubcategoryBySlug(activeCategory.slug, subcategorySlug) || activeCategory.subcategories[0]
        : undefined,
    [activeCategory, subcategorySlug]
  );
  const isJobListing =
    categorySlug === 'locuri-de-munca' ||
    activeCategory?.slug === 'locuri-de-munca' ||
    listing?.category_id === 'locuri-de-munca' ||
    listing?.category_id === 'cat-munca';
  const categoryUx = useMemo(
    () => getCategoryUx(activeCategory?.slug || categorySlug, activeSubcategory?.slug || subcategorySlug),
    [activeCategory?.slug, categorySlug, activeSubcategory?.slug, subcategorySlug]
  );
  const rawPriceMode = activeSubcategory?.priceMode || 'sale';
  const priceMode =
    rawPriceMode === 'property_mixed'
      ? attributes.transaction_type === 'Închiriere'
        ? 'rent'
        : 'sale'
      : rawPriceMode;
  const canEditWebsite = Boolean(
    listing &&
    isBusinessUser(currentUser) &&
    (listing.sellerType === 'business' || (!listing.sellerType && listing.seller_type === 'firma'))
  );

  useEffect(() => {
    if (!listing || initializedId !== listing.id || !canEditWebsite || websiteEdited) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const next =
        listing.website !== undefined
          ? listing.website
          : resolveListingWebsite(currentUser, listings);
      setWebsite(next || '');
    });
    return () => {
      cancelled = true;
    };
  }, [listing?.id, listing?.website, initializedId, canEditWebsite, websiteEdited, currentUser, listings]); // eslint-disable-line react-hooks/exhaustive-deps

  const { cities: citiesInCounty, loading: citiesLoading } = useCountyCities(county);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0 || !listing) return;

    const remaining = Math.max(0, 8 - images.length);
    if (remaining === 0) {
      showToast('Poți încărca cel mult 8 fotografii pentru un anunț.');
      return;
    }

    const toUpload = files.slice(0, remaining);
    setUploadingPhotos(true);
    try {
      const uploaded: ListingImage[] = [];
      for (let i = 0; i < toUpload.length; i++) {
        const res = await uploadCompressedImage(toUpload[i], { kind: 'listing' });
        uploaded.push({
          id: `img-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
          listing_id: listing.id,
          url: res.fullUrl,
          thumbUrl: res.thumbUrl,
          position: images.length + i,
        });
      }
      setImages((prev) => [...prev, ...uploaded]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Nu am putut încărca fotografia.');
    } finally {
      setUploadingPhotos(false);
    }
  };

  const handleRemoveImage = (index: number) => {
    const removed = images[index];
    setImages((prev) =>
      prev
        .filter((_, idx) => idx !== index)
        .map((img, pos) => ({ ...img, position: pos }))
    );
    if (removed?.url) {
      deleteUploadedImages([removed.url]).catch(() => {});
    }
  };

  const handleMakePrimary = (index: number) => {
    if (index === 0) return;
    setImages((prev) => {
      const next = [...prev];
      const [picked] = next.splice(index, 1);
      if (picked) next.unshift(picked);
      return next.map((img, pos) => ({ ...img, position: pos }));
    });
  };

  const renderDynamicField = (field: AttributeField) => {
    if (field.conditionalOn) {
      const parentVal = attributes[field.conditionalOn.key];
      if (!field.conditionalOn.values.includes(String(parentVal || ''))) {
        return null;
      }
    }
    const val = attributes[field.key];
    const attrError = fieldErrors[`attr_${field.key}`];

    if (field.type === 'chips' && field.options && field.options.length > 0) {
      const currentStr = val !== undefined && val !== null ? String(val) : '';
      const opts =
        currentStr && !field.options.includes(currentStr)
          ? [...field.options, currentStr]
          : field.options;
      return (
        <div key={field.key} id={`edit-attr-${field.key}`} className="sm:col-span-2 scroll-mt-24">
          <label className="mb-1.5 block text-xs font-bold text-[var(--text-subtle)]">
            {field.label}
            {field.required ? ' *' : ''}
          </label>
          <div
            className={`flex flex-wrap gap-2 ${
              attrError ? 'rounded-2xl border border-red-500 p-2 ring-2 ring-red-500/20' : ''
            }`}
          >
            {opts.map((opt) => {
              const selected = currentStr === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    clearFieldError(`attr_${field.key}`);
                    setAttributes((prev) => ({
                      ...prev,
                      [field.key]: selected ? '' : opt,
                    }));
                  }}
                  className={`min-h-[42px] rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                    selected
                      ? 'border-[var(--primary)] bg-[var(--primary)] text-white shadow-sm'
                      : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)] hover:border-[var(--primary)]/50'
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

    if (field.type === 'multiselect' && field.options && field.options.length > 0) {
      const selectedArr = Array.isArray(val)
        ? (val as string[])
        : typeof val === 'string' && val.trim()
        ? val.split(',').map((s) => s.trim()).filter(Boolean)
        : [];
      const extraVals = selectedArr.filter((v) => !field.options!.includes(v));
      const opts = [...field.options, ...extraVals];
      return (
        <div key={field.key} id={`edit-attr-${field.key}`} className="sm:col-span-2 scroll-mt-24">
          <label className="mb-1.5 block text-xs font-bold text-[var(--text-subtle)]">
            {field.label}
            {field.required ? ' *' : ''}
          </label>
          <div
            className={`flex flex-wrap gap-2 ${
              attrError ? 'rounded-2xl border border-red-500 p-2 ring-2 ring-red-500/20' : ''
            }`}
          >
            {opts.map((opt) => {
              const active = selectedArr.includes(opt);
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    clearFieldError(`attr_${field.key}`);
                    const next = active
                      ? selectedArr.filter((v) => v !== opt)
                      : [...selectedArr, opt];
                    setAttributes((prev) => ({ ...prev, [field.key]: next }));
                  }}
                  className={`min-h-[42px] rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                    active
                      ? 'border-[var(--primary)] bg-[var(--primary)] text-white shadow-sm'
                      : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)] hover:border-[var(--primary)]/50'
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

    if (field.type === 'boolean') {
      return (
        <div key={field.key} id={`edit-attr-${field.key}`} className="scroll-mt-24">
          <label
            className={`flex cursor-pointer items-center gap-2.5 rounded-xl border bg-[var(--surface-muted)]/60 px-3.5 py-2.5 text-sm font-medium text-[var(--text)] ${
              attrError ? 'border-red-500 ring-2 ring-red-500/20' : 'border-[var(--border)]'
            }`}
          >
            <input
              type="checkbox"
              checked={Boolean(val)}
              onChange={(e) => {
                clearFieldError(`attr_${field.key}`);
                setAttributes((prev) => ({ ...prev, [field.key]: e.target.checked }));
              }}
              className="h-4 w-4 accent-[var(--primary)]"
            />
            <span>{field.label}</span>
          </label>
          {attrError && <p className="mt-1 text-xs font-medium text-red-600">{attrError}</p>}
        </div>
      );
    }

    if (field.type === 'select' && field.options && field.options.length > 0) {
      return (
        <div key={field.key} className="scroll-mt-24">
          <label className="mb-1.5 block text-xs font-bold text-[var(--text-subtle)]">
            {field.label}
            {field.required ? ' *' : ''}
          </label>
          <select
            id={`edit-attr-${field.key}`}
            value={val !== undefined && val !== null ? String(val) : ''}
            onChange={(e) => {
              clearFieldError(`attr_${field.key}`);
              setAttributes((prev) => ({ ...prev, [field.key]: e.target.value }));
            }}
            className={`h-11 w-full scroll-mt-24 rounded-xl border bg-[var(--surface-muted)] px-3 text-sm text-[var(--text)] ${
              attrError ? 'border-red-500 ring-2 ring-red-500/20' : 'border-[var(--border)]'
            }`}
          >
            <option value="">Selectează...</option>
            {(val !== undefined &&
            val !== null &&
            String(val) !== '' &&
            !field.options.includes(String(val))
              ? [...field.options, String(val)]
              : field.options
            ).map((opt) => (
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
        <label className="mb-1.5 block text-xs font-bold text-[var(--text-subtle)]">
          {field.label}
          {field.required ? ' *' : ''}
          {field.unit ? ` (${field.unit})` : ''}
        </label>
        <input
          id={`edit-attr-${field.key}`}
          type={field.type === 'number' || field.type === 'range' ? 'number' : 'text'}
          value={val !== undefined && val !== null ? String(val) : ''}
          onChange={(e) => {
            const raw = e.target.value;
            clearFieldError(`attr_${field.key}`);
            setAttributes((prev) => ({
              ...prev,
              [field.key]:
                field.type === 'number' || field.type === 'range'
                  ? raw === ''
                    ? ''
                    : Number(raw)
                  : raw,
            }));
          }}
          placeholder={field.placeholder || field.label}
          className={`h-11 w-full scroll-mt-24 rounded-xl border bg-[var(--surface-muted)] px-3.5 text-sm text-[var(--text)] ${
            attrError ? 'border-red-500 ring-2 ring-red-500/20' : 'border-[var(--border)]'
          }`}
        />
        {attrError && <p className="mt-1 text-xs font-medium text-red-600">{attrError}</p>}
      </div>
    );
  };

  if (!ready) {
    return (
      <div className="min-h-screen bg-[var(--bg)]">
        <div className="mx-auto max-w-4xl space-y-4 px-4 py-8">
          <div className="h-10 w-48 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
          <div className="h-44 animate-pulse rounded-2xl bg-[var(--surface-muted)]" />
          <div className="h-64 animate-pulse rounded-2xl bg-[var(--surface-muted)]" />
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="min-h-screen bg-[var(--bg)] px-4 py-16">
        <div className="mx-auto max-w-md rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center shadow-sm">
          <h1 className="font-heading text-lg font-extrabold text-[var(--text)]">
            Autentificare necesară
          </h1>
          <p className="mt-1.5 text-sm text-[var(--text-muted)]">
            Intră în contul tău Zoona pentru a edita acest anunț.
          </p>
          <button
            type="button"
            onClick={() => openAuthModal()}
            className="mt-4 rounded-xl bg-[var(--primary)] px-5 py-2.5 text-sm font-bold text-white"
          >
            Autentifică-te
          </button>
        </div>
      </div>
    );
  }

  if (!listing) {
    return (
      <div className="min-h-screen bg-[var(--bg)] px-4 py-16">
        <div className="mx-auto max-w-md rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center shadow-sm">
          <h1 className="font-heading text-lg font-extrabold text-[var(--text)]">
            Anunțul nu a fost găsit
          </h1>
          <p className="mt-1.5 text-sm text-[var(--text-muted)]">
            Este posibil să fi fost șters între timp.
          </p>
          <Link
            href="/cont"
            className="mt-4 inline-flex rounded-xl bg-[var(--primary)] px-5 py-2.5 text-sm font-bold text-white"
          >
            Înapoi la Anunțurile mele
          </Link>
        </div>
      </div>
    );
  }

  if (!isOwner) {
    return (
      <div className="min-h-screen bg-[var(--bg)] px-4 py-16">
        <div className="mx-auto max-w-md rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center shadow-sm">
          <h1 className="font-heading text-lg font-extrabold text-[var(--text)]">
            Nu poți edita acest anunț
          </h1>
          <p className="mt-1.5 text-sm text-[var(--text-muted)]">
            Doar autorul anunțului poate modifica sau șterge acest anunț.
          </p>
          <Link
            href={`/anunt/${listing.slug}-${listing.id}`}
            className="mt-4 inline-flex rounded-xl bg-[var(--primary)] px-5 py-2.5 text-sm font-bold text-white"
          >
            Înapoi la anunț
          </Link>
        </div>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedTitle = title.trim();
    const cleanedPhone = contactPhone.replace(/\s+/g, ' ').trim();
    const cleanedWhatsapp = whatsapp.replace(/\s+/g, ' ').trim();

    const errors: Record<string, string> = {};
    const errorIds: string[] = [];

    if (cleanedTitle.length < 3) {
      errors.title = 'Titlul trebuie să aibă cel puțin 3 caractere.';
      errorIds.push('edit-listing-title');
    } else if (containsPhoneNumber(cleanedTitle)) {
      errors.title = LISTING_PHONE_IN_TEXT_ERROR;
      errorIds.push('edit-listing-title');
    }

    if (containsPhoneNumber(description)) {
      errors.description = LISTING_PHONE_IN_TEXT_ERROR;
      errorIds.push('edit-listing-desc');
    }

    const isZeroPrice =
      priceMode === 'adoption' ||
      priceType === 'free' ||
      priceType === 'on_request';
    const isPriceRequired = !isZeroPrice && priceType !== 'exchange';

    if (priceMode === 'salary') {
      if (priceType !== 'negotiable' && !salaryFrom.trim() && !salaryTo.trim()) {
        errors.salary = 'Introdu salariul orientativ sau alege „Negociabil / Confidențial”.';
        errorIds.push('edit-listing-salary-section');
      }
    } else if (isPriceRequired) {
      const numPrice = Number(price);
      if (price.trim() === '' || Number.isNaN(numPrice) || numPrice <= 0) {
        errors.price = 'Introdu un preț valid sau alege altă opțiune (Gratuit / Schimb / Preț la cerere).';
        errorIds.push('edit-listing-price');
      }
    }

    for (const field of activeSubcategory?.attributes_schema ?? []) {
      if (!field.required) continue;
      if (field.conditionalOn) {
        const parentVal = attributes[field.conditionalOn.key];
        if (!field.conditionalOn.values.includes(String(parentVal || ''))) {
          continue;
        }
      }
      const val = attributes[field.key];
      const missing =
        val === undefined ||
        val === null ||
        val === '' ||
        (Array.isArray(val) && val.length === 0);
      if (missing) {
        errors[`attr_${field.key}`] = `Completează câmpul obligatoriu: „${field.label}”.`;
        errorIds.push(`edit-attr-${field.key}`);
      }
    }

    if (cleanedPhone && !/^(\+?4?0)?7\d{8}$/.test(cleanedPhone.replace(/\s+/g, ''))) {
      errors.phone = 'Introdu un număr de telefon românesc valid (07xx xxx xxx).';
      errorIds.push('edit-listing-phone');
    }

    if (cleanedWhatsapp && !/^(\+?4?0)?7\d{8}$/.test(cleanedWhatsapp.replace(/\s+/g, ''))) {
      errors.whatsapp = 'Introdu un număr de WhatsApp românesc valid (07xx xxx xxx).';
      errorIds.push('edit-listing-whatsapp');
    }

    if (canEditWebsite && website.trim() && !normalizeListingWebsite(website)) {
      errors.website = 'Introdu un site web valid (ex. https://www.firma.ro).';
      errorIds.push('edit-listing-website');
    }

    if (errorIds.length > 0) {
      setFieldErrors(errors);
      showToast(Object.values(errors)[0]);
      focusFirstError(errorIds);
      return;
    }

    const titleCheck = sanitizeProfanity(cleanedTitle);
    const descCheck = sanitizeProfanity(description.trim());
    const finalTitle = titleCheck.sanitized;
    const finalDescription = descCheck.sanitized;
    const hadProfanity = titleCheck.hadProfanity || descCheck.hadProfanity;
    if (titleCheck.hadProfanity) setTitle(finalTitle);
    if (descCheck.hadProfanity) setDescription(finalDescription);

    const parsedPrice =
      priceMode === 'salary'
        ? Number(salaryFrom || salaryTo || 0)
        : isZeroPrice
        ? 0
        : Number(price || 0);

    setSaving(true);
    try {
      const coords = await resolveListingCoords(county, city);
      const nextSlug = slugifyRo(finalTitle) || listing.slug;
      const mergedAttributes: Listing['attributes'] = { ...attributes };
      if (priceMode === 'salary') {
        if (salaryFrom.trim()) mergedAttributes.salary_from = Number(salaryFrom);
        else delete mergedAttributes.salary_from;
        if (salaryTo.trim()) mergedAttributes.salary_to = Number(salaryTo);
        else delete mergedAttributes.salary_to;
      }
      const nextShipsByCourier = categoryUx.showCourierOption ? shipsByCourier : false;
      const patch: Partial<Listing> = {
        title: finalTitle,
        slug: nextSlug,
        description: finalDescription,
        category_id: activeCategory?.id || listing.category_id,
        subcategorySlug: activeSubcategory?.slug || subcategorySlug || listing.subcategorySlug,
        ...(categoryUx.showGenericCondition ? { condition } : { condition: undefined }),
        price:
          priceMode === 'adoption' ||
          priceType === 'free' ||
          priceType === 'on_request'
            ? 0
            : Math.max(0, Number.isNaN(parsedPrice) ? 0 : parsedPrice),
        currency,
        priceType: priceMode === 'adoption' ? 'free' : priceType,
        exchange_for: priceType === 'exchange' ? exchangeFor.trim() || undefined : undefined,
        negotiable: priceType === 'negotiable',
        ships_by_courier: nextShipsByCourier,
        local_pickup_only: !nextShipsByCourier,
        ...(isJobListing
          ? {}
          : { stock: hasStock ? Math.max(1, Math.min(9999, Math.round(Number(stock) || 1))) : null }),
        county,
        city,
        streetAddress: streetAddress.trim() || undefined,
        lat: coords.lat,
        lng: coords.lng,
        contact_name: contactName.trim() || undefined,
        contact_phone: cleanedPhone || undefined,
        contact_email: contactEmail.trim() || undefined,
        whatsapp_phone: whatsapp.trim() || undefined,
        hidePhone,
        images: images.map((img, pos) => ({ ...img, position: pos })),
        attributes: mergedAttributes,
        ...(listing.status === 'rejected' ? { status: 'pending_review' } : {}),
      };

      const normalizedWebsite = canEditWebsite ? normalizeListingWebsite(website) || '' : '';
      const websiteChanged =
        canEditWebsite &&
        normalizedWebsite !== (listing.website || '');
      if (websiteChanged) {
        if (isFirebaseConfigured) {
          try {
            if (!auth?.currentUser) throw new Error('Autentificare necesară.');
            const token = await auth.currentUser.getIdToken();
            const res = await fetch(`/api/listings/${encodeURIComponent(listing.id)}/website`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ website: normalizedWebsite }),
            });
            if (!res.ok) {
              const data = (await res.json().catch(() => ({}))) as { error?: string };
              throw new Error(data.error || 'Nu am putut salva site-ul web.');
            }
          } catch (err) {
            showToast(err instanceof Error ? err.message : 'Nu am putut salva site-ul web.');
            return;
          }
        }
        patch.website = normalizedWebsite;
      }
      if (canEditWebsite && normalizedWebsite && currentUser) {
        rememberListingWebsite(currentUser.id, normalizedWebsite);
        const bp = currentUser.businessProfile;
        if (bp && !bp.website?.trim()) {
          try {
            await updateUserProfile({ businessProfile: { ...bp, website: normalizedWebsite } });
          } catch (profileErr) {
            console.warn('Non-critical website auto-save failed:', profileErr);
          }
        }
      }

      updateListing(listing.id, patch);

      if (listing.status === 'rejected' && isFirebaseConfigured && auth?.currentUser) {
        // Re-submitted rejected listing goes back to pending_review: notify the admin bot.
        const resubmittedId = listing.id;
        auth.currentUser
          .getIdToken()
          .then((token) =>
            fetch('/api/listings/review-notify', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ listingId: resubmittedId, source: 'resubmit_rejected' }),
              keepalive: true,
            })
          )
          .catch(() => {});
      }

      const finalNewPrice = patch.price ?? 0;
      if (
        listing.price > 0 &&
        finalNewPrice > 0 &&
        finalNewPrice < listing.price &&
        isFirebaseConfigured &&
        auth?.currentUser
      ) {
        auth.currentUser
          .getIdToken()
          .then((token) =>
            fetch(`/api/listings/${encodeURIComponent(listing.id)}/price-drop`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                oldPrice: listing.price,
                newPrice: finalNewPrice,
                currency,
                title: finalTitle,
                slug: nextSlug,
              }),
              keepalive: true,
            })
          )
          .catch(() => {});
      }

      showToast(hadProfanity ? PROFANITY_WARNING_TEXT : 'Anunțul a fost actualizat!');
      router.push(`/anunt/${nextSlug}-${listing.id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] pb-12">
      {/* Sticky full-screen top header */}
      <div className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => router.back()}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)] transition hover:border-[var(--primary)]"
              aria-label="Înapoi"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate font-heading text-base font-extrabold text-[var(--text)] sm:text-lg">
                Editează anunțul
              </h1>
              <p className="truncate text-xs text-[var(--text-muted)]">{listing.title}</p>
            </div>
          </div>
          <Link
            href={`/anunt/${listing.slug}-${listing.id}`}
            className="shrink-0 rounded-xl border border-[var(--border)] px-3 py-1.5 text-xs font-semibold text-[var(--text-muted)] hover:border-[var(--primary)] hover:text-[var(--text)]"
          >
            Vezi anunțul
          </Link>
        </div>
      </div>

      <form onSubmit={handleSave} className="mx-auto max-w-4xl space-y-5 px-4 pt-5">
        {/* 1. Fotografii */}
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-heading text-sm font-bold text-[var(--text)] sm:text-base">
                Fotografii ({images.length}/8)
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Prima imagine este fotografia principală a anunțului.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--primary-soft)] px-3.5 py-2 text-xs font-bold text-[var(--primary)] transition hover:bg-[var(--primary)] hover:text-white">
                {uploadingPhotos ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Camera className="h-4 w-4" />
                )}
                <span>{uploadingPhotos ? 'Se încarcă...' : 'Adaugă poze'}</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={uploadingPhotos || images.length >= 8}
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
              {isAndroid && (
                <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--primary)]/40 bg-[var(--surface)] px-3.5 py-2 text-xs font-bold text-[var(--primary)] transition hover:bg-[var(--primary)] hover:text-white">
                  <Camera className="h-4 w-4 shrink-0" />
                  <span>Fă o poză</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    disabled={uploadingPhotos || images.length >= 8}
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          </div>

          {images.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-muted)]/40 p-6 text-center text-xs text-[var(--text-muted)]">
              Nicio fotografie adăugată încă. Adaugă poze clare pentru a vinde mai rapid.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {images.map((img, idx) => (
                <div
                  key={img.id || `${img.url}-${idx}`}
                  className="group relative overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden">
                    <img
                      src={img.thumbUrl || img.url}
                      alt={img.alt || `Fotografie ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  {idx === 0 ? (
                    <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-[var(--primary)] px-2 py-0.5 text-[10px] font-bold text-white shadow">
                      <Star className="h-2.5 w-2.5 fill-current" />
                      Principală
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleMakePrimary(idx)}
                      className="absolute left-2 top-2 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-black/85"
                    >
                      Fă principală
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRemoveImage(idx)}
                    aria-label="Șterge fotografia"
                    className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white transition hover:bg-[var(--danger)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 2. Detalii principale */}
        <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
          <h2 className="font-heading text-sm font-bold text-[var(--text)] sm:text-base">
            {categoryUx.detailsSectionTitle}
          </h2>

          <div>
            <label htmlFor="edit-listing-title" className="mb-1.5 block text-xs font-bold text-[var(--text-subtle)]">
              Titlu anunț *
            </label>
            <input
              id="edit-listing-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                clearFieldError('title');
              }}
              placeholder={categoryUx.titlePlaceholder}
              aria-invalid={Boolean(fieldErrors.title)}
              className={`h-11 w-full scroll-mt-24 rounded-xl border bg-[var(--surface-muted)] px-3.5 text-sm text-[var(--text)] ${
                fieldErrors.title ? 'border-red-500 ring-2 ring-red-500/20' : 'border-[var(--border)]'
              }`}
            />
            {fieldErrors.title && (
              <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.title}</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-listing-cat" className="mb-1.5 block text-xs font-bold text-[var(--text-subtle)]">
                Categorie
              </label>
              <select
                id="edit-listing-cat"
                value={categorySlug}
                onChange={(e) => {
                  const nextCat = getCategoryBySlug(e.target.value);
                  setCategorySlug(e.target.value);
                  setSubcategorySlug(nextCat?.subcategories[0]?.slug || '');
                  if (
                    priceType === 'on_request' &&
                    (e.target.value === 'locuri-de-munca' || nextCat?.subcategories[0]?.priceMode === 'salary')
                  ) {
                    setPriceType('negotiable');
                  }
                }}
                className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-sm font-medium text-[var(--text)]"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="edit-listing-subcat" className="mb-1.5 block text-xs font-bold text-[var(--text-subtle)]">
                Subcategorie
              </label>
              <select
                id="edit-listing-subcat"
                value={activeSubcategory?.slug || subcategorySlug}
                onChange={(e) => {
                  setSubcategorySlug(e.target.value);
                  if (
                    priceType === 'on_request' &&
                    activeCategory?.subcategories.find((s) => s.slug === e.target.value)?.priceMode === 'salary'
                  ) {
                    setPriceType('negotiable');
                  }
                }}
                className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-sm font-medium text-[var(--text)]"
              >
                {(activeCategory?.subcategories || []).map((sub) => (
                  <option key={sub.slug} value={sub.slug}>
                    {sub.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {categoryUx.showGenericCondition && (
            <div>
              <span className="mb-1.5 block text-xs font-bold text-[var(--text-subtle)]">Stare</span>
              <div className="flex flex-wrap gap-2">
                {CONDITION_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setCondition(opt.value)}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition ${
                      condition === opt.value
                        ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                        : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)]'
                    }`}
                  >
                    {condition === opt.value && <Check className="h-3.5 w-3.5" />}
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label htmlFor="edit-listing-desc" className="mb-1.5 block text-xs font-bold text-[var(--text-subtle)]">
              Descriere
            </label>
            <textarea
              id="edit-listing-desc"
              rows={5}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                clearFieldError('description');
              }}
              placeholder={categoryUx.descriptionPlaceholder}
              className={`w-full scroll-mt-24 rounded-xl border bg-[var(--surface-muted)] p-3.5 text-sm text-[var(--text)] ${
                fieldErrors.description
                  ? 'border-red-500 ring-2 ring-red-500/20'
                  : 'border-[var(--border)]'
              }`}
            />
            {fieldErrors.description && (
              <p className="mt-1 text-xs font-semibold text-red-600">{fieldErrors.description}</p>
            )}
          </div>
        </section>

        {/* 3. Preț / Salariu / Tarif */}
        <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
          <h2 className="font-heading text-sm font-bold text-[var(--text)] sm:text-base">
            {categoryUx.priceSectionTitle}
          </h2>

          {priceMode === 'adoption' ? (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              Anunțurile de adopție se publică gratuit. Nu este nevoie să introduci un preț.
            </div>
          ) : priceMode === 'salary' ? (
            <div id="edit-listing-salary-section" className="space-y-3 scroll-mt-24">
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'fixed' as PriceType, label: 'Interval salarial' },
                  { id: 'negotiable' as PriceType, label: 'Negociabil / Confidențial' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setPriceType(opt.id);
                      clearFieldError('salary');
                    }}
                    className={`min-h-[38px] rounded-xl border px-3.5 text-xs font-bold transition ${
                      priceType === opt.id
                        ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                        : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="edit-salary-from" className="mb-1.5 block text-xs font-bold text-[var(--text-subtle)]">
                    Salariu de la
                  </label>
                  <input
                    id="edit-salary-from"
                    type="number"
                    min={0}
                    value={salaryFrom}
                    onChange={(e) => {
                      setSalaryFrom(e.target.value);
                      clearFieldError('salary');
                    }}
                    placeholder="ex. 4500"
                    className={`h-11 w-full rounded-xl border bg-[var(--surface-muted)] px-3.5 text-sm text-[var(--text)] ${
                      fieldErrors.salary ? 'border-red-500 ring-2 ring-red-500/20' : 'border-[var(--border)]'
                    }`}
                  />
                </div>
                <div>
                  <label htmlFor="edit-salary-to" className="mb-1.5 block text-xs font-bold text-[var(--text-subtle)]">
                    Până la
                  </label>
                  <input
                    id="edit-salary-to"
                    type="number"
                    min={0}
                    value={salaryTo}
                    onChange={(e) => {
                      setSalaryTo(e.target.value);
                      clearFieldError('salary');
                    }}
                    placeholder="ex. 6500"
                    className={`h-11 w-full rounded-xl border bg-[var(--surface-muted)] px-3.5 text-sm text-[var(--text)] ${
                      fieldErrors.salary ? 'border-red-500 ring-2 ring-red-500/20' : 'border-[var(--border)]'
                    }`}
                  />
                </div>
                <div>
                  <label htmlFor="edit-listing-currency" className="mb-1.5 block text-xs font-bold text-[var(--text-subtle)]">
                    Monedă
                  </label>
                  <select
                    id="edit-listing-currency"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as Currency)}
                    className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-sm font-semibold text-[var(--text)]"
                  >
                    <option value="RON">RON (lei)</option>
                    <option value="EUR">EUR (€)</option>
                  </select>
                </div>
              </div>
              {fieldErrors.salary && (
                <p className="text-xs font-medium text-red-600">{fieldErrors.salary}</p>
              )}
            </div>
          ) : (
            <>
              <PriceEntryCollapse collapsed={priceType === 'on_request'} className="space-y-4">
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
                  ] as { id: PriceType; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setPriceType(opt.id);
                      if (opt.id === 'free') setPrice('0');
                      clearFieldError('price');
                    }}
                    className={`min-h-[38px] rounded-xl border px-3.5 text-xs font-bold transition ${
                      priceType === opt.id
                        ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                        : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {priceType === 'exchange' && (
                <div>
                  <label htmlFor="edit-listing-exchange-for" className="mb-1.5 block text-xs font-bold text-[var(--text-subtle)]">
                    Cu ce ai dori să schimbi? <span className="font-normal">(opțional)</span>
                  </label>
                  <input
                    id="edit-listing-exchange-for"
                    type="text"
                    maxLength={120}
                    value={exchangeFor}
                    onChange={(e) => setExchangeFor(e.target.value)}
                    placeholder="Ex: alt telefon, bicicletă, laptop sau diferență"
                    className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 text-sm text-[var(--text)]"
                  />
                </div>
              )}

              {priceType !== 'free' && (
                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label htmlFor="edit-listing-price" className="mb-1.5 block text-xs font-bold text-[var(--text-subtle)]">
                      {priceMode === 'rent'
                        ? 'Chirie / lună'
                        : priceMode === 'stay'
                        ? 'Preț / noapte'
                        : priceMode === 'service'
                        ? 'Tarif orientativ'
                        : priceType === 'exchange'
                        ? 'Preț orientativ (opțional, lasă 0 dacă e doar schimb)'
                        : 'Preț'}
                    </label>
                    <input
                      id="edit-listing-price"
                    disabled={priceType === 'on_request'}
                      type="number"
                      min={0}
                      step="any"
                      value={price}
                      onChange={(e) => {
                        setPrice(e.target.value);
                        clearFieldError('price');
                      }}
                      aria-invalid={Boolean(fieldErrors.price)}
                      className={`h-11 w-full scroll-mt-24 rounded-xl border bg-[var(--surface-muted)] px-3.5 text-sm text-[var(--text)] ${
                        fieldErrors.price ? 'border-red-500 ring-2 ring-red-500/20' : 'border-[var(--border)]'
                      }`}
                    />
                    {fieldErrors.price && (
                      <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.price}</p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="edit-listing-currency" className="mb-1.5 block text-xs font-bold text-[var(--text-subtle)]">
                      Monedă
                    </label>
                    <select
                      id="edit-listing-currency"
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value as Currency)}
                      className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-sm font-semibold text-[var(--text)]"
                    >
                      <option value="RON">RON (lei)</option>
                      <option value="EUR">EUR (€)</option>
                    </select>
                  </div>
                </div>
              )}
              </PriceEntryCollapse>
            </>
          )}

          {!isJobListing && priceMode !== 'salary' && priceMode !== 'adoption' && !(activeSubcategory && activeSubcategory.attributes_schema.length > 0) && (
            <div className="border-t border-[var(--border)] pt-4">
              <PriceOnRequestSwitch
                id="edit-price-on-request"
                priceType={priceType}
                price={price}
                priceMode={rawPriceMode}
                fallbackPriceType="fixed"
                onChange={(next) => {
                  setPriceType(next.priceType);
                  setPrice(next.price);
                  clearFieldError('price');
                }}
              />
            </div>
          )}

          {categoryUx.showCourierOption && !isJobListing && (
            <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-[var(--text)]">
              <input
                type="checkbox"
                checked={shipsByCourier}
                onChange={(e) => setShipsByCourier(e.target.checked)}
                className="h-4 w-4 accent-[var(--primary)]"
              />
              <Truck className="h-4 w-4 text-[var(--primary)]" />
              <span>{categoryUx.courierOptionLabel}</span>
            </label>
          )}
        </section>

        {/* 4. Detalii specifice subcategorie */}
        {activeSubcategory && activeSubcategory.attributes_schema.length > 0 && (
          <section className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
            <h2 className="font-heading text-sm font-bold text-[var(--text)] sm:text-base">
              Detalii specifice ({activeSubcategory.name})
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {activeSubcategory.attributes_schema.map((field) => renderDynamicField(field))}
            </div>

          {/* Preț la cerere */}
          {!isJobListing && priceMode !== 'salary' && priceMode !== 'adoption' && (
            <div className="border-t border-[var(--border)] pt-4">
              <PriceOnRequestSwitch
                id="edit-price-on-request"
                priceType={priceType}
                price={price}
                priceMode={rawPriceMode}
                fallbackPriceType="fixed"
                onChange={(next) => {
                  setPriceType(next.priceType);
                  setPrice(next.price);
                  clearFieldError('price');
                }}
              />
            </div>
          )}

          {/* Stoc disponibil */}
          {!isJobListing && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3.5">
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <div>
                <span className="block text-sm font-semibold text-[var(--text)]">
                  Am mai multe bucăți (stoc)
                </span>
                <span className="block text-xs text-[var(--text-muted)]">
                  Stocul scade automat când marchezi bucăți vândute.
                </span>
              </div>
              <input
                type="checkbox"
                checked={hasStock}
                onChange={(e) => setHasStock(e.target.checked)}
                className="h-4 w-4 accent-[var(--primary)]"
              />
            </label>
            {hasStock && (
              <div className="mt-3 flex items-center gap-3">
                <label
                  htmlFor="edit-listing-stock"
                  className="text-xs font-semibold text-[var(--text-muted)]"
                >
                  Stoc disponibil (buc.)
                </label>
                <input
                  id="edit-listing-stock"
                  type="number"
                  min={1}
                  max={9999}
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  className="w-28 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm font-semibold text-[var(--text)] outline-none focus:border-[var(--primary)]"
                />
              </div>
            )}
          </div>
          )}
          </section>
        )}

        {/* 5. Locație & Contact */}
        <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-[var(--primary)]" />
            <h2 className="font-heading text-sm font-bold text-[var(--text)] sm:text-base">
              Locație și date de contact
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-listing-county" className="mb-1.5 block text-xs font-bold text-[var(--text-subtle)]">
                Județ
              </label>
              <LocationCombobox
                id="edit-listing-county"
                title="Alege județul"
                value={county}
                placeholder="Alege județul..."
                searchPlaceholder="Caută județul..."
                options={ROMANIAN_COUNTIES.map((c) => ({ value: c, label: c }))}
                onChange={(nextCounty) => {
                  setCounty(nextCounty);
                  const first = getCitiesByCounty(nextCounty)[0];
                  setCity(first?.name || nextCounty);
                }}
                triggerClassName="bg-[var(--surface-muted)]"
              />
            </div>

            <div>
              <label htmlFor="edit-listing-city" className="mb-1.5 block text-xs font-bold text-[var(--text-subtle)]">
                Oraș / Sat / Sector
              </label>
              <LocationCombobox
                id="edit-listing-city"
                title={`Alege orașul / satul (${county})`}
                value={city}
                placeholder="Alege orașul / satul..."
                searchPlaceholder="Caută oraș, comună sau sat..."
                loading={citiesLoading}
                options={citiesInCounty.map((c) => ({ value: c.name, label: c.name }))}
                onChange={(val) => setCity(val)}
                triggerClassName="bg-[var(--surface-muted)]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="edit-listing-street" className="mb-1.5 block text-xs font-bold text-[var(--text-subtle)]">
              Stradă / Zonă (opțional)
            </label>
            <input
              id="edit-listing-street"
              type="text"
              value={streetAddress}
              onChange={(e) => setStreetAddress(e.target.value)}
              placeholder="ex. Zona Centru"
              className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 text-sm text-[var(--text)]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-listing-contact-name" className="mb-1.5 block text-xs font-bold text-[var(--text-subtle)]">
                Nume de contact
              </label>
              <input
                id="edit-listing-contact-name"
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 text-sm text-[var(--text)]"
              />
            </div>

            <div>
              <label htmlFor="edit-listing-phone" className="mb-1.5 block text-xs font-bold text-[var(--text-subtle)]">
                Telefon de contact
              </label>
              <input
                id="edit-listing-phone"
                type="tel"
                value={contactPhone}
                onChange={(e) => {
                  setContactPhone(e.target.value);
                  clearFieldError('phone');
                }}
                placeholder="07xx xxx xxx"
                aria-invalid={Boolean(fieldErrors.phone)}
                className={`h-11 w-full scroll-mt-24 rounded-xl border bg-[var(--surface-muted)] px-3.5 text-sm text-[var(--text)] ${
                  fieldErrors.phone ? 'border-red-500 ring-2 ring-red-500/20' : 'border-[var(--border)]'
                }`}
              />
              {fieldErrors.phone && (
                <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.phone}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-listing-email" className="mb-1.5 block text-xs font-bold text-[var(--text-subtle)]">
                Email de contact
              </label>
              <input
                id="edit-listing-email"
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 text-sm text-[var(--text)]"
              />
            </div>

            <div>
              <label htmlFor="edit-listing-whatsapp" className="mb-1.5 block text-xs font-bold text-[var(--text-subtle)]">
                WhatsApp (opțional)
              </label>
              <input
                id="edit-listing-whatsapp"
                type="tel"
                value={whatsapp}
                onChange={(e) => {
                  setWhatsapp(e.target.value);
                  clearFieldError('whatsapp');
                }}
                placeholder="07xx xxx xxx"
                aria-invalid={Boolean(fieldErrors.whatsapp)}
                className={`h-11 w-full scroll-mt-24 rounded-xl border bg-[var(--surface-muted)] px-3.5 text-sm text-[var(--text)] ${
                  fieldErrors.whatsapp ? 'border-red-500 ring-2 ring-red-500/20' : 'border-[var(--border)]'
                }`}
              />
              {fieldErrors.whatsapp && (
                <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.whatsapp}</p>
              )}
            </div>
          </div>

          {canEditWebsite && (
            <div>
              <label htmlFor="edit-listing-website" className="mb-1.5 block text-xs font-bold text-[var(--text-subtle)]">
                Site web (opțional)
              </label>
              <input
                id="edit-listing-website"
                type="text"
                inputMode="url"
                autoComplete="url"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                maxLength={2048}
                value={website}
                onChange={(e) => {
                  setWebsiteEdited(true);
                  setWebsite(e.target.value);
                  clearFieldError('website');
                }}
                placeholder="www.firma.ro"
                aria-invalid={Boolean(fieldErrors.website)}
                aria-describedby={fieldErrors.website ? 'edit-listing-website-error' : undefined}
                className={`h-12 w-full scroll-mt-24 rounded-xl border bg-[var(--surface-muted)] px-3.5 text-base text-[var(--text)] outline-none focus:border-[var(--primary)] ${fieldErrors.website ? 'border-red-500 ring-2 ring-red-500/20' : 'border-[var(--border)]'}`}
              />
              {fieldErrors.website && (
                <p id="edit-listing-website-error" className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                  {fieldErrors.website}
                </p>
              )}
            </div>
          )}

          <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[var(--text-muted)]">
            <input
              type="checkbox"
              checked={hidePhone}
              onChange={(e) => setHidePhone(e.target.checked)}
              className="h-4 w-4 accent-[var(--primary)]"
            />
            <span>Ascunde numărul de telefon (contact doar prin mesaje Zoona)</span>
          </label>
        </section>

        {/* Bottom Actions: Salvează & Șterge anunțul */}
        <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            id="edit-listing-delete-btn"
            onClick={() => setDeleteModalOpen(true)}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-bg)] px-5 py-3 text-sm font-bold text-[var(--danger)] transition hover:bg-[var(--danger)] hover:text-white"
          >
            <Trash2 className="h-4 w-4" />
            <span>Șterge anunțul</span>
          </button>

          <button
            type="submit"
            id="edit-listing-save-btn"
            disabled={saving || uploadingPhotos}
            className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--primary-hover)] disabled:opacity-60 sm:flex-none sm:min-w-[200px]"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? 'Se salvează...' : 'Salvează'}</span>
          </button>
        </div>
      </form>

      <DeleteListingModal
        open={deleteModalOpen}
        listingTitle={listing.title}
        onCancel={() => setDeleteModalOpen(false)}
        onConfirm={() => {
          deleteListing(listing.id);
          setDeleteModalOpen(false);
          router.push('/cont');
        }}
      />
    </div>
  );
}
