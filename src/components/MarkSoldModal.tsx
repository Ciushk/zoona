'use client';

import React, { useMemo, useState } from 'react';
import { CheckCircle2, MessageCircle, UserCheck, X } from 'lucide-react';
import { formatRelativeTimeRo, getInitials } from '@/lib/diacritics';
import { useMarketplace } from './MarketplaceProvider';

interface MarkSoldModalProps {
  listingId: string | null;
  transactionId?: string | null;
  preselectedBuyerId?: string | null;
  onClose: () => void;
  onCompleted?: (transactionId: string, buyerId: string | null) => void;
}

export function MarkSoldModal({
  listingId,
  transactionId,
  preselectedBuyerId,
  onClose,
  onCompleted,
}: MarkSoldModalProps) {
  const {
    listings,
    conversations,
    getUserById,
    markListingAsSold,
    assignTransactionBuyer,
  } = useMarketplace();

  const listing = listings.find((l) => l.id === listingId);
  const candidates = useMemo(() => {
    if (!listing) return [];
    const seen = new Set<string>();
    return conversations
      .filter((c) => c.listing_id === listing.id && c.seller_id === listing.user_id)
      .sort((a, b) => new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime())
      .filter((c) => {
        if (seen.has(c.buyer_id)) return false;
        seen.add(c.buyer_id);
        return true;
      });
  }, [conversations, listing]);

  const [selectedBuyerId, setSelectedBuyerId] = useState<string | null>(
    preselectedBuyerId || candidates[0]?.buyer_id || null
  );

  if (!listingId || !listing) return null;

  const handleConfirm = (buyerId: string | null) => {
    if (transactionId && buyerId) {
      assignTransactionBuyer(transactionId, buyerId);
      onCompleted?.(transactionId, buyerId);
      onClose();
      return;
    }
    const tx = markListingAsSold(listing.id, buyerId);
    if (tx) {
      onCompleted?.(tx.id, buyerId);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mark-sold-title"
    >
      <div className="w-full max-w-md rounded-t-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl sm:rounded-3xl sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id="mark-sold-title" className="font-heading text-lg font-extrabold text-[var(--text)]">
              {transactionId ? 'Alege cumpărătorul' : 'Marchează anunțul ca vândut'}
            </h2>
            <p className="mt-1 line-clamp-1 text-xs text-[var(--text-muted)]">
              {listing.title}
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

        <p className="mb-3 text-xs leading-relaxed text-[var(--text-muted)]">
          Alege persoana cu care ai finalizat tranzacția din conversațiile pe chat. Ambele părți vor
          primi o invitație de evaluare valabilă <strong>21 de zile</strong>.
        </p>

        {candidates.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-4 text-center text-xs text-[var(--text-muted)]">
            <MessageCircle className="mx-auto mb-1.5 h-5 w-5 text-[var(--text-subtle)]" />
            Nu există încă conversații pe chat pentru acest anunț.
          </div>
        ) : (
          <div className="max-h-60 space-y-2 overflow-y-auto">
            {candidates.map((conv) => {
              const buyer = getUserById(conv.buyer_id);
              const active = selectedBuyerId === conv.buyer_id;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => setSelectedBuyerId(conv.buyer_id)}
                  className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition ${
                    active
                      ? 'border-[var(--primary)] bg-[var(--primary-soft)] ring-2 ring-[var(--primary)]/20'
                      : 'border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)]'
                  }`}
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-soft)] font-heading text-xs font-extrabold text-[var(--primary)]">
                    {buyer ? getInitials(buyer.name) : 'U'}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-[var(--text)]">
                      {buyer?.name || 'Cumpărător Zoona'}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Ultimul mesaj {formatRelativeTimeRo(conv.last_message_at)}
                    </p>
                  </div>
                  {active && <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--primary)]" />}
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-5 flex flex-col gap-2">
          {candidates.length > 0 && (
            <button
              type="button"
              disabled={!selectedBuyerId}
              onClick={() => handleConfirm(selectedBuyerId)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary)] py-3 text-sm font-bold text-white transition hover:bg-[var(--primary-hover)] disabled:opacity-50"
            >
              <UserCheck className="h-4 w-4" />
              Confirmă vânzarea și trimite invitație
            </button>
          )}
          {!transactionId && (
            <button
              type="button"
              onClick={() => handleConfirm(null)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] py-2.5 text-xs font-semibold text-[var(--text-muted)] transition hover:text-[var(--text)]"
            >
              Aleg mai târziu (după predare)
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
