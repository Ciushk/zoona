'use client';

import React, { useLayoutEffect, useRef, useState } from 'react';
import { Minus, Package, Plus } from 'lucide-react';

const MAX_STOCK = 9999;

interface QuickStockControlProps {
  stock: number;
  title: string;
  onSave: (stock: number) => void;
  onSellLast: (remainingStock: number) => void;
}

export function QuickStockControl({ stock, title, onSave, onSellLast }: QuickStockControlProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const draftRef = useRef<string | null>(null);
  const currentRef = useRef(stock);

  useLayoutEffect(() => {
    currentRef.current = stock;
  }, [stock]);

  const apply = (next: number): boolean => {
    setError(null);
    if (next === 0) {
      onSellLast(currentRef.current);
      return false;
    }
    if (!Number.isInteger(next) || next < 1 || next > MAX_STOCK) {
      setError('Introdu un număr întreg între 1 și 9999.');
      return false;
    }
    if (next !== currentRef.current) {
      currentRef.current = next;
      onSave(next);
    }
    return true;
  };

  const closeEditor = () => {
    draftRef.current = null;
    setDraft(null);
  };

  // Returns false when the draft opened the sold dialog or was invalid.
  const commitDraft = (): boolean => {
    const value = draftRef.current;
    if (value === null) return true;
    closeEditor();
    const trimmed = value.trim();
    if (!/^\d+$/.test(trimmed)) {
      setError('Introdu un număr întreg între 1 și 9999.');
      return false;
    }
    return apply(Number(trimmed));
  };

  const step = (delta: number) => {
    if (!commitDraft()) return;
    const next = currentRef.current + delta;
    if (next > MAX_STOCK) return;
    apply(Math.max(0, next));
  };

  const buttonClass =
    'inline-flex h-11 w-11 shrink-0 items-center justify-center text-[var(--text)] transition hover:bg-[var(--primary-soft)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#2563EB] disabled:cursor-not-allowed disabled:opacity-40';

  return (
    <div className="mt-3 rounded-xl bg-[var(--surface-muted)] px-3 py-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
          <Package className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Stoc</span>
          {stock === 1 && (
            <span className="font-bold text-amber-700 dark:text-amber-300">· Ultima bucată</span>
          )}
        </div>

        <div
          role="group"
          aria-label={`Stoc pentru ${title}`}
          className="inline-flex shrink-0 items-center overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]"
        >
          <button
            type="button"
            className={buttonClass}
            aria-label="Scade stocul cu o bucată"
            onMouseDown={(e) => {
              if (draftRef.current !== null) e.preventDefault();
            }}
            onClick={() => step(-1)}
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>

          {draft !== null ? (
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={4}
              autoFocus
              value={draft}
              aria-label="Număr exact de bucăți în stoc"
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => {
                const value = e.target.value.replace(/[^0-9]/g, '').slice(0, 4);
                draftRef.current = value;
                setDraft(value);
              }}
              onBlur={() => {
                commitDraft();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitDraft();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  closeEditor();
                  setError(null);
                }
              }}
              className="h-11 w-24 border-0 bg-transparent px-1 text-center text-base font-bold tabular-nums text-[var(--text)] outline-none ring-2 ring-inset ring-[#2563EB]/40"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                const value = String(currentRef.current);
                draftRef.current = value;
                setDraft(value);
                setError(null);
              }}
              aria-label={`Stoc: ${stock} buc. Apasă pentru a introduce numărul exact`}
              title="Apasă pentru a modifica stocul"
              className="inline-flex h-11 min-w-24 items-center justify-center px-2 text-sm font-bold tabular-nums text-[var(--text)] underline decoration-[var(--border)] decoration-dotted underline-offset-4 transition hover:bg-[var(--surface-muted)]"
            >
              <span aria-live="polite">{stock} buc.</span>
            </button>
          )}

          <button
            type="button"
            className={buttonClass}
            aria-label="Crește stocul cu o bucată"
            disabled={stock >= MAX_STOCK && draft === null}
            onMouseDown={(e) => {
              if (draftRef.current !== null) e.preventDefault();
            }}
            onClick={() => step(1)}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
      {draft !== null && (
        <p className="pb-1 pt-0.5 text-right text-[11px] text-[var(--text-muted)]">
          Se salvează când apeși Enter sau ieși din câmp.
        </p>
      )}
      {error && (
        <p role="alert" className="pb-1 pt-0.5 text-xs font-medium text-[var(--danger)]">
          {error}
        </p>
      )}
    </div>
  );
}
