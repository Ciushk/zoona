import type { ReactNode } from 'react';
import { MessageCircle } from 'lucide-react';

export function PriceDisplay({
  priceType,
  label,
  size = 'default',
  className = '',
  hidePhone = false,
  children,
}: {
  priceType?: string | null;
  label?: string | null;
  size?: 'default' | 'compact' | 'detail';
  className?: string;
  hidePhone?: boolean;
  children?: ReactNode;
}) {
  const onRequest = priceType === 'on_request' || (priceType === undefined && label === 'Preț la cerere');
  if (!onRequest) return <>{children}</>;

  if (size === 'detail') {
    return (
      <span data-price-on-request="" className={`block max-w-full min-w-0 font-sans ${className}`}>
        <span className="block font-sans text-[24px] font-bold leading-tight text-[var(--text)]">
          Preț la cerere
        </span>
        <span className="mt-1 block font-sans text-[14px] font-normal leading-snug text-[var(--text-muted)]">
          {hidePhone
            ? 'Întreabă vânzătorul prin mesaj.'
            : 'Întreabă vânzătorul prin mesaj sau la telefon.'}
        </span>
      </span>
    );
  }

  const sizeClass =
    size === 'compact'
      ? 'align-middle text-[15px] leading-[22px] lg:text-[16px] lg:leading-[24px]'
      : 'h-[22px] align-middle text-[15px] leading-[22px] lg:h-[24px] lg:text-[16px] lg:leading-[24px]';

  return (
    <span
      data-price-on-request=""
      className={`inline-flex max-w-full min-w-0 items-center gap-1.5 font-sans font-semibold tracking-normal text-[var(--text)] [font-variant-numeric:normal] ${sizeClass} ${className}`}
    >
      <MessageCircle
        aria-hidden="true"
        size={14}
        strokeWidth={2}
        className={`shrink-0 text-[var(--text-muted)] ${className.includes('!text-') ? '!text-current' : ''}`}
      />
      <span className="min-w-0 truncate">Preț la cerere</span>
    </span>
  );
}
