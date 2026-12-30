'use client';

import { useEffect, useState } from 'react';
import { evaluateFreePromo } from '@/lib/free-promo';

// Client-only clock so prerendered publishing pages don't advertise an ended campaign.
export function useFreePromoNow(user: object | null | undefined): number | null {
  const [now, setNow] = useState<number | null>(null);
  const expiresAt = evaluateFreePromo(user || {}, { now: 0 }).expiresAt;

  useEffect(() => {
    let timer: number | undefined;
    const update = () => {
      window.clearTimeout(timer);
      const current = Date.now();
      setNow(current);
      if (expiresAt !== null && current < expiresAt) {
        timer = window.setTimeout(
          update,
          Math.min(expiresAt - current + 50, 2147483647)
        );
      }
    };
    timer = window.setTimeout(update, 0);
    window.addEventListener('focus', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, [expiresAt]);

  return now;
}
