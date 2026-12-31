'use client';

import React, { useLayoutEffect, useRef } from 'react';
import { isAndroidWebViewOrNative } from '@/lib/capacitor';

type Pos = { x: number; y: number };

// Layout position relative to the container, ignoring CSS transforms (so running animations don't skew it).
function layoutPos(el: HTMLElement, root: HTMLElement): Pos {
  let x = 0;
  let y = 0;
  let node: HTMLElement | null = el;
  while (node && node !== root) {
    x += node.offsetLeft;
    y += node.offsetTop;
    const parent: HTMLElement | null = node.offsetParent as HTMLElement | null;
    if (parent && parent !== root && root.contains(parent)) {
      x += parent.clientLeft;
      y += parent.clientTop;
    }
    node = parent;
  }
  return { x, y };
}

/**
 * FLIP: when listings are added or removed, the surrounding cards glide to their new
 * grid positions instead of jumping, so a new "balloon" card visibly pushes the others.
 */
export function useListingReflow(deps: React.DependencyList) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const prevRef = useRef<Map<string, Pos> | null>(null);
  const animsRef = useRef<Map<string, Animation>>(new Map());

  useLayoutEffect(() => {
    const root = containerRef.current;
    if (!root || isAndroidWebViewOrNative()) return;
    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const nodes = Array.from(root.querySelectorAll<HTMLElement>('[data-listing-motion]'));
    const next = new Map<string, Pos>();
    for (const node of nodes) {
      const id = node.dataset.listingMotion;
      if (id) next.set(id, layoutPos(node, root));
    }
    const prev = prevRef.current;
    prevRef.current = next;
    if (!prev || reduce) return;

    let changed = false;
    for (const id of next.keys()) if (!prev.has(id)) changed = true;
    for (const id of prev.keys()) if (!next.has(id)) changed = true;
    if (!changed) return;

    for (const node of nodes) {
      const id = node.dataset.listingMotion;
      if (!id) continue;
      const before = prev.get(id);
      const after = next.get(id);
      if (!before || !after || typeof node.animate !== 'function') continue;
      const dx = before.x - after.x;
      const dy = before.y - after.y;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      if (Math.abs(dx) > 2000 || Math.abs(dy) > 4000) continue;
      animsRef.current.get(id)?.cancel();
      const anim = node.animate(
        [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }],
        { duration: 460, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      );
      animsRef.current.set(id, anim);
      anim.onfinish = () => {
        if (animsRef.current.get(id) === anim) animsRef.current.delete(id);
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return containerRef;
}

export function ListingMotionItem({
  id,
  children,
  className = 'h-full min-w-0',
}: {
  id: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div data-listing-motion={id} className={className}>
      {children}
    </div>
  );
}
