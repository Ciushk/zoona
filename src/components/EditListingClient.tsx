'use client';

import React, { useEffect, useMemo, useState } from 'react';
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
import {
  CATEGORIES,
  getCategoryById,
  getCategoryBySlug,
  getSubcategoryBySlug,
} from '@/lib/categories';
import { slugifyRo } from '@/lib/diacritics';
import { deleteUploadedImages, uploadCompressedImage } from '@/lib/imageUpload';
import {
  getCitiesByCounty,
  resolveCityCoords,
  ROMANIAN_COUNTIES,
} from '@/lib/locations';
import type {
  AttributeField,
  Currency,
  Listing,
  ListingCondition,
  ListingImage,
  PriceType,
} from '@/lib/types';
import { DeleteListingModal } from './DeleteListingModal';
import { useMarketplace } from './MarketplaceProvider';

interface EditListingClientProps {
  listingId: string;
}

const CONDITION_OPTIONS: { value: ListingCondition; label: string }[] = [
  { value: 'nou', label: 'Nou' },
  { value: 'ca_nou', label: 'Ca nou' },
  { value: 'folosit', label: 'Folosit' },
  { value: 'defect', label: 'Pentru piese' },
];

export function EditListingClient({ listingId }: EditListingClientProps) {
  const router = useRouter();
  const {
    ready,
    currentUser,
    listings,
    updateListing,
    deleteListing,
    openAuthModal,
    showToast,
  } = useMarketplace();

  const listing = useMemo(
    () => listings.find((l) => l.id === listingId) || null,
    [listings, listingId]
  );

  const isOwner = Boolean(currentUser && listing && listing.user_id === currentUser.id);

  const [initializedId, setInitializedId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categorySlug, setCategorySlug] = useState('');
  const [subcategorySlug, setSubcategorySlug] = useState('');
  const [condition, setCondition] = useState<ListingCondition>('folosit');
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState<Currency>('RON');
  const [priceType, setPriceType] = useState<PriceType>('fixed');
  const [shipsByCourier, setShipsByCourier] = useState(false);
  const [county, setCounty] = useState('Constanța');
  const [city, setCity] = useState('Constanța');
  const [streetAddress, setStreetAddress] = useState('');
  const [contactName, setContactName] = useState('');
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

  useEffect(() => {
    if (!listing || initializedId === listing.id) return;
    const cat = getCategoryById(listing.category_id);
    setInitializedId(listing.id);
    setTitle(listing.title || '');
    setDescription(listing.description || '');
    setCategorySlug(cat?.slug || listing.category_id || '');
    setSubcategorySlug(listing.subcategorySlug || '');
    setCondition(listing.condition || 'folosit');
    setPrice(listing.price !== null && listing.price !== undefined ? String(listing.price) : '');
    setCurrency(listing.currency || 'RON');
    setPriceType(listing.priceType || (listing.negotiable ? 'negotiable' : 'fixed'));
    setShipsByCourier(Boolean(listing.ships_by_courier));
    setCounty(listing.county || 'Constanța');
    setCity(listing.city || 'Constanța');
    setStreetAddress(listing.streetAddress || '');
    setContactName(listing.contact_name || '');
    setContactPhone(listing.contact_phone || '');
    setContactEmail(listing.contact_email || '');
    setWhatsapp(listing.whatsapp_phone || '');
    setHidePhone(Boolean(listing.hidePhone));
    setImages(listing.images || []);
    setAttributes({ ...(listing.attributes || {}) });
  }, [listing, initializedId]);

  const activeCategory = useMemo(() => getCategoryBySlug(categorySlug), [categorySlug]);
  const activeSubcategory = useMemo(
    () =>
      activeCategory
        ? getSubcategoryBySlug(activeCategory.slug, subcategorySlug) || activeCategory.subcategories[0]
        : undefined,
    [activeCategory, subcategorySlug]
  );
  const citiesInCounty = useMemo(() => getCitiesByCounty(county), [county]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0 || !listing) return;

    const remaining = Math.max(0, 10 - images.length);
    if (remaining === 0) {
      showToast('Poți încărca cel mult 10 fotografii pentru un anunț.');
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
    const val = attributes[field.key];
    if (field.type === 'boolean') {
      return (
        <label
          key={field.key}
          className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/60 px-3.5 py-2.5 text-sm font-medium text-[var(--text)]"
        >
          <input
            type="checkbox"
            checked={Boolean(val)}
            onChange={(e) =>
              setAttributes((prev) => ({ ...prev, [field.key]: e.target.checked }))
            }
            className="h-4 w-4 accent-[var(--primary)]"
          />
          <span>{field.label}</span>
        </label>
      );
    }

    if (field.type === 'select' && field.options && field.options.length > 0) {
      return (
        <div key={field.key}>
          <label className="mb-1.5 block text-xs font-bold text-[var(--text-subtle)]">
            {field.label}
          </label>
          <select
            value={val !== undefined && val !== null ? String(val) : ''}
            onChange={(e) =>
              setAttributes((prev) => ({ ...prev, [field.key]: e.target.value }))
            }
            className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-sm text-[var(--text)]"
          >
            <option value="">Selectează...</option>
            {field.options.map((opt) => (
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
        <label className="mb-1.5 block text-xs font-bold text-[var(--text-subtle)]">
          {field.label}
          {field.unit ? ` (${field.unit})` : ''}
        </label>
        <input
          type={field.type === 'number' || field.type === 'range' ? 'number' : 'text'}
          value={val !== undefined && val !== null ? String(val) : ''}
          onChange={(e) => {
            const raw = e.target.value;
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
          className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 text-sm text-[var(--text)]"
        />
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
    if (cleanedTitle.length < 3) {
      showToast('Titlul trebuie să aibă cel puțin 3 caractere.');
      return;
    }

    const cleanedPhone = contactPhone.replace(/\s+/g, ' ').trim();
    if (cleanedPhone && !/^(\+?4?0)?7\d{8}$/.test(cleanedPhone.replace(/\s+/g, ''))) {
      showToast('Introdu un număr de telefon românesc valid (07xx xxx xxx).');
      return;
    }

    const parsedPrice = priceType === 'free' || priceType === 'exchange' ? 0 : Number(price || 0);
    if (
      priceType !== 'free' &&
      priceType !== 'exchange' &&
      price !== '' &&
      (Number.isNaN(parsedPrice) || parsedPrice < 0)
    ) {
      showToast('Introdu un preț valid.');
      return;
    }

    setSaving(true);
    try {
      const coords = resolveCityCoords(city, county);
      const nextSlug = slugifyRo(cleanedTitle) || listing.slug;
      const patch: Partial<Listing> = {
        title: cleanedTitle,
        slug: nextSlug,
        description: description.trim(),
        category_id: activeCategory?.id || listing.category_id,
        subcategorySlug: activeSubcategory?.slug || subcategorySlug || listing.subcategorySlug,
        condition,
        price:
          priceType === 'free' || priceType === 'exchange'
            ? 0
            : Math.max(0, parsedPrice),
        currency,
        priceType,
        negotiable: priceType === 'negotiable',
        ships_by_courier: shipsByCourier,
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
        attributes,
        ...(listing.status === 'rejected' ? { status: 'pending_review' } : {}),
      };

      updateListing(listing.id, patch);
      showToast('Anunțul a fost actualizat!');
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
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-heading text-sm font-bold text-[var(--text)] sm:text-base">
                Fotografii ({images.length}/10)
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Prima imagine este fotografia principală a anunțului.
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--primary-soft)] px-3.5 py-2 text-xs font-bold text-[var(--primary)] transition hover:bg-[var(--primary)] hover:text-white">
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
                disabled={uploadingPhotos || images.length >= 10}
                onChange={handlePhotoUpload}
                className="hidden"
              />
            </label>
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

        {/* 2. Titlu, Categorie, Stare & Descriere */}
        <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
          <h2 className="font-heading text-sm font-bold text-[var(--text)] sm:text-base">
            Informații principale
          </h2>

          <div>
            <label htmlFor="edit-listing-title" className="mb-1.5 block text-xs font-bold text-[var(--text-subtle)]">
              Titlu anunț *
            </label>
            <input
              id="edit-listing-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 text-sm text-[var(--text)]"
            />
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
                onChange={(e) => setSubcategorySlug(e.target.value)}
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

          <div>
            <label htmlFor="edit-listing-desc" className="mb-1.5 block text-xs font-bold text-[var(--text-subtle)]">
              Descriere
            </label>
            <textarea
              id="edit-listing-desc"
              rows={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descrie starea, accesoriile și detaliile importante..."
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3.5 text-sm text-[var(--text)]"
            />
          </div>
        </section>

        {/* 3. Preț și livrare */}
        <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
          <h2 className="font-heading text-sm font-bold text-[var(--text)] sm:text-base">
            Preț și livrare
          </h2>

          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'fixed', label: 'Preț fix' },
                { id: 'negotiable', label: 'Negociabil' },
                { id: 'free', label: 'Gratuit' },
                { id: 'exchange', label: 'Schimb' },
              ] as { id: PriceType; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPriceType(opt.id)}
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

          {priceType !== 'free' && priceType !== 'exchange' && (
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label htmlFor="edit-listing-price" className="mb-1.5 block text-xs font-bold text-[var(--text-subtle)]">
                  Preț
                </label>
                <input
                  id="edit-listing-price"
                  type="number"
                  min={0}
                  step="any"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 text-sm text-[var(--text)]"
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
          )}

          <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-[var(--text)]">
            <input
              type="checkbox"
              checked={shipsByCourier}
              onChange={(e) => setShipsByCourier(e.target.checked)}
              className="h-4 w-4 accent-[var(--primary)]"
            />
            <Truck className="h-4 w-4 text-[var(--primary)]" />
            <span>Trimit și prin curier</span>
          </label>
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
              <select
                id="edit-listing-county"
                value={county}
                onChange={(e) => {
                  const nextCounty = e.target.value;
                  setCounty(nextCounty);
                  const first = getCitiesByCounty(nextCounty)[0];
                  setCity(first?.name || nextCounty);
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
              <label htmlFor="edit-listing-city" className="mb-1.5 block text-xs font-bold text-[var(--text-subtle)]">
                Oraș / Sector
              </label>
              <select
                id="edit-listing-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-sm font-medium text-[var(--text)]"
              >
                {citiesInCounty.map((c) => (
                  <option key={c.slug} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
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
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="07xx xxx xxx"
                className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 text-sm text-[var(--text)]"
              />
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
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="07xx xxx xxx"
                className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 text-sm text-[var(--text)]"
              />
            </div>
          </div>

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
