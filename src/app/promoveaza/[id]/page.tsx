'use client';
import {
  evaluateFreePromo,
  formatFreePromoExpiry,
  FREE_PROMO_WINDOW_MS,
  FREE_PROMO_CAMPAIGN_END,
  FREE_PROMO_CAMPAIGN_ENDED_MESSAGE,
  type FreePromoEvaluation,
} from '@/lib/free-promo';

import { PriceDisplay } from '@/components/PriceDisplay';
import React, { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Lock,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { getCategoryById } from '@/lib/categories';
import {
  getGooglePlayProducts,
  isNativeAndroidApp,
  purchaseGooglePlayProduct,
  type PlayProductInfo,
} from '@/lib/capacitor';
import { formatListingPriceText } from '@/lib/diacritics';
import { auth } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { LEGAL_CONFIG } from '@/lib/legal';
import {
  CATEGORY_TIER_LABELS,
  GOOGLE_PLAY_SKU_PRICES_RON,
  getCategoryPriceTier,
  getGooglePlayPriceRon,
  getGooglePlaySku,
  getPromotionPackagesForCategory,
  normalizePromotionTier,
  type ActivePromotionTier,
} from '@/lib/pricing';
import { useMarketplace } from '@/components/MarketplaceProvider';
import {
  BillingInfoFields,
  createInitialBillingInfo,
  getOug34WaiverText,
  validateBillingInfo,
  type BillingInfo,
} from '@/components/BillingInfoFields';

export default function PromoteListingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const searchParams = useSearchParams();
  const paymentStatus = searchParams.get('plata');
  const rawTierParam = searchParams.get('pachet');
  const initialTier: ActivePromotionTier =
    normalizePromotionTier(rawTierParam) || 'standard_7d';

  const {
    currentUser,
    openAuthModal,
    getListingById,
    refreshListings,
    markFirstListingPromoUsed,
    showToast,
  } = useMarketplace();
  const listing = getListingById(id);
  const [selectedTier, setSelectedTier] = useState<ActivePromotionTier>(initialTier);
  const [acceptWaiver, setAcceptWaiver] = useState(false);
  const [loading, setLoading] = useState(false);
  const [freeClaimDone, setFreeClaimDone] = useState(false);
  const [stripeNotice, setStripeNotice] = useState<string | null>(null);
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

  const [isNativeApp, setIsNativeApp] = useState(false);
  const [playProducts, setPlayProducts] = useState<Record<string, PlayProductInfo>>({});

  useEffect(() => {
    const native = isNativeAndroidApp();
    setIsNativeApp(native);
    if (native && listing) {
      const tier = getCategoryPriceTier(listing.category_id);
      const skus = (['bump', 'start_3d', 'standard_7d', 'pro_30d'] as const).map((t) =>
        getGooglePlaySku(t, tier)
      );
      void getGooglePlayProducts(skus).then(setPlayProducts);
    }
  }, [listing]);

  useEffect(() => {
    if (paymentStatus === 'succes') {
      refreshListings();
    }
  }, [paymentStatus, refreshListings]);

  const promoUserId = currentUser?.id || '';
  const promoUsed = currentUser?.firstListingPromoUsed === true;
  const [serverPromo, setServerPromo] = useState<{
    uid: string;
    evaluation: FreePromoEvaluation;
  } | null>(null);
  const [promoNow, setPromoNow] = useState(0);

  useEffect(() => {
    if (!promoUserId || !auth) return;
    let cancelled = false;
    let requested = false;
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!user || user.uid !== promoUserId || requested) return;
      requested = true;
      void (async () => {
        try {
          const token = await user.getIdToken();
          const res = await fetch('/api/promotions/claim-free', {
            headers: { Authorization: 'Bearer ' + token },
            cache: 'no-store',
          });
          if (!res.ok) return;
          const data = (await res.json()) as Partial<FreePromoEvaluation> & { ok?: boolean };
          if (
            !cancelled &&
            data.ok &&
            (data.status === 'eligible' || data.status === 'used' || data.status === 'expired')
          ) {
            setPromoNow(Date.now());
            setServerPromo({
              uid: promoUserId,
              evaluation: {
                status: data.status,
                eligible: data.eligible === true,
                expiresAt: typeof data.expiresAt === 'number' ? data.expiresAt : null,
              },
            });
          }
        } catch {
          // Keep the normal price when eligibility cannot be verified.
        }
      })();
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [promoUserId, promoUsed]);

  const authoritativePromo =
    serverPromo && serverPromo.uid === promoUserId ? serverPromo.evaluation : null;
  const freePromoExpiresAt = authoritativePromo?.expiresAt ?? null;

  useEffect(() => {
    if (freePromoExpiresAt === null) return;
    const refresh = () => setPromoNow(Date.now());
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [freePromoExpiresAt]);

  useEffect(() => {
    if (freePromoExpiresAt === null) return;
    const remaining = freePromoExpiresAt - Date.now();
    const delay = remaining <= 0 ? 0 : Math.min(remaining + 50, 2147483647);
    if (remaining <= 0 && promoNow >= freePromoExpiresAt) return;
    const timer = window.setTimeout(() => setPromoNow(Date.now()), delay);
    return () => window.clearTimeout(timer);
  }, [freePromoExpiresAt, promoNow]);

  if (freeClaimDone) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 text-center">
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-8 shadow-sm">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--success-bg)] text-[var(--success)]">
            <CheckCircle2 className="h-8 w-8" />
          </span>
          <h1 className="mt-4 font-heading text-2xl font-extrabold text-[var(--text)]">
            Promovarea gratuită de 7 zile a fost activată!
          </h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Anunțul tău are acum eticheta „Promovat” timp de 7 zile, cu 3 reactualizări automate.
            Fără card și fără reînnoire automată.
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            {listing && (
              <Link
                href={`/anunt/${listing.slug}-${listing.id}`}
                className="rounded-xl bg-[var(--primary)] px-6 py-3 text-sm font-bold text-white"
              >
                Vezi anunțul promovat
              </Link>
            )}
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

  if (paymentStatus === 'succes') {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 text-center">
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-8 shadow-sm">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--success-bg)] text-[var(--success)]">
            <CheckCircle2 className="h-8 w-8" />
          </span>
          <h1 className="mt-4 font-heading text-2xl font-extrabold text-[var(--text)]">
            Plată confirmată · Promovare activată!
          </h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            {isNativeApp
              ? 'Îți mulțumim! Promovarea pentru anunțul tău este activată prin Google Play și va fi vizibilă imediat în listările Zoona.'
              : 'Îți mulțumim! Promovarea pentru anunțul tău este în curs de activare prin Stripe și va fi vizibilă imediat în listările Zoona.'}
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            {listing && (
              <Link
                href={`/anunt/${listing.slug}-${listing.id}`}
                className="rounded-xl bg-[var(--primary)] px-6 py-3 text-sm font-bold text-white"
              >
                Vezi anunțul promovat
              </Link>
            )}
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

  if (!listing) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="font-heading text-2xl font-bold text-[var(--text)]">
          Anunțul nu a fost găsit
        </h1>
        <Link href="/cont" className="mt-4 inline-block text-sm font-bold text-[var(--primary)]">
          ← Înapoi la Anunțurile mele
        </Link>
      </div>
    );
  }

  const categoryObj = getCategoryById(listing.category_id);
  const categoryTier = getCategoryPriceTier(listing.category_id);
  const packages = getPromotionPackagesForCategory(listing.category_id);
  const chosen = packages.find((p) => p.id === selectedTier) || packages[2];

  const freePromoAvailable =
    Boolean(currentUser && authoritativePromo?.eligible) &&
    evaluateFreePromo(
      currentUser
        ? {
            firstListingPromoUsed: promoUsed,
            createdAt:
              freePromoExpiresAt === null ? null : freePromoExpiresAt - FREE_PROMO_WINDOW_MS,
          }
        : null,
      {
        hasServerClaim: authoritativePromo?.status === 'used',
        now: promoNow,
      }
    ).eligible;
  const claimingFree = freePromoAvailable && selectedTier === 'standard_7d';

  const handleClaimFree = async () => {
    if (!currentUser) {
      openAuthModal();
      return;
    }
    const clickTime = Date.now();
    if (freePromoExpiresAt !== null && clickTime >= freePromoExpiresAt) {
      setPromoNow(clickTime);
      showToast(
        clickTime >= FREE_PROMO_CAMPAIGN_END
          ? FREE_PROMO_CAMPAIGN_ENDED_MESSAGE
          : 'Activarea gratuită de 7 zile a expirat. A fost valabilă până la ' +
              formatFreePromoExpiry(freePromoExpiresAt) +
              '.'
      );
      return;
    }
    setLoading(true);
    try {
      const idToken = auth?.currentUser ? await auth.currentUser.getIdToken() : '';
      const res = await fetch('/api/promotions/claim-free', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({ listingId: listing.id }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        code?: string;
        promoted_until?: string;
      };
      if (!res.ok || !data.ok) {
        if (res.status === 409 && data.error?.includes('folosit deja')) {
          markFirstListingPromoUsed();
        }
        if (res.status === 409 && data.code === 'free_promo_expired') {
          setServerPromo({
            uid: currentUser.id,
            evaluation: { status: 'expired', eligible: false, expiresAt: freePromoExpiresAt },
          });
        }
        showToast(data.error || 'Nu am putut activa promovarea gratuită.');
        return;
      }
      markFirstListingPromoUsed();
      await refreshListings({ fresh: true });
      showToast('Promovarea gratuită de 7 zile a fost activată!');
      setFreeClaimDone(true);
    } catch {
      showToast('Eroare de rețea. Încearcă din nou.');
    } finally {
      setLoading(false);
    }
  };

  const handleCheckout = async () => {
    if (!currentUser) {
      openAuthModal();
      return;
    }
    if (!acceptWaiver) {
      showToast('Bifează acordul OUG 34/2014 pentru activarea imediată a promovării.');
      return;
    }

    const bErr = validateBillingInfo(billingInfo);
    if (bErr) {
      setBillingError(bErr);
      showToast(bErr);
      return;
    }
    setBillingError(null);

    setStripeNotice(null);
    setLoading(true);
    try {
      const idToken = auth?.currentUser ? await auth.currentUser.getIdToken() : '';

      if (isNativeApp) {
        const sku = getGooglePlaySku(selectedTier, categoryTier);
        const playRes = await purchaseGooglePlayProduct(sku);
        if (!playRes.ok || !playRes.purchaseToken) {
          showToast(playRes.error || 'Plata prin Google Play a fost anulată.');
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
            listingId: listing.id,
            orderId: playRes.orderId,
          }),
        });
        const verifyData = (await verifyRes.json()) as { ok?: boolean; error?: string };
        if (!verifyRes.ok || !verifyData.ok) {
          showToast(verifyData.error || 'Nu am putut confirma achiziția Google Play.');
          return;
        }
        refreshListings();
        window.location.assign(`/promoveaza/${listing.id}?plata=succes`);
        return;
      }

      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({
          listingId: listing.id,
          tier: selectedTier,
          acceptWaiver,
          billingInfo,
        }),
      });
      const data = (await res.json()) as {
        mode?: string;
        url?: string;
        message?: string;
        error?: string;
      };

      if (data.mode === 'stripe_not_configured') {
        setStripeNotice(
          data.message || 'Plățile online prin Stripe sunt în curs de activare. Revenim în curând!'
        );
        return;
      }

      if (data.url) {
        window.location.assign(data.url);
        return;
      }

      showToast(data.error || 'Nu s-a putut porni sesiunea de plată Stripe.');
    } catch {
      showToast('Eroare de rețea. Încearcă din nou.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-3 py-6 sm:px-6 sm:py-10">
      {paymentStatus === 'anulata' && (
        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-200">
          <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
          <div>
            <p className="font-bold">Plata a fost anulată</p>
            <p className="mt-0.5 text-xs">
              Anunțul tău a fost publicat gratuit și este deja activ. Poți adăuga promovarea
              oricând.
            </p>
          </div>
        </div>
      )}

      {stripeNotice && (
        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-[var(--primary)]/30 bg-[var(--primary-soft)] p-4 text-sm text-[var(--text)]">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--primary)]" />
          <div>
            <p className="font-bold">Activare Stripe în curs</p>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">{stripeNotice}</p>
          </div>
        </div>
      )}

      <div className="mb-6 flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-3 py-1 text-xs font-bold text-[var(--accent)]">
            <Sparkles className="h-3.5 w-3.5" />
            Promovare opțională
          </span>
          <span className="inline-flex w-fit items-center rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs font-semibold text-[var(--text-muted)]">
            {categoryObj?.name || 'Categorie'} · {CATEGORY_TIER_LABELS[categoryTier]}
          </span>
        </div>
        <h1 className="font-heading text-2xl font-extrabold text-[var(--text)] sm:text-3xl">
          Promovează anunțul pentru mai mulți cumpărători
        </h1>
        <p className="text-sm text-[var(--text-muted)]">
          Publicarea pe Zoona este <strong>100% gratuită</strong> timp de 30 de zile. Alege un
          pachet doar dacă vrei vizibilitate suplimentară în {listing.city}.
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
            {listing.priceType === 'on_request' ? <PriceDisplay priceType="on_request" size="compact" /> : formatListingPriceText(listing)} · {listing.city}
          </p>
        </div>
      </div>

      {/* 4 Packages matrix for the listing category */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {packages.map((pkg) => {
          const active = pkg.id === selectedTier;
          const sku = getGooglePlaySku(pkg.id, categoryTier);
          const storePrice = playProducts[sku]?.priceString;
          const playPriceRon = GOOGLE_PLAY_SKU_PRICES_RON[sku] || getGooglePlayPriceRon(pkg.priceRon);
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
              <div className="flex items-center justify-between gap-2">
                <span className="font-heading text-base font-bold text-[var(--text)]">
                  {pkg.name}
                </span>
                {pkg.highlighted ? (
                  <span className="rounded-full bg-[var(--accent)] px-2.5 py-0.5 text-[10px] font-bold uppercase text-white">
                    Cel mai popular
                  </span>
                ) : pkg.badgeLabel ? (
                  <span className="rounded-full bg-[var(--primary-soft)] px-2 py-0.5 text-[10px] font-bold uppercase text-[var(--primary)]">
                    Badge {pkg.badgeLabel}
                  </span>
                ) : null}
              </div>

              {freePromoAvailable && pkg.id === 'standard_7d' && (
                <>
                  <span className="mt-3 inline-flex w-fit items-center rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                    1 activare gratuită
                  </span>
                  {freePromoExpiresAt !== null && (
                    <span className="mt-1 text-xs font-normal text-[var(--text-muted)]">
                      Valabilă până la {formatFreePromoExpiry(freePromoExpiresAt)}
                    </span>
                  )}
                </>
              )}

              <p className="mt-3 font-heading text-3xl font-extrabold text-[var(--text)]">
                {freePromoAvailable && pkg.id === 'standard_7d' ? (
                  <span className="flex flex-wrap items-baseline gap-2">
                    <span className="text-lg font-semibold text-[var(--text-muted)] line-through">
                      {isNativeApp
                        ? storePrice || `${playPriceRon} RON`
                        : `${pkg.priceRon} RON`}
                    </span>
                    <span className="text-emerald-600 dark:text-emerald-400">GRATUIT</span>
                  </span>
                ) : isNativeApp ? (
                  storePrice || (
                    <>
                      {playPriceRon}{' '}
                      <span className="text-sm font-medium text-[var(--text-muted)]">RON</span>
                    </>
                  )
                ) : (
                  <>
                    {pkg.priceRon}{' '}
                    <span className="text-sm font-medium text-[var(--text-muted)]">RON</span>
                  </>
                )}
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

      {/* Consent & Checkout bar */}
      <div className="mt-6 space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        {!claimingFree && (
        <>
        <BillingInfoFields
          value={billingInfo}
          onChange={(next) => {
            setBillingInfo(next);
            if (billingError) setBillingError(null);
          }}
          error={billingError}
        />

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
            , {getOug34WaiverText(selectedTier)}
          </span>
        </label>

        </>
        )}

        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5 text-xs text-[var(--text-muted)]">
            <Lock className="mt-0.5 h-5 w-5 shrink-0 text-[var(--success)]" />
            <div>
              <p className="inline-flex items-center gap-1.5 font-semibold text-[var(--text)]">
                <ShieldCheck className="h-4 w-4 text-[var(--success)]" />
                {claimingFree
                  ? 'Activare gratuită · Fără card · Fără reînnoire automată'
                  : isNativeApp
                    ? 'Plată securizată prin Google Play · Fără abonament'
                    : 'Plată securizată cu cardul prin Stripe · Fără abonament'}
              </p>
              <p className="mt-0.5">
                Preț final ({LEGAL_CONFIG.companyName} – {LEGAL_CONFIG.vatStatus}).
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
              disabled={loading || (!claimingFree && !acceptWaiver)}
              onClick={claimingFree ? handleClaimFree : handleCheckout}
              className="flex-1 rounded-xl bg-[var(--accent)] px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none"
            >
              {(() => {
                const chosenSku = getGooglePlaySku(chosen.id, categoryTier);
                const chosenDisplay = isNativeApp
                  ? playProducts[chosenSku]?.priceString ||
                    `${GOOGLE_PLAY_SKU_PRICES_RON[chosenSku] || getGooglePlayPriceRon(chosen.priceRon)} RON`
                  : `${chosen.priceRon} RON`;
                if (claimingFree) {
                  return loading ? 'Se activează...' : 'Activează gratuit 7 zile';
                }
                if (loading) {
                  return isNativeApp ? 'Se procesează plata...' : 'Se deschide Stripe...';
                }
                return `Plătește ${chosenDisplay}`;
              })()}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
