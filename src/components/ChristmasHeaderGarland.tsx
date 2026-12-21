'use client';

import React, { useSyncExternalStore } from 'react';

// Activ până la 1 Ianuarie 2027 (ora României)
const CHRISTMAS_GARLAND_END_MS = new Date('2027-01-01T00:00:00+02:00').getTime();

const emptySubscribe = () => () => {};
const getClientVisible = () => Date.now() < CHRISTMAS_GARLAND_END_MS;
const getServerVisible = () => false;

const SEGMENT_WIDTH = 280;
const SEGMENT_COUNT = 7; // 7 * 280 = 1960px

interface LightSpec {
  x: number;
  y: number;
  color: string;
  core: string;
  channel: 'a' | 'b' | 'c';
  delay: string;
}

const SEGMENT_LIGHTS: LightSpec[] = [
  { x: 14, y: 11, color: '#EF4444', core: '#FECACA', channel: 'a', delay: '0s' },
  { x: 38, y: 18, color: '#FACC15', core: '#FEF9C3', channel: 'b', delay: '0.2s' },
  { x: 64, y: 21, color: '#22C55E', core: '#DCFCE7', channel: 'c', delay: '0.5s' },
  { x: 92, y: 16, color: '#38BDF8', core: '#E0F2FE', channel: 'a', delay: '0.75s' },
  { x: 120, y: 11, color: '#FB923C', core: '#FFEDD5', channel: 'b', delay: '0.35s' },
  { x: 146, y: 9, color: '#EF4444', core: '#FECACA', channel: 'c', delay: '0.9s' },
  { x: 174, y: 16, color: '#FACC15', core: '#FEF9C3', channel: 'a', delay: '0.15s' },
  { x: 202, y: 22, color: '#22C55E', core: '#DCFCE7', channel: 'b', delay: '0.6s' },
  { x: 230, y: 18, color: '#38BDF8', core: '#E0F2FE', channel: 'c', delay: '0.4s' },
  { x: 258, y: 11, color: '#FB923C', core: '#FFEDD5', channel: 'a', delay: '0.85s' },
];

// Generează ace de brad dense și stratificate pe arcul ghirlandei
const NEEDLE_CLUSTERS = [
  { x: 10, y: 5, rot: -15 },
  { x: 26, y: 10, rot: 12 },
  { x: 44, y: 15, rot: -8 },
  { x: 62, y: 17, rot: 10 },
  { x: 82, y: 15, rot: -12 },
  { x: 102, y: 11, rot: 8 },
  { x: 122, y: 7, rot: -10 },
  { x: 140, y: 5, rot: 5 },
  { x: 158, y: 7, rot: 12 },
  { x: 178, y: 12, rot: -8 },
  { x: 198, y: 17, rot: 10 },
  { x: 218, y: 17, rot: -10 },
  { x: 238, y: 13, rot: 8 },
  { x: 258, y: 8, rot: -12 },
  { x: 272, y: 5, rot: 14 },
];

function PineSprig({ x, y, rot }: { x: number; y: number; rot: number }) {
  return (
    <g transform={`translate(${x}, ${y}) rotate(${rot})`}>
      {/* Strat adânc întunecat */}
      <g stroke="#052E16" strokeWidth="1.5" strokeLinecap="round">
        <line x1="0" y1="0" x2="-12" y2="-4" />
        <line x1="0" y1="0" x2="-10" y2="5" />
        <line x1="0" y1="0" x2="-4" y2="9" />
        <line x1="0" y1="0" x2="3" y2="9" />
        <line x1="0" y1="0" x2="10" y2="5" />
        <line x1="0" y1="0" x2="12" y2="-4" />
      </g>
      {/* Strat mediu */}
      <g stroke="#14532D" strokeWidth="1.3" strokeLinecap="round">
        <line x1="0" y1="0" x2="-14" y2="1" />
        <line x1="0" y1="0" x2="-8" y2="8" />
        <line x1="0" y1="0" x2="0" y2="11" />
        <line x1="0" y1="0" x2="8" y2="8" />
        <line x1="0" y1="0" x2="14" y2="1" />
      </g>
      {/* Reflexii verde-brad */}
      <g stroke="#166534" strokeWidth="1.1" strokeLinecap="round">
        <line x1="0" y1="0" x2="-11" y2="-1" />
        <line x1="0" y1="0" x2="-6" y2="6" />
        <line x1="0" y1="0" x2="1" y2="8" />
        <line x1="0" y1="0" x2="7" y2="6" />
        <line x1="0" y1="0" x2="11" y2="-1" />
      </g>
      {/* Vârfuri luminoase */}
      <g stroke="#22C55E" strokeOpacity="0.32" strokeWidth="0.9" strokeLinecap="round">
        <line x1="-2" y1="1" x2="-8" y2="5" />
        <line x1="0" y1="1" x2="0" y2="9" />
        <line x1="2" y1="1" x2="8" y2="5" />
      </g>
    </g>
  );
}

function PineCone({ x, y, rot }: { x: number; y: number; rot: number }) {
  return (
    <g transform={`translate(${x}, ${y}) rotate(${rot})`}>
      <ellipse cx="0" cy="0" rx="4.2" ry="6.2" fill="#451A03" />
      <path d="M-3.5 -3 Q0 -1 3.5 -3" fill="none" stroke="#92400E" strokeWidth="1.2" />
      <path d="M-4 0 Q0 2.2 4 0" fill="none" stroke="#B45309" strokeWidth="1.2" />
      <path d="M-3.5 3 Q0 5 3.5 3" fill="none" stroke="#D97706" strokeWidth="1.1" opacity="0.85" />
      <circle cx="-1" cy="-2" r="0.8" fill="#FDE68A" opacity="0.25" />
    </g>
  );
}

function Bauble({
  x,
  y,
  r,
  fillId,
}: {
  x: number;
  y: number;
  r: number;
  fillId: string;
}) {
  return (
    <g transform={`translate(${x}, ${y})`}>
      {/* Șnur + căpăcel auriu */}
      <line x1="0" y1={-r - 4} x2="0" y2={-r - 1} stroke="#FACC15" strokeWidth="0.9" opacity="0.85" />
      <rect x="-1.6" y={-r - 1.6} width="3.2" height="2.2" rx="0.6" fill="url(#xmas-cap-gold)" />
      {/* Glob 3D */}
      <circle cx="0" cy="0" r={r} fill={`url(#${fillId})`} filter="url(#xmas-soft-shadow)" />
      {/* Reflexie lucioasă */}
      <ellipse
        cx={-r * 0.34}
        cy={-r * 0.34}
        rx={r * 0.28}
        ry={r * 0.18}
        transform={`rotate(-30 ${-r * 0.34} ${-r * 0.34})`}
        fill="#FFFFFF"
        opacity="0.72"
      />
    </g>
  );
}

export function ChristmasHeaderGarland() {
  const visible = useSyncExternalStore(emptySubscribe, getClientVisible, getServerVisible);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-full z-10 -mt-[3px] h-10 overflow-hidden select-none sm:h-11"
    >
      <svg
        viewBox={`0 0 ${SEGMENT_WIDTH * SEGMENT_COUNT} 44`}
        preserveAspectRatio="xMinYMin slice"
        className="h-full w-full"
      >
        <defs>
          <linearGradient id="xmas-cap-gold" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#92400E" />
            <stop offset="50%" stopColor="#FDE047" />
            <stop offset="100%" stopColor="#A16207" />
          </linearGradient>

          <radialGradient id="xmas-bauble-red" cx="35%" cy="30%" r="68%">
            <stop offset="0%" stopColor="#FCA5A5" />
            <stop offset="35%" stopColor="#DC2626" />
            <stop offset="80%" stopColor="#991B1B" />
            <stop offset="100%" stopColor="#450A0A" />
          </radialGradient>

          <radialGradient id="xmas-bauble-gold" cx="35%" cy="30%" r="68%">
            <stop offset="0%" stopColor="#FEF9C3" />
            <stop offset="35%" stopColor="#EAB308" />
            <stop offset="80%" stopColor="#A16207" />
            <stop offset="100%" stopColor="#422006" />
          </radialGradient>

          <filter id="xmas-soft-shadow" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="1.5" stdDeviation="1.4" floodColor="#000000" floodOpacity="0.55" />
          </filter>

          <filter id="xmas-bulb-glow" x="-120%" y="-120%" width="340%" height="340%">
            <feGaussianBlur stdDeviation="2.6" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {Array.from({ length: SEGMENT_COUNT }).map((_, segIdx) => {
          const offsetX = segIdx * SEGMENT_WIDTH;
          const swap = segIdx % 2 === 1;
          return (
            <g key={segIdx} transform={`translate(${offsetX}, 0)`}>
              {/* Ramură principală groasă de brad (două arce naturale) */}
              <path
                d="M0 3 Q70 21 140 5 Q210 21 280 3"
                fill="none"
                stroke="#052E16"
                strokeWidth="9"
                strokeLinecap="round"
                opacity="0.95"
              />
              <path
                d="M0 3 Q70 21 140 5 Q210 21 280 3"
                fill="none"
                stroke="#14532D"
                strokeWidth="5.5"
                strokeLinecap="round"
              />

              {/* Ace dense de brad */}
              {NEEDLE_CLUSTERS.map((nc, i) => (
                <PineSprig key={i} x={nc.x} y={nc.y} rot={nc.rot} />
              ))}

              {/* Conuri de brad naturale */}
              <PineCone x={106} y={17} rot={-18} />
              <PineCone x={244} y={14} rot={20} />

              {/* Globulețe 3D lucioase */}
              <Bauble
                x={68}
                y={27}
                r={5.4}
                fillId={swap ? 'xmas-bauble-gold' : 'xmas-bauble-red'}
              />
              <Bauble
                x={208}
                y={27}
                r={5.1}
                fillId={swap ? 'xmas-bauble-red' : 'xmas-bauble-gold'}
              />

              {/* Fir instalație */}
              <path
                d="M0 4 Q40 20 80 18 Q115 10 140 7 Q175 18 210 20 Q248 16 280 4"
                fill="none"
                stroke="#064E3B"
                strokeWidth="1.2"
                opacity="0.9"
              />

              {/* Beculețe colorate cu halo și aprindere intermitentă */}
              {SEGMENT_LIGHTS.map((light, lIdx) => (
                <g key={lIdx} transform={`translate(${light.x}, ${light.y})`}>
                  <rect x="-1.2" y="-2.5" width="2.4" height="2" rx="0.5" fill="#1E293B" />
                  <g
                    style={{
                      color: light.color,
                      animationDelay: light.delay,
                    }}
                    className={`zoona-xmas-light-${light.channel}`}
                  >
                    {/* Halo difuz */}
                    <circle cx="0" cy="2" r="5.5" fill={light.color} opacity="0.28" />
                    {/* Bulb */}
                    <circle
                      cx="0"
                      cy="2"
                      r="2.6"
                      fill={light.color}
                      filter="url(#xmas-bulb-glow)"
                    />
                    {/* Miez luminos */}
                    <circle cx="0" cy="1.7" r="1.1" fill={light.core} opacity="0.9" />
                  </g>
                </g>
              ))}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
