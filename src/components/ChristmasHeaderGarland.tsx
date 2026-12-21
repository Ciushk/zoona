'use client';

import React, { useSyncExternalStore } from 'react';

// Activ până la 1 Ianuarie 2027 (ora României)
const CHRISTMAS_GARLAND_END_MS = new Date('2027-01-01T00:00:00+02:00').getTime();

const emptySubscribe = () => () => {};
const getClientVisible = () => Date.now() < CHRISTMAS_GARLAND_END_MS;
const getServerVisible = () => false;

const SEGMENT_WIDTH = 240;
const SEGMENT_COUNT = 8; // 8 * 240 = 1920px, acoperă atât mobil cât și desktop lat

interface LightSpec {
  x: number;
  y: number;
  color: string;
  channel: 'a' | 'b' | 'c';
  delay: string;
  tilt: number;
}

const SEGMENT_LIGHTS: LightSpec[] = [
  { x: 18, y: 12, color: '#EF4444', channel: 'a', delay: '0s', tilt: -10 },
  { x: 52, y: 18, color: '#FACC15', channel: 'b', delay: '0.2s', tilt: 6 },
  { x: 88, y: 13, color: '#22C55E', channel: 'c', delay: '0.45s', tilt: -6 },
  { x: 124, y: 10, color: '#3B82F6', channel: 'a', delay: '0.7s', tilt: 8 },
  { x: 158, y: 17, color: '#FB923C', channel: 'b', delay: '0.35s', tilt: -8 },
  { x: 196, y: 14, color: '#EF4444', channel: 'c', delay: '0.9s', tilt: 10 },
  { x: 226, y: 10, color: '#FACC15', channel: 'a', delay: '0.55s', tilt: -5 },
];

export function ChristmasHeaderGarland() {
  const visible = useSyncExternalStore(emptySubscribe, getClientVisible, getServerVisible);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-full z-10 -mt-[2px] h-7 overflow-hidden select-none sm:h-8"
    >
      <svg
        viewBox={`0 0 ${SEGMENT_WIDTH * SEGMENT_COUNT} 32`}
        preserveAspectRatio="xMinYMin slice"
        className="h-full w-full"
      >
        <defs>
          <radialGradient id="xmas-bauble-red" cx="35%" cy="30%" r="65%">
            <stop offset="0%" stopColor="#FCA5A5" />
            <stop offset="45%" stopColor="#DC2626" />
            <stop offset="100%" stopColor="#7F1D1D" />
          </radialGradient>
          <radialGradient id="xmas-bauble-gold" cx="35%" cy="30%" r="65%">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="45%" stopColor="#EAB308" />
            <stop offset="100%" stopColor="#854D0E" />
          </radialGradient>
          <radialGradient id="xmas-bauble-blue" cx="35%" cy="30%" r="65%">
            <stop offset="0%" stopColor="#93C5FD" />
            <stop offset="45%" stopColor="#2563EB" />
            <stop offset="100%" stopColor="#1E3A8A" />
          </radialGradient>
        </defs>

        {Array.from({ length: SEGMENT_COUNT }).map((_, segIdx) => {
          const offsetX = segIdx * SEGMENT_WIDTH;
          const baubleVariant = segIdx % 3;
          return (
            <g key={segIdx} transform={`translate(${offsetX}, 0)`}>
              {/* Pine branches swag */}
              <path
                d="M0 3 Q60 14 120 4 Q180 14 240 3"
                fill="none"
                stroke="#14532D"
                strokeWidth="5.5"
                strokeLinecap="round"
                opacity="0.92"
              />
              <path
                d="M0 3 Q60 14 120 4 Q180 14 240 3"
                fill="none"
                stroke="#166534"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray="3 5"
              />

              {/* Pine needle tufts */}
              {[16, 40, 68, 96, 128, 156, 184, 214].map((nx, idx) => {
                const ny = idx % 2 === 0 ? 7 : 10;
                return (
                  <g key={nx} transform={`translate(${nx}, ${ny})`}>
                    <path
                      d="M-7 -2 L0 5 L7 -2 M-5 1 L0 7 L5 1"
                      fill="none"
                      stroke={idx % 2 === 0 ? '#15803D' : '#166534'}
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </g>
                );
              })}

              {/* Small glossy baubles / ornaments */}
              <g transform="translate(64, 15)">
                <rect x="-1.2" y="-3" width="2.4" height="2" rx="0.5" fill="#D4AF37" />
                <circle
                  cx="0"
                  cy="2.5"
                  r="4.2"
                  fill={
                    baubleVariant === 0
                      ? 'url(#xmas-bauble-red)'
                      : baubleVariant === 1
                      ? 'url(#xmas-bauble-gold)'
                      : 'url(#xmas-bauble-blue)'
                  }
                />
                <circle cx="-1.3" cy="1.1" r="0.9" fill="#FFFFFF" opacity="0.65" />
              </g>

              <g transform="translate(174, 15)">
                <rect x="-1.2" y="-3" width="2.4" height="2" rx="0.5" fill="#D4AF37" />
                <circle
                  cx="0"
                  cy="2.5"
                  r="3.8"
                  fill={
                    baubleVariant === 0
                      ? 'url(#xmas-bauble-gold)'
                      : baubleVariant === 1
                      ? 'url(#xmas-bauble-blue)'
                      : 'url(#xmas-bauble-red)'
                  }
                />
                <circle cx="-1.1" cy="1.2" r="0.8" fill="#FFFFFF" opacity="0.65" />
              </g>

              {/* Wire for fairy lights */}
              <path
                d="M0 4 Q35 16 70 10 Q120 2 170 14 Q205 18 240 4"
                fill="none"
                stroke="#0F3D22"
                strokeWidth="1.2"
              />

              {/* Twinkling colorful Christmas bulbs */}
              {SEGMENT_LIGHTS.map((light, lIdx) => (
                <g
                  key={lIdx}
                  transform={`translate(${light.x}, ${light.y}) rotate(${light.tilt})`}
                >
                  <rect x="-1.5" y="-3.2" width="3" height="2.4" rx="0.6" fill="#1E293B" />
                  <ellipse
                    cx="0"
                    cy="2.2"
                    rx="2.6"
                    ry="3.6"
                    fill={light.color}
                    style={{
                      color: light.color,
                      animationDelay: light.delay,
                    }}
                    className={`zoona-xmas-light-${light.channel}`}
                  />
                  <ellipse cx="-0.7" cy="1.1" rx="0.7" ry="1.2" fill="#FFFFFF" opacity="0.55" />
                </g>
              ))}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
