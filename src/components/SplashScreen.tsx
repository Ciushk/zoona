'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import Image from 'next/image';
import { Car, Home, Smartphone, Wrench } from 'lucide-react';
import { useMarketplace } from './MarketplaceProvider';
import { isAndroidWebViewOrNative } from '@/lib/capacitor';

const SPLASH_STORAGE_KEY = 'zoona_splash_shown';
const MIN_DURATION_MS = 1550;
const MAX_DURATION_MS = 2500;
const REDUCED_MOTION_MAX_MS = 600;
const FADE_OUT_MS = 250;

const BOT_UA_REGEX = /bot|crawler|spider|headless|lighthouse|googlebot|bingbot|slurp|duckduckbot/i;

let splashAlreadyTriggered = false;

const subscribeNoop = () => () => {};

function getReducedMotionClient(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getReducedMotionServer(): boolean {
  return false;
}

const PROGRESS_BY_STAGE = [15, 32, 50, 68, 85, 100] as const;

const CATEGORY_FRAMES = [
  { stage: 1, label: 'Auto', Icon: Car },
  { stage: 2, label: 'Case', Icon: Home },
  { stage: 3, label: 'Telefoane', Icon: Smartphone },
  { stage: 4, label: 'Servicii', Icon: Wrench },
] as const;

export function SplashScreen() {
  const { appReady } = useMarketplace();
  const [isActive, setIsActive] = useState(false);
  const reducedMotion = useSyncExternalStore(
    subscribeNoop,
    getReducedMotionClient,
    getReducedMotionServer
  );

  // stage: 0 = official Zoona logo, 1..4 = category frames, 5 = final official Zoona logo
  const [stage, setStage] = useState<number>(0);
  const [minElapsed, setMinElapsed] = useState<boolean>(false);
  const [maxElapsed, setMaxElapsed] = useState<boolean>(false);
  const [phase, setPhase] = useState<'visible' | 'fading' | 'hidden'>('visible');

  // Decide once on mount whether to show the splash screen, and keep isActive true until animation finishes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (splashAlreadyTriggered) return;
    if (navigator.webdriver || BOT_UA_REGEX.test(navigator.userAgent) || isAndroidWebViewOrNative()) return;
    let alreadyShown = false;
    try {
      alreadyShown = window.sessionStorage.getItem(SPLASH_STORAGE_KEY) === '1';
    } catch {
      alreadyShown = true;
    }
    if (alreadyShown) return;

    splashAlreadyTriggered = true;
    try {
      window.sessionStorage.setItem(SPLASH_STORAGE_KEY, '1');
    } catch {}

    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setIsActive(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Animation sequence: Zoona -> Auto -> Case -> Telefoane -> Servicii -> Zoona
  useEffect(() => {
    if (!isActive || reducedMotion) return;

    const t1 = window.setTimeout(() => setStage(1), 260);
    const t2 = window.setTimeout(() => setStage(2), 490);
    const t3 = window.setTimeout(() => setStage(3), 720);
    const t4 = window.setTimeout(() => setStage(4), 950);
    const t5 = window.setTimeout(() => setStage(5), 1180);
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
  }, [isActive, reducedMotion]);

  // Reduced-motion cap timer
  useEffect(() => {
    if (!isActive || !reducedMotion) return;
    const tCap = window.setTimeout(() => setMaxElapsed(true), REDUCED_MOTION_MAX_MS);
    return () => window.clearTimeout(tCap);
  }, [isActive, reducedMotion]);

  const shouldClose =
    isActive &&
    (reducedMotion ? appReady || maxElapsed : (minElapsed && appReady) || maxElapsed);

  useEffect(() => {
    if (!shouldClose || phase !== 'visible') return;

    const tFade = window.setTimeout(() => {
      setPhase('fading');
    }, 0);
    const tDone = window.setTimeout(() => {
      setPhase('hidden');
    }, FADE_OUT_MS);

    return () => {
      window.clearTimeout(tFade);
      window.clearTimeout(tDone);
    };
  }, [shouldClose, phase]);

  if (!isActive || phase === 'hidden') {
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
      {/* Fixed-height centered stage so slogan never jumps */}
      <div className="relative flex h-16 w-full max-w-xs items-center justify-center sm:h-20">
        {/* Soft brand glow */}
        <div className="pointer-events-none absolute h-14 w-36 rounded-full bg-[#1668F3]/15 blur-2xl" />

        {/* Stages 0 & 5: Official full horizontal Zoona logo from header */}
        <div
          className={`absolute inset-0 flex items-center justify-center transition-all duration-250 ease-out ${
            isOfficialLogoStage ? 'scale-100 opacity-100' : 'scale-95 opacity-0'
          }`}
        >
          <Image
            src="/logo/zoona-logo-horizontal.png"
            alt="Zoona"
            width={220}
            height={56}
            priority
            className="block h-14 w-auto object-contain sm:h-16 dark:hidden"
          />
          <Image
            src="/logo/zoona-logo-horizontal-dark.png"
            alt="Zoona"
            width={220}
            height={56}
            priority
            className="hidden h-14 w-auto object-contain sm:h-16 dark:block"
          />
        </div>

        {/* Stages 1..4: Official-style pin (#1668F3 + #FA6A38) + dynamic category word */}
        {CATEGORY_FRAMES.map(({ stage: frameStage, label, Icon }) => {
          const active = effectiveStage === frameStage;
          return (
            <div
              key={label}
              className={`absolute inset-0 flex items-center justify-center gap-2.5 transition-all duration-200 ease-out ${
                active ? 'scale-100 opacity-100' : 'scale-95 opacity-0'
              }`}
            >
              <div className="relative flex h-14 w-14 shrink-0 items-center justify-center sm:h-16 sm:w-16">
                <svg
                  viewBox="0 0 64 64"
                  className="h-14 w-14 drop-shadow-[0_8px_20px_rgba(22,104,243,0.28)] sm:h-16 sm:w-16"
                  fill="none"
                >
                  <defs>
                    <clipPath id={`zoona-splash-pin-clip-${frameStage}`}>
                      <path d="M32 4C18.5 4 9 13.8 9 27c0 14.5 18.2 30 21.3 32.5a2.7 2.7 0 0 0 3.4 0C36.8 57 55 41.5 55 27 55 13.8 45.5 4 32 4Z" />
                    </clipPath>
                  </defs>
                  <g clipPath={`url(#zoona-splash-pin-clip-${frameStage})`}>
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
                <span className="absolute top-[13px] flex h-7 w-7 items-center justify-center text-white sm:top-[15px] sm:h-8 sm:w-8">
                  <Icon className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={2.4} />
                </span>
              </div>

              <span className="font-heading text-3xl font-extrabold tracking-tight text-[var(--text)] sm:text-4xl">
                {label}
              </span>
            </div>
          );
        })}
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
