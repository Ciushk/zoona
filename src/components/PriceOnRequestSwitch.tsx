'use client';

import { useRef } from 'react';
import { MessageCircle } from 'lucide-react';
import type { PriceType, SubcategoryPriceMode } from '@/lib/types';

export function PriceOnRequestSwitch({
  id,
  priceType,
  price,
  priceMode,
  fallbackPriceType,
  onChange,
}: {
  id: string;
  priceType: PriceType;
  price: string;
  priceMode: SubcategoryPriceMode;
  fallbackPriceType: PriceType;
  onChange: (next: { priceType: PriceType; price: string }) => void;
}) {
  const previous = useRef<{ priceType: PriceType; price: string } | null>(null);
  const checked = priceType === 'on_request';

  const toggle = () => {
    if (!checked) {
      previous.current = { priceType, price };
      onChange({ priceType: 'on_request', price });
      return;
    }
    const prev = previous.current;
    previous.current = null;
    if (prev) {
      const canBeFree = priceMode === 'sale' || priceMode === 'sale_or_free';
      const canExchange = canBeFree || priceMode === 'property_mixed';
      const incompatible =
        (prev.priceType === 'free' && !canBeFree) ||
        (prev.priceType === 'exchange' && !canExchange);
      if (!incompatible) {
        onChange(prev);
        return;
      }
    }
    onChange({
      priceType: fallbackPriceType,
      price: Number(price) > 0 ? price : '',
    });
  };

  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label="Preț la cerere"
      aria-describedby={`${id}-description`}
      onClick={toggle}
      className="flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-3 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
    >
      <span className="flex min-w-0 flex-1 items-center gap-3">
        <MessageCircle size={18} strokeWidth={2} className="h-[18px] w-[18px] shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold text-[var(--text)]">
            Preț la cerere
          </span>
          <span id={`${id}-description`} className="block text-xs text-[var(--text-muted)]">
            Cumpărătorii te întreabă de preț prin mesaj sau telefon.
          </span>
        </span>
      </span>
      <span aria-hidden="true" className={`relative inline-flex h-[30px] w-[52px] shrink-0 items-center rounded-full p-[3px] transition-colors ${checked ? 'bg-[#0F172A] dark:bg-[#F8FAFC]' : 'bg-[var(--border)]'}`}>
        <span aria-hidden="true" className={`h-[24px] w-[24px] rounded-full bg-white transition-transform dark:bg-[#0B1120] ${checked ? 'translate-x-[22px]' : 'translate-x-0'}`} />
      </span>
    </button>
  );
}
