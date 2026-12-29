'use client';

import { useEffect, useRef } from 'react';

export function FullscreenZoomImage({
  src,
  alt,
  zoomed,
  onToggleZoom,
}: {
  src: string;
  alt: string;
  zoomed: boolean;
  onToggleZoom: () => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pointerRef = useRef<{
    id: number;
    type: string;
    x: number;
    y: number;
    left: number;
    top: number;
    moved: boolean;
  } | null>(null);
  const lastTapRef = useRef(0);
  const focusRef = useRef({ x: 0.5, y: 0.5 });
  const suppressClickRef = useRef(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (zoomed) {
      el.scrollLeft = Math.max(0, focusRef.current.x * el.scrollWidth - el.clientWidth / 2);
      el.scrollTop = Math.max(0, focusRef.current.y * el.scrollHeight - el.clientHeight / 2);
    } else {
      el.scrollLeft = 0;
      el.scrollTop = 0;
      focusRef.current = { x: 0.5, y: 0.5 };
    }
  }, [zoomed]);

  return (
    <div
      ref={containerRef}
      className={`absolute inset-0 overscroll-contain ${
        zoomed ? 'overflow-auto touch-pan-x touch-pan-y' : 'overflow-hidden touch-none'
      }`}
      onPointerDown={(e) => {
        const el = containerRef.current;
        if (!el) return;
        suppressClickRef.current = false;
        pointerRef.current = {
          id: e.pointerId,
          type: e.pointerType,
          x: e.clientX,
          y: e.clientY,
          left: el.scrollLeft,
          top: el.scrollTop,
          moved: false,
        };
      }}
      onPointerMove={(e) => {
        const start = pointerRef.current;
        const el = containerRef.current;
        if (!start || !el || start.id !== e.pointerId) return;
        const dx = e.clientX - start.x;
        const dy = e.clientY - start.y;
        if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
          start.moved = true;
          suppressClickRef.current = true;
        }
        if (zoomed && start.moved && e.pointerType !== 'touch') {
          if (!el.hasPointerCapture(e.pointerId)) el.setPointerCapture(e.pointerId);
          el.scrollLeft = start.left - dx;
          el.scrollTop = start.top - dy;
        }
      }}
      onPointerUp={() => {
        pointerRef.current = null;
      }}
      onPointerCancel={() => {
        suppressClickRef.current = true;
        pointerRef.current = null;
      }}
    >
      <div
        className="flex items-center justify-center px-3 py-1"
        style={{ width: zoomed ? '200%' : '100%', height: zoomed ? '200%' : '100%' }}
      >
        <img
          src={src}
          alt={alt}
          loading="eager"
          decoding="async"
          draggable={false}
          onClick={(e) => {
            if (suppressClickRef.current) {
              suppressClickRef.current = false;
              return;
            }
            const toggle = () => {
              const el = containerRef.current;
              if (el && !zoomed) {
                const rect = el.getBoundingClientRect();
                focusRef.current = {
                  x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
                  y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
                };
              }
              onToggleZoom();
            };
            const pointerType = (e.nativeEvent as PointerEvent).pointerType;
            if (pointerType === 'touch' || pointerType === 'pen') {
              const now = Date.now();
              if (now - lastTapRef.current < 350) {
                lastTapRef.current = 0;
                toggle();
              } else {
                lastTapRef.current = now;
              }
              return;
            }
            toggle();
          }}
          className={
            zoomed
              ? 'h-full w-full cursor-grab object-contain active:cursor-grabbing'
              : 'max-h-full max-w-full cursor-zoom-in rounded-xl object-contain'
          }
        />
      </div>
    </div>
  );
}
