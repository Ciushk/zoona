'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  EyeOff,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Truck,
} from 'lucide-react';
import {
  CATEGORIES,
  getCategoryBySlug,
  getSubcategoryBySlug,
  suggestCategoryFromTitle,
} from '@/lib/categories';
import { normalizeRo, slugifyRo } from '@/lib/diacritics';
import {
  findCityByNameOrSlug,
  getCitiesByCounty,
  resolveCityCoords,
  ROMANIAN_COUNTIES,
} from '@/lib/locations';
import { getPromotionPackagesForCategory } from '@/lib/pricing';
import type {
  AttributeField,
  Currency,
  ListingCondition,
  PriceType,
  SellerType,
} from '@/lib/types';
import { useMarketplace } from './MarketplaceProvider';

const DRAFT_KEY = 'zoona_publish_draft_v2';

type AttributeValue = string | number | boolean | string[];

interface DraftData {
  title: string;
  categorySlug: string;
  subcategorySlug: string;
  isAccessory: boolean;
  images: string[];
  condition: ListingCondition;
  sellerType: SellerType;
  price: string;
  priceType: PriceType;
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
}

function isValidRomanianPhone(raw: string): boolean {
  const digits = raw.replace(/[\s.-]/g, '');
  return /^07\d{8}$/.test(digits);
}

export function PublishWizardClient() {
  const { currentUser, openAuthModal, addListing, selectedCity, showToast } = useMarketplace();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [publishedId, setPublishedId] = useState<string | null>(null);
  const [publishedSlug, setPublishedSlug] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [catSearch, setCatSearch] = useState('');
  const [countyFilter, setCountyFilter] = useState('');
  const [stepError, setStepError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);

  const initialCityObj = findCityByNameOrSlug(selectedCity);
  const [draft, setDraft] = useState<DraftData>({
    title: '',
    categorySlug: 'electronice-telefoane',
    subcategorySlug: 'telefoane',
    isAccessory: false,
    images: [],
    condition: 'ca_nou',
    sellerType: 'persoana_fizica',
    price: '',
    priceType: 'negotiable',
    salaryFrom: '',
    salaryTo: '',
    currency: 'RON',
    description: '',
    attributes: {},
    county: initialCityObj?.county || 'Constanța',
    city: initialCityObj?.name || 'Constanța',
    customCity: '',
    streetAddress: '',
    approximateOnly: true,
    shipsByCourier: false,
    phone: '',
    whatsappSameAsPhone: true,
    whatsappPhone: '',
    hidePhone: false,
  });

  useEffect(() => {
    let hasSavedLocation = false;
    let hasSavedPhone = false;
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<DraftData>;
        hasSavedLocation = Boolean(parsed.county && parsed.city);
        hasSavedPhone = Boolean(parsed.phone);
        setDraft((prev) => ({ ...prev, ...parsed }));
      }
    } catch {
      // ignore
    } finally {
      if (!hasSavedLocation) {
        const headerCityObj =
          selectedCity && selectedCity !== 'Toată țara'
            ? findCityByNameOrSlug(selectedCity)
            : undefined;
        const fallbackCityObj =
          headerCityObj ||
          (currentUser?.city ? findCityByNameOrSlug(currentUser.city) : undefined);
        if (fallbackCityObj) {
          setDraft((prev) => ({
            ...prev,
            county: fallbackCityObj.county,
            city: fallbackCityObj.name,
          }));
        }
      }
      if (!hasSavedPhone && currentUser?.phone) {
        setDraft((prev) => ({ ...prev, phone: currentUser.phone }));
      }
      setHydrated(true);
    }
  }, [currentUser?.city, currentUser?.phone, selectedCity]);

  useEffect(() => {
    if (!hydrated) return;
    if (currentUser?.phone && !draft.phone) {
      setDraft((prev) => (prev.phone ? prev : { ...prev, phone: currentUser.phone }));
    }
  }, [hydrated, currentUser?.phone, draft.phone]);

  useEffect(() => {
    if (!hydrated || publishedId) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // ignore quota
    }
  }, [draft, hydrated, publishedId]);

  const activeCategory = getCategoryBySlug(draft.categorySlug) || CATEGORIES[2];
  const activeSubcategory =
    getSubcategoryBySlug(activeCategory.slug, draft.subcategorySlug) ||
    activeCategory.subcategories[0];

  const priceMode = activeSubcategory.priceMode || 'sale';

  const titleSuggestion = useMemo(() => {
    if (draft.title.trim().length < 10) return null;
    const s = suggestCategoryFromTitle(draft.title);
    if (
      s &&
      (s.categorySlug !== draft.categorySlug || s.subcategorySlug !== activeSubcategory.slug)
    ) {
      return s;
    }
    return null;
  }, [draft.title, draft.categorySlug, activeSubcategory.slug]);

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

  const filteredCounties = useMemo(() => {
    const q = normalizeRo(countyFilter);
    if (!q) return ROMANIAN_COUNTIES;
    return ROMANIAN_COUNTIES.filter((c) => normalizeRo(c).includes(q));
  }, [countyFilter]);

  const citiesInCounty = useMemo(
    () => getCitiesByCounty(draft.county),
    [draft.county]
  );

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

    updateDraft({
      categorySlug: cat.slug,
      subcategorySlug: sub.slug,
      isAccessory: sub.slug === 'accesorii-telefoane' || sub.slug === 'accesorii-auto' || sub.slug === 'accesorii-animale',
      priceType: defaultPriceType,
      attributes: {},
    });
    setStepError(null);
  };

  const setAttribute = (key: string, value: AttributeValue) => {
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

  const processImageFiles = (files: File[]) => {
    files
      .filter((f) => f.type.startsWith('image/'))
      .slice(0, Math.max(0, 8 - draft.images.length))
      .forEach((file) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            setDraft((prev) => ({
              ...prev,
              images: [...prev.images, reader.result as string].slice(0, 8),
            }));
          }
        };
        reader.readAsDataURL(file);
      });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    processImageFiles(Array.from(e.target.files || []));
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragging(false);
    processImageFiles(Array.from(e.dataTransfer.files || []));
  };

  const moveImageLeft = (idx: number) => {
    if (idx === 0) return;
    const next = [...draft.images];
    [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
    updateDraft({ images: next });
  };

  const removeImage = (idx: number) => {
    updateDraft({ images: draft.images.filter((_, i) => i !== idx) });
  };

  const validateStep1 = (): boolean => {
    if (draft.title.trim().length < 5) {
      setStepError('Scrie un titlu clar de cel puțin 5 caractere.');
      return false;
    }
    setStepError(null);
    return true;
  };

  const validateStep2 = (): boolean => {
    if (priceMode === 'salary') {
      if (draft.priceType !== 'negotiable' && !draft.salaryFrom && !draft.salaryTo) {
        setStepError('Introdu salariul orientativ sau alege „Negociabil / Confidențial”.');
        return false;
      }
    } else if (priceMode !== 'adoption' && draft.priceType !== 'free' && draft.priceType !== 'on_request' && draft.priceType !== 'exchange') {
      if (!draft.price || Number(draft.price) <= 0) {
        setStepError('Introdu un preț valid sau alege altă opțiune (Gratuit / Schimb).');
        return false;
      }
    }

    for (const field of activeSubcategory.attributes_schema) {
      if (!field.required) continue;
      const val = draft.attributes[field.key];
      const missing =
        val === undefined ||
        val === '' ||
        (Array.isArray(val) && val.length === 0);
      if (missing) {
        setStepError(`Completează câmpul obligatoriu: „${field.label}”.`);
        return false;
      }
    }
    setStepError(null);
    return true;
  };

  const finalizePublish = (ownerId: string) => {
    const finalCity =
      draft.city === '__custom__'
        ? draft.customCity.trim() || citiesInCounty[0]?.name || draft.county
        : draft.city;
    const coords = resolveCityCoords(draft.county, finalCity);
    const slug = slugifyRo(draft.title) || 'anunt-nou';

    const numericPrice =
      priceMode === 'adoption' || draft.priceType === 'free'
        ? 0
        : priceMode === 'salary'
        ? Number(draft.salaryFrom || draft.salaryTo || 0)
        : Number(draft.price || 0);

    const created = addListing({
      user_id: ownerId,
      category_id: activeCategory.id,
      subcategory: activeSubcategory.slug,
      subcategorySlug: activeSubcategory.slug,
      title: draft.title.trim(),
      slug,
      description:
        draft.description.trim() ||
        'Produs îngrijit, disponibil pentru predare personală pe Zoona.',
      price: numericPrice,
      currency: draft.currency,
      priceType: draft.priceType,
      salaryFrom: draft.salaryFrom ? Number(draft.salaryFrom) : undefined,
      salaryTo: draft.salaryTo ? Number(draft.salaryTo) : undefined,
      negotiable: draft.priceType === 'negotiable',
      condition: draft.condition,
      seller_type: draft.sellerType,
      is_accessory: draft.isAccessory,
      attributes: draft.attributes,
      county: draft.county,
      city: finalCity,
      streetAddress: draft.streetAddress.trim() || undefined,
      showExactAddress: !draft.approximateOnly,
      lat: coords.lat,
      lng: coords.lng,
      local_pickup_only: !draft.shipsByCourier,
      ships_by_courier: draft.shipsByCourier,
      contact_phone: draft.hidePhone ? undefined : draft.phone.trim() || undefined,
      whatsapp_phone: draft.hidePhone
        ? undefined
        : (draft.whatsappSameAsPhone ? draft.phone : draft.whatsappPhone).trim() || undefined,
      hidePhone: draft.hidePhone,
      status: 'active',
      promoted_until: null,
      promotion_tier: 'none',
      market_price_hint: null,
      images: (draft.images.length ? draft.images : ['/images/iphone_14_pro.jpg']).map(
        (url, i) => ({
          id: `img-new-${Date.now()}-${i}`,
          listing_id: 'temp',
          url,
          alt: draft.title,
          position: i,
        })
      ),
    });
    localStorage.removeItem(DRAFT_KEY);
    setPublishedId(created.id);
    setPublishedSlug(created.slug);
    showToast('Anunțul tău a fost publicat gratuit pe Zoona!');
  };

  const handlePublishClick = () => {
    if (!validateStep1()) {
      setStep(1);
      return;
    }
    if (!validateStep2()) {
      setStep(2);
      return;
    }

    if (draft.city === '__custom__' && !draft.customCity.trim()) {
      setPhoneError('Introdu numele localității sau alege un oraș din listă.');
      return;
    }

    if (!draft.hidePhone) {
      const callVal = draft.phone.trim();
      const waVal = (draft.whatsappSameAsPhone ? draft.phone : draft.whatsappPhone).trim();

      if (!callVal && !waVal) {
        setPhoneError(
          'Introdu cel puțin un număr pentru apeluri/WhatsApp sau bifează „Ascunde telefonul”.'
        );
        showToast('Completează un număr de contact sau ascunde telefonul.');
        return;
      }
      if ((callVal && !isValidRomanianPhone(callVal)) || (waVal && !isValidRomanianPhone(waVal))) {
        setPhoneError(
          'Numărul de telefon / WhatsApp trebuie să fie în format românesc valid (07xx xxx xxx).'
        );
        showToast('Verifică formatul numărului de telefon (07xx xxx xxx).');
        return;
      }
    }
    setPhoneError(null);

    if (!currentUser) {
      openAuthModal((user) => {
        finalizePublish(user.id);
      });
      return;
    }
    finalizePublish(currentUser.id);
  };

  const renderDynamicField = (field: AttributeField) => {
    const val = draft.attributes[field.key];

    if (field.type === 'chips' && field.options) {
      return (
        <div key={field.key} className="sm:col-span-2">
          <label className="mb-1.5 block text-xs font-bold text-[var(--text)]">
            {field.label}
            {field.required ? ' *' : ''}
          </label>
          <div className="flex flex-wrap gap-2">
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
        </div>
      );
    }

    if (field.type === 'multiselect' && field.options) {
      const selectedArr = Array.isArray(val) ? (val as string[]) : [];
      return (
        <div key={field.key} className="sm:col-span-2">
          <label className="mb-1.5 block text-xs font-bold text-[var(--text)]">
            {field.label}
            {field.required ? ' *' : ''}
          </label>
          <div className="flex flex-wrap gap-2">
            {field.options.map((opt) => {
              const active = selectedArr.includes(opt);
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => toggleMultiselectOption(field.key, opt)}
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
        </div>
      );
    }

    if (field.type === 'boolean') {
      return (
        <div key={field.key} className="sm:col-span-2">
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm font-medium text-[var(--text)]">
            <input
              type="checkbox"
              checked={Boolean(val)}
              onChange={(e) => setAttribute(field.key, e.target.checked)}
              className="h-4 w-4 accent-[var(--primary)]"
            />
            <span>{field.label}</span>
          </label>
        </div>
      );
    }

    if (field.type === 'select') {
      return (
        <div key={field.key}>
          <label className="mb-1 block text-xs font-bold text-[var(--text)]">
            {field.label}
            {field.required ? ' *' : ''}
          </label>
          <select
            value={typeof val === 'string' ? val : ''}
            onChange={(e) => setAttribute(field.key, e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)]"
          >
            <option value="">Selectează</option>
            {field.options?.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>
      );
    }

    return (
      <div key={field.key}>
        <label className="mb-1 block text-xs font-bold text-[var(--text)]">
          {field.label}
          {field.required ? ' *' : ''}
        </label>
        <div className="relative flex items-center">
          <input
            type={field.type === 'number' ? 'number' : 'text'}
            placeholder={field.placeholder || ''}
            value={typeof val === 'string' || typeof val === 'number' ? String(val) : ''}
            onChange={(e) => setAttribute(field.key, e.target.value)}
            className={`min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] ${
              field.unit ? 'pr-14' : ''
            }`}
          />
          {field.unit && (
            <span className="pointer-events-none absolute right-3 text-xs font-bold text-[var(--text-subtle)]">
              {field.unit}
            </span>
          )}
        </div>
      </div>
    );
  };

  if (publishedId) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-8 sm:py-12">
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center shadow-sm sm:p-8">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--success-bg)] text-[var(--success)]">
            <CheckCircle2 className="h-8 w-8" />
          </span>
          <h1 className="mt-4 font-heading text-2xl font-extrabold text-[var(--text)]">
            Anunțul tău este live gratuit!
          </h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            „{draft.title}” este acum vizibil pentru cumpărătorii din {draft.city}, {draft.county}.
          </p>

          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <Link
              href={`/anunt/${publishedSlug}-${publishedId}`}
              className="rounded-xl bg-[var(--primary)] px-6 py-3 text-sm font-bold text-white transition hover:bg-[var(--primary-hover)]"
            >
              Vezi anunțul publicat
            </Link>
            <Link
              href="/"
              className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-6 py-3 text-sm font-bold text-[var(--text)]"
            >
              Înapoi acasă
            </Link>
          </div>
        </div>

        <div className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[var(--accent)]" />
            <div>
              <h2 className="font-heading text-base font-bold text-[var(--text)]">
                Vrei să vinzi mai repede? (Opțional)
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Promovarea nu este obligatorie. Anunțul tău rămâne gratuit oricum.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {getPromotionPackagesForCategory(draft.categorySlug).map((pkg) => (
              <div
                key={pkg.id}
                className={`flex flex-col rounded-2xl border p-4 ${
                  pkg.highlighted
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                    : 'border-[var(--border)] bg-[var(--surface-muted)]/50'
                }`}
              >
                <p className="font-heading text-sm font-bold text-[var(--text)]">{pkg.shortName}</p>
                <p className="mt-1 font-heading text-2xl font-extrabold text-[var(--text)]">
                  {pkg.priceRon} <span className="text-xs font-medium text-[var(--text-muted)]">lei</span>
                </p>
                <p className="mt-1 flex-1 text-xs text-[var(--text-muted)]">{pkg.tagline}</p>
                <Link
                  href={`/promoveaza/${publishedId}?pachet=${pkg.id}`}
                  className="mt-3 block rounded-xl bg-[var(--accent)] py-2 text-center text-xs font-bold text-white transition hover:bg-[var(--accent-hover)]"
                >
                  Alege
                </Link>
              </div>
            ))}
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
        <p className="truncate whitespace-nowrap font-semibold">
          Publicarea este 100% gratuită în toate categoriile.
        </p>
      </div>

      {/* Header & Stepper */}
      <div className="mb-5">
        <h1 className="font-heading text-2xl font-extrabold text-[var(--text)]">
          Publică un anunț gratuit
        </h1>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {[
            { num: 1, label: 'Poze & Categorie' },
            { num: 2, label: 'Detalii & Preț' },
            { num: 3, label: 'Locație & Contact' },
          ].map((s) => (
            <button
              key={s.num}
              type="button"
              onClick={() => {
                setStepError(null);
                setStep(s.num as 1 | 2 | 3);
              }}
              className={`rounded-xl px-2 py-2.5 text-center text-xs font-bold transition ${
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

        {step === 1 && (
          <div className="space-y-5">
            {/* Photos */}
            <div>
              <label className="mb-2 block text-sm font-bold text-[var(--text)]">
                Poze produs (prima poză va fi coperta)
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
                  JPG/PNG · maxim 8 fotografii
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>

              {draft.images.length > 0 && (
                <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {draft.images.map((url, idx) => (
                    <div
                      key={`${idx}-${url.slice(-10)}`}
                      className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-[var(--border)]"
                    >
                      <img
                        src={url}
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
                  if (stepError) setStepError(null);
                }}
                placeholder="ex. iPhone 14 Pro 256 GB, VW Golf 7, Apartament 2 camere"
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-3 text-sm text-[var(--text)]"
              />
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
                  onChange={(e) => selectCategoryAndSub(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-sm text-[var(--text)]"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.slug}>
                      {cat.name}
                    </option>
                  ))}
                </select>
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

            <button
              type="button"
              onClick={() => {
                if (validateStep1()) setStep(2);
              }}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary)] py-3.5 text-sm font-bold text-white transition hover:bg-[var(--primary-hover)]"
            >
              Continuă la detalii și preț
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            {/* Adapted Price Section based on subcategory.priceMode */}
            <div className="space-y-3">
              {priceMode === 'adoption' ? (
                <div className="rounded-2xl border border-[var(--success)]/30 bg-[var(--success-bg)] p-3.5 text-xs font-semibold text-[#065F46]">
                  Adopțiile responsabile pe Zoona sunt gratuite (0 lei).
                </div>
              ) : priceMode === 'salary' ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    {[
                      { id: 'fixed' as PriceType, label: 'Salariu fix / interval' },
                      { id: 'negotiable' as PriceType, label: 'Negociabil / Confidențial' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updateDraft({ priceType: opt.id })}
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
                        onChange={(e) => updateDraft({ salaryFrom: e.target.value })}
                        placeholder="ex. 4000"
                        className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-sm"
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
                        onChange={(e) => updateDraft({ salaryTo: e.target.value })}
                        placeholder="ex. 6500"
                        className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-sm"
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
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        { id: 'negotiable', label: priceMode === 'rent' ? 'Chirie negociabilă' : 'Negociabil' },
                        { id: 'fixed', label: 'Preț fix' },
                        ...(priceMode === 'sale' || priceMode === 'sale_or_free'
                          ? [
                              { id: 'free' as PriceType, label: 'Gratuit' },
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
                            ...(opt.id === 'free' ? { price: '0' } : {}),
                          });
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

                  {draft.priceType !== 'free' && draft.priceType !== 'on_request' && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_110px]">
                      <div>
                        <label htmlFor="pub-price" className="mb-1.5 block text-sm font-bold text-[var(--text)]">
                          {priceMode === 'rent'
                            ? 'Chirie / lună *'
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
                            if (stepError) setStepError(null);
                          }}
                          placeholder="ex. 2500"
                          className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-sm font-semibold text-[var(--text)]"
                        />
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
                Tip vânzător pentru acest anunț
              </label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'persoana_fizica' as SellerType, label: 'Persoană fizică' },
                  { id: 'firma' as SellerType, label: 'Firmă / PFA' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateDraft({ sellerType: opt.id })}
                    className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold transition ${
                      draft.sellerType === opt.id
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
                onChange={(e) => updateDraft({ description: e.target.value })}
                placeholder="Menționează starea reală, accesoriile incluse și detalii utile..."
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-sm text-[var(--text)]"
              />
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
                onClick={() => {
                  if (validateStep2()) setStep(3);
                }}
                className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--primary)] py-3 text-sm font-bold text-white"
              >
                Continuă la locație și contact
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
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
                <input
                  type="text"
                  value={countyFilter}
                  onChange={(e) => setCountyFilter(e.target.value)}
                  placeholder="Filtrează județ (ex. Constanta, Bucuresti, Cluj)..."
                  className="mb-1.5 min-h-[40px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--text)]"
                />
                <select
                  id="pub-county"
                  value={draft.county}
                  onChange={(e) => {
                    const nextCounty = e.target.value;
                    const nextCities = getCitiesByCounty(nextCounty);
                    updateDraft({
                      county: nextCounty,
                      city: nextCities[0]?.name || nextCounty,
                      customCity: '',
                    });
                    setCountyFilter('');
                  }}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm font-medium text-[var(--text)]"
                >
                  {filteredCounties.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              {/* 2. Oraș / Sector */}
              <div>
                <label htmlFor="pub-city" className="mb-1 block text-xs font-bold text-[var(--text)]">
                  2. {draft.county === 'București' ? 'Sector *' : 'Oraș / Localitate *'}
                </label>
                <select
                  id="pub-city"
                  value={draft.city}
                  onChange={(e) => updateDraft({ city: e.target.value })}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm font-medium text-[var(--text)]"
                >
                  {citiesInCounty.map((c) => (
                    <option key={c.slug} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                  {draft.county !== 'București' && (
                    <option value="__custom__">Altă localitate / comună...</option>
                  )}
                </select>
                {draft.city === '__custom__' && (
                  <input
                    type="text"
                    value={draft.customCity}
                    onChange={(e) => updateDraft({ customCity: e.target.value })}
                    placeholder="Scrie numele localității / comunei"
                    className="mt-2 min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-sm"
                  />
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
            </div>

            {/* Honest handover options */}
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
                  Trimit și prin curier (la înțelegere între părți)
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Zoona nu are contract cu curieri și nu oferă plată escrow integrată.
                </p>
              </div>
            </label>

            {/* Contact Phone & WhatsApp + Hide Phone option */}
            <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/40 p-4">
              <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--text)]">
                <input
                  type="checkbox"
                  checked={draft.hidePhone}
                  onChange={(e) => {
                    updateDraft({ hidePhone: e.target.checked });
                    if (e.target.checked) setPhoneError(null);
                  }}
                  className="h-4 w-4 accent-[var(--primary)]"
                />
                <EyeOff className="h-4 w-4 text-[var(--text-muted)]" />
                <span>Ascunde numărul de telefon — contact doar prin chat Zoona</span>
              </label>

              {!draft.hidePhone && (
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
                        if (phoneError && isValidRomanianPhone(val)) {
                          setPhoneError(null);
                        }
                      }}
                      placeholder="07xx xxx xxx"
                      aria-invalid={Boolean(phoneError)}
                      className={`min-h-[44px] w-full rounded-xl border bg-[var(--surface)] px-3.5 py-3 text-sm ${
                        phoneError ? 'border-[var(--danger)]' : 'border-[var(--border)]'
                      }`}
                    />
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
                          if (phoneError && isValidRomanianPhone(val)) {
                            setPhoneError(null);
                          }
                        }}
                        placeholder="07xx xxx xxx"
                        className={`min-h-[44px] w-full rounded-xl border bg-[var(--surface)] px-3.5 py-3 text-sm ${
                          phoneError ? 'border-[var(--danger)]' : 'border-[var(--border)]'
                        }`}
                      />
                    </div>
                  )}

                  <p className="text-[11px] text-[var(--text-muted)]">
                    Completează cel puțin un număr (pentru apeluri și/sau WhatsApp) ca să poți fi contactat.
                  </p>
                </>
              )}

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
                id="publish-final-btn"
                onClick={handlePublishClick}
                className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--accent-hover)]"
              >
                Publică gratuit
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
