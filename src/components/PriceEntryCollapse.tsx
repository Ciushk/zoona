'use client';

import { useEffect, useState, type ReactNode } from 'react';

export function PriceEntryCollapse({
  collapsed,
  children,
  className = 'space-y-3',
}: {
  collapsed: boolean;
  children: ReactNode;
  className?: string;
}) {
  const [prevCollapsed, setPrevCollapsed] = useState(collapsed);
  const [hidden, setHidden] = useState(collapsed);

  if (prevCollapsed !== collapsed) {
    setPrevCollapsed(collapsed);
    if (!collapsed) setHidden(false);
  }

  useEffect(() => {
    if (!collapsed) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => setHidden(true), reduced ? 0 : 180);
    return () => window.clearTimeout(timer);
  }, [collapsed]);

  return (
    <>
      <div
        inert={collapsed}
        aria-hidden={collapsed || undefined}
        hidden={collapsed && hidden}
        className={`grid transition-[grid-template-rows,opacity,transform] duration-[180ms] ease-out motion-reduce:transition-none motion-reduce:transform-none ${
          collapsed
            ? 'pointer-events-none grid-rows-[0fr] -translate-y-1 opacity-0 starting:grid-rows-[1fr]'
            : 'grid-rows-[1fr] translate-y-0 opacity-100 starting:-translate-y-1 starting:opacity-0'
        }`}
      >
        <div className={`min-h-0 ${collapsed || hidden ? 'overflow-hidden' : ''}`}>
          <div className={className}>{children}</div>
        </div>
      </div>
      {collapsed && (
        <p className="text-[14px] text-[var(--text-muted)]">
          Pe anunț va apărea „Preț la cerere”.
        </p>
      )}
    </>
  );
}
