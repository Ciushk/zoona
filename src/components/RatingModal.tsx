'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, Lock, Star, X } from 'lucide-react';
import { getInitials } from '@/lib/diacritics';
import { fetchUsersByIds } from '@/lib/firestore-service';
import type { RatingStepValue, ReviewerRole, ReviewScores, Transaction, UserProfile } from '@/lib/types';
import { useMarketplace } from './MarketplaceProvider';

interface RatingModalProps {
  transaction: Transaction | null;
  partnerNameOverride?: string;
  onClose: () => void;
}

const SELLER_QUICK_TAGS = [
  'Punctual',
  'Comunicare bună',
  'Descriere corectă',
  'Serios',
];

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

function starsToReviewScores(stars: number, role: ReviewerRole): ReviewScores {
  const step: RatingStepValue =
    stars >= 5 ? 10 : stars === 4 ? 7.5 : stars === 3 ? 7.5 : stars === 2 ? 5 : 2.5;
  return role === 'buyer'
    ? { communication: step, item_as_described: step, reliability: step }
    : { communication: step, reliability: step };
}

export function RatingModal({
  transaction,
  partnerNameOverride,
  onClose,
}: RatingModalProps) {
  const { currentUser, getUserById, submitReview } = useMarketplace();
  const [stars, setStars] = useState<number>(0);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [fetchedPartner, setFetchedPartner] = useState<UserProfile | null>(null);

  const partnerId =
    transaction && currentUser
      ? currentUser.id === transaction.buyer_id
        ? transaction.seller_id
        : transaction.buyer_id
      : null;

  useEffect(() => {
    if (!transaction) return;
    queueMicrotask(() => {
      setStars(0);
      setSelectedTags([]);
      setComment('');
      setError(null);
      setSubmitting(false);
      setSubmitted(false);
    });
  }, [transaction]);

  useEffect(() => {
    if (!partnerId || getUserById(partnerId)) return;
    let active = true;
    fetchUsersByIds([partnerId])
      .then((users) => {
        if (active && users[0]) setFetchedPartner(users[0]);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [partnerId, getUserById]);

  if (!transaction || !currentUser || !transaction.buyer_id) return null;

  const reviewerRole: ReviewerRole =
    currentUser.id === transaction.buyer_id ? 'buyer' : 'seller';
  const partner = (partnerId ? getUserById(partnerId) : undefined) || fetchedPartner;
  const partnerName =
    partnerNameOverride ||
    (partner?.accountType === 'business' && partner.businessProfile?.companyName
      ? partner.businessProfile.companyName
      : partner?.name) ||
    (reviewerRole === 'buyer' ? 'Vânzător Zoona' : 'Cumpărător Zoona');
  const partnerAvatar =
    partner?.accountType === 'business' && partner.businessProfile?.logoUrl
      ? partner.businessProfile.logoUrl
      : partner?.avatar_url || '';

  const quickTags = reviewerRole === 'buyer' ? SELLER_QUICK_TAGS : BUYER_QUICK_TAGS;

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

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (stars < 1 || submitting) return;
    setSubmitting(true);
    setError(null);
    const res = submitReview(
      transaction.id,
      starsToReviewScores(stars, reviewerRole),
      comment,
      {
        stars,
        tags: selectedTags,
        skipToast: true,
        fallbackTransaction: transaction,
      }
    );
    if (!res.ok) {
      setError(res.error || 'Nu am putut trimite evaluarea.');
      setSubmitting(false);
      return;
    }
    setSubmitting(false);
    setSubmitted(true);
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end justify-center bg-black/55 p-0 backdrop-blur-[2px] md:items-center md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rating-modal-title"
    >
      <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl border border-[var(--border)] bg-[var(--surface)] px-4 pb-[calc(20px+env(safe-area-inset-bottom,0px))] pt-3 shadow-2xl md:max-w-[480px] md:rounded-[24px] md:p-6">
        {/* Mobile drag handle 36x4px */}
        <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-[var(--border)] md:hidden" />

        {submitted ? (
          <div className="py-4 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--success-bg)] text-[#047857] dark:text-[var(--success)]">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h2
              id="rating-modal-title"
              className="mt-4 font-heading text-xl font-extrabold text-[var(--text)]"
            >
              Evaluarea ta a fost trimisă
            </h2>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-[var(--text-muted)]">
              Mulțumim! Feedback-ul pentru <strong>{partnerName}</strong> ajută comunitatea Zoona.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-6 inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#2563EB] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1D4ED8]"
            >
              Închide
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2
                id="rating-modal-title"
                className="truncate font-heading text-lg font-extrabold text-[var(--text)]"
              >
                {reviewerRole === 'buyer'
                  ? `Evaluează-l pe ${partnerName}`
                  : `Evaluează tranzacția cu ${partnerName}`}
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

            {/* Rând persoană */}
            <div className="mb-5 flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3">
              {partnerAvatar ? (
                <img
                  src={partnerAvatar}
                  alt={partnerName}
                  className="h-11 w-11 shrink-0 rounded-full border border-[var(--border)] object-cover"
                />
              ) : (
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--primary-soft)] font-heading text-sm font-extrabold text-[#2563EB] dark:text-[#60A5FA]">
                  {getInitials(partnerName)}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-bold text-[var(--text)]">{partnerName}</p>
                <p className="truncate text-xs text-[var(--text-muted)]">
                  {reviewerRole === 'buyer' ? 'Vânzător' : 'Cumpărător'} ·{' '}
                  {transaction.listing_title || 'Anunț Zoona'}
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
            <div className="mb-4 flex flex-wrap justify-center gap-2">
              {quickTags.map((tag) => {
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

            {/* Comentariu opțional */}
            <div className="mb-3">
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                maxLength={280}
                rows={3}
                placeholder="Cum a decurs tranzacția? (opțional)"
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

            {error && (
              <div
                role="alert"
                className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--danger)]"
              >
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => handleSubmit()}
                  className="shrink-0 font-bold underline"
                >
                  Încearcă din nou
                </button>
              </div>
            )}

            <div className="flex flex-col gap-2">
              <button
                type="submit"
                disabled={stars < 1 || submitting}
                className="inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#2563EB] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:bg-[var(--surface-muted)] disabled:text-[var(--text-muted)]"
              >
                {submitting ? 'Se trimite...' : 'Trimite evaluarea'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl px-4 py-2 text-xs font-semibold text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
              >
                Mai târziu
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
