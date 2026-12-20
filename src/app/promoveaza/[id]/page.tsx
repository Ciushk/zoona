'use client';

import React, { use, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Check, CheckCircle2, ShieldCheck, Sparkles } from 'lucide-react';
import { PROMOTION_PACKAGES } from '@/lib/pricing';
import { formatPrice } from '@/lib/diacritics';
import { LEGAL_CONFIG } from '@/lib/legal';
import type { PromotionTier } from '@/lib/types';
import { useMarketplace } from '@/components/MarketplaceProvider';

export default function PromoteListingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const searchParams = useSearchParams();
  const initialTier = (searchParams.get('pachet') as Exclude<PromotionTier, 'none'>) || 'promoted_7d';

  const { getListingById, promoteListing, showToast } = useMarketplace();
  const listing = getListingById(id);
  const [selectedTier, setSelectedTier] = useState<Exclude<PromotionTier, 'none'>>(initialTier);
  const [acceptWaiver, setAcceptWaiver] = useState(false);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  if (!listing) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="font-heading text-2xl font-bold">Anunțul nu a fost găsit</h1>
        <Link href="/cont" className="mt-4 inline-block text-sm font-bold text-[var(--primary)]">
          ← Înapoi la Contul meu
        </Link>
      </div>
    );
  }

  const chosen = PROMOTION_PACKAGES.find((p) => p.id === selectedTier) || PROMOTION_PACKAGES[1];

  const handleCheckout = async () => {
    if (!acceptWaiver) {
      showToast('Bifează acordul pentru activarea imediată a promovării.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listingId: listing.id, tier: selectedTier }),
      });
      const data = await res.json();
      if (data.status === 'demo_paid' || data.mode === 'demo' || res.ok) {
        promoteListing(listing.id, selectedTier);
        setDone(true);
      } else {
        showToast(data.error || 'Nu s-a putut porni plata.');
      }
    } catch {
      showToast('Eroare de rețea. Încearcă din nou.');
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 text-center">
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-8 shadow-sm">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--success-bg)] text-[var(--success)]">
            <CheckCircle2 className="h-8 w-8" />
          </span>
          <h1 className="mt-4 font-heading text-2xl font-extrabold text-[var(--text)]">
            Promovare activată!
          </h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Pachetul <strong>{chosen.name}</strong> este acum activ pentru „{listing.title}”.
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <Link
              href={`/anunt/${listing.slug}-${listing.id}`}
              className="rounded-xl bg-[var(--primary)] px-6 py-3 text-sm font-bold text-white"
            >
              Vezi anunțul promovat
            </Link>
            <Link
              href="/cont"
              className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-6 py-3 text-sm font-bold text-[var(--text)]"
            >
              Contul meu
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-3 py-6 sm:px-6 sm:py-10">
      <div className="mb-6 flex flex-col gap-2">
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-3 py-1 text-xs font-bold text-[var(--accent)]">
          <Sparkles className="h-3.5 w-3.5" />
          Promovare opțională
        </span>
        <h1 className="font-heading text-2xl font-extrabold text-[var(--text)] sm:text-3xl">
          Promovează anunțul pentru mai mulți cumpărători
        </h1>
        <p className="text-sm text-[var(--text-muted)]">
          Anunțul tău rămâne publicat <strong>gratuit</strong> oricum. Alege un pachet doar dacă vrei
          vizibilitate suplimentară în {listing.city}.
        </p>
      </div>

      {/* Listing Preview */}
      <div className="mb-6 flex items-center gap-3.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
        <img
          src={listing.images[0]?.url || '/images/iphone_14_pro.jpg'}
          alt={listing.title}
          className="h-16 w-20 shrink-0 rounded-xl object-cover"
        />
        <div className="min-w-0">
          <p className="truncate font-heading text-sm font-bold text-[var(--text)]">
            {listing.title}
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            {formatPrice(listing.price, listing.currency)} · {listing.city}
          </p>
        </div>
      </div>

      {/* 3 Packages from pricing.ts */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {PROMOTION_PACKAGES.map((pkg) => {
          const active = pkg.id === selectedTier;
          return (
            <button
              key={pkg.id}
              type="button"
              onClick={() => setSelectedTier(pkg.id)}
              className={`flex flex-col rounded-3xl border p-5 text-left transition ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50 shadow-md ring-2 ring-[var(--accent)]/25'
                  : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary)]/50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-heading text-base font-bold text-[var(--text)]">
                  {pkg.name}
                </span>
                {pkg.highlighted && (
                  <span className="rounded-full bg-[var(--accent)] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                    Popular
                  </span>
                )}
              </div>
              <p className="mt-3 font-heading text-3xl font-extrabold text-[var(--text)]">
                {pkg.priceRon} <span className="text-sm font-medium text-[var(--text-muted)]">lei</span>
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">{pkg.tagline}</p>
              <ul className="mt-4 space-y-2 text-xs text-[var(--text)]">
                {pkg.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--success)]" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </button>
          );
        })}
      </div>

      <div className="mt-6 space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3.5 text-xs leading-relaxed text-[var(--text)]">
          <input
            type="checkbox"
            id="promote-waiver-checkbox"
            checked={acceptWaiver}
            onChange={(e) => setAcceptWaiver(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[var(--primary)]"
          />
          <span>
            Sunt de acord cu{' '}
            <Link href="/termeni" className="font-semibold text-[var(--primary)] hover:underline">
              Termenii și condițiile
            </Link>
            , solicit activarea imediată a promovării și confirm că înțeleg că îmi pierd dreptul de
            retragere de 14 zile odată cu începerea prestării serviciului digital (OUG 34/2014 art.
            16 lit. m).
          </span>
        </label>

        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5 text-xs text-[var(--text-muted)]">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[var(--success)]" />
            <div>
              <p>Plată unică prin Stripe, fără abonament · Activare imediată după confirmare.</p>
              <p className="mt-0.5 font-medium text-[var(--text)]">
                Preț final ({LEGAL_CONFIG.companyName} — {LEGAL_CONFIG.vatStatus}).
              </p>
            </div>
          </div>

          <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto">
            <Link
              href={`/anunt/${listing.slug}-${listing.id}`}
              className="rounded-xl border border-[var(--border)] px-4 py-3 text-sm font-semibold text-[var(--text-muted)]"
            >
              Nu acum
            </Link>
            <button
              type="button"
              id="promote-submit-btn"
              disabled={loading || !acceptWaiver}
              onClick={handleCheckout}
              className="flex-1 rounded-xl bg-[var(--accent)] px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none"
            >
              {loading ? 'Se activează...' : `Activează (${chosen.priceRon} lei)`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
