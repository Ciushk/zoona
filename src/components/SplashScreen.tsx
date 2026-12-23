'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { Car, Home, Smartphone, Wrench } from 'lucide-react';
import { useMarketplace } from './MarketplaceProvider';

const SPLASH_STORAGE_KEY = 'zoona_splash_shown';
const MIN_DURATION_MS = 1150;
const MAX_DURATION_MS = 2300;
const REDUCED_MOTION_MAX_MS = 600;
const FADE_OUT_MS = 250;

const BOT_UA_REGEX = /bot|crawler|spider|headless|lighthouse|googlebot|bingbot|slurp|duckduckbot/i;

const subscribeNoop = () => () => {};

function getShouldRenderSplashClient(): boolean {
  if (typeof window === 'undefined') return false;
  if (navigator.webdriver || BOT_UA_REGEX.test(navigator.userAgent)) return false;
  try {
    return window.sessionStorage.getItem(SPLASH_STORAGE_KEY) !== '1';
  } catch {
    return false;
  }
}

function getShouldRenderSplashServer(): boolean {
  return false;
}

function getReducedMotionClient(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getReducedMotionServer(): boolean {
  return false;
}

export function SplashScreen() {
  const { appReady } = useMarketplace();
  const canShowOnClient = useSyncExternalStore(
    subscribeNoop,
    getShouldRenderSplashClient,
    getShouldRenderSplashServer
  );
  const reducedMotion = useSyncExternalStore(
    subscribeNoop,
    getReducedMotionClient,
    getReducedMotionServer
  );

  // stage: 0..3 = category icons, 4 = final 'Z'
  const [stage, setStage] = useState<number>(0);
  const [minElapsed, setMinElapsed] = useState<boolean>(false);
  const [maxElapsed, setMaxElapsed] = useState<boolean>(false);
  const [phase, setPhase] = useState<'visible' | 'fading' | 'hidden'>('visible');

  // Icon sequence timers
  useEffect(() => {
    if (!canShowOnClient || reducedMotion) return;

    const t1 = window.setTimeout(() => setStage(1), 210);
    const t2 = window.setTimeout(() => setStage(2), 420);
    const t3 = window.setTimeout(() => setStage(3), 630);
    const t4 = window.setTimeout(() => setStage(4), 840);
    const tMin = window.setTimeout(() => setMinElapsed(true), MIN_DURATION_MS);
    const tMax = window.setTimeout(() => setMaxElapsed(true), MAX_DURATION_MS);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
      window.clearTimeout(tMin);
      window.clearTimeout(tMax);
    };
  }, [canShowOnClient, reducedMotion]);

  // Reduced-motion cap timer
  useEffect(() => {
    if (!canShowOnClient || !reducedMotion) return;
    const tCap = window.setTimeout(() => setMaxElapsed(true), REDUCED_MOTION_MAX_MS);
    return () => window.clearTimeout(tCap);
  }, [canShowOnClient, reducedMotion]);

  const shouldClose = canShowOnClient && (reducedMotion ? appReady || maxElapsed : (minElapsed && appReady) || maxElapsed);

  useEffect(() => {
    if (!shouldClose || phase !== 'visible') return;

    const tFade = window.setTimeout(() => {
      setPhase('fading');
    }, 0);
    const tDone = window.setTimeout(() => {
      try {
        window.sessionStorage.setItem(SPLASH_STORAGE_KEY, '1');
      } catch {}
      setPhase('hidden');
    }, FADE_OUT_MS);

    return () => {
      window.clearTimeout(tFade);
      window.clearTimeout(tDone);
    };
  }, [shouldClose, phase]);

  if (!canShowOnClient || phase === 'hidden') {
    return null;
  }

  const effectiveStage = reducedMotion ? 4 : stage;
  const progressPercent = reducedMotion
    ? 100
    : effectiveStage === 0
    ? 22
    : effectiveStage === 1
    ? 42
    : effectiveStage === 2
    ? 62
    : effectiveStage === 3
    ? 82
    : 100;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[100] flex select-none flex-col items-center justify-center bg-[var(--bg)] px-6 transition-all duration-250 ease-out ${
        phase === 'fading' ? 'pointer-events-none scale-[1.03] opacity-0' : 'opacity-100'
      }`}
    >
      {/* Center Lockup: [Pin]oona */}
      <div className="flex items-center gap-1">
        {/* Zoona Blue Pin with animated category icon -> Z */}
        <div className="relative flex h-14 w-12 items-center justify-center sm:h-16 sm:w-14">
          {/* Soft glow behind pin */}
          <div className="absolute inset-1 rounded-full bg-[#2563EB]/25 blur-xl" />

          {/* Pin silhouette */}
          <svg
            viewBox="0 0 48 56"
            className="relative h-full w-full drop-shadow-[0_8px_22px_rgba(37,99,235,0.35)]"
            fill="none"
          >
            <path
              d="M24 2C11.85 2 2 11.85 2 24c0 14.3 18.08 28.4 20.62 30.31a2.3 2.3 0 0 0 2.76 0C27.92 52.4 46 38.3 46 24 46 11.85 36.15 2 24 2Z"
              fill="#2563EB"
            />
          </svg>

          {/* Animated inner icon / Z */}
          <div className="absolute top-[11px] flex h-7 w-7 items-center justify-center text-white sm:top-[13px] sm:h-8 sm:w-8">
            <span
              className={`absolute flex items-center justify-center transition-all duration-200 ${
                effectiveStage === 0 ? 'scale-100 opacity-100' : 'scale-75 opacity-0'
              }`}
            >
              <Car className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={2.4} />
            </span>
            <span
              className={`absolute flex items-center justify-center transition-all duration-200 ${
                effectiveStage === 1 ? 'scale-100 opacity-100' : 'scale-75 opacity-0'
              }`}
            >
              <Home className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={2.4} />
            </span>
            <span
              className={`absolute flex items-center justify-center transition-all duration-200 ${
                effectiveStage === 2 ? 'scale-100 opacity-100' : 'scale-75 opacity-0'
              }`}
            >
              <Smartphone className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={2.4} />
            </span>
            <span
              className={`absolute flex items-center justify-center transition-all duration-200 ${
                effectiveStage === 3 ? 'scale-100 opacity-100' : 'scale-75 opacity-0'
              }`}
            >
              <Wrench className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={2.4} />
            </span>
            <span
              className={`font-heading text-2xl font-extrabold leading-none text-white transition-all duration-300 ease-out sm:text-[28px] ${
                effectiveStage === 4 ? 'scale-110 opacity-100' : 'scale-50 opacity-0'
              }`}
            >
              Z
            </span>
          </div>
        </div>

        {/* Wordmark suffix */}
        <span className="font-heading text-4xl font-extrabold tracking-tight text-[var(--text)] sm:text-5xl">
          oona
        </span>
      </div>

      {/* Slogan */}
      <p
        className={`mt-4 font-heading text-sm font-semibold tracking-tight text-[var(--text-subtle)] transition-opacity duration-300 sm:text-base ${
          reducedMotion || effectiveStage >= 1 ? 'opacity-100' : 'opacity-0'
        }`}
      >
        Totul în zoona ta.
      </p>

      {/* Subtle thin progress bar */}
      <div className="mt-5 h-0.5 w-28 overflow-hidden rounded-full bg-[var(--border)]">
        <div
          className="h-full rounded-full bg-[var(--primary)] transition-all duration-250 ease-out"
          style={{ width: `${progressPercent}%` }}
        />
      </div>
    </div>
  );
}
