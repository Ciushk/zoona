'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';

export interface MobileSelectOption {
  value: string;
  label: string;
}

interface MobileSelectFieldProps {
  id?: string;
  title: string;
  value: string;
  options: MobileSelectOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  searchable?: boolean;
  className?: string;
}

export function MobileSelectField({
  id,
  title,
  value,
  options,
  onChange,
  disabled = false,
  placeholder,
  ariaLabel,
  searchable,
  className = '',
}: MobileSelectFieldProps) {
  const [open, setOpen] = useState(false);
  const [filterText, setFilterText] = useState('');

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value]
  );

  const showSearch = searchable ?? options.length > 10;

  const filteredOptions = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => opt.label.toLowerCase().includes(q));
  }, [options, filterText]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open]);

  const handleClose = () => {
    setOpen(false);
    setFilterText('');
  };

  return (
    <>
      <button
        type="button"
        id={id}
        disabled={disabled}
        aria-label={ariaLabel || title}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          if (!disabled) {
            setFilterText('');
            setOpen(true);
          }
        }}
        className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-none border-0 border-b-[1.5px] border-[var(--border)] bg-transparent px-3 text-left text-sm font-medium text-[var(--text)] transition hover:border-b-[var(--primary)]/50 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      >
        <span className="truncate">
          {selectedOption?.label || placeholder || title}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-subtle)]" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/50 p-3 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={(e) => {
            if (e.target === e.currentTarget) handleClose();
          }}
        >
          <div className="flex max-h-[75dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl">
            {/* Top bar: Title left, Închide X right */}
            <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3">
              <h3 className="font-heading text-sm font-extrabold text-[var(--text)] truncate">
                {title}
              </h3>
              <button
                type="button"
                onClick={handleClose}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-2.5 py-1.5 text-xs font-bold text-[var(--text)] transition hover:border-[var(--primary)] hover:text-[var(--primary)]"
              >
                <span>Închide</span>
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {showSearch && (
              <div className="border-b border-[var(--border)] px-3 py-2.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-subtle)]" />
                  <input
                    type="text"
                    value={filterText}
                    onChange={(e) => setFilterText(e.target.value)}
                    placeholder={`Caută ${title.toLowerCase()}...`}
                    className="min-h-[38px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] pl-8 pr-3 text-xs text-[var(--text)] placeholder:text-[var(--text-subtle)] focus:border-[var(--primary)] focus:bg-[var(--surface)] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div className="flex-1 space-y-1 overflow-y-auto p-2">
              {filteredOptions.length === 0 ? (
                <p className="px-3 py-6 text-center text-xs text-[var(--text-muted)]">
                  Nicio opțiune găsită.
                </p>
              ) : (
                filteredOptions.map((opt) => {
                  const isSelected = opt.value === value;
                  return (
                    <button
                      key={`${opt.value}-${opt.label}`}
                      type="button"
                      onClick={() => {
                        onChange(opt.value);
                        handleClose();
                      }}
                      className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm transition ${
                        isSelected
                          ? 'bg-[var(--primary-soft)] font-bold text-[var(--primary)]'
                          : 'font-medium text-[var(--text)] hover:bg-[var(--surface-muted)]'
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      {isSelected && <Check className="h-4 w-4 shrink-0 text-[var(--primary)]" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
