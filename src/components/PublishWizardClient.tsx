'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  MapPin,
  ShieldCheck,
  Sparkles,
  Trash2,
  Truck,
} from 'lucide-react';
import { CATEGORIES, getCategoryBySlug } from '@/lib/categories';
import { normalizeRo, slugifyRo } from '@/lib/diacritics';
import { findCityByNameOrSlug, ROMANIAN_CITIES } from '@/lib/locations';
import { PROMOTION_PACKAGES } from '@/lib/pricing';
import type { Currency, ListingCondition, SellerType } from '@/lib/types';
import { useMarketplace } from './MarketplaceProvider';

const DRAFT_KEY = 'zoona_publish_draft_v1';

interface DraftData {
  title: string;
  categorySlug: string;
  isAccessory: boolean;
  images: string[];
  condition: ListingCondition;
  sellerType: SellerType;
  price: string;
  currency: Currency;
  negotiable: boolean;
  description: string;
  attributes: Record<string, string>;
  city: string;
  neighborhood: string;
  shipsByCourier: boolean;
  phone: string;
  whatsappSameAsPhone: boolean;
  whatsappPhone: string;
}

function isValidRomanianPhone(raw: string): boolean {
  const digits = raw.replace(/[\s.-]/g, '');
  return /^07\d{8}$/.test(digits);
}

function suggestCategoryFromTitle(title: string): string | null {
  const n = normalizeRo(title);
  if (/(iphone|samsung|xiaomi|telefon|macbook|laptop|xbox|playstation|consola|husa)/.test(n)) {
    return 'electronice-telefoane';
  }
  if (/(golf|polo|duster|bmw|audi|skoda|masina|auto|moto|seat)/.test(n)) return 'auto-moto';
  if (/(apartament|garsoniera|casa|chirie|teren|camere)/.test(n)) return 'imobiliare';
  if (/(canapea|espressor|mobila|masa|scaun|frigider|masina de spalat)/.test(n)) return 'casa-gradina';
  if (/(jante|anvelope|piese|cauciuc)/.test(n)) return 'piese-accesorii';
  if (/(bicicleta|mtb|trotineta|fitness|camping)/.test(n)) return 'sport-timp-liber';
  if (/(carucior|patut|bebelus|copil|jucarie)/.test(n)) return 'mama-copil';
  if (/(angajam|job|salariu|sofer|tehnician)/.test(n)) return 'locuri-de-munca';
  return null;
}

export function PublishWizardClient() {
  const { currentUser, openAuthModal, addListing, selectedCity, showToast } = useMarketplace();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [publishedId, setPublishedId] = useState<string | null>(null);
  const [publishedSlug, setPublishedSlug] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [phoneError, setPhoneError] = useState<string | null>(null);

  const [draft, setDraft] = useState<DraftData>({
    title: '',
    categorySlug: 'electronice-telefoane',
    isAccessory: false,
    images: [],
    condition: 'ca_nou',
    sellerType: 'persoana_fizica',
    price: '',
    currency: 'RON',
    negotiable: true,
    description: '',
    attributes: {},
    city: selectedCity || 'Constanța',
    neighborhood: '',
    shipsByCourier: false,
    phone: '',
    whatsappSameAsPhone: true,
    whatsappPhone: '',
  });

  // Load saved draft from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<DraftData>;
        setDraft((prev) => ({ ...prev, ...parsed }));
      }
    } catch {
      // ignore
    } finally {
      setHydrated(true);
    }
  }, []);

  // Auto-save draft
  useEffect(() => {
    if (!hydrated || publishedId) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // ignore quota
    }
  }, [draft, hydrated, publishedId]);

  const activeCategory = getCategoryBySlug(draft.categorySlug) || CATEGORIES[2];
  const suggestedCatSlug = suggestCategoryFromTitle(draft.title);
  const suggestedCat =
    suggestedCatSlug && suggestedCatSlug !== draft.categorySlug
      ? getCategoryBySlug(suggestedCatSlug)
      : null;

  const updateDraft = (patch: Partial<DraftData>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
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

  const finalizePublish = (ownerId: string) => {
    const cityObj = findCityByNameOrSlug(draft.city) || ROMANIAN_CITIES[0];
    const slug = slugifyRo(draft.title) || 'anunt-nou';
    const created = addListing({
      user_id: ownerId,
      category_id: activeCategory.id,
      subcategory: draft.isAccessory ? 'accesorii-telefoane' : activeCategory.subcategories?.[0]?.slug,
      title: draft.title.trim(),
      slug,
      description: draft.description.trim() || 'Produs îngrijit, disponibil pentru predare personală în zona specificată.',
      price: Number(draft.price) || 100,
      currency: draft.currency,
      negotiable: draft.negotiable,
      condition: draft.condition,
      seller_type: draft.sellerType,
      is_accessory: draft.isAccessory,
      attributes: draft.attributes,
      county: cityObj.county,
      city: cityObj.name,
      neighborhood: draft.neighborhood.trim() || undefined,
      lat: cityObj.lat,
      lng: cityObj.lng,
      local_pickup_only: !draft.shipsByCourier,
      ships_by_courier: draft.shipsByCourier,
      contact_phone: draft.phone.trim() || undefined,
      whatsapp_phone: (draft.whatsappSameAsPhone ? draft.phone : draft.whatsappPhone).trim() || undefined,
      status: 'active',
      promoted_until: null,
      promotion_tier: 'none',
      market_price_hint: null,
      images: (draft.images.length ? draft.images : ['/images/iphone_14_pro.jpg']).map((url, i) => ({
        id: `img-new-${Date.now()}-${i}`,
        listing_id: 'temp',
        url,
        alt: draft.title,
        position: i,
      })),
    });
    localStorage.removeItem(DRAFT_KEY);
    setPublishedId(created.id);
    setPublishedSlug(created.slug);
    showToast('Anunțul tău a fost publicat gratuit pe Zoona!');
  };

  const handlePublishClick = () => {
    if (!draft.title.trim() || !draft.price) {
      showToast('Completează titlul și prețul înainte de publicare.');
      setStep(!draft.title.trim() ? 1 : 2);
      return;
    }

    const callVal = draft.phone.trim();
    const waVal = (draft.whatsappSameAsPhone ? draft.phone : draft.whatsappPhone).trim();

    if (!callVal && !waVal) {
      setPhoneError('Introdu cel puțin un număr de telefon pentru apeluri sau WhatsApp (ex. 0722 123 456).');
      showToast('Completează un număr de telefon sau WhatsApp valid.');
      setStep(3);
      return;
    }
    if ((callVal && !isValidRomanianPhone(callVal)) || (waVal && !isValidRomanianPhone(waVal))) {
      setPhoneError('Numărul de telefon / WhatsApp trebuie să fie în format românesc valid (07xx xxx xxx).');
      showToast('Verifică formatul numărului de telefon (07xx xxx xxx).');
      setStep(3);
      return;
    }
    setPhoneError(null);

    // ONLY ask for login at final publish click, NEVER on entry!
    if (!currentUser) {
      openAuthModal((user) => {
        finalizePublish(user.id);
      });
      return;
    }
    finalizePublish(currentUser.id);
  };

  // Confirmation screen + optional promotion offer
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
            „{draft.title}” este acum vizibil pentru cumpărătorii din {draft.city}.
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
              Nu acum, rămâne gratuit
            </Link>
          </div>
        </div>

        {/* Strictly optional promotion offer AFTER publishing */}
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {PROMOTION_PACKAGES.map((pkg) => (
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
      <div className="mb-4 flex items-center gap-2.5 rounded-2xl border border-[var(--success)]/30 bg-[var(--success-bg)] px-4 py-3 text-sm text-[#065F46]">
        <ShieldCheck className="h-5 w-5 shrink-0 text-[var(--success)]" />
        <p className="font-semibold">
          Publicarea este 100% gratuită în toate categoriile. Draftul se salvează automat.
        </p>
      </div>

      {/* Header & Stepper */}
      <div className="mb-5">
        <h1 className="font-heading text-2xl font-extrabold text-[var(--text)]">
          Publică un anunț gratuit
        </h1>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {[
            { num: 1, label: 'Poze & Titlu' },
            { num: 2, label: 'Detalii & Preț' },
            { num: 3, label: 'Zonă & Predare' },
          ].map((s) => (
            <button
              key={s.num}
              type="button"
              onClick={() => setStep(s.num as 1 | 2 | 3)}
              className={`rounded-xl px-2 py-2.5 text-center text-xs font-bold transition ${
                step === s.num
                  ? 'bg-[var(--primary)] text-white shadow-sm'
                  : step > s.num
                  ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
                  : 'bg-[var(--surface)] text-[var(--text-subtle)] border border-[var(--border)]'
              }`}
            >
              {s.num}. {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Wizard Card */}
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm sm:p-6">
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
                    <div key={`${idx}-${url.slice(-10)}`} className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-[var(--border)]">
                      <img src={url} alt={`Fotografie produs ${idx + 1}`} className="h-full w-full object-cover" />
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
                onChange={(e) => updateDraft({ title: e.target.value })}
                placeholder="ex. iPhone 14 Pro 256 GB, stare impecabilă"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-3 text-sm text-[var(--text)]"
              />
            </div>

            {/* Automatic Category Suggestion */}
            {suggestedCat && (
              <div className="flex items-center justify-between rounded-xl bg-[var(--primary-soft)] px-3.5 py-2.5 text-xs">
                <span className="text-[var(--text)]">
                  Sugestie categorie: <strong>{suggestedCat.name}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => updateDraft({ categorySlug: suggestedCat.slug, attributes: {} })}
                  className="font-bold text-[var(--primary)] hover:underline"
                >
                  Aplică
                </button>
              </div>
            )}

            {/* Category */}
            <div>
              <label htmlFor="pub-category" className="mb-1.5 block text-sm font-bold text-[var(--text)]">
                Categorie *
              </label>
              <select
                id="pub-category"
                value={draft.categorySlug}
                onChange={(e) => updateDraft({ categorySlug: e.target.value, attributes: {} })}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-3 text-sm text-[var(--text)]"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.slug}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Separation toggle */}
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/60 px-3.5 py-3 text-sm">
              <input
                type="checkbox"
                checked={draft.isAccessory}
                onChange={(e) => updateDraft({ isAccessory: e.target.checked })}
                className="h-4 w-4 accent-[var(--primary)]"
              />
              <span className="text-[var(--text)]">
                Acesta este un <strong>accesoriu sau o piesă</strong> (ex. husă, încărcător, jante)
              </span>
            </label>

            <button
              type="button"
              onClick={() => setStep(2)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary)] py-3.5 text-sm font-bold text-white transition hover:bg-[var(--primary-hover)]"
            >
              Continuă la detalii și preț
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_110px]">
              <div>
                <label htmlFor="pub-price" className="mb-1.5 block text-sm font-bold text-[var(--text)]">
                  Preț *
                </label>
                <input
                  id="pub-price"
                  type="number"
                  min="0"
                  value={draft.price}
                  onChange={(e) => updateDraft({ price: e.target.value })}
                  placeholder="ex. 2500"
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-3 text-sm font-semibold text-[var(--text)]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-bold text-[var(--text)]">Monedă</label>
                <select
                  value={draft.currency}
                  onChange={(e) => updateDraft({ currency: e.target.value as Currency })}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-3 text-sm font-semibold"
                >
                  <option value="RON">RON</option>
                  <option value="EUR">EUR</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 text-sm text-[var(--text)]">
                <input
                  type="checkbox"
                  checked={draft.negotiable}
                  onChange={(e) => updateDraft({ negotiable: e.target.checked })}
                  className="h-4 w-4 accent-[var(--primary)]"
                />
                Preț negociabil
              </label>

              <select
                value={draft.condition}
                onChange={(e) => updateDraft({ condition: e.target.value as ListingCondition })}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-sm"
              >
                <option value="nou">Stare: Nou</option>
                <option value="ca_nou">Stare: Ca nou</option>
                <option value="folosit">Stare: Folosit</option>
                <option value="defect">Stare: Cu defecte / piese</option>
              </select>
            </div>

            {/* Structured attributes for selected category */}
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-4">
              <p className="mb-3 text-xs font-bold uppercase tracking-wide text-[var(--primary)]">
                Specificații pentru {activeCategory.name}
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {activeCategory.attributes_schema.slice(0, 6).map((field) => (
                  <div key={field.key}>
                    <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                      {field.label}
                      {field.unit ? ` (${field.unit})` : ''}
                    </label>
                    {field.type === 'select' ? (
                      <select
                        value={draft.attributes[field.key] || ''}
                        onChange={(e) =>
                          updateDraft({
                            attributes: { ...draft.attributes, [field.key]: e.target.value },
                          })
                        }
                        className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
                      >
                        <option value="">Selectează</option>
                        {field.options?.map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={field.type === 'number' ? 'number' : 'text'}
                        placeholder={field.placeholder || ''}
                        value={draft.attributes[field.key] || ''}
                        onChange={(e) =>
                          updateDraft({
                            attributes: { ...draft.attributes, [field.key]: e.target.value },
                          })
                        }
                        className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
                      />
                    )}
                  </div>
                ))}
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
                placeholder="Menționează starea reală, accesoriile incluse și motivul vânzării..."
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-sm text-[var(--text)]"
              />
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] px-4 py-3 text-sm font-bold text-[var(--text)]"
              >
                <ArrowLeft className="h-4 w-4" />
                Înapoi
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--primary)] py-3 text-sm font-bold text-white"
              >
                Continuă la zonă și predare
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-bold text-[var(--text)]">
                  Oraș / Localitate *
                </label>
                <select
                  value={draft.city}
                  onChange={(e) => updateDraft({ city: e.target.value })}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-3 text-sm"
                >
                  {ROMANIAN_CITIES.map((c) => (
                    <option key={c.slug} value={c.name}>
                      {c.name} (jud. {c.county})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-bold text-[var(--text)]">
                  Cartier / Zonă (opțional)
                </label>
                <input
                  type="text"
                  value={draft.neighborhood}
                  onChange={(e) => updateDraft({ neighborhood: e.target.value })}
                  placeholder="ex. Titan, Mărăști, Tomis Nord"
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-3 text-sm"
                />
              </div>
            </div>

            {/* Honest handover options */}
            <div className="space-y-2.5">
              <div className="flex items-start gap-3 rounded-2xl border border-[var(--success)]/40 bg-[var(--success-bg)] p-3.5">
                <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[var(--success)]" />
                <div>
                  <p className="text-sm font-bold text-[#065F46]">
                    Predare personală în {draft.city} (implicit)
                  </p>
                  <p className="text-xs text-[#047857]">
                    Cumpărătorul vede și testează produsul pe loc.
                  </p>
                </div>
              </div>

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
            </div>

            <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/40 p-4">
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
                  className={`w-full rounded-xl border bg-[var(--surface)] px-3.5 py-3 text-sm ${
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
                <span>Folosește același număr și pentru <strong>WhatsApp</strong></span>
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
                    className={`w-full rounded-xl border bg-[var(--surface)] px-3.5 py-3 text-sm ${
                      phoneError ? 'border-[var(--danger)]' : 'border-[var(--border)]'
                    }`}
                  />
                </div>
              )}

              <p className="text-[11px] text-[var(--text-muted)]">
                Completează cel puțin un număr (pentru apeluri și/sau WhatsApp) ca să poți fi contactat.
              </p>

              {phoneError && (
                <p className="text-xs font-medium text-[var(--danger)]">{phoneError}</p>
              )}
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] px-4 py-3 text-sm font-bold text-[var(--text)]"
              >
                <ArrowLeft className="h-4 w-4" />
                Înapoi
              </button>
              <button
                type="button"
                id="publish-final-btn"
                onClick={handlePublishClick}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--accent-hover)]"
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
