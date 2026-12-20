'use client';

import React from 'react';
import { SlidersHorizontal } from 'lucide-react';

export function OpenCookieSettingsButton({
  label = 'Modifică preferințele de cookies',
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('zoona:open-cookie-settings'));
        }
      }}
      className={
        className ||
        'inline-flex items-center gap-2 rounded-xl bg-[var(--primary)] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--primary-hover)]'
      }
    >
      <SlidersHorizontal className="h-4 w-4" />
      <span>{label}</span>
    </button>
  );
}
