'use client';

import React from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';

interface DeleteListingModalProps {
  open: boolean;
  listingTitle: string;
  deleting?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function DeleteListingModal({
  open,
  listingTitle,
  deleting = false,
  onConfirm,
  onCancel,
}: DeleteListingModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[140] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-listing-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !deleting) onCancel();
      }}
    >
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--danger-bg)] text-[var(--danger)]">
              <AlertTriangle className="h-5 w-5" />
            </span>
            <h3
              id="delete-listing-modal-title"
              className="font-heading text-base font-extrabold text-[var(--text)]"
            >
              Confirmare ștergere anunț
            </h3>
          </div>
          <button
            type="button"
            disabled={deleting}
            onClick={onCancel}
            aria-label="Închide"
            className="rounded-full p-1.5 text-[var(--text-subtle)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)] disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-[var(--text)]">
          Urmează să ștergi anunțul{' '}
          <strong className="font-bold">„{listingTitle}”</strong>. Ești sigur?
        </p>
        <p className="mt-1.5 text-xs text-[var(--text-muted)]">
          Anunțul și fotografiile asociate vor fi eliminate definitiv.
        </p>

        <div className="mt-5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            id="delete-listing-cancel-btn"
            disabled={deleting}
            onClick={onCancel}
            className="min-h-[42px] rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2 text-xs font-bold text-[var(--text)] transition hover:border-[var(--primary)] disabled:opacity-50"
          >
            Anulează
          </button>
          <button
            type="button"
            id="delete-listing-confirm-btn"
            disabled={deleting}
            onClick={onConfirm}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[var(--danger)] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:opacity-90 disabled:opacity-60"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{deleting ? 'Se șterge...' : 'Șterge'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
