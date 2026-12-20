'use client';

import React, { useMemo, useState } from 'react';
import {
  Clock,
  EyeOff,
  Flag,
  MessageSquareReply,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { formatRelativeTimeRo } from '@/lib/diacritics';
import {
  formatScore10,
  formatShortDateRo,
  isReviewVisible,
  isTransactionWindowOpen,
} from '@/lib/ratings';
import type { Transaction } from '@/lib/types';
import { useMarketplace } from '@/components/MarketplaceProvider';
import { MarkSoldModal } from '@/components/MarkSoldModal';
import { RatingModal } from '@/components/RatingModal';

export function MyReviewsPanel() {
  const {
    currentUser,
    transactions,
    reviews,
    getUserById,
    replyToReview,
    deleteReview,
    reportReview,
  } = useMarketplace();

  const [tab, setTab] = useState<'todo' | 'received' | 'sent'>('todo');
  const [ratingTx, setRatingTx] = useState<Transaction | null>(null);
  const [assigningTx, setAssigningTx] = useState<Transaction | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyOpenId, setReplyOpenId] = useState<string | null>(null);

  const pendingToRate = useMemo(() => {
    if (!currentUser) return [];
    return transactions.filter((tx) => {
      if (!isTransactionWindowOpen(tx)) return false;
      const isParticipant = tx.seller_id === currentUser.id || tx.buyer_id === currentUser.id;
      if (!isParticipant) return false;
      if (!tx.buyer_id) return tx.seller_id === currentUser.id;
      const alreadyRated = reviews.some(
        (r) => r.transaction_id === tx.id && r.reviewer_id === currentUser.id
      );
      return !alreadyRated;
    });
  }, [currentUser, reviews, transactions]);

  const receivedReviews = useMemo(() => {
    if (!currentUser) return [];
    return reviews.filter(
      (r) =>
        r.reviewee_id === currentUser.id &&
        isReviewVisible(r, reviews, transactions)
    );
  }, [currentUser, reviews, transactions]);

  const sentReviews = useMemo(() => {
    if (!currentUser) return [];
    return reviews.filter(
      (r) => r.reviewer_id === currentUser.id && !r.deleted_by_author_at
    );
  }, [currentUser, reviews]);

  if (!currentUser) return null;

  const handleReplySubmit = (reviewId: string) => {
    const text = replyDrafts[reviewId] || '';
    const res = replyToReview(reviewId, text);
    if (res.ok) {
      setReplyOpenId(null);
      setReplyDrafts((prev) => ({ ...prev, [reviewId]: '' }));
    }
  };

  return (
    <div>
      {/* Double-blind info banner */}
      <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-[var(--primary)]/20 bg-[var(--primary-soft)]/70 p-3.5 text-xs text-[var(--text)]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />
        <p>
          <strong>Evaluare reciprocă corectă:</strong> notele devin vizibile simultan când ambele
          părți au evaluat tranzacția sau la 21 de zile de la finalizare.
        </p>
      </div>

      {/* Sub-tabs */}
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-2">
        <button
          type="button"
          onClick={() => setTab('todo')}
          className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
            tab === 'todo'
              ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)]'
          }`}
        >
          De evaluat ({pendingToRate.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('received')}
          className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
            tab === 'received'
              ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)]'
          }`}
        >
          Primite ({receivedReviews.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('sent')}
          className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
            tab === 'sent'
              ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)]'
          }`}
        >
          Trimise ({sentReviews.length})
        </button>
      </div>

      {/* Tab Content */}
      <div className="mt-4 space-y-3">
        {tab === 'todo' && (
          <>
            {pendingToRate.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
                <p className="font-heading text-base font-bold text-[var(--text)]">
                  Nu ai tranzacții de evaluat momentan
                </p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Când marchezi un anunț ca „Vândut” și alegi cumpărătorul din chat, evaluarea apare
                  aici timp de 21 de zile.
                </p>
              </div>
            ) : (
              pendingToRate.map((tx) => {
                const isSeller = tx.seller_id === currentUser.id;
                const partner = tx.buyer_id
                  ? getUserById(isSeller ? tx.buyer_id : tx.seller_id)
                  : undefined;

                return (
                  <div
                    key={tx.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <span className="inline-block rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--accent)]">
                        {isSeller ? 'Ai vândut către' : 'Ai cumpărat de la'}{' '}
                        {partner?.name || 'cumpărător neales'}
                      </span>
                      <p className="mt-1 truncate font-heading text-sm font-bold text-[var(--text)]">
                        {tx.listing_title || 'Anunț Zoona'}
                      </p>
                      <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-[var(--text-muted)]">
                        <Clock className="h-3.5 w-3.5" />
                        Termen limită: {formatShortDateRo(tx.review_window_ends_at)}
                      </p>
                    </div>

                    {tx.buyer_id ? (
                      <button
                        type="button"
                        onClick={() => setRatingTx(tx)}
                        className="shrink-0 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[var(--accent-hover)]"
                      >
                        Evaluează acum
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setAssigningTx(tx)}
                        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[var(--primary-hover)]"
                      >
                        <UserCheck className="h-4 w-4" />
                        Alege cumpărătorul
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </>
        )}

        {tab === 'received' && (
          <>
            {receivedReviews.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--text-muted)]">
                Momentan nu ai evaluări publicate.
              </div>
            ) : (
              receivedReviews.map((rev) => {
                const roleLabel =
                  rev.reviewer_role === 'buyer' ? 'Ca vânzător' : 'Ca cumpărător';
                const reviewer = getUserById(rev.reviewer_id);
                return (
                  <div
                    key={rev.id}
                    className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-heading text-sm font-bold text-[var(--text)]">
                            {rev.reviewer_name || reviewer?.name || 'Utilizator Zoona'}
                          </span>
                          <span className="rounded-full bg-[var(--primary-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--primary)]">
                            {roleLabel}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-muted)]">
                          {rev.listing_title || 'Tranzacție Zoona'} ·{' '}
                          {formatRelativeTimeRo(rev.created_at)}
                        </p>
                      </div>

                      <span className="rounded-xl bg-[var(--success-bg)] px-2.5 py-1 font-heading text-sm font-extrabold text-[#047857] dark:text-emerald-300">
                        {formatScore10(rev.overall_score)} / 10
                      </span>
                    </div>

                    {rev.comment && (
                      <p className="mt-2.5 text-sm leading-relaxed text-[var(--text)]">
                        {rev.comment}
                      </p>
                    )}

                    {rev.reply_text ? (
                      <div className="mt-3 rounded-xl border-l-2 border-[var(--primary)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-xs">
                        <p className="font-bold text-[var(--primary)]">Răspunsul tău public</p>
                        <p className="mt-0.5 text-[var(--text)]">{rev.reply_text}</p>
                      </div>
                    ) : replyOpenId === rev.id ? (
                      <div className="mt-3 space-y-2">
                        <textarea
                          rows={2}
                          maxLength={400}
                          value={replyDrafts[rev.id] || ''}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({ ...prev, [rev.id]: e.target.value }))
                          }
                          placeholder="Scrie un răspuns public (poți răspunde o singură dată)..."
                          className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-2.5 text-xs text-[var(--text)]"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleReplySubmit(rev.id)}
                            className="rounded-lg bg-[var(--primary)] px-3 py-1.5 text-xs font-bold text-white"
                          >
                            Publică răspunsul
                          </button>
                          <button
                            type="button"
                            onClick={() => setReplyOpenId(null)}
                            className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs text-[var(--text-muted)]"
                          >
                            Anulează
                          </button>
                        </div>
                      </div>
                    ) : null}

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-2.5">
                      {!rev.reply_text ? (
                        <button
                          type="button"
                          onClick={() => setReplyOpenId(rev.id)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline"
                        >
                          <MessageSquareReply className="h-3.5 w-3.5" />
                          Răspunde public
                        </button>
                      ) : (
                        <span />
                      )}

                      <button
                        type="button"
                        onClick={() => reportReview(rev.id, 'Conținut abuziv sau neconform')}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-subtle)] hover:text-[var(--danger)]"
                      >
                        <Flag className="h-3 w-3" />
                        Raportează recenzia
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </>
        )}

        {tab === 'sent' && (
          <>
            {sentReviews.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--text-muted)]">
                Nu ai trimis încă nicio evaluare.
              </div>
            ) : (
              sentReviews.map((rev) => {
                const tx = transactions.find((t) => t.id === rev.transaction_id);
                const visible = isReviewVisible(rev, reviews, transactions);
                const partner = getUserById(rev.reviewee_id);

                return (
                  <div
                    key={rev.id}
                    className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-heading text-sm font-bold text-[var(--text)]">
                          Pentru {partner?.name || 'Utilizator Zoona'} ·{' '}
                          <span className="font-normal text-[var(--text-muted)]">
                            {rev.listing_title || 'Anunț Zoona'}
                          </span>
                        </p>
                        <p className="text-xs text-[var(--text-subtle)]">
                          Trimisă {formatRelativeTimeRo(rev.created_at)}
                        </p>
                      </div>
                      <span className="rounded-xl bg-[var(--primary-soft)] px-2.5 py-1 font-heading text-sm font-extrabold text-[var(--primary)]">
                        {formatScore10(rev.overall_score)} / 10
                      </span>
                    </div>

                    {!visible && tx && (
                      <div className="mt-2.5 flex items-center gap-2 rounded-xl bg-[var(--warning-bg)] px-3 py-2 text-xs font-medium text-[#92400E] dark:text-amber-300">
                        <EyeOff className="h-4 w-4 shrink-0 text-[var(--warning)]" />
                        <span>
                          Trimisă — devine vizibilă când evaluează și {partner?.name || 'cealaltă parte'} sau pe{' '}
                          {formatShortDateRo(tx.review_window_ends_at)}.
                        </span>
                      </div>
                    )}

                    {rev.comment && (
                      <p className="mt-2.5 text-sm text-[var(--text)]">{rev.comment}</p>
                    )}

                    <div className="mt-3 flex items-center justify-between border-t border-[var(--border)] pt-2.5">
                      <span className="text-[11px] text-[var(--text-subtle)]">
                        Evaluările trimise nu se pot edita.
                      </span>
                      <button
                        type="button"
                        onClick={() => deleteReview(rev.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--danger)] hover:underline"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Șterge definitiv
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </>
        )}
      </div>

      <RatingModal transaction={ratingTx} onClose={() => setRatingTx(null)} />
      <MarkSoldModal
        listingId={assigningTx?.listing_id || null}
        transactionId={assigningTx?.id || null}
        onClose={() => setAssigningTx(null)}
      />
    </div>
  );
}
