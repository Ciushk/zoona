'use client';

import { useEffect } from 'react';
import { isAndroidWebViewOrNative } from '@/lib/capacitor';

const RELOAD_KEY = 'zoona_resume_blank_reload_at';
const RELOAD_GUARD_MS = 30_000;

function isAppUiBlank(): boolean {
  const body = document.body;
  if (!body) return true;
  if (body.childElementCount === 0) return true;
  const header = document.querySelector('header');
  const main = document.querySelector('main');
  if (!header && !main) return true;
  const text = (body.innerText || '').replace(/\s+/g, ' ').trim();
  if (!header && text.length === 0) return true;
  return false;
}

function recentlyReloaded(): boolean {
  try {
    const previous = Number(window.sessionStorage.getItem(RELOAD_KEY) || '0');
    return Number.isFinite(previous) && Date.now() - previous < RELOAD_GUARD_MS;
  } catch {
    return false;
  }
}

function markReloaded(): void {
  try {
    window.sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    // Ignore storage errors; the reload itself is still safe once.
  }
}

export function ResumeBlankRecovery() {
  useEffect(() => {
    if (isAndroidWebViewOrNative()) return;
    let timer = 0;

    const check = () => {
      if (document.visibilityState !== 'visible') return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (document.visibilityState !== 'visible') return;
        if (!isAppUiBlank()) return;
        if (recentlyReloaded()) return;
        markReloaded();
        window.location.reload();
      }, 400);
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') check();
    };
    const onPageShow = () => check();

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, []);

  return null;
}
