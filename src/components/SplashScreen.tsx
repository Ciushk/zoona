'use client';

import React, { useEffect, useState } from 'react';

export function SplashScreen() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const duration = reduced ? 320 : 2020;
    const timer = window.setTimeout(() => {
      setVisible(false);
    }, duration);

    return () => window.clearTimeout(timer);
  }, []);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      className="zoona-splash pointer-events-none fixed inset-0 z-[200] overflow-hidden"
    >
      {/* Solid white (#FFFFFF) surround that opens via the expanding central circle */}
      <div className="zoona-splash-portal" />

      {/* Official icon-512.png positioned so its orange circle sits at exact viewport center (50%, 50%) */}
      <div className="zoona-splash-logo-wrap">
        <img
          src="/icons/icon-512.png"
          alt=""
          width={144}
          height={144}
          className="zoona-splash-logo"
        />
      </div>

      {/* Only the orange dot expands to cover the whole screen while gradually fading to 0% opacity */}
      <div className="zoona-splash-dot" />
    </div>
  );
}
