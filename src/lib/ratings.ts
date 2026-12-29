import type { RatingStepValue, Review, ReviewerRole, ReviewScores, Transaction, UserProfile } from './types';

export const REVIEW_WINDOW_DAYS = 21;

export const RATING_STEPS: {
  value: RatingStepValue;
  label: string;
  emoji: string;
  badgeClass: string;
  activeClass: string;
}[] = [
  {
    value: 2.5,
    label: 'Slab',
    emoji: '😞',
    badgeClass: 'bg-[var(--danger-bg)] text-[var(--danger)]',
    activeClass: 'border-[var(--danger)] bg-[var(--danger-bg)] text-[var(--danger)] ring-2 ring-[var(--danger)]/20',
  },
  {
    value: 5,
    label: 'Neutru',
    emoji: '😐',
    badgeClass: 'bg-[var(--surface-muted)] text-[var(--text-muted)]',
    activeClass: 'border-[var(--text-subtle)] bg-[var(--surface-muted)] text-[var(--text)] ring-2 ring-[var(--text-subtle)]/20',
  },
  {
    value: 7.5,
    label: 'Bun',
    emoji: '🙂',
    badgeClass: 'bg-[var(--primary-soft)] text-[var(--primary)]',
    activeClass: 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)] ring-2 ring-[var(--primary)]/20',
  },
  {
    value: 10,
    label: 'Foarte bun',
    emoji: '🤩',
    badgeClass: 'bg-[var(--success-bg)] text-[#047857]',
    activeClass: 'border-[var(--success)] bg-[var(--success-bg)] text-[#047857] ring-2 ring-[var(--success)]/20',
  },
];

export function formatScore10(score: number): string {
  return score.toFixed(1).replace('.', ',');
}

export function formatShortDateRo(isoDate: string): string {
  return new Date(isoDate).toLocaleDateString('ro-RO', {
    timeZone: 'Europe/Bucharest',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function computeOverallScore(scores: ReviewScores, role: ReviewerRole): number {
  const values: number[] =
    role === 'buyer'
      ? [
          scores.communication,
          scores.item_as_described ?? scores.communication,
          scores.reliability,
        ]
      : [scores.communication, scores.reliability];
  const avg = values.reduce((sum, v) => sum + v, 0) / values.length;
  return Math.round(avg * 10) / 10;
}

export function isReviewVisible(
  review: Review,
  allReviews: Review[],
  transactions: Transaction[],
  now = new Date()
): boolean {
  if (review.deleted_by_author_at) return false;
  if (review.is_published) return true;

  const tx = transactions.find((t) => t.id === review.transaction_id);
  if (tx && now.getTime() > new Date(tx.review_window_ends_at).getTime()) {
    return true;
  }

  const counterpart = allReviews.find(
    (r) =>
      r.transaction_id === review.transaction_id &&
      r.reviewer_id !== review.reviewer_id &&
      !r.deleted_by_author_at
  );
  return Boolean(counterpart);
}

export function isTransactionWindowOpen(tx: Transaction, now = new Date()): boolean {
  return (
    tx.status === 'completed' &&
    now.getTime() <= new Date(tx.review_window_ends_at).getTime()
  );
}

export interface UserRatingStats {
  avg: number;
  count: number;
  asSellerAvg: number | null;
  asSellerCount: number;
  asBuyerAvg: number | null;
  asBuyerCount: number;
}

export function computeUserRatingStats(
  user: UserProfile | undefined,
  allReviews: Review[],
  transactions: Transaction[]
): UserRatingStats {
  const visibleReceived = allReviews.filter(
    (r) => r.reviewee_id === user?.id && isReviewVisible(r, allReviews, transactions)
  );

  // Reviews where reviewer_role === 'buyer' mean the user was evaluated AS SELLER
  const asSeller = visibleReceived.filter((r) => r.reviewer_role === 'buyer');
  // Reviews where reviewer_role === 'seller' mean the user was evaluated AS BUYER
  const asBuyer = visibleReceived.filter((r) => r.reviewer_role === 'seller');

  const asSellerAvg =
    asSeller.length > 0
      ? Math.round((asSeller.reduce((s, r) => s + r.overall_score, 0) / asSeller.length) * 10) / 10
      : null;

  const asBuyerAvg =
    asBuyer.length > 0
      ? Math.round((asBuyer.reduce((s, r) => s + r.overall_score, 0) / asBuyer.length) * 10) / 10
      : null;

  if (!user) {
    return { avg: 0, count: 0, asSellerAvg: null, asSellerCount: 0, asBuyerAvg: null, asBuyerCount: 0 };
  }

  // If user has historical seed count larger than visible sample reviews, blend smoothly
  const newReviewsCount = Math.max(0, visibleReceived.length);
  if (user.rating_count > newReviewsCount && visibleReceived.length > 0) {
    const baseCount = user.rating_count;
    const avg =
      Math.round(
        ((user.rating_avg * baseCount +
          visibleReceived.reduce((s, r) => s + r.overall_score, 0)) /
          (baseCount + visibleReceived.length)) *
          10
      ) / 10;
    return {
      avg,
      count: baseCount,
      asSellerAvg,
      asSellerCount: asSeller.length,
      asBuyerAvg,
      asBuyerCount: asBuyer.length,
    };
  }

  if (visibleReceived.length > 0) {
    const avg =
      Math.round(
        (visibleReceived.reduce((s, r) => s + r.overall_score, 0) / visibleReceived.length) * 10
      ) / 10;
    return {
      avg,
      count: visibleReceived.length,
      asSellerAvg,
      asSellerCount: asSeller.length,
      asBuyerAvg,
      asBuyerCount: asBuyer.length,
    };
  }

  return {
    avg: user.rating_avg,
    count: user.rating_count,
    asSellerAvg: null,
    asSellerCount: 0,
    asBuyerAvg: null,
    asBuyerCount: 0,
  };
}
