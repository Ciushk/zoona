'use client';

import { PriceDisplay } from '@/components/PriceDisplay';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Lock,
  Package,
  Star,
  X,
} from 'lucide-react';
import { formatListingPriceText, getBucharestCalendarDay, getInitials } from '@/lib/diacritics';
import { fetchUsersByIds } from '@/lib/firestore-service';
import type { RatingStepValue, ReviewScores, UserProfile } from '@/lib/types';
import { useMarketplace } from './MarketplaceProvider';

interface MarkSoldModalProps {
  listingId: string | null;
  transactionId?: string | null;
  preselectedBuyerId?: string | null;
  initialQuantitySold?: number;
  onClose: () => void;
  onCompleted?: (transactionId: string, buyerId: string | null) => void;
}

const BUYER_QUICK_TAGS = [
  'Punctual',
  'Comunicare bună',
  'Predare fără probleme',
  'Serios',
];

const STAR_LABELS = [
  'Atinge o stea pentru a evalua',
  '1 — Slabă',
  '2 — Sub așteptări',
  '3 — OK',
  '4 — Foarte bună',
  '5 — Excelentă',
];

function formatShortConvTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const diffDays = getBucharestCalendarDay(now) - getBucharestCalendarDay(date);
  const hhmm = date.toLocaleTimeString('ro-RO', { timeZone: 'Europe/Bucharest', hour: '2-digit', minute: '2-digit' });
  if (diffDays === 0) return `Azi, ${hhmm}`;
  if (diffDays === 1) return 'Ieri';
  return date.toLocaleDateString('ro-RO', { timeZone: 'Europe/Bucharest', day: 'numeric', month: 'short' });
}

function starsToReviewScores(stars: number): ReviewScores {
  const step: RatingStepValue =
    stars >= 5 ? 10 : stars === 4 ? 7.5 : stars === 3 ? 7.5 : stars === 2 ? 5 : 2.5;
  return {
    communication: step,
    reliability: step,
  };
}

export function MarkSoldModal({
  listingId,
  transactionId,
  preselectedBuyerId,
  initialQuantitySold = 1,
  onClose,
  onCompleted,
}: MarkSoldModalProps) {
  const {
    currentUser,
    listings,
    conversations,
    messages,
    transactions,
    getUserById,
    markListingAsSold,
    assignTransactionBuyer,
    submitReview,
  } = useMarketplace();

  const listing = listings.find((l) => l.id === listingId);

  const candidates = useMemo(() => {
    if (!listing) return [];
    const blocked = new Set(currentUser?.blockedUsers || []);
    const seen = new Set<string>();
    return conversations
      .filter(
        (c) =>
          c.listing_id === listing.id &&
          c.seller_id === listing.user_id &&
          c.buyer_id !== listing.user_id &&
          !blocked.has(c.buyer_id)
      )
      .sort((a, b) => new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime())
      .filter((c) => {
        if (seen.has(c.buyer_id)) return false;
        seen.add(c.buyer_id);
        return true;
      });
  }, [conversations, currentUser?.blockedUsers, listing]);

  const [extraUsers, setExtraUsers] = useState<Record<string, UserProfile>>({});
  const [loadingBuyers, setLoadingBuyers] = useState(false);

  useEffect(() => {
    if (!listingId || candidates.length === 0) return;
    const missingIds = candidates
      .map((c) => c.buyer_id)
      .filter((id) => !getUserById(id) && !extraUsers[id]);
    if (missingIds.length === 0) return;
    let active = true;
    queueMicrotask(() => {
      if (active) setLoadingBuyers(true);
    });
    fetchUsersByIds(missingIds)
      .then((users) => {
        if (!active) return;
        setExtraUsers((prev) => {
          const next = { ...prev };
          for (const u of users) next[u.id] = u;
          return next;
        });
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingBuyers(false);
      });
    return () => {
      active = false;
    };
  }, [listingId, candidates, getUserById, extraUsers]);

  const [step, setStep] = useState<'select-buyer' | 'rate-buyer' | 'success'>(() =>
    preselectedBuyerId ? 'rate-buyer' : 'select-buyer'
  );
  const [selectedBuyerId, setSelectedBuyerId] = useState<string | null>(
    preselectedBuyerId || null
  );
  const [quantitySold, setQuantitySold] = useState<number>(initialQuantitySold);
  const [stars, setStars] = useState<number>(0);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const autoAdvanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saleWithoutBuyerSubmittedRef = useRef(false);

  useEffect(() => {
    if (!listingId) return;
    queueMicrotask(() => {
      setStep(preselectedBuyerId ? 'rate-buyer' : 'select-buyer');
      setSelectedBuyerId(preselectedBuyerId || null);
      setQuantitySold(initialQuantitySold);
      saleWithoutBuyerSubmittedRef.current = false;
      setStars(0);
      setSelectedTags([]);
      setComment('');
      setSubmitting(false);
      setSubmitError(null);
    });
    return () => {
      if (autoAdvanceTimerRef.current) {
        clearTimeout(autoAdvanceTimerRef.current);
      }
    };
  }, [listingId, preselectedBuyerId, initialQuantitySold]);

  if (!listingId || !listing) return null;

  const listingThumb =
    listing.thumbnailUrl ||
    listing.imageThumbs?.[0] ||
    listing.images?.[0]?.thumbUrl ||
    listing.images?.[0]?.url ||
    '';
  const listingPriceText = formatListingPriceText(listing);
  const hasStockTracking = !transactionId && typeof listing.stock === 'number' && listing.stock > 0;
  const maxStock = hasStockTracking ? listing.stock! : 1;
  const safeQtySold = hasStockTracking ? Math.max(1, Math.min(maxStock, quantitySold)) : 1;
  const remainingStockAfterSale = hasStockTracking ? Math.max(0, maxStock - safeQtySold) : 0;

  const resolveBuyerName = (buyerId: string | null) => {
    if (!buyerId) return 'Cumpărător Zoona';
    const user = getUserById(buyerId) || extraUsers[buyerId];
    if (!user) return 'Cumpărător Zoona';
    return user.accountType === 'business' && user.businessProfile?.companyName
      ? user.businessProfile.companyName
      : user.name;
  };

  const resolveBuyerAvatar = (buyerId: string | null) => {
    if (!buyerId) return '';
    const user = getUserById(buyerId) || extraUsers[buyerId];
    return user?.accountType === 'business' && user.businessProfile?.logoUrl
      ? user.businessProfile.logoUrl
      : user?.avatar_url || '';
  };

  const handleSelectBuyer = (buyerId: string) => {
    setSelectedBuyerId(buyerId);
    setSubmitError(null);
    if (autoAdvanceTimerRef.current) {
      clearTimeout(autoAdvanceTimerRef.current);
    }
    autoAdvanceTimerRef.current = setTimeout(() => {
      setStep('rate-buyer');
    }, 200);
  };

  const submitSaleWithoutBuyer = (soldOnZoona: boolean) => {
    if (saleWithoutBuyerSubmittedRef.current) return;
    saleWithoutBuyerSubmittedRef.current = true;
    if (autoAdvanceTimerRef.current) {
      clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
    const tx = markListingAsSold(listing.id, null, {
      soldOnZoona,
      ...(hasStockTracking ? { quantitySold: safeQtySold } : {}),
    });
    if (!tx) {
      saleWithoutBuyerSubmittedRef.current = false;
      setSubmitError('Nu am putut înregistra vânzarea. Te rugăm să încerci din nou.');
      return;
    }
    onCompleted?.(tx.id, null);
    onClose();
  };

  const handleSoldOutside = () => submitSaleWithoutBuyer(false);

  const handleSoldNoConvs = (soldOnZoona: boolean) => submitSaleWithoutBuyer(soldOnZoona);

  const handleSoldWithoutRating = () => {
    if (transactionId && selectedBuyerId) {
      assignTransactionBuyer(transactionId, selectedBuyerId);
      onCompleted?.(transactionId, selectedBuyerId);
      onClose();
      return;
    }
    const tx = markListingAsSold(listing.id, selectedBuyerId, { soldOnZoona: true, ...(hasStockTracking ? { quantitySold: safeQtySold } : {}) });
    if (tx) onCompleted?.(tx.id, selectedBuyerId);
    onClose();
  };

  const handleSubmitWithRating = () => {
    if (!selectedBuyerId || stars < 1 || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      let targetTxId = transactionId || null;
      let fallbackTx;
      if (targetTxId) {
        const existingTx = transactions.find((t) => t.id === targetTxId);
        assignTransactionBuyer(targetTxId, selectedBuyerId);
        fallbackTx = existingTx
          ? { ...existingTx, buyer_id: selectedBuyerId, status: 'completed' as const }
          : undefined;
      } else {
        const tx = markListingAsSold(listing.id, selectedBuyerId, {
          soldOnZoona: true,
          ...(hasStockTracking ? { quantitySold: safeQtySold } : {}),
          skipToast: true,
        });
        targetTxId = tx?.id || null;
        fallbackTx = tx || undefined;
      }

      if (!targetTxId) {
        setSubmitError('Nu am putut înregistra tranzacția. Te rugăm să încerci din nou.');
        setSubmitting(false);
        return;
      }

      const res = submitReview(targetTxId, starsToReviewScores(stars), comment, {
        stars,
        tags: selectedTags,
        skipToast: true,
        fallbackTransaction: fallbackTx,
      });
      if (!res.ok) {
        setSubmitError(res.error || 'Nu am putut trimite evaluarea.');
        setSubmitting(false);
        return;
      }

      onCompleted?.(targetTxId, selectedBuyerId);
      setStep('success');
    } catch {
      setSubmitError('A apărut o eroare la trimitere. Încearcă din nou.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStarKeyDown = (e: React.KeyboardEvent, starVal: number) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      setStars(Math.min(5, (stars || starVal) + 1));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      setStars(Math.max(1, (stars || starVal) - 1));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setStars(1);
    } else if (e.key === 'End') {
      e.preventDefault();
      setStars(5);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setStars(starVal);
    }
  };

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const selectedBuyerName = resolveBuyerName(selectedBuyerId);
  const selectedBuyerAvatar = resolveBuyerAvatar(selectedBuyerId);

  const renderStockQuantityPicker = () => {
    if (!hasStockTracking) return null;
    return (
      <div className="mb-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3.5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-[var(--text)]">Câte bucăți ai vândut?</p>
            <p className="text-xs text-[var(--text-muted)]">
              Stoc actual: <strong className="text-[var(--text)]">{maxStock} buc.</strong>
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setQuantitySold((q) => Math.max(1, q - 1))}
              disabled={safeQtySold <= 1}
              aria-label="Scade cantitatea"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-base font-bold text-[var(--text)] transition hover:border-[var(--primary)] disabled:opacity-40"
            >
              −
            </button>
            <input
              type="number"
              min={1}
              max={maxStock}
              value={safeQtySold}
              onChange={(e) => {
                const parsed = parseInt(e.target.value, 10);
                if (Number.isFinite(parsed)) {
                  setQuantitySold(Math.max(1, Math.min(maxStock, parsed)));
                }
              }}
              aria-label="Cantitate vândută"
              onFocus={(e) => e.currentTarget.select()}
              className="h-9 w-16 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-center text-sm font-bold text-[var(--text)] outline-none focus:border-[var(--primary)]"
            />
            <button
              type="button"
              onClick={() => setQuantitySold((q) => Math.min(maxStock, q + 1))}
              disabled={safeQtySold >= maxStock}
              aria-label="Crește cantitatea"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-base font-bold text-[var(--text)] transition hover:border-[var(--primary)] disabled:opacity-40"
            >
              +
            </button>
          </div>
        </div>
        <p className="mt-2 text-xs font-medium text-[var(--text-muted)]">
          {remainingStockAfterSale > 0
            ? `Anunțul rămâne activ cu stoc actualizat: ${remainingStockAfterSale} buc.`
            : 'Stocul ajunge la 0 — anunțul va fi marcat automat ca Vândut.'}
        </p>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end justify-center bg-black/55 p-0 backdrop-blur-[2px] md:items-center md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mark-sold-title"
    >
      <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl border border-[var(--border)] bg-[var(--surface)] px-4 pb-[calc(20px+env(safe-area-inset-bottom,0px))] pt-3 shadow-2xl md:max-w-[480px] md:rounded-[24px] md:p-6">
        {/* Mobile drag handle 36x4px */}
        <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-[var(--border)] md:hidden" />

        {/* Flux 3: Nicio conversație pe anunț */}
        {candidates.length === 0 ? (
          <div>
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2
                id="mark-sold-title"
                className="font-heading text-lg font-extrabold text-[var(--text)]"
              >
                Marchează vândut
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Închide"
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Mini-strip anunț */}
            <div className="mb-5 flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/70 p-2.5">
              {listingThumb ? (
                <img
                  src={listingThumb}
                  alt={listing.title}
                  className="h-12 w-12 shrink-0 rounded-xl border border-[var(--border)] object-cover"
                />
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)]">
                  <Package className="h-5 w-5" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-bold text-[var(--text)]">{listing.title}</p>
                <PriceDisplay priceType={listing.priceType === 'on_request' ? 'on_request' : null}><p className="text-sm font-semibold text-[var(--primary)]">{listingPriceText}</p></PriceDisplay>
              </div>
            </div>

            {renderStockQuantityPicker()}

            <div className="text-center">
              <h3 className="font-heading text-lg font-extrabold text-[var(--text)]">
                Ai vândut produsul pe zoona.ro?
              </h3>
              <p className="mt-1.5 text-sm text-[var(--text-muted)]">
                Ne ajută să îmbunătățim Zoona pentru anunțurile locale.
              </p>
            </div>

            {submitError && (
              <p role="alert" className="mt-3 text-xs font-medium text-[var(--danger)]">
                {submitError}
              </p>
            )}
            <div className="mt-5 grid grid-cols-1 gap-2.5 min-[360px]:grid-cols-2">
              <button
                type="button"
                onClick={() => handleSoldNoConvs(true)}
                className="inline-flex min-h-[52px] items-center justify-center rounded-xl bg-[#2563EB] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1D4ED8]"
              >
                Da, pe Zoona.ro
              </button>
              <button
                type="button"
                onClick={() => handleSoldNoConvs(false)}
                className="inline-flex min-h-[52px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-3 text-sm font-bold text-[var(--text)] transition hover:border-[var(--primary)]"
              >
                {hasStockTracking ? 'Vândut în afara Zoona / alt cumpărător' : 'Nu, în altă parte'}
              </button>
            </div>
          </div>
        ) : step === 'select-buyer' ? (
          /* Flux 1 — Pasul 1A: Cui ai vândut produsul? */
          <div>
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2
                id="mark-sold-title"
                className="font-heading text-lg font-extrabold text-[var(--text)]"
              >
                Cui ai vândut produsul?
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Închide"
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Mini-strip anunț */}
            <div className="mb-4 flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/70 p-2.5">
              {listingThumb ? (
                <img
                  src={listingThumb}
                  alt={listing.title}
                  className="h-12 w-12 shrink-0 rounded-xl border border-[var(--border)] object-cover"
                />
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)]">
                  <Package className="h-5 w-5" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-bold text-[var(--text)]">{listing.title}</p>
                <PriceDisplay priceType={listing.priceType === 'on_request' ? 'on_request' : null}><p className="text-sm font-semibold text-[var(--primary)]">{listingPriceText}</p></PriceDisplay>
              </div>
            </div>

            {renderStockQuantityPicker()}

            {!transactionId && hasStockTracking && (
              <button
                type="button"
                onClick={handleSoldOutside}
                className="mb-4 flex min-h-[56px] w-full flex-col items-center justify-center rounded-xl border border-[#2563EB]/30 bg-[var(--primary-soft)] px-4 py-3 text-center transition hover:border-[#2563EB]"
              >
                <span className="text-sm font-bold text-[#2563EB] dark:text-[#60A5FA]">
                  Vândut în afara Zoona / alt cumpărător
                </span>
                <span className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Confirmă vânzarea ({safeQtySold} buc.) fără a selecta un cumpărător
                </span>
              </button>
            )}

            {submitError && (
              <p role="alert" className="mb-3 text-xs font-medium text-[var(--danger)]">
                {submitError}
              </p>
            )}

            {loadingBuyers ? (
              <div className="space-y-2">
                {Array.from({ length: Math.min(3, candidates.length) }).map((_, i) => (
                  <div
                    key={i}
                    className="h-16 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]"
                  />
                ))}
              </div>
            ) : (
              <div
                role="radiogroup"
                aria-label="Selectează cumpărătorul"
                className="max-h-72 space-y-2 overflow-y-auto"
              >
                {candidates.map((conv) => {
                  const buyerName = resolveBuyerName(conv.buyer_id);
                  const buyerAvatar = resolveBuyerAvatar(conv.buyer_id);
                  const active = selectedBuyerId === conv.buyer_id;
                  const convMsgs = messages.filter((m) => m.conversation_id === conv.id);
                  const lastMsgText =
                    conv.last_message_text ||
                    convMsgs[convMsgs.length - 1]?.text ||
                    'Conversație pe Zoona';

                  return (
                    <button
                      key={conv.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => handleSelectBuyer(conv.buyer_id)}
                      className={`flex min-h-[64px] w-full items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition ${
                        active
                          ? 'border-[#2563EB] bg-[var(--primary-soft)] ring-2 ring-[#2563EB]/20'
                          : 'border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)]'
                      }`}
                    >
                      {buyerAvatar ? (
                        <img
                          src={buyerAvatar}
                          alt={buyerName}
                          className="h-10 w-10 shrink-0 rounded-full border border-[var(--border)] object-cover"
                        />
                      ) : (
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--primary-soft)] font-heading text-xs font-extrabold text-[#2563EB] dark:text-[#60A5FA]">
                          {getInitials(buyerName)}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-[15px] font-bold text-[var(--text)]">
                            {buyerName}
                          </p>
                          <span className="shrink-0 text-[11px] font-medium text-[var(--text-muted)]">
                            {formatShortConvTime(conv.last_message_at)}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[13px] text-[var(--text-muted)]">
                          {lastMsgText}
                        </p>
                      </div>

                      <span
                        aria-hidden="true"
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition ${
                          active
                            ? 'border-[#2563EB] bg-[#2563EB] text-white'
                            : 'border-[var(--border)] bg-[var(--surface)]'
                        }`}
                      >
                        {active && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {!transactionId && !hasStockTracking && (
              <button
                type="button"
                onClick={handleSoldOutside}
                className="mt-4 flex min-h-[52px] w-full items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-3 text-xs font-semibold text-[var(--text-muted)] transition hover:text-[var(--text)]"
              >
                Am vândut altcuiva (în afara mesajelor Zoona)
              </button>
            )}
          </div>
        ) : step === 'rate-buyer' ? (
          /* Flux 1 — Pasul 1B: Evaluează tranzacția cu [Nume] */
          <div>
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                {!preselectedBuyerId && (
                  <button
                    type="button"
                    onClick={() => setStep('select-buyer')}
                    aria-label="Înapoi la listă"
                    className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-[var(--text)] transition hover:bg-[var(--surface-muted)]"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </button>
                )}
                <h2
                  id="mark-sold-title"
                  className="truncate font-heading text-lg font-extrabold text-[var(--text)]"
                >
                  Evaluează tranzacția cu {selectedBuyerName}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Închide"
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Rând persoană */}
            <div className="mb-5 flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3">
              {selectedBuyerAvatar ? (
                <img
                  src={selectedBuyerAvatar}
                  alt={selectedBuyerName}
                  className="h-11 w-11 shrink-0 rounded-full border border-[var(--border)] object-cover"
                />
              ) : (
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--primary-soft)] font-heading text-sm font-extrabold text-[#2563EB] dark:text-[#60A5FA]">
                  {getInitials(selectedBuyerName)}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-bold text-[var(--text)]">
                  {selectedBuyerName}
                </p>
                <p className="truncate text-xs text-[var(--text-muted)]">
                  Cumpărător · {listing.title}
                </p>
              </div>
            </div>

            {/* Stele 1-5 */}
            <div className="mb-4 text-center">
              <div
                role="radiogroup"
                aria-label="Acordă o notă de la 1 la 5 stele"
                className="inline-flex items-center justify-center gap-1.5"
              >
                {[1, 2, 3, 4, 5].map((val) => {
                  const filled = stars >= val;
                  return (
                    <button
                      key={val}
                      type="button"
                      role="radio"
                      aria-checked={stars === val}
                      aria-label={`${val} ${val === 1 ? 'stea' : 'stele'}`}
                      onClick={() => setStars(val)}
                      onKeyDown={(e) => handleStarKeyDown(e, val)}
                      className="inline-flex h-12 w-12 items-center justify-center rounded-xl transition hover:scale-105 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                    >
                      <Star
                        className={`h-[38px] w-[38px] transition ${
                          filled
                            ? 'fill-[#B45309] text-[#B45309] dark:fill-[#FBBF24] dark:text-[#FBBF24]'
                            : 'text-[#64748B]'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
              <p
                aria-live="polite"
                className="mt-1.5 text-sm font-semibold text-[var(--text)]"
              >
                {STAR_LABELS[stars] || STAR_LABELS[0]}
              </p>
            </div>

            {/* Cipuri rapide opționale */}
            <div className="mb-4">
              <div className="flex flex-wrap justify-center gap-2">
                {BUYER_QUICK_TAGS.map((tag) => {
                  const pressed = selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      aria-pressed={pressed}
                      onClick={() => toggleTag(tag)}
                      className={`inline-flex min-h-[44px] items-center rounded-full border px-3.5 py-2 text-xs font-semibold transition ${
                        pressed
                          ? 'border-[#2563EB] bg-[#2563EB] text-white'
                          : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)] hover:border-[#2563EB]'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Comentariu opțional */}
            <div className="mb-3">
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                maxLength={280}
                rows={3}
                placeholder="Cum a decurs predarea sau comunicarea? (opțional)"
                className="min-h-[92px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-base text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
              />
              <p className="mt-1 text-right text-xs text-[var(--text-muted)]">
                {comment.length} / 280
              </p>
            </div>

            {/* Notă de încredere */}
            <div className="mb-4 flex items-start gap-2 rounded-xl bg-[var(--success-bg)] px-3 py-2.5 text-xs text-[#047857] dark:text-[var(--success)]">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                Evaluările devin vizibile simultan, după ce amândoi ați lăsat feedback (sau după 14
                zile).
              </span>
            </div>

            {submitError && (
              <div
                role="alert"
                className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--danger)]"
              >
                <span>{submitError}</span>
                <button
                  type="button"
                  onClick={handleSubmitWithRating}
                  className="shrink-0 font-bold underline"
                >
                  Încearcă din nou
                </button>
              </div>
            )}

            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={stars < 1 || submitting}
                onClick={handleSubmitWithRating}
                className="inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#2563EB] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:bg-[var(--surface-muted)] disabled:text-[var(--text-muted)]"
              >
                {submitting ? 'Se trimite...' : 'Trimite evaluarea și marchează vândut'}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSoldWithoutRating}
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl px-4 py-2 text-xs font-semibold text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
              >
                Marchează vândut fără evaluare
              </button>
            </div>
          </div>
        ) : (
          /* Ecran scurt de succes */
          <div className="py-4 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--success-bg)] text-[#047857] dark:text-[var(--success)]">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h2
              id="mark-sold-title"
              className="mt-4 font-heading text-xl font-extrabold text-[var(--text)]"
            >
              Anunțul a fost marcat ca vândut
            </h2>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-[var(--text-muted)]">
              Evaluarea ta pentru <strong>{selectedBuyerName}</strong> a fost trimisă.{' '}
              {selectedBuyerName} a primit în conversație invitația să te evalueze la rândul său.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-6 inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#2563EB] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1D4ED8]"
            >
              Închide
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
