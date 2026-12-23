'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import Image from 'next/image';
import { Car, Home, Smartphone, Wrench } from 'lucide-react';
import { useMarketplace } from './MarketplaceProvider';

const SPLASH_STORAGE_KEY = 'zoona_splash_shown';
const MIN_DURATION_MS = 1350;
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

const PROGRESS_BY_STAGE = [15, 32, 50, 68, 85, 100] as const;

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

  // stage: 0 = official Z, 1..4 = category icons, 5 = final official Z
  const [stage, setStage] = useState<number>(0);
  const [minElapsed, setMinElapsed] = useState<boolean>(false);
  const [maxElapsed, setMaxElapsed] = useState<boolean>(false);
  const [phase, setPhase] = useState<'visible' | 'fading' | 'hidden'>('visible');

  // Icon sequence timers: Z -> Car -> Home -> Smartphone -> Wrench -> Z
  useEffect(() => {
    if (!canShowOnClient || reducedMotion) return;

    const t1 = window.setTimeout(() => setStage(1), 240);
    const t2 = window.setTimeout(() => setStage(2), 430);
    const t3 = window.setTimeout(() => setStage(3), 620);
    const t4 = window.setTimeout(() => setStage(4), 810);
    const t5 = window.setTimeout(() => setStage(5), 1000);
    const tMin = window.setTimeout(() => setMinElapsed(true), MIN_DURATION_MS);
    const tMax = window.setTimeout(() => setMaxElapsed(true), MAX_DURATION_MS);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
      window.clearTimeout(t5);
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

  const shouldClose =
    canShowOnClient &&
    (reducedMotion ? appReady || maxElapsed : (minElapsed && appReady) || maxElapsed);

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

  const effectiveStage = reducedMotion ? 5 : stage;
  const isOfficialLogoStage = effectiveStage === 0 || effectiveStage === 5;
  const progressPercent = PROGRESS_BY_STAGE[effectiveStage] ?? 100;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[100] flex select-none flex-col items-center justify-center bg-[var(--bg)] px-6 transition-all duration-250 ease-out ${
        phase === 'fading' ? 'pointer-events-none scale-[1.03] opacity-0' : 'opacity-100'
      }`}
    >
      {/* Center Lockup: [Official Pin]oona */}
      <div className="flex items-center gap-0.5 sm:gap-1">
        {/* Pin container matching public/logo/zoona-icon.png dimensions */}
        <div className="relative flex h-14 w-14 shrink-0 items-center justify-center sm:h-16 sm:w-16">
          {/* Soft glow behind pin */}
          <div className="absolute inset-1.5 rounded-full bg-[#1668F3]/20 blur-xl" />

          {/* Official Zoona Pin PNG (stages 0 & 5) */}
          <div
            className={`absolute inset-0 flex items-center justify-center transition-all duration-250 ease-out ${
              isOfficialLogoStage
                ? effectiveStage === 5
                  ? 'scale-100 opacity-100'
                  : 'scale-100 opacity-100'
                : 'scale-90 opacity-0'
            }`}
          >
            <Image
              src="/logo/zoona-icon.png"
              alt="Zoona"
              width={64}
              height={64}
              priority
              className="h-14 w-14 object-contain drop-shadow-[0_8px_20px_rgba(22,104,243,0.28)] sm:h-16 sm:w-16"
            />
          </div>

          {/* Intermediate Category Icon Pin (stages 1..4) with exact #1668F3 pin + #FA6A38 bottom-right accent */}
          <div
            className={`absolute inset-0 flex items-center justify-center transition-all duration-200 ease-out ${
              !isOfficialLogoStage ? 'scale-100 opacity-100' : 'scale-95 opacity-0'
            }`}
          >
            <svg
              viewBox="0 0 64 64"
              className="h-14 w-14 drop-shadow-[0_8px_20px_rgba(22,104,243,0.28)] sm:h-16 sm:w-16"
              fill="none"
            >
              <defs>
                <clipPath id="zoona-splash-pin-clip">
                  <path d="M32 4C18.5 4 9 13.8 9 27c0 14.5 18.2 30 21.3 32.5a2.7 2.7 0 0 0 3.4 0C36.8 57 55 41.5 55 27 55 13.8 45.5 4 32 4Z" />
                </clipPath>
              </defs>
              <g clipPath="url(#zoona-splash-pin-clip)">
                <rect x="0" y="0" width="64" height="64" fill="#1668F3" />
                <rect
                  x="25"
                  y="45"
                  width="36"
                  height="11"
                  rx="5.5"
                  transform="rotate(-44 43 50.5)"
                  fill="#FA6A38"
                />
              </g>
            </svg>

            {/* Category icons centered inside the pin */}
            <div className="absolute top-[13px] flex h-7 w-7 items-center justify-center text-white sm:top-[15px] sm:h-8 sm:w-8">
              <span
                className={`absolute flex items-center justify-center transition-all duration-150 ${
                  effectiveStage === 1 ? 'scale-100 opacity-100' : 'scale-75 opacity-0'
                }`}
              >
                <Car className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={2.4} />
              </span>
              <span
                className={`absolute flex items-center justify-center transition-all duration-150 ${
                  effectiveStage === 2 ? 'scale-100 opacity-100' : 'scale-75 opacity-0'
                }`}
              >
                <Home className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={2.4} />
              </span>
              <span
                className={`absolute flex items-center justify-center transition-all duration-150 ${
                  effectiveStage === 3 ? 'scale-100 opacity-100' : 'scale-75 opacity-0'
                }`}
              >
                <Smartphone className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={2.4} />
              </span>
              <span
                className={`absolute flex items-center justify-center transition-all duration-150 ${
                  effectiveStage === 4 ? 'scale-100 opacity-100' : 'scale-75 opacity-0'
                }`}
              >
                <Wrench className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={2.4} />
              </span>
            </div>
          </div>
        </div>

        {/* Wordmark suffix */}
        <span className="font-heading text-4xl font-extrabold tracking-tight text-[var(--text)] sm:text-5xl">
          oona
        </span>
      </div>

      {/* Slogan */}
      <p className="mt-4 font-heading text-sm font-semibold tracking-tight text-[var(--text-subtle)] sm:text-base">
        Totul în zoona ta.
      </p>

      {/* Subtle thin progress bar */}
      <div className="mt-5 h-0.5 w-28 overflow-hidden rounded-full bg-[var(--border)]">
        <div
          className="h-full rounded-full bg-[var(--primary)] transition-all duration-200 ease-out"
          style={{ width: `${progressPercent}%` }}
        />
      </div>
    </div>
  );
}
