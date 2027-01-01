'use client';

import { useEffect, useRef } from 'react';

const SINGLE_TAP_DELAY = 260;
const MAX_PINCH = 4;

export function FullscreenZoomImage({
  src,
  alt,
  zoomed,
  onToggleZoom,
  onSingleTap,
  onLoadState,
}: {
  src: string;
  alt: string;
  zoomed: boolean;
  onToggleZoom: () => void;
  /** Single tap/click on the photo (used by the gallery to toggle its controls). */
  onSingleTap?: () => void;
  onLoadState?: (state: 'loaded' | 'error') => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const layerRef = useRef<HTMLDivElement | null>(null);
  const pointerRef = useRef<{
    id: number;
    type: string;
    x: number;
    y: number;
    tx: number;
    ty: number;
    moved: boolean;
  } | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ dist: number; scale: number; cx: number; cy: number; tx: number; ty: number } | null>(null);
  const viewRef = useRef({ scale: 1, tx: 0, ty: 0 });
  const lastTapRef = useRef(0);
  const suppressClickRef = useRef(false);
  const singleTapTimerRef = useRef<number | null>(null);
  const clearSingleTap = () => {
    if (singleTapTimerRef.current !== null) {
      window.clearTimeout(singleTapTimerRef.current);
      singleTapTimerRef.current = null;
    }
  };
  useEffect(() => clearSingleTap, []);

  const apply = (animate: boolean) => {
    const layer = layerRef.current;
    if (!layer) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    layer.style.transition = animate && !reduce ? 'transform 220ms ease' : 'none';
    const { scale, tx, ty } = viewRef.current;
    layer.style.transform = 'translate3d(' + tx + 'px,' + ty + 'px,0) scale(' + scale + ')';
  };

  const clampPan = () => {
    const el = containerRef.current;
    if (!el) return;
    const v = viewRef.current;
    const maxX = ((v.scale - 1) * el.clientWidth) / 2;
    const maxY = ((v.scale - 1) * el.clientHeight) / 2;
    v.tx = Math.min(maxX, Math.max(-maxX, v.tx));
    v.ty = Math.min(maxY, Math.max(-maxY, v.ty));
  };

  // Zoom button / double tap (parent state): 1x <-> 2x.
  useEffect(() => {
    const v = viewRef.current;
    if (zoomed) {
      if (v.scale <= 1.01) {
        v.scale = 2;
        v.tx = 0;
        v.ty = 0;
      }
    } else {
      v.scale = 1;
      v.tx = 0;
      v.ty = 0;
    }
    apply(true);
  }, [zoomed]);

  const endPinch = () => {
    pinchRef.current = null;
    const v = viewRef.current;
    if (v.scale <= 1.01) {
      v.scale = 1;
      v.tx = 0;
      v.ty = 0;
      apply(true);
      if (zoomed) onToggleZoom();
    } else {
      clampPan();
      apply(true);
      if (!zoomed) onToggleZoom();
    }
  };

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 touch-none overflow-hidden overscroll-contain"
      onPointerDown={(e) => {
        const el = containerRef.current;
        if (!el) return;
        suppressClickRef.current = false;
        pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointersRef.current.size === 2) {
          const [a, b] = Array.from(pointersRef.current.values());
          const rect = el.getBoundingClientRect();
          pinchRef.current = {
            dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
            scale: viewRef.current.scale,
            cx: (a.x + b.x) / 2 - rect.left - rect.width / 2,
            cy: (a.y + b.y) / 2 - rect.top - rect.height / 2,
            tx: viewRef.current.tx,
            ty: viewRef.current.ty,
          };
          pointerRef.current = null;
          suppressClickRef.current = true;
          clearSingleTap();
          return;
        }
        pointerRef.current = {
          id: e.pointerId,
          type: e.pointerType,
          x: e.clientX,
          y: e.clientY,
          tx: viewRef.current.tx,
          ty: viewRef.current.ty,
          moved: false,
        };
      }}
      onPointerMove={(e) => {
        if (pointersRef.current.has(e.pointerId)) {
          pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }
        const pinch = pinchRef.current;
        if (pinch && pointersRef.current.size >= 2) {
          const [a, b] = Array.from(pointersRef.current.values());
          const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
          const next = Math.min(MAX_PINCH, Math.max(1, (pinch.scale * dist) / pinch.dist));
          const ratio = next / pinch.scale;
          const v = viewRef.current;
          v.scale = next;
          // Keep the pinch midpoint stable.
          v.tx = pinch.cx - (pinch.cx - pinch.tx) * ratio;
          v.ty = pinch.cy - (pinch.cy - pinch.ty) * ratio;
          clampPan();
          apply(false);
          return;
        }
        const start = pointerRef.current;
        if (!start || start.id !== e.pointerId) return;
        const dx = e.clientX - start.x;
        const dy = e.clientY - start.y;
        if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
          start.moved = true;
          suppressClickRef.current = true;
        }
        if (viewRef.current.scale > 1.01 && start.moved) {
          viewRef.current.tx = start.tx + dx;
          viewRef.current.ty = start.ty + dy;
          clampPan();
          apply(false);
        }
      }}
      onPointerUp={(e) => {
        pointersRef.current.delete(e.pointerId);
        if (pinchRef.current) {
          if (pointersRef.current.size < 2) endPinch();
          suppressClickRef.current = true;
          return;
        }
        pointerRef.current = null;
      }}
      onPointerCancel={(e) => {
        pointersRef.current.delete(e.pointerId);
        if (pinchRef.current && pointersRef.current.size < 2) endPinch();
        suppressClickRef.current = true;
        pointerRef.current = null;
      }}
    >
      <div
        ref={layerRef}
        className="flex h-full w-full items-center justify-center px-3 py-1"
        style={{ transformOrigin: '50% 50%' }}
      >
        <img
          src={src}
          alt={alt}
          loading="eager"
          decoding="async"
          draggable={false}
          onDoubleClick={(e) => {
            if (!onSingleTap) return;
            const pointerType = (e.nativeEvent as PointerEvent).pointerType;
            if (pointerType === 'touch' || pointerType === 'pen') return;
            onToggleZoom();
          }}
          onLoad={() => onLoadState?.('loaded')}
          onError={() => onLoadState?.('error')}
          onClick={(e) => {
            if (suppressClickRef.current) {
              suppressClickRef.current = false;
              return;
            }
            const pointerType = (e.nativeEvent as PointerEvent).pointerType;
            if (pointerType === 'touch' || pointerType === 'pen') {
              const now = Date.now();
              if (now - lastTapRef.current < 350) {
                lastTapRef.current = 0;
                clearSingleTap();
                onToggleZoom();
              } else {
                lastTapRef.current = now;
                if (onSingleTap) {
                  clearSingleTap();
                  singleTapTimerRef.current = window.setTimeout(() => {
                    singleTapTimerRef.current = null;
                    onSingleTap();
                  }, SINGLE_TAP_DELAY);
                }
              }
              return;
            }
            if (onSingleTap) {
              onSingleTap();
              return;
            }
            onToggleZoom();
          }}
          className={
            zoomed
              ? 'h-full w-full cursor-grab object-contain active:cursor-grabbing'
              : 'h-full w-full max-h-full max-w-full cursor-zoom-in object-contain'
          }
        />
      </div>
    </div>
  );
}
