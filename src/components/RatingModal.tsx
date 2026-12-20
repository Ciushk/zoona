'use client';

import React, { useState } from 'react';
import { ShieldCheck, Sparkles, X } from 'lucide-react';
import { computeOverallScore, formatScore10, RATING_STEPS } from '@/lib/ratings';
import type { RatingStepValue, ReviewerRole, ReviewScores, Transaction } from '@/lib/types';
import { useMarketplace } from './MarketplaceProvider';

interface RatingModalProps {
  transaction: Transaction | null;
  onClose: () => void;
}

export function RatingModal({ transaction, onClose }: RatingModalProps) {
  const { currentUser, getUserById, submitReview } = useMarketplace();
  const [communication, setCommunication] = useState<RatingStepValue>(10);
  const [itemAsDescribed, setItemAsDescribed] = useState<RatingStepValue>(10);
  const [reliability, setReliability] = useState<RatingStepValue>(10);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!transaction || !currentUser || !transaction.buyer_id) return null;

  const reviewerRole: ReviewerRole =
    currentUser.id === transaction.buyer_id ? 'buyer' : 'seller';
  const partnerId =
    reviewerRole === 'buyer' ? transaction.seller_id : transaction.buyer_id;
  const partner = getUserById(partnerId);

  const scores: ReviewScores =
    reviewerRole === 'buyer'
      ? {
          communication,
          item_as_described: itemAsDescribed,
          reliability,
        }
      : {
          communication,
          reliability,
        };

  const previewScore = computeOverallScore(scores, reviewerRole);

  const criteriaList: {
    key: 'communication' | 'item_as_described' | 'reliability';
    label: string;
    value: RatingStepValue;
    setter: (v: RatingStepValue) => void;
  }[] =
    reviewerRole === 'buyer'
      ? [
          { key: 'communication', label: 'Comunicare', value: communication, setter: setCommunication },
          {
            key: 'item_as_described',
            label: 'Produs conform descrierii',
            value: itemAsDescribed,
            setter: setItemAsDescribed,
          },
          {
            key: 'reliability',
            label: 'Seriozitate / Punctualitate',
            value: reliability,
            setter: setReliability,
          },
        ]
      : [
          { key: 'communication', label: 'Comunicare', value: communication, setter: setCommunication },
          {
            key: 'reliability',
            label: 'Seriozitate / Punctualitate',
            value: reliability,
            setter: setReliability,
          },
        ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = submitReview(transaction.id, scores, comment);
    if (!res.ok) {
      setError(res.error || 'Nu am putut trimite evaluarea.');
      return;
    }
    setComment('');
    setError(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rating-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl sm:rounded-3xl sm:p-6"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--primary-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--primary)]">
              <Sparkles className="h-3 w-3" />
              {reviewerRole === 'buyer' ? 'Evaluezi vânzătorul' : 'Evaluezi cumpărătorul'}
            </span>
            <h2 id="rating-modal-title" className="mt-1.5 font-heading text-lg font-extrabold text-[var(--text)]">
              Cum a fost tranzacția cu {partner?.name || 'partenerul'}?
            </h2>
            <p className="line-clamp-1 text-xs text-[var(--text-muted)]">
              {transaction.listing_title || 'Anunț Zoona'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Închide"
            className="rounded-full p-1.5 text-[var(--text-subtle)] hover:bg-[var(--surface-muted)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mb-3 rounded-xl bg-[var(--danger-bg)] px-3 py-2 text-xs font-medium text-[var(--danger)]">
            {error}
          </div>
        )}

        <div className="space-y-4">
          {criteriaList.map((crit) => (
            <div key={crit.key}>
              <label className="mb-1.5 block text-xs font-bold text-[var(--text)]">
                {crit.label}
              </label>
              <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                {RATING_STEPS.map((step) => {
                  const active = crit.value === step.value;
                  return (
                    <button
                      key={step.value}
                      type="button"
                      onClick={() => crit.setter(step.value)}
                      className={`flex flex-col items-center justify-center rounded-xl border px-1.5 py-2.5 text-center transition ${
                        active
                          ? step.activeClass
                          : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)] hover:border-[var(--primary)]/40'
                      }`}
                    >
                      <span className="text-lg leading-none" aria-hidden="true">
                        {step.emoji}
                      </span>
                      <span className="mt-1 text-[11px] font-bold leading-tight">
                        {step.label}
                      </span>
                      <span className="text-[10px] opacity-80">
                        {formatScore10(step.value)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 flex items-center justify-between rounded-2xl border border-[var(--border)] bg-[var(--primary-soft)]/50 px-4 py-2.5">
          <span className="text-xs font-semibold text-[var(--text)]">
            Scorul tranzacției (media criteriilor):
          </span>
          <span className="font-heading text-lg font-extrabold text-[var(--primary)]">
            {formatScore10(previewScore)} / 10
          </span>
        </div>

        <div className="mt-4">
          <div className="mb-1 flex items-center justify-between">
            <label htmlFor="rating-comment" className="text-xs font-bold text-[var(--text)]">
              Comentariu scurt (opțional)
            </label>
            <span className="text-[11px] text-[var(--text-subtle)]">
              {comment.length} / 400
            </span>
          </div>
          <textarea
            id="rating-comment"
            rows={3}
            maxLength={400}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Descrie pe scurt experiența ta (comunicare, punctualitate, starea produsului)..."
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-sm text-[var(--text)]"
          />
          <p className="mt-1 text-[11px] text-[var(--text-muted)]">
            Te rugăm să păstrezi un ton civilizat. Evaluarea nu poate fi modificată după trimitere.
          </p>
        </div>

        <div className="mt-3 flex items-center gap-2 rounded-xl bg-[var(--success-bg)] px-3 py-2 text-[11px] text-[#047857]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--success)]" />
          <span>
            Publicare simultană „oarbă”: nota ta rămâne ascunsă până evaluează și {partner?.name || 'cealaltă parte'} (sau la expirarea celor 21 de zile).
          </span>
        </div>

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[var(--border)] px-4 py-3 text-xs font-bold text-[var(--text-muted)]"
          >
            Anulează
          </button>
          <button
            type="submit"
            className="flex-1 rounded-xl bg-[var(--accent)] py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--accent-hover)]"
          >
            Trimite evaluarea ({formatScore10(previewScore)} / 10)
          </button>
        </div>
      </form>
    </div>
  );
}
