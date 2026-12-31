import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';

export interface HeartPuzzleSurpriseProps {
  apiBaseUrl: string;
  onContinueToCollection?: () => void;
}

type Stage = 'intro' | 'puzzle' | 'reveal' | 'video' | 'finale';

const FINALE_MESSAGE_LINE1 = "Today, we're enjoying our New Year in our imagination world... ❤️";
const FINALE_MESSAGE_LINE2 = "But I'm sure, one day, this dream will become our reality. We'll celebrate together, just like this. ✨";

const FINALE_BEATS = [
  { id: 0, label: '1. Walk', durationMs: 6500 },
  { id: 1, label: '2. Message', durationMs: 13500 },
  { id: 2, label: '3. Together', durationMs: 8000 },
  { id: 3, label: '4. Finale', durationMs: 0 }, // holds gently
];

const FINALE_SNOW = Array.from({ length: 22 }, (_, i) => ({
  id: i,
  left: `${3 + ((i * 29) % 94)}%`,
  dur: `${6 + (i % 6) * 1.4}s`,
  delay: `${(i * 0.55) % 8}s`,
  drift: `${(i % 2 === 0 ? 1 : -1) * (10 + (i % 4) * 7)}px`,
  size: i % 4 === 0 ? 5 : i % 2 === 0 ? 3.5 : 2.5,
  warm: i % 5 === 0,
}));

interface Pt {
  x: number;
  y: number;
}

interface PuzzlePieceDef {
  id: number;
  row: number;
  col: number;
  path: string;
  bbox: { x: number; y: number; w: number; h: number };
  center: Pt;
  tint: string;
  tintOpacity: number;
  scatterDesktop: { nx: number; ny: number; rot: number };
  scatterMobile: { nx: number; ny: number; rot: number };
}

interface BurstParticle {
  id: number;
  x: number;
  y: number;
  bx: number;
  by: number;
  color: string;
  size: number;
}

interface FloatingWishMsg {
  id: string;
  text: string;
  saved_at: string;
  edited_at?: string;
}

function formatKeepsakeTime(iso?: string, editedIso?: string): string {
  if (!iso) return '';
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return '';
    const dateStr = dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    const timeStr = dt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    return `${dateStr} • ${timeStr}${editedIso ? ' (edited)' : ''}`;
  } catch {
    return '';
  }
}

function permissionReplyText(choice: 'yes' | 'no' | null | undefined, custom?: string): string {
  if (choice === 'yes') {
    return 'Yay! Ennodaiya Angry Bird forever! Thank you for making my heart so happy ❤️✨';
  }
  if (choice === 'no') {
    return "Ayyo, okay Angry Bird 🙈 I'll still care for you the exact same way — and maybe ask again one day 😉❤️";
  }
  if (custom && custom.trim()) {
    return 'Your sweet words are saved straight in my heart forever 💌';
  }
  return '';
}

interface PermissionReply {
  choice: 'yes' | 'no' | null;
  custom_answer: string;
  saved_at?: string;
}

interface FinalHeartBlast {
  id: number;
  target: 1 | 2 | 3;
  particles: Array<{ id: number; bx: number; by: number; br: number; char: string; size: number; color: string }>;
}

// Shared coordinate system for the heart silhouette
const VB_W = 320;
const VB_H = 290;

const HEART_PATH =
  'M 160 268 C 154 264 22 178 22 94 C 22 44 60 14 106 14 C 134 14 150 32 160 52 C 170 32 186 14 214 14 C 260 14 298 44 298 94 C 298 178 166 264 160 268 Z';

/**
 * Generates an interlocking jigsaw cubic-Bezier edge between p0 and p1.
 * Returns BOTH forward path commands (from p0 to p1) and exact reverse commands (from p1 to p0),
 * guaranteeing zero-gap seamless fit between neighboring puzzle pieces.
 */
function buildJigsawEdge(
  p0: Pt,
  p1: Pt,
  tabDir: 1 | -1 | 0,
  tabHeight = 11,
  tCenter = 0.5,
  halfSpanPx = 11
): { fwd: string; rev: string } {
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const len = Math.hypot(dx, dy);
  if (tabDir === 0 || len < 22) {
    return {
      fwd: `L ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
      rev: `L ${p0.x.toFixed(2)} ${p0.y.toFixed(2)}`,
    };
  }

  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy * tabDir;
  const ny = ux * tabDir;

  const span = Math.min(halfSpanPx, len * 0.28);
  const cx = p0.x + dx * tCenter;
  const cy = p0.y + dy * tCenter;

  const s = (t: number, n: number): Pt => ({
    x: cx + ux * t * span + nx * n * tabHeight,
    y: cy + uy * t * span + ny * n * tabHeight,
  });

  // Neck in -> bulbous rounded knob -> neck out
  const a0 = s(-1.0, 0);
  const a1 = s(-0.55, 0.02);
  const a2 = s(-0.38, 0.36);
  const a3 = s(-0.58, 0.72);
  const tipL = s(-0.46, 1.04);
  const tipM = s(0.0, 1.12);
  const tipR = s(0.46, 1.04);
  const b3 = s(0.58, 0.72);
  const b2 = s(0.38, 0.36);
  const b1 = s(0.55, 0.02);
  const b0 = s(1.0, 0);

  const fmt = (p: Pt) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`;

  const fwd = [
    `L ${fmt(a0)}`,
    `C ${fmt(a1)} ${fmt(a2)} ${fmt(a3)}`,
    `C ${fmt(tipL)} ${fmt(tipM)} ${fmt(tipM)}`,
    `C ${fmt(tipM)} ${fmt(tipR)} ${fmt(b3)}`,
    `C ${fmt(b2)} ${fmt(b1)} ${fmt(b0)}`,
    `L ${fmt(p1)}`,
  ].join(' ');

  const rev = [
    `L ${fmt(b0)}`,
    `C ${fmt(b1)} ${fmt(b2)} ${fmt(b3)}`,
    `C ${fmt(tipR)} ${fmt(tipM)} ${fmt(tipM)}`,
    `C ${fmt(tipM)} ${fmt(tipL)} ${fmt(a3)}`,
    `C ${fmt(a2)} ${fmt(a1)} ${fmt(a0)}`,
    `L ${fmt(p0)}`,
  ].join(' ');

  return { fwd, rev };
}

function makePiecePath(start: Pt, segments: string[]): string {
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} ${segments.join(' ')} Z`;
}

/**
 * 16 balanced interlocking heart puzzle pieces arranged in a 4 + 4 + 4 + 3 + 1 grid:
 *   Row 0 (y 0..76):    4 upper lobe pieces (x cuts: 0, 96, 160, 224, 320)
 *   Row 1 (y 76..126):  4 upper-mid pieces  (x cuts: 0, 96, 160, 224, 320)
 *   Row 2 (y 126..174): 4 lower-mid pieces  (x cuts: 0, 96, 160, 224, 320)
 *   Row 3 (y 174..218): 3 lower taper pcs   (x cuts: 0, 128, 192, 320)
 *   Row 4 (y 218..290): 1 iconic heart tip  (x: 0..320)
 */
const PUZZLE_PIECES: PuzzlePieceDef[] = (() => {
  // Horizontal internal edges (left -> right)
  const h01_0 = buildJigsawEdge({ x: 0, y: 76 }, { x: 96, y: 76 }, 1, 9, 0.62, 8);
  const h01_1 = buildJigsawEdge({ x: 96, y: 76 }, { x: 160, y: 76 }, -1, 9, 0.5, 8);
  const h01_2 = buildJigsawEdge({ x: 160, y: 76 }, { x: 224, y: 76 }, 1, 9, 0.5, 8);
  const h01_3 = buildJigsawEdge({ x: 224, y: 76 }, { x: 320, y: 76 }, -1, 9, 0.38, 8);

  const h12_0 = buildJigsawEdge({ x: 0, y: 126 }, { x: 96, y: 126 }, -1, 9, 0.64, 8);
  const h12_1 = buildJigsawEdge({ x: 96, y: 126 }, { x: 160, y: 126 }, 1, 9, 0.5, 8);
  const h12_2 = buildJigsawEdge({ x: 160, y: 126 }, { x: 224, y: 126 }, -1, 9, 0.5, 8);
  const h12_3 = buildJigsawEdge({ x: 224, y: 126 }, { x: 320, y: 126 }, 1, 9, 0.36, 8);

  const h23_0 = buildJigsawEdge({ x: 0, y: 174 }, { x: 96, y: 174 }, 1, 8, 0.80, 6);
  const h23_1 = buildJigsawEdge({ x: 96, y: 174 }, { x: 128, y: 174 }, -1, 7, 0.5, 5);
  const h23_2 = buildJigsawEdge({ x: 128, y: 174 }, { x: 160, y: 174 }, 1, 7, 0.5, 5);
  const h23_3 = buildJigsawEdge({ x: 160, y: 174 }, { x: 192, y: 174 }, -1, 7, 0.5, 5);
  const h23_4 = buildJigsawEdge({ x: 192, y: 174 }, { x: 224, y: 174 }, 1, 7, 0.5, 5);
  const h23_5 = buildJigsawEdge({ x: 224, y: 174 }, { x: 320, y: 174 }, -1, 8, 0.20, 6);

  const h34_0 = buildJigsawEdge({ x: 0, y: 218 }, { x: 128, y: 218 }, 1, 7, 0.89, 5);
  const h34_1 = buildJigsawEdge({ x: 128, y: 218 }, { x: 192, y: 218 }, -1, 9, 0.5, 8);
  const h34_2 = buildJigsawEdge({ x: 192, y: 218 }, { x: 320, y: 218 }, 1, 7, 0.11, 5);

  // Vertical internal edges (top -> bottom)
  const v0_0 = buildJigsawEdge({ x: 96, y: 0 }, { x: 96, y: 76 }, 1, 9, 0.62, 8);
  const v0_1 = buildJigsawEdge({ x: 160, y: 0 }, { x: 160, y: 76 }, -1, 6, 0.84, 5);
  const v0_2 = buildJigsawEdge({ x: 224, y: 0 }, { x: 224, y: 76 }, 1, 9, 0.62, 8);

  const v1_0 = buildJigsawEdge({ x: 96, y: 76 }, { x: 96, y: 126 }, -1, 9, 0.5, 8);
  const v1_1 = buildJigsawEdge({ x: 160, y: 76 }, { x: 160, y: 126 }, 1, 9, 0.5, 8);
  const v1_2 = buildJigsawEdge({ x: 224, y: 76 }, { x: 224, y: 126 }, -1, 9, 0.5, 8);

  const v2_0 = buildJigsawEdge({ x: 96, y: 126 }, { x: 96, y: 174 }, 1, 9, 0.5, 8);
  const v2_1 = buildJigsawEdge({ x: 160, y: 126 }, { x: 160, y: 174 }, -1, 9, 0.5, 8);
  const v2_2 = buildJigsawEdge({ x: 224, y: 126 }, { x: 224, y: 174 }, 1, 9, 0.5, 8);

  const v3_0 = buildJigsawEdge({ x: 128, y: 174 }, { x: 128, y: 218 }, -1, 9, 0.5, 8);
  const v3_1 = buildJigsawEdge({ x: 192, y: 174 }, { x: 192, y: 218 }, 1, 9, 0.5, 8);

  // Shuffled scatter slots (8 left + 8 right on desktop; 4x4 grid below heart on mobile)
  const desktopSlots = [
    { nx: 0.08, ny: 0.16, rot: -14 },
    { nx: 0.22, ny: 0.24, rot: 11 },
    { nx: 0.09, ny: 0.39, rot: 15 },
    { nx: 0.23, ny: 0.48, rot: -10 },
    { nx: 0.08, ny: 0.62, rot: -12 },
    { nx: 0.22, ny: 0.72, rot: 13 },
    { nx: 0.10, ny: 0.85, rot: 9 },
    { nx: 0.24, ny: 0.90, rot: -15 },
    { nx: 0.78, ny: 0.22, rot: 12 },
    { nx: 0.92, ny: 0.16, rot: -11 },
    { nx: 0.77, ny: 0.46, rot: -14 },
    { nx: 0.91, ny: 0.39, rot: 10 },
    { nx: 0.78, ny: 0.70, rot: 15 },
    { nx: 0.92, ny: 0.62, rot: -13 },
    { nx: 0.76, ny: 0.90, rot: -9 },
    { nx: 0.90, ny: 0.85, rot: 12 },
  ];
  const mobileSlots = [
    { nx: 0.13, ny: 0.58, rot: -10 },
    { nx: 0.38, ny: 0.59, rot: 8 },
    { nx: 0.62, ny: 0.58, rot: -9 },
    { nx: 0.87, ny: 0.59, rot: 11 },
    { nx: 0.14, ny: 0.70, rot: 10 },
    { nx: 0.38, ny: 0.69, rot: -11 },
    { nx: 0.62, ny: 0.70, rot: 9 },
    { nx: 0.86, ny: 0.69, rot: -8 },
    { nx: 0.13, ny: 0.81, rot: -8 },
    { nx: 0.38, ny: 0.82, rot: 12 },
    { nx: 0.62, ny: 0.81, rot: -10 },
    { nx: 0.87, ny: 0.82, rot: 9 },
    { nx: 0.15, ny: 0.92, rot: 11 },
    { nx: 0.38, ny: 0.93, rot: -9 },
    { nx: 0.62, ny: 0.92, rot: 8 },
    { nx: 0.86, ny: 0.93, rot: -12 },
  ];
  // Fixed romantic scramble order so neighbors stay separated
  const dOrder = [11, 3, 14, 6, 0, 12, 5, 15, 2, 9, 13, 1, 7, 10, 4, 8];
  const mOrder = [6, 13, 2, 9, 15, 4, 11, 1, 8, 14, 5, 12, 0, 10, 3, 7];

  const tints = ['#f472b6', '#fb7185', '#f43f5e', '#ec4899', '#e11d48', '#fda4af'];
  const pad = 14;

  const raw: Array<Omit<PuzzlePieceDef, 'tint' | 'tintOpacity' | 'scatterDesktop' | 'scatterMobile'>> = [
    // Row 0
    { id: 0,  row: 0, col: 0, path: makePiecePath({ x: 0, y: 0 },     ['L 96 0', v0_0.fwd, h01_0.rev, 'L 0 0']), bbox: { x: 18, y: 14, w: 96 - 18 + pad, h: 76 - 14 + pad }, center: { x: 64, y: 50 } },
    { id: 1,  row: 0, col: 1, path: makePiecePath({ x: 96, y: 0 },    ['L 160 0', v0_1.fwd, h01_1.rev, v0_0.rev]), bbox: { x: 96 - pad, y: 14, w: 64 + pad * 2, h: 76 - 14 + pad }, center: { x: 128, y: 50 } },
    { id: 2,  row: 0, col: 2, path: makePiecePath({ x: 160, y: 0 },   ['L 224 0', v0_2.fwd, h01_2.rev, v0_1.rev]), bbox: { x: 160 - pad, y: 14, w: 64 + pad * 2, h: 76 - 14 + pad }, center: { x: 192, y: 50 } },
    { id: 3,  row: 0, col: 3, path: makePiecePath({ x: 224, y: 0 },   ['L 320 0', 'L 320 76', h01_3.rev, v0_2.rev]), bbox: { x: 224 - pad, y: 14, w: 302 - 224 + pad, h: 76 - 14 + pad }, center: { x: 256, y: 50 } },
    // Row 1
    { id: 4,  row: 1, col: 0, path: makePiecePath({ x: 0, y: 76 },    [h01_0.fwd, v1_0.fwd, h12_0.rev, 'L 0 76']), bbox: { x: 18, y: 76 - pad, w: 96 - 18 + pad, h: 50 + pad * 2 }, center: { x: 62, y: 101 } },
    { id: 5,  row: 1, col: 1, path: makePiecePath({ x: 96, y: 76 },   [h01_1.fwd, v1_1.fwd, h12_1.rev, v1_0.rev]), bbox: { x: 96 - pad, y: 76 - pad, w: 64 + pad * 2, h: 50 + pad * 2 }, center: { x: 128, y: 101 } },
    { id: 6,  row: 1, col: 2, path: makePiecePath({ x: 160, y: 76 },  [h01_2.fwd, v1_2.fwd, h12_2.rev, v1_1.rev]), bbox: { x: 160 - pad, y: 76 - pad, w: 64 + pad * 2, h: 50 + pad * 2 }, center: { x: 192, y: 101 } },
    { id: 7,  row: 1, col: 3, path: makePiecePath({ x: 224, y: 76 },  [h01_3.fwd, 'L 320 126', h12_3.rev, v1_2.rev]), bbox: { x: 224 - pad, y: 76 - pad, w: 302 - 224 + pad, h: 50 + pad * 2 }, center: { x: 258, y: 101 } },
    // Row 2
    { id: 8,  row: 2, col: 0, path: makePiecePath({ x: 0, y: 126 },   [h12_0.fwd, v2_0.fwd, h23_0.rev, 'L 0 126']), bbox: { x: 24, y: 126 - pad, w: 96 - 24 + pad, h: 48 + pad * 2 }, center: { x: 70, y: 150 } },
    { id: 9,  row: 2, col: 1, path: makePiecePath({ x: 96, y: 126 },  [h12_1.fwd, v2_1.fwd, h23_2.rev, h23_1.rev, v2_0.rev]), bbox: { x: 96 - pad, y: 126 - pad, w: 64 + pad * 2, h: 48 + pad * 2 }, center: { x: 128, y: 150 } },
    { id: 10, row: 2, col: 2, path: makePiecePath({ x: 160, y: 126 }, [h12_2.fwd, v2_2.fwd, h23_4.rev, h23_3.rev, v2_1.rev]), bbox: { x: 160 - pad, y: 126 - pad, w: 64 + pad * 2, h: 48 + pad * 2 }, center: { x: 192, y: 150 } },
    { id: 11, row: 2, col: 3, path: makePiecePath({ x: 224, y: 126 }, [h12_3.fwd, 'L 320 174', h23_5.rev, v2_2.rev]), bbox: { x: 224 - pad, y: 126 - pad, w: 296 - 224 + pad, h: 48 + pad * 2 }, center: { x: 250, y: 150 } },
    // Row 3
    { id: 12, row: 3, col: 0, path: makePiecePath({ x: 0, y: 174 },   [h23_0.fwd, h23_1.fwd, v3_0.fwd, h34_0.rev, 'L 0 174']), bbox: { x: 52, y: 174 - pad, w: 128 - 52 + pad, h: 44 + pad * 2 }, center: { x: 102, y: 196 } },
    { id: 13, row: 3, col: 1, path: makePiecePath({ x: 128, y: 174 }, [h23_2.fwd, h23_3.fwd, v3_1.fwd, h34_1.rev, v3_0.rev]), bbox: { x: 128 - pad, y: 174 - pad, w: 64 + pad * 2, h: 44 + pad * 2 }, center: { x: 160, y: 196 } },
    { id: 14, row: 3, col: 2, path: makePiecePath({ x: 192, y: 174 }, [h23_4.fwd, h23_5.fwd, 'L 320 218', h34_2.rev, v3_1.rev]), bbox: { x: 192 - pad, y: 174 - pad, w: 268 - 192 + pad, h: 44 + pad * 2 }, center: { x: 218, y: 196 } },
    // Row 4 (heart tip)
    { id: 15, row: 4, col: 0, path: makePiecePath({ x: 0, y: 218 },   [h34_0.fwd, h34_1.fwd, h34_2.fwd, 'L 320 290', 'L 0 290']), bbox: { x: 94, y: 218 - pad, w: 132, h: 54 + pad }, center: { x: 160, y: 240 } },
  ];

  return raw.map((item, idx) => ({
    ...item,
    tint: tints[idx % tints.length],
    tintOpacity: 0.18 + (idx % 3) * 0.03,
    scatterDesktop: desktopSlots[dOrder[idx]],
    scatterMobile: mobileSlots[mOrder[idx]],
  }));
})();

const AMBIENT_PARTICLES = Array.from({ length: 28 }, (_, i) => {
  const isHeart = i % 3 === 0;
  return {
    id: i,
    left: `${4 + ((i * 37) % 92)}%`,
    dur: `${10 + (i % 7) * 2.1}s`,
    delay: `${(i * 0.7) % 11}s`,
    drift: `${((i % 2 === 0 ? 1 : -1) * (10 + (i % 4) * 6))}px`,
    opacity: isHeart ? 0.52 : 0.42,
    isHeart,
    size: isHeart ? (i % 2 === 0 ? 12 : 16) : (i % 2 === 0 ? 3 : 4.5),
    color: i % 4 === 0 ? '#fda4af' : i % 4 === 1 ? '#f9a8d4' : i % 4 === 2 ? '#fde68a' : '#fb7185',
  };
});

const REVEAL_SPARKLES = [
  { top: '14%', left: '22%', size: 16, delay: '0s', dur: '2.1s' },
  { top: '20%', left: '78%', size: 14, delay: '0.6s', dur: '2.5s' },
  { top: '38%', left: '12%', size: 12, delay: '1.1s', dur: '2.3s' },
  { top: '42%', left: '88%', size: 18, delay: '0.3s', dur: '2.0s' },
  { top: '66%', left: '18%', size: 14, delay: '0.9s', dur: '2.6s' },
  { top: '68%', left: '82%', size: 15, delay: '1.4s', dur: '2.2s' },
  { top: '82%', left: '34%', size: 12, delay: '0.5s', dur: '2.7s' },
  { top: '80%', left: '68%', size: 13, delay: '1.2s', dur: '2.4s' },
];

// Gentle Web Audio API romantic sound synthesizer
function createSoundEngine() {
  let ctx: AudioContext | null = null;
  const ensureCtx = (): AudioContext | null => {
    try {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return null;
      if (!ctx) ctx = new AudioCtor();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    } catch {
      return null;
    }
  };

  const playTone = (
    c: AudioContext,
    freq: number,
    startOffset: number,
    duration: number,
    volume: number,
    type: OscillatorType = 'sine'
  ) => {
    const t = c.currentTime + startOffset;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t);
    osc.stop(t + duration + 0.04);
  };

  return {
    startSurprise() {
      const c = ensureCtx();
      if (!c) return;
      [523.25, 659.25, 783.99, 987.77, 1174.66].forEach((f, i) => {
        playTone(c, f, i * 0.085, 1.1, 0.055, 'sine');
      });
    },
    pickup() {
      const c = ensureCtx();
      if (!c) return;
      playTone(c, 660, 0, 0.14, 0.035, 'triangle');
    },
    snap(progressCount: number) {
      const c = ensureCtx();
      if (!c) return;
      const base = 523.25 * Math.pow(1.05946, progressCount);
      playTone(c, base, 0, 0.45, 0.07, 'sine');
      playTone(c, base * 1.5, 0.06, 0.65, 0.05, 'sine');
    },
    bounce() {
      const c = ensureCtx();
      if (!c) return;
      playTone(c, 220, 0, 0.18, 0.03, 'sine');
    },
    complete() {
      const c = ensureCtx();
      if (!c) return;
      // Lush romantic arpeggio + gentle heartbeat
      const notes = [392.0, 493.88, 587.33, 783.99, 987.77, 1174.66];
      notes.forEach((f, i) => playTone(c, f, i * 0.11, 1.8, 0.065, 'sine'));
      // Soft lub-dub heartbeat
      playTone(c, 68, 0.72, 0.22, 0.12, 'sine');
      playTone(c, 62, 0.96, 0.28, 0.09, 'sine');
    },
    openVideo() {
      const c = ensureCtx();
      if (!c) return;
      [329.63, 493.88, 659.25, 783.99, 987.77].forEach((f, i) => {
        playTone(c, f, i * 0.09, 1.6, 0.05, 'sine');
      });
    },
    startFinaleMusic() {
      const c = ensureCtx();
      if (!c) return () => {};
      let stopped = false;
      // Warm dreamy romantic progression (Fmaj7 -> Dm7 -> Bbmaj7 -> C)
      const chords = [
        [174.61, 220.0, 261.63, 329.63, 440.0],
        [146.83, 220.0, 261.63, 349.23, 392.0],
        [116.54, 174.61, 233.08, 293.66, 349.23],
        [130.81, 196.0, 261.63, 329.63, 392.0],
      ];
      let step = 0;
      const playChord = () => {
        if (stopped) return;
        const chord = chords[step % chords.length];
        chord.forEach((f, idx) => {
          playTone(c, f, idx * 0.14, 3.8, idx === 0 ? 0.032 : 0.024, 'sine');
        });
        // Delicate music-box melody twinkle
        const top = chord[chord.length - 1] * 2;
        playTone(c, top, 1.35, 1.8, 0.02, 'triangle');
        step += 1;
      };
      playChord();
      const id = window.setInterval(playChord, 3900);
      return () => {
        stopped = true;
        window.clearInterval(id);
      };
    },
    heartBlast() {
      const c = ensureCtx();
      if (!c) return;
      [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => {
        playTone(c, f, i * 0.055, 0.9, 0.06, 'sine');
      });
      playTone(c, 92, 0, 0.18, 0.1, 'triangle');
    },
  };
}

function getProgressMessage(placed: number, total: number): string {
  const pct = Math.round((placed / total) * 100);
  if (placed === 0) return `Piece the heart together... ${pct}%`;
  if (placed >= total) return `Your heart is complete... 100% ❤️`;
  if (pct >= 70) return `Your heart is almost complete... ${pct}%`;
  if (pct >= 50) return `Halfway to my heart... ${pct}%`;
  return `You're finding the magic... ${pct}%`;
}

// Reusable glossy 3D glowing heart layers rendered inside shared viewBox (0 0 320 290)
function HeartArtworkDefs({ prefix }: { prefix: string }) {
  return (
    <defs>
      <radialGradient id={`${prefix}-body`} cx="40%" cy="32%" r="72%">
        <stop offset="0%" stopColor="#ffc4d6" />
        <stop offset="22%" stopColor="#fb7185" />
        <stop offset="56%" stopColor="#e11d48" />
        <stop offset="86%" stopColor="#9f1239" />
        <stop offset="100%" stopColor="#4c0519" />
      </radialGradient>
      <radialGradient id={`${prefix}-spec1`} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="rgba(255,255,255,0.85)" />
        <stop offset="45%" stopColor="rgba(255,228,230,0.32)" />
        <stop offset="100%" stopColor="rgba(255,255,255,0)" />
      </radialGradient>
      <radialGradient id={`${prefix}-spec2`} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="rgba(255,241,242,0.58)" />
        <stop offset="100%" stopColor="rgba(255,255,255,0)" />
      </radialGradient>
      <linearGradient id={`${prefix}-rim`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#ffe4e6" />
        <stop offset="45%" stopColor="#f472b6" />
        <stop offset="100%" stopColor="#fb7185" />
      </linearGradient>
      <clipPath id={`${prefix}-heart-clip`}>
        <path d={HEART_PATH} />
      </clipPath>
    </defs>
  );
}

function HeartArtworkLayers({ prefix }: { prefix: string }) {
  return (
    <g>
      <path d={HEART_PATH} fill={`url(#${prefix}-body)`} />
      {/* Glossy 3D specular highlights on both upper lobes */}
      <ellipse cx="102" cy="70" rx="44" ry="26" transform="rotate(-24 102 70)" fill={`url(#${prefix}-spec1)`} />
      <ellipse cx="222" cy="74" rx="34" ry="20" transform="rotate(24 222 74)" fill={`url(#${prefix}-spec2)`} />
      <ellipse cx="160" cy="148" rx="84" ry="54" fill={`url(#${prefix}-spec2)`} opacity="0.28" />
      {/* Subtle internal sparkles for magical depth */}
      <circle cx="88" cy="128" r="2.2" fill="#ffe4e6" opacity="0.85" />
      <circle cx="142" cy="96" r="1.8" fill="#ffffff" opacity="0.9" />
      <circle cx="212" cy="136" r="2.1" fill="#fde68a" opacity="0.78" />
      <circle cx="178" cy="186" r="1.9" fill="#ffe4e6" opacity="0.75" />
      <circle cx="130" cy="184" r="1.6" fill="#fbcfe8" opacity="0.72" />
      <circle cx="160" cy="226" r="2" fill="#fff1f2" opacity="0.82" />
      {/* Soft inner rim light */}
      <path
        d={HEART_PATH}
        fill="none"
        stroke={`url(#${prefix}-rim)`}
        strokeWidth="3.2"
        opacity="0.7"
      />
    </g>
  );
}

export default function HeartPuzzleSurprise({
  apiBaseUrl,
  onContinueToCollection,
}: HeartPuzzleSurpriseProps) {
  const [stage, setStage] = useState<Stage>('intro');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [placedIds, setPlacedIds] = useState<number[]>([]);
  const [puzzleCompleted, setPuzzleCompleted] = useState<boolean>(false);
  const [puzzleToken, setPuzzleToken] = useState<string>('');
  const [showOpenVideoBtn, setShowOpenVideoBtn] = useState<boolean>(false);
  const [videoPlaying, setVideoPlaying] = useState<boolean>(false);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [finaleBeat, setFinaleBeat] = useState<number>(0);
  const [finalePaused, setFinalePaused] = useState<boolean>(false);
  const [activeFinalHeart, setActiveFinalHeart] = useState<1 | 2 | 3 | null>(null);
  const [heartBlasts, setHeartBlasts] = useState<FinalHeartBlast[]>([]);
  const [permChoice, setPermChoice] = useState<'yes' | 'no' | null>(null);
  const [permCustom, setPermCustom] = useState<string>('');
  const [permSaved, setPermSaved] = useState<PermissionReply | null>(null);
  const [permBusy, setPermBusy] = useState<boolean>(false);
  const [permFeedback, setPermFeedback] = useState<string | null>(null);
  const [wishDraft, setWishDraft] = useState<string>('');
  const [wishMessages, setWishMessages] = useState<FloatingWishMsg[]>([]);
  const [wishBusy, setWishBusy] = useState<boolean>(false);
  const [wishFeedback, setWishFeedback] = useState<string | null>(null);
  const [readingWish, setReadingWish] = useState<FloatingWishMsg | null>(null);
  const [isEditingWish, setIsEditingWish] = useState<boolean>(false);
  const [editingWishText, setEditingWishText] = useState<string>('');
  const [confirmDeleteWish, setConfirmDeleteWish] = useState<boolean>(false);
  const [wishActionBusy, setWishActionBusy] = useState<boolean>(false);
  const [wishActionError, setWishActionError] = useState<string | null>(null);
  const [bursts, setBursts] = useState<BurstParticle[]>([]);
  const [dragging, setDragging] = useState<{
    id: number;
    cx: number;
    cy: number;
    snapping: boolean;
  } | null>(null);
  const [arenaSize, setArenaSize] = useState<{ w: number; h: number }>({ w: 960, h: 560 });

  const arenaRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const soundRef = useRef<ReturnType<typeof createSoundEngine> | null>(null);
  const dragMetaRef = useRef<{ id: number; grabDx: number; grabDy: number } | null>(null);
  const burstSeqRef = useRef<number>(1);
  const completeTimerRef = useRef<number | null>(null);
  const revealBtnTimerRef = useRef<number | null>(null);
  const finaleTimerRef = useRef<number | null>(null);
  const stopFinaleMusicRef = useRef<(() => void) | null>(null);
  const permAutoTimerRef = useRef<number | null>(null);
  const wishAutoTimerRef = useRef<number | null>(null);
  const [permAutoState, setPermAutoState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [wishAutoState, setWishAutoState] = useState<'idle' | 'saving' | 'saved'>('idle');

  if (!soundRef.current && typeof window !== 'undefined') {
    soundRef.current = createSoundEngine();
  }

  // Measure puzzle arena responsively
  useEffect(() => {
    const el = arenaRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setArenaSize({ w: rect.width, h: rect.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener('resize', update);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [stage]);

  // Clean up timers & ambient music
  useEffect(() => {
    return () => {
      if (completeTimerRef.current) window.clearTimeout(completeTimerRef.current);
      if (revealBtnTimerRef.current) window.clearTimeout(revealBtnTimerRef.current);
      if (finaleTimerRef.current) window.clearTimeout(finaleTimerRef.current);
      if (stopFinaleMusicRef.current) stopFinaleMusicRef.current();
      if (permAutoTimerRef.current) window.clearTimeout(permAutoTimerRef.current);
      if (wishAutoTimerRef.current) window.clearTimeout(wishAutoTimerRef.current);
    };
  }, []);

  // Auto-advance cinematic finale beats
  useEffect(() => {
    if (finaleTimerRef.current) {
      window.clearTimeout(finaleTimerRef.current);
      finaleTimerRef.current = null;
    }
    if (stage !== 'finale' || !puzzleCompleted || finalePaused) return;
    const beatCfg = FINALE_BEATS[finaleBeat];
    if (!beatCfg || beatCfg.durationMs <= 0) return;
    finaleTimerRef.current = window.setTimeout(() => {
      setFinaleBeat((b) => Math.min(FINALE_BEATS.length - 1, b + 1));
    }, beatCfg.durationMs);
    return () => {
      if (finaleTimerRef.current) window.clearTimeout(finaleTimerRef.current);
    };
  }, [stage, puzzleCompleted, finaleBeat, finalePaused]);

  // Soft romantic background music during the ending scene
  useEffect(() => {
    if (stopFinaleMusicRef.current) {
      stopFinaleMusicRef.current();
      stopFinaleMusicRef.current = null;
    }
    if (stage === 'finale' && puzzleCompleted && soundEnabled && !finalePaused) {
      stopFinaleMusicRef.current = soundRef.current?.startFinaleMusic() || null;
    }
    return () => {
      if (stopFinaleMusicRef.current) {
        stopFinaleMusicRef.current();
        stopFinaleMusicRef.current = null;
      }
    };
  }, [stage, puzzleCompleted, soundEnabled, finalePaused]);

  // Load saved 3-final-hearts replies when finale opens
  useEffect(() => {
    if (stage !== 'finale' || !puzzleCompleted) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `${apiBaseUrl}/special/final-hearts${puzzleToken ? `?pt=${encodeURIComponent(puzzleToken)}` : ''}`,
          { headers: puzzleToken ? { 'X-Puzzle-Token': puzzleToken } : undefined }
        );
        if (res.ok && !cancelled) {
          const data = await res.json();
          if (data.permission) {
            setPermSaved(data.permission);
            setPermChoice(data.permission.choice || null);
            setPermCustom(data.permission.custom_answer || '');
          }
          if (Array.isArray(data.messages)) {
            setWishMessages(data.messages);
          }
          if (data.draft?.text) {
            setWishDraft(data.draft.text);
          }
          return;
        }
      } catch {
        // Fallback to local cache below
      }
      if (!cancelled) {
        try {
          const localPerm = localStorage.getItem('spotfree_final_perm');
          if (localPerm) {
            const parsed = JSON.parse(localPerm);
            setPermSaved(parsed);
            setPermChoice(parsed.choice || null);
            setPermCustom(parsed.custom_answer || '');
          }
          const localMsgs = localStorage.getItem('spotfree_final_wishes');
          if (localMsgs) setWishMessages(JSON.parse(localMsgs));
          const localDraft = localStorage.getItem('spotfree_final_wish_draft');
          if (localDraft) setWishDraft(localDraft);
        } catch {
          // Ignore storage error
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [stage, puzzleCompleted, apiBaseUrl, puzzleToken]);

  const triggerHeartBlast = useCallback((target: 1 | 2 | 3) => {
    if (soundEnabled) soundRef.current?.heartBlast();
    const blastId = burstSeqRef.current++;
    const chars = ['❤️', '💖', '💗', '✨', '💞', '🩷'];
    const colors = ['#fda4af', '#f472b6', '#fde68a', '#fb7185', '#fff1f2'];
    const particles = Array.from({ length: 22 }, (_, i) => {
      const angle = (Math.PI * 2 * i) / 22 + (Math.random() - 0.5) * 0.25;
      const dist = 56 + Math.random() * 98;
      return {
        id: i,
        bx: Math.cos(angle) * dist,
        by: Math.sin(angle) * dist - 18,
        br: Math.round((Math.random() - 0.5) * 70),
        char: chars[i % chars.length],
        size: 14 + (i % 4) * 5,
        color: colors[i % colors.length],
      };
    });
    setHeartBlasts((prev) => [...prev, { id: blastId, target, particles }]);
    window.setTimeout(() => {
      setHeartBlasts((prev) => prev.filter((b) => b.id !== blastId));
    }, 1250);
  }, [soundEnabled]);

  const handleOpenFinalHeart = (target: 1 | 2 | 3) => {
    if (target === 2 || target === 3) {
      triggerHeartBlast(target);
    } else if (soundEnabled) {
      soundRef.current?.snap(12);
    }
    setPermFeedback(null);
    setWishFeedback(null);
    setActiveFinalHeart(target);
  };

  const handleSavePermission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (permAutoTimerRef.current) window.clearTimeout(permAutoTimerRef.current);
    if (!permChoice && !permCustom.trim()) {
      setPermFeedback('Choose Yes / No or write your own answer first ❤️');
      return;
    }
    setPermBusy(true);
    setPermAutoState('saving');
    setPermFeedback(null);
    const localObj: PermissionReply = {
      choice: permChoice,
      custom_answer: permCustom.trim(),
      saved_at: new Date().toISOString(),
    };
    try {
      const res = await fetch(
        `${apiBaseUrl}/special/final-hearts/permission${puzzleToken ? `?pt=${encodeURIComponent(puzzleToken)}` : ''}`,
        {
          method: 'POST',
          keepalive: true,
          headers: {
            'Content-Type': 'application/json',
            ...(puzzleToken ? { 'X-Puzzle-Token': puzzleToken } : {}),
          },
          body: JSON.stringify({ choice: permChoice || '', custom_answer: permCustom.trim() }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        const saved = data.data?.permission || localObj;
        setPermSaved(saved);
        try { localStorage.setItem('spotfree_final_perm', JSON.stringify(saved)); } catch {}
        triggerHeartBlast(1);
        setPermAutoState('saved');
        setPermFeedback('Saved safely in my heart forever... ❤️');
      } else {
        throw new Error('HTTP ' + res.status);
      }
    } catch {
      setPermSaved(localObj);
      try { localStorage.setItem('spotfree_final_perm', JSON.stringify(localObj)); } catch {}
      triggerHeartBlast(1);
      setPermAutoState('saved');
      setPermFeedback('Saved in this browser ❤️');
    } finally {
      setPermBusy(false);
    }
  };

  const autoSavePermission = useCallback(
    (nextChoice: 'yes' | 'no' | null, nextCustom: string, immediate = false) => {
      const obj: PermissionReply = {
        choice: nextChoice,
        custom_answer: nextCustom.trim(),
        saved_at: new Date().toISOString(),
      };
      try { localStorage.setItem('spotfree_final_perm', JSON.stringify(obj)); } catch {}
      if (!nextChoice && !nextCustom.trim()) {
        setPermAutoState('idle');
        return;
      }
      if (permAutoTimerRef.current) window.clearTimeout(permAutoTimerRef.current);
      setPermAutoState('saving');
      const send = async () => {
        try {
          const res = await fetch(
            `${apiBaseUrl}/special/final-hearts/permission${puzzleToken ? `?pt=${encodeURIComponent(puzzleToken)}` : ''}`,
            {
              method: 'POST',
              keepalive: true,
              headers: {
                'Content-Type': 'application/json',
                ...(puzzleToken ? { 'X-Puzzle-Token': puzzleToken } : {}),
              },
              body: JSON.stringify({ choice: nextChoice || '', custom_answer: nextCustom.trim() }),
            }
          );
          if (res.ok) {
            const data = await res.json();
            if (data.data?.permission) setPermSaved(data.data.permission);
          } else {
            setPermSaved(obj);
          }
        } catch {
          setPermSaved(obj);
        } finally {
          setPermAutoState('saved');
        }
      };
      if (immediate) send();
      else permAutoTimerRef.current = window.setTimeout(send, 650);
    },
    [apiBaseUrl, puzzleToken]
  );

  const autoSaveWishDraft = useCallback(
    (nextText: string) => {
      try {
        if (nextText.trim()) localStorage.setItem('spotfree_final_wish_draft', nextText);
        else localStorage.removeItem('spotfree_final_wish_draft');
      } catch {}
      if (wishAutoTimerRef.current) window.clearTimeout(wishAutoTimerRef.current);
      if (!nextText.trim()) {
        setWishAutoState('idle');
        return;
      }
      setWishAutoState('saving');
      wishAutoTimerRef.current = window.setTimeout(async () => {
        try {
          await fetch(
            `${apiBaseUrl}/special/final-hearts/draft${puzzleToken ? `?pt=${encodeURIComponent(puzzleToken)}` : ''}`,
            {
              method: 'POST',
              keepalive: true,
              headers: {
                'Content-Type': 'application/json',
                ...(puzzleToken ? { 'X-Puzzle-Token': puzzleToken } : {}),
              },
              body: JSON.stringify({ text: nextText.trim() }),
            }
          );
        } catch {}
        setWishAutoState('saved');
      }, 650);
    },
    [apiBaseUrl, puzzleToken]
  );

  const handleSaveWish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (wishAutoTimerRef.current) window.clearTimeout(wishAutoTimerRef.current);
    const cleaned = wishDraft.trim();
    if (!cleaned) {
      setWishFeedback('Write something sweet before saving it to the heart 💗');
      return;
    }
    setWishBusy(true);
    setWishFeedback(null);
    try {
      const res = await fetch(
        `${apiBaseUrl}/special/final-hearts/message${puzzleToken ? `?pt=${encodeURIComponent(puzzleToken)}` : ''}`,
        {
          method: 'POST',
          keepalive: true,
          headers: {
            'Content-Type': 'application/json',
            ...(puzzleToken ? { 'X-Puzzle-Token': puzzleToken } : {}),
          },
          body: JSON.stringify({ text: cleaned }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        const nextList: FloatingWishMsg[] = data.data?.messages || [...wishMessages, data.entry];
        setWishMessages(nextList);
        try {
          localStorage.setItem('spotfree_final_wishes', JSON.stringify(nextList));
          localStorage.removeItem('spotfree_final_wish_draft');
        } catch {}
        setWishDraft('');
        setWishAutoState('saved');
        triggerHeartBlast(3);
        setWishFeedback('Your message is now saved & floating inside its own heart! 💗✨');
      } else {
        throw new Error('HTTP ' + res.status);
      }
    } catch {
      const fallbackEntry: FloatingWishMsg = {
        id: `local-${Date.now()}`,
        text: cleaned,
        saved_at: new Date().toISOString(),
      };
      const nextList = [...wishMessages, fallbackEntry];
      setWishMessages(nextList);
      try {
        localStorage.setItem('spotfree_final_wishes', JSON.stringify(nextList));
        localStorage.removeItem('spotfree_final_wish_draft');
      } catch {}
      setWishDraft('');
      setWishAutoState('saved');
      triggerHeartBlast(3);
      setWishFeedback('Saved in your floating heart on this device! 💗');
    } finally {
      setWishBusy(false);
    }
  };

  // Compute responsive heart board geometry & scatter centers
  const layout = useMemo(() => {
    const w = Math.max(300, arenaSize.w);
    const h = Math.max(460, arenaSize.h);
    const isMobile = w < 720;

    const boardW = isMobile
      ? Math.min(w * 0.76, Math.max(210, h * 0.42), 300)
      : Math.min(w * 0.38, h * 0.76, 380);
    const scale = boardW / VB_W;
    const boardH = VB_H * scale;
    const boardX = (w - boardW) / 2;
    const boardY = isMobile ? Math.max(14, (h * 0.50 - boardH) / 2) : (h - boardH) / 2;

    const snapRadius = Math.max(28, 38 * scale);

    const scatterById: Record<number, { cx: number; cy: number; rot: number }> = {};
    PUZZLE_PIECES.forEach((p) => {
      const sc = isMobile ? p.scatterMobile : p.scatterDesktop;
      const halfW = (p.bbox.w * scale) / 2;
      const halfH = (p.bbox.h * scale) / 2;
      const rawX = sc.nx * w;
      const rawY = sc.ny * h;
      const cx = Math.min(w - halfW * 0.75 - 6, Math.max(halfW * 0.75 + 6, rawX));
      const cy = Math.min(h - halfH * 0.75 - 8, Math.max(halfH * 0.75 + 8, rawY));
      scatterById[p.id] = { cx, cy, rot: sc.rot };
    });

    return { w, h, isMobile, boardW, boardH, boardX, boardY, scale, snapRadius, scatterById };
  }, [arenaSize]);

  const placedCount = placedIds.length;
  const totalCount = PUZZLE_PIECES.length;
  const progressPct = Math.round((placedCount / totalCount) * 100);
  const nearlyComplete = progressPct >= 70 && !puzzleCompleted;

  const spawnSnapBurst = useCallback((x: number, y: number) => {
    const colors = ['#fff1f2', '#fda4af', '#f472b6', '#fde68a', '#fb7185'];
    const items: BurstParticle[] = Array.from({ length: 12 }, (_, i) => {
      const angle = (Math.PI * 2 * i) / 12 + (Math.random() - 0.5) * 0.3;
      const dist = 34 + Math.random() * 44;
      return {
        id: burstSeqRef.current++,
        x,
        y,
        bx: Math.cos(angle) * dist,
        by: Math.sin(angle) * dist,
        color: colors[i % colors.length],
        size: 4 + (i % 3) * 2.2,
      };
    });
    setBursts((prev) => [...prev, ...items]);
    window.setTimeout(() => {
      const ids = new Set(items.map((it) => it.id));
      setBursts((prev) => prev.filter((p) => !ids.has(p.id)));
    }, 900);
  }, []);

  const notifyPuzzleCompleteServer = useCallback(async () => {
    try {
      const res = await fetch(`${apiBaseUrl}/special/puzzle/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      if (res.ok) {
        const data = await res.json();
        if (data.token) setPuzzleToken(data.token);
      }
    } catch (err) {
      console.warn('Could not notify puzzle completion endpoint:', err);
    }
  }, [apiBaseUrl]);

  const handlePiecePointerDown = (piece: PuzzlePieceDef, e: React.PointerEvent<Element>) => {
    if (placedIds.includes(piece.id) || puzzleCompleted) return;
    const arenaEl = arenaRef.current;
    if (!arenaEl) return;
    e.preventDefault();
    e.stopPropagation();

    const rect = arenaEl.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const sc = layout.scatterById[piece.id];

    dragMetaRef.current = {
      id: piece.id,
      grabDx: sc.cx - px,
      grabDy: sc.cy - py,
    };

    if (soundEnabled) soundRef.current?.pickup();
    setDragging({ id: piece.id, cx: sc.cx, cy: sc.cy, snapping: false });
  };

  useEffect(() => {
    if (!dragging || !dragMetaRef.current) return;

    const handleMove = (e: PointerEvent) => {
      const arenaEl = arenaRef.current;
      const meta = dragMetaRef.current;
      if (!arenaEl || !meta) return;

      const rect = arenaEl.getBoundingClientRect();
      const rawCx = e.clientX - rect.left + meta.grabDx;
      const rawCy = e.clientY - rect.top + meta.grabDy;
      const cx = Math.min(layout.w - 16, Math.max(16, rawCx));
      const cy = Math.min(layout.h - 16, Math.max(16, rawCy));

      const piece = PUZZLE_PIECES.find((p) => p.id === meta.id)!;
      const homeCx = layout.boardX + piece.center.x * layout.scale;
      const homeCy = layout.boardY + piece.center.y * layout.scale;
      const dist = Math.hypot(cx - homeCx, cy - homeCy);

      setDragging({ id: meta.id, cx, cy, snapping: dist < layout.snapRadius });
    };

    const handleUp = (e: PointerEvent) => {
      const arenaEl = arenaRef.current;
      const meta = dragMetaRef.current;
      dragMetaRef.current = null;
      if (!arenaEl || !meta) {
        setDragging(null);
        return;
      }

      const rect = arenaEl.getBoundingClientRect();
      const cx = e.clientX - rect.left + meta.grabDx;
      const cy = e.clientY - rect.top + meta.grabDy;
      const piece = PUZZLE_PIECES.find((p) => p.id === meta.id)!;
      const homeCx = layout.boardX + piece.center.x * layout.scale;
      const homeCy = layout.boardY + piece.center.y * layout.scale;
      const dist = Math.hypot(cx - homeCx, cy - homeCy);

      setDragging(null);

      if (dist < layout.snapRadius) {
        setPlacedIds((prev) => {
          if (prev.includes(piece.id)) return prev;
          const next = [...prev, piece.id];
          spawnSnapBurst(homeCx, homeCy);

          if (next.length >= PUZZLE_PIECES.length) {
            if (soundEnabled) soundRef.current?.complete();
            setPuzzleCompleted(true);
            notifyPuzzleCompleteServer();
            completeTimerRef.current = window.setTimeout(() => {
              setStage('reveal');
              revealBtnTimerRef.current = window.setTimeout(() => {
                setShowOpenVideoBtn(true);
              }, 1600);
            }, 520);
          } else {
            if (soundEnabled) soundRef.current?.snap(next.length);
          }
          return next;
        });
      } else {
        if (soundEnabled) soundRef.current?.bounce();
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [dragging?.id, layout, soundEnabled, spawnSnapBurst, notifyPuzzleCompleteServer]);

  const handleStartSurprise = () => {
    if (soundEnabled) soundRef.current?.startSurprise();
    setStage('puzzle');
  };

  const handleRestartPuzzle = async () => {
    if (completeTimerRef.current) window.clearTimeout(completeTimerRef.current);
    if (revealBtnTimerRef.current) window.clearTimeout(revealBtnTimerRef.current);
    if (finaleTimerRef.current) window.clearTimeout(finaleTimerRef.current);
    if (stopFinaleMusicRef.current) {
      stopFinaleMusicRef.current();
      stopFinaleMusicRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.currentTime = 0;
    }
    setPlacedIds([]);
    setPuzzleCompleted(false);
    setPuzzleToken('');
    setShowOpenVideoBtn(false);
    setVideoPlaying(false);
    setVideoError(null);
    setFinaleBeat(0);
    setFinalePaused(false);
    setDragging(null);
    setStage('puzzle');
    try {
      await fetch(`${apiBaseUrl}/special/puzzle/reset`, { method: 'POST' });
    } catch {
      // Safe to ignore if offline
    }
  };

  const handleOpenFinale = (beat = 0) => {
    if (!puzzleCompleted) return;
    if (videoRef.current) {
      videoRef.current.pause();
    }
    setVideoPlaying(false);
    setFinaleBeat(beat);
    setFinalePaused(false);
    setStage('finale');
  };

  const handleSaveEditedWish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!readingWish) return;
    const cleaned = editingWishText.trim();
    if (!cleaned) {
      setWishActionError('Message cannot be empty 💗');
      return;
    }
    setWishActionBusy(true);
    setWishActionError(null);
    const localUpdated: FloatingWishMsg = {
      ...readingWish,
      text: cleaned,
      edited_at: new Date().toISOString(),
    };
    try {
      const res = await fetch(
        `${apiBaseUrl}/special/final-hearts/message/${encodeURIComponent(readingWish.id)}${puzzleToken ? `?pt=${encodeURIComponent(puzzleToken)}` : ''}`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            ...(puzzleToken ? { 'X-Puzzle-Token': puzzleToken } : {}),
          },
          body: JSON.stringify({ text: cleaned }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        const nextList: FloatingWishMsg[] = data.data?.messages || wishMessages.map((m) => (m.id === readingWish.id ? data.entry || localUpdated : m));
        setWishMessages(nextList);
        setReadingWish(data.entry || localUpdated);
        try { localStorage.setItem('spotfree_final_wishes', JSON.stringify(nextList)); } catch {}
        setIsEditingWish(false);
        return;
      }
      throw new Error('HTTP ' + res.status);
    } catch {
      const nextList = wishMessages.map((m) => (m.id === readingWish.id ? localUpdated : m));
      setWishMessages(nextList);
      setReadingWish(localUpdated);
      try { localStorage.setItem('spotfree_final_wishes', JSON.stringify(nextList)); } catch {}
      setIsEditingWish(false);
    } finally {
      setWishActionBusy(false);
    }
  };

  const handleDeleteWish = async () => {
    if (!readingWish) return;
    setWishActionBusy(true);
    setWishActionError(null);
    const targetId = readingWish.id;
    try {
      const res = await fetch(
        `${apiBaseUrl}/special/final-hearts/message/${encodeURIComponent(targetId)}${puzzleToken ? `?pt=${encodeURIComponent(puzzleToken)}` : ''}`,
        {
          method: 'DELETE',
          headers: puzzleToken ? { 'X-Puzzle-Token': puzzleToken } : undefined,
        }
      );
      if (res.ok) {
        const data = await res.json();
        const nextList: FloatingWishMsg[] = data.data?.messages || wishMessages.filter((m) => m.id !== targetId);
        setWishMessages(nextList);
        try { localStorage.setItem('spotfree_final_wishes', JSON.stringify(nextList)); } catch {}
      } else {
        const nextList = wishMessages.filter((m) => m.id !== targetId);
        setWishMessages(nextList);
        try { localStorage.setItem('spotfree_final_wishes', JSON.stringify(nextList)); } catch {}
      }
      setReadingWish(null);
      setConfirmDeleteWish(false);
      setIsEditingWish(false);
    } catch {
      const nextList = wishMessages.filter((m) => m.id !== targetId);
      setWishMessages(nextList);
      try { localStorage.setItem('spotfree_final_wishes', JSON.stringify(nextList)); } catch {}
      setReadingWish(null);
      setConfirmDeleteWish(false);
      setIsEditingWish(false);
    } finally {
      setWishActionBusy(false);
    }
  };

  const handleOpenVideo = () => {
    // Hard lock: never allow opening the video before puzzle completion
    if (!puzzleCompleted) return;
    if (soundEnabled) soundRef.current?.openVideo();
    setVideoError(null);
    setStage('video');
  };

  // Attempt smooth autoplay when video stage opens
  useEffect(() => {
    if (stage === 'video' && puzzleCompleted && videoRef.current) {
      videoRef.current
        .play()
        .then(() => setVideoPlaying(true))
        .catch(() => setVideoPlaying(false));
    }
  }, [stage, puzzleCompleted, puzzleToken]);

  const videoSrc =
    puzzleCompleted && stage === 'video'
      ? `${apiBaseUrl}/special/video${puzzleToken ? `?pt=${encodeURIComponent(puzzleToken)}` : ''}`
      : '';

  const finaleUrl = (name: string) =>
    `${apiBaseUrl}/special/finale/${encodeURIComponent(name)}${puzzleToken ? `?pt=${encodeURIComponent(puzzleToken)}` : ''}`;

  const draggingPiece = dragging ? PUZZLE_PIECES.find((p) => p.id === dragging.id) || null : null;

  return (
    <section
      className="hp-stage relative w-full min-h-[calc(100dvh-7.5rem)] sm:min-h-[calc(100dvh-5.5rem)] flex flex-col items-center justify-center overflow-hidden text-rose-50 px-3 sm:px-6 py-6 sm:py-8"
      aria-label="The Heart Puzzle Surprise"
    >
      {/* Vignette & Ambient Glow */}
      <div className="hp-vignette pointer-events-none absolute inset-0 z-0" />

      {/* Floating Tiny Glowing Hearts & Stardust Particles */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-0">
        {AMBIENT_PARTICLES.map((p) =>
          p.isHeart ? (
            <svg
              key={p.id}
              className="hp-particle absolute bottom-[-6%]"
              style={{
                left: p.left,
                width: p.size,
                height: p.size,
                color: p.color,
                filter: `drop-shadow(0 0 8px ${p.color})`,
                ['--hp-dur' as string]: p.dur,
                ['--hp-delay' as string]: p.delay,
                ['--hp-drift' as string]: p.drift,
                ['--hp-op' as string]: p.opacity,
              }}
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
            </svg>
          ) : (
            <span
              key={p.id}
              className="hp-particle absolute bottom-[-6%] rounded-full"
              style={{
                left: p.left,
                width: p.size,
                height: p.size,
                backgroundColor: p.color,
                boxShadow: `0 0 10px ${p.color}, 0 0 18px ${p.color}`,
                ['--hp-dur' as string]: p.dur,
                ['--hp-delay' as string]: p.delay,
                ['--hp-drift' as string]: p.drift,
                ['--hp-op' as string]: p.opacity,
              }}
            />
          )
        )}
      </div>

      {/* Subtle Floating Controls (Sound Toggle & Restart) */}
      <div className="absolute top-3 right-3 sm:top-5 sm:right-6 z-30 flex items-center gap-2">
        {stage !== 'intro' && (
          <button
            type="button"
            onClick={handleRestartPuzzle}
            className="min-h-[36px] px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/12 border border-rose-300/25 text-rose-100/90 text-[11px] sm:text-xs font-medium backdrop-blur-md transition-all active:scale-95 touch-manipulation"
            title="Restart the heart puzzle"
          >
            ↺ Restart Puzzle
          </button>
        )}
        <button
          type="button"
          onClick={() => setSoundEnabled((prev) => !prev)}
          aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
          title={soundEnabled ? 'Sound On' : 'Sound Off'}
          className="min-h-[36px] min-w-[36px] px-2.5 py-1.5 rounded-full bg-white/5 hover:bg-white/12 border border-rose-300/25 text-rose-100/90 text-xs backdrop-blur-md transition-all active:scale-95 touch-manipulation flex items-center justify-center"
        >
          {soundEnabled ? '🔊' : '🔇'}
        </button>
      </div>

      {/* =================================================================
          STAGE 1 — ROMANTIC OPENING SCREEN
         ================================================================= */}
      {stage === 'intro' && (
        <div className="hp-stage-enter relative z-10 max-w-2xl w-full flex flex-col items-center text-center py-6 sm:py-10 gap-6 sm:gap-8">
          {/* Large Glowing Heart Outline */}
          <div className="relative w-56 h-52 sm:w-72 sm:h-64 md:w-80 md:h-72 flex items-center justify-center">
            <div
              className="hp-aura-breath pointer-events-none absolute inset-0 rounded-full"
              style={{
                background:
                  'radial-gradient(circle, rgba(244,63,94,0.34) 0%, rgba(236,72,153,0.14) 45%, transparent 72%)',
              }}
            />
            <div
              className="hp-ring-expand pointer-events-none absolute left-1/2 top-1/2 w-44 h-44 sm:w-56 sm:h-56 rounded-full border border-pink-300/30"
              style={{ ['--hp-delay' as string]: '0s' }}
            />
            <div
              className="hp-ring-expand pointer-events-none absolute left-1/2 top-1/2 w-44 h-44 sm:w-56 sm:h-56 rounded-full border border-rose-300/25"
              style={{ ['--hp-delay' as string]: '1.4s' }}
            />

            <svg
              className="hp-outline-pulse w-full h-full overflow-visible"
              viewBox={`0 0 ${VB_W} ${VB_H}`}
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="hp-intro-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#ffe4e6" />
                  <stop offset="35%" stopColor="#f9a8d4" />
                  <stop offset="70%" stopColor="#fb7185" />
                  <stop offset="100%" stopColor="#f43f5e" />
                </linearGradient>
              </defs>
              {/* Soft inner phantom glow */}
              <path
                d={HEART_PATH}
                fill="rgba(244, 63, 94, 0.08)"
                stroke="rgba(244, 114, 182, 0.25)"
                strokeWidth="10"
              />
              {/* Crisp animated luminous outline */}
              <path
                d={HEART_PATH}
                className="hp-outline-draw"
                fill="none"
                stroke="url(#hp-intro-grad)"
                strokeWidth="4.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>

            {/* Tiny twinkling stars around outline */}
            <span
              className="hp-twinkle pointer-events-none absolute top-4 left-8 text-rose-100 text-sm"
              style={{ ['--hp-dur' as string]: '2.2s', ['--hp-delay' as string]: '0.2s' }}
            >
              ✦
            </span>
            <span
              className="hp-twinkle pointer-events-none absolute top-8 right-6 text-amber-100 text-base"
              style={{ ['--hp-dur' as string]: '2.6s', ['--hp-delay' as string]: '0.9s' }}
            >
              ✦
            </span>
            <span
              className="hp-twinkle pointer-events-none absolute bottom-10 left-12 text-pink-200 text-xs"
              style={{ ['--hp-dur' as string]: '2.4s', ['--hp-delay' as string]: '1.3s' }}
            >
              ✦
            </span>
            <span
              className="hp-twinkle pointer-events-none absolute bottom-8 right-12 text-rose-200 text-sm"
              style={{ ['--hp-dur' as string]: '2.9s', ['--hp-delay' as string]: '0.5s' }}
            >
              ✦
            </span>
          </div>

          <p className="special-serif italic text-xl sm:text-3xl md:text-[2rem] text-rose-50/95 leading-relaxed max-w-lg px-2 drop-shadow-[0_2px_18px_rgba(244,114,182,0.45)]">
            Someone special has a little surprise for you... ❤️
          </p>

          <button
            type="button"
            onClick={handleStartSurprise}
            className="hp-btn-magic min-h-[52px] px-8 sm:px-10 py-3.5 rounded-full text-sm sm:text-base font-bold tracking-[0.14em] uppercase text-white transition-all duration-300 hover:scale-[1.04] active:scale-[0.97] touch-manipulation"
          >
            START YOUR SURPRISE
          </button>
        </div>
      )}

      {/* =================================================================
          STAGE 2 — INTERACTIVE HEART PUZZLE
         ================================================================= */}
      {stage === 'puzzle' && (
        <div className="hp-stage-enter relative z-10 w-full max-w-5xl flex flex-col items-center gap-3 sm:gap-4 pt-8 sm:pt-4">
          {/* Header & Progress Indicator */}
          <div className="text-center space-y-2 w-full max-w-md px-2">
            <p className="special-serif italic text-base sm:text-xl text-rose-100/95 transition-all duration-300">
              {getProgressMessage(placedCount, totalCount)}
            </p>
            <div className="h-2 w-full rounded-full bg-white/10 border border-rose-300/20 overflow-hidden shadow-inner">
              <div
                className="h-full rounded-full transition-all duration-500 ease-out"
                style={{
                  width: `${progressPct}%`,
                  background: nearlyComplete
                    ? 'linear-gradient(90deg, #f43f5e, #f472b6, #fde68a)'
                    : 'linear-gradient(90deg, #e11d48, #fb7185, #f9a8d4)',
                  boxShadow: nearlyComplete ? '0 0 18px rgba(253, 224, 138, 0.85)' : '0 0 12px rgba(244, 114, 182, 0.6)',
                }}
              />
            </div>
            <p className="text-[11px] sm:text-xs text-pink-200/70 tracking-wide">
              Drag &amp; drop each glowing piece into its place inside the heart
            </p>
          </div>

          {/* Interactive Puzzle Arena */}
          <div
            ref={arenaRef}
            className="relative w-full h-[610px] sm:h-[580px] md:h-[600px] max-w-5xl rounded-3xl border border-rose-300/15 bg-black/25 backdrop-blur-[2px] overflow-hidden select-none"
          >
            {/* Subtle Nearly-Complete Rising Glow behind Heart Board */}
            <div
              className="pointer-events-none absolute rounded-full transition-all duration-700"
              style={{
                left: layout.boardX + layout.boardW / 2,
                top: layout.boardY + layout.boardH / 2,
                width: layout.boardW * 1.45,
                height: layout.boardW * 1.35,
                transform: 'translate(-50%, -50%)',
                opacity: puzzleCompleted ? 1 : nearlyComplete ? 0.9 : 0.25 + (progressPct / 100) * 0.45,
                background: nearlyComplete || puzzleCompleted
                  ? 'radial-gradient(circle, rgba(251,113,133,0.48) 0%, rgba(253,224,138,0.18) 42%, transparent 72%)'
                  : 'radial-gradient(circle, rgba(244,63,94,0.28) 0%, rgba(236,72,153,0.08) 48%, transparent 72%)',
              }}
            />

            {/* Heart Board Guide + Placed Pieces */}
            <svg
              className="pointer-events-none absolute overflow-visible"
              style={{
                left: layout.boardX,
                top: layout.boardY,
                width: layout.boardW,
                height: layout.boardH,
              }}
              viewBox={`0 0 ${VB_W} ${VB_H}`}
            >
              <HeartArtworkDefs prefix="hp-board" />

              {/* Soft outer luminous heart guide */}
              <path
                d={HEART_PATH}
                fill="rgba(244, 63, 94, 0.06)"
                stroke={nearlyComplete ? 'rgba(253, 230, 138, 0.85)' : 'rgba(249, 168, 212, 0.55)'}
                strokeWidth={nearlyComplete ? 3.8 : 2.8}
                style={{
                  filter: nearlyComplete
                    ? 'drop-shadow(0 0 18px rgba(251,113,133,0.85))'
                    : 'drop-shadow(0 0 10px rgba(244,114,182,0.45))',
                  transition: 'all 0.5s ease',
                }}
              />

              {/* Delicate inner jigsaw slot outlines */}
              <g clipPath="url(#hp-board-heart-clip)">
                {PUZZLE_PIECES.map((p) => {
                  const isPlaced = placedIds.includes(p.id);
                  const isTargetGlow = draggingPiece?.id === p.id && dragging?.snapping;
                  if (isPlaced) return null;
                  return (
                    <path
                      key={p.id}
                      d={p.path}
                      fill={isTargetGlow ? 'rgba(253, 224, 138, 0.28)' : 'rgba(255, 255, 255, 0.025)'}
                      stroke={isTargetGlow ? 'rgba(253, 230, 138, 0.95)' : 'rgba(249, 168, 212, 0.16)'}
                      strokeWidth={isTargetGlow ? 3.2 : 1.1}
                      strokeDasharray={isTargetGlow ? undefined : '3 5'}
                    />
                  );
                })}

                {/* Placed seamlessly-snapped pieces */}
                {PUZZLE_PIECES.filter((p) => placedIds.includes(p.id)).map((p) => (
                  <g key={p.id} style={{ transition: 'opacity 0.3s ease' }}>
                    <g clipPath={`url(#hp-placed-clip-${p.id})`}>
                      <HeartArtworkLayers prefix="hp-board" />
                    </g>
                    {!puzzleCompleted && (
                      <path
                        d={p.path}
                        fill="none"
                        stroke="rgba(255, 228, 230, 0.42)"
                        strokeWidth="1.4"
                      />
                    )}
                  </g>
                ))}
              </g>

              {/* Individual placed piece clip paths */}
              <defs>
                {PUZZLE_PIECES.map((p) => (
                  <clipPath key={p.id} id={`hp-placed-clip-${p.id}`}>
                    <path d={p.path} />
                  </clipPath>
                ))}
              </defs>
            </svg>

            {/* Mobile subtle scatter tray divider */}
            {layout.isMobile && (
              <div
                className="pointer-events-none absolute left-3 right-3 border-t border-rose-300/15"
                style={{ top: '51%' }}
              />
            )}

            {/* Scattered Draggable Puzzle Pieces */}
            {PUZZLE_PIECES.map((piece) => {
              if (placedIds.includes(piece.id)) return null;
              const isDrag = dragging?.id === piece.id;
              const sc = layout.scatterById[piece.id];
              const cx = isDrag ? dragging.cx : sc.cx;
              const cy = isDrag ? dragging.cy : sc.cy;
              const rot = isDrag ? 0 : sc.rot;

              const elW = piece.bbox.w * layout.scale;
              const elH = piece.bbox.h * layout.scale;
              // Offset so piece.center maps cleanly to (cx, cy)
              const centerInBoxX = (piece.center.x - piece.bbox.x) * layout.scale;
              const centerInBoxY = (piece.center.y - piece.bbox.y) * layout.scale;

              return (
                <div
                  key={piece.id}
                  aria-label={`Heart puzzle piece ${piece.id + 1}`}
                  className={`pointer-events-none absolute top-0 left-0 select-none ${
                    isDrag ? 'z-40 hp-piece-dragging' : 'z-20 hp-piece-glow hover:z-30'
                  }`}
                  style={{
                    width: elW,
                    height: elH,
                    transformOrigin: `${centerInBoxX}px ${centerInBoxY}px`,
                    transform: `translate3d(${cx - centerInBoxX}px, ${cy - centerInBoxY}px, 0) rotate(${rot}deg) scale(${isDrag ? (dragging?.snapping ? 1.04 : 1.08) : 1})`,
                    transition: isDrag
                      ? 'none'
                      : 'transform 0.42s cubic-bezier(0.22, 1, 0.36, 1), filter 0.25s ease',
                  }}
                >
                  <svg
                    className="w-full h-full overflow-visible pointer-events-none"
                    viewBox={`${piece.bbox.x} ${piece.bbox.y} ${piece.bbox.w} ${piece.bbox.h}`}
                  >
                    <defs>
                      <clipPath id={`hp-piece-heart-${piece.id}`}>
                        <path d={HEART_PATH} />
                      </clipPath>
                      <clipPath id={`hp-piece-cell-${piece.id}`}>
                        <path d={piece.path} />
                      </clipPath>
                    </defs>
                    <HeartArtworkDefs prefix={`hp-pc-${piece.id}`} />
                    <g clipPath={`url(#hp-piece-heart-${piece.id})`}>
                      <g clipPath={`url(#hp-piece-cell-${piece.id})`}>
                        <HeartArtworkLayers prefix={`hp-pc-${piece.id}`} />
                        {/* Subtle unique pink/red glow tint while unplaced */}
                        <rect
                          x={0}
                          y={0}
                          width={VB_W}
                          height={VB_H}
                          fill={piece.tint}
                          opacity={isDrag ? 0.06 : piece.tintOpacity}
                        />
                      </g>
                      <path
                        d={piece.path}
                        fill="none"
                        stroke={isDrag && dragging?.snapping ? '#fde68a' : 'rgba(255, 228, 230, 0.85)'}
                        strokeWidth={isDrag ? 2.6 : 1.9}
                      />
                      {/* Exact-shape hit target so empty corners pass touches through */}
                      <path
                        d={piece.path}
                        fill="transparent"
                        onPointerDown={(e) => handlePiecePointerDown(piece, e)}
                        style={{
                          pointerEvents: 'all',
                          touchAction: 'none',
                          cursor: isDrag ? 'grabbing' : 'grab',
                        }}
                      />
                    </g>
                  </svg>
                </div>
              );
            })}

            {/* Sparkle Burst Particles on Snap */}
            {bursts.map((b) => (
              <span
                key={b.id}
                className="hp-snap-particle pointer-events-none absolute rounded-full z-50"
                style={{
                  left: b.x,
                  top: b.y,
                  width: b.size,
                  height: b.size,
                  backgroundColor: b.color,
                  boxShadow: `0 0 12px ${b.color}`,
                  ['--bx' as string]: `${b.bx}px`,
                  ['--by' as string]: `${b.by}px`,
                }}
              />
            ))}
          </div>
        </div>
      )}

      {/* =================================================================
          STAGE 3 — COMPLETE 3D GLOWING HEART REVEAL
         ================================================================= */}
      {stage === 'reveal' && (
        <div className="hp-stage-enter relative z-10 max-w-2xl w-full flex flex-col items-center text-center py-6 sm:py-10 gap-5 sm:gap-7">
          <div className="relative w-[290px] h-[265px] sm:w-[390px] sm:h-[355px] md:w-[440px] md:h-[400px] flex items-center justify-center">
            {/* Volumetric Pulsing Halo */}
            <div
              className="hp-aura-breath pointer-events-none absolute inset-[-18%] rounded-full"
              style={{
                background:
                  'radial-gradient(circle, rgba(251,113,133,0.52) 0%, rgba(236,72,153,0.22) 40%, transparent 70%)',
              }}
            />
            <div
              className="hp-ring-expand pointer-events-none absolute left-1/2 top-1/2 w-56 h-56 sm:w-72 sm:h-72 rounded-full border border-rose-200/40"
              style={{ ['--hp-delay' as string]: '0s' }}
            />
            <div
              className="hp-ring-expand pointer-events-none absolute left-1/2 top-1/2 w-56 h-56 sm:w-72 sm:h-72 rounded-full border border-amber-200/30"
              style={{ ['--hp-delay' as string]: '1.2s' }}
            />

            {/* Orbiting Sparkles */}
            {REVEAL_SPARKLES.map((sp, i) => (
              <span
                key={i}
                className="hp-twinkle pointer-events-none absolute text-amber-100 select-none z-20"
                style={{
                  top: sp.top,
                  left: sp.left,
                  fontSize: sp.size,
                  filter: 'drop-shadow(0 0 10px rgba(253, 230, 138, 0.9))',
                  ['--hp-dur' as string]: sp.dur,
                  ['--hp-delay' as string]: sp.delay,
                }}
              >
                ✦
              </span>
            ))}

            {/* Complete Glowing 3D Heart + Heartbeat */}
            <div
              className="hp-heartbeat relative w-full h-full flex items-center justify-center"
              style={{
                filter:
                  'drop-shadow(0 18px 34px rgba(0,0,0,0.58)) drop-shadow(0 0 36px rgba(244,63,94,0.72)) drop-shadow(0 0 70px rgba(236,72,153,0.42))',
              }}
            >
              <svg className="w-full h-full overflow-visible" viewBox={`0 0 ${VB_W} ${VB_H}`}>
                <HeartArtworkDefs prefix="hp-reveal" />
                <HeartArtworkLayers prefix="hp-reveal" />
                {/* Extra glossy rim for 3D luxury finish */}
                <path
                  d={HEART_PATH}
                  fill="none"
                  stroke="rgba(255, 241, 242, 0.65)"
                  strokeWidth="2.5"
                />
              </svg>

              {/* Glowing Name Inside the Heart */}
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pb-5 sm:pb-7 px-6">
                <span className="hp-name-reveal special-serif font-bold text-xl sm:text-3xl md:text-[2.15rem] text-rose-50 tracking-widest leading-tight text-center">
                  ANGRY BIRD ❤️
                </span>
              </div>
            </div>
          </div>

          <p
            className="hp-reveal-fade special-serif italic text-base sm:text-xl md:text-2xl text-rose-100/95 max-w-md px-3 leading-relaxed"
            style={{ animationDelay: '0.9s', animationFillMode: 'both' }}
          >
            Some hearts are special, and one name makes mine smile.
          </p>

          <div
            className={`transition-all duration-700 ${
              showOpenVideoBtn
                ? 'opacity-100 translate-y-0 pointer-events-auto'
                : 'opacity-0 translate-y-4 pointer-events-none'
            }`}
          >
            <button
              type="button"
              onClick={handleOpenVideo}
              disabled={!puzzleCompleted}
              className="hp-btn-magic min-h-[54px] px-7 sm:px-9 py-3.5 rounded-full text-sm sm:text-base font-bold tracking-[0.1em] uppercase text-white transition-all duration-300 hover:scale-[1.04] active:scale-[0.97] disabled:opacity-40 touch-manipulation"
            >
              OPEN YOUR SPECIAL VIDEO ❤️
            </button>
          </div>
        </div>
      )}

      {/* =================================================================
          STAGE 4 — CINEMATIC VIDEO REVEAL (Locked until puzzleCompleted)
         ================================================================= */}
      {stage === 'video' && puzzleCompleted && (
        <div className="hp-cinema-in relative z-10 w-full max-w-3xl flex flex-col items-center text-center gap-4 sm:gap-6 py-4 sm:py-6">
          <div className="space-y-1.5 px-2">
            <p className="text-[11px] sm:text-xs uppercase tracking-[0.26em] text-pink-200/75 font-semibold">
              For My Angry Bird
            </p>
            <h2 className="special-serif text-lg sm:text-2xl md:text-3xl font-bold tracking-[0.06em] text-transparent bg-clip-text bg-gradient-to-r from-rose-100 via-pink-100 to-amber-100 drop-shadow-[0_0_20px_rgba(244,114,182,0.5)]">
              A LITTLE WORLD MADE JUST FOR YOU ❤️
            </h2>
          </div>

          {/* Cinematic Dark Player Container */}
          <div className="hp-cinema-frame relative rounded-2xl sm:rounded-3xl bg-[#070105] p-1.5 sm:p-2 max-w-full flex items-center justify-center overflow-hidden">
            <div className="relative rounded-xl sm:rounded-2xl overflow-hidden bg-black flex items-center justify-center">
              <video
                ref={videoRef}
                src={videoSrc}
                controls
                playsInline
                preload="auto"
                className="block max-h-[65dvh] sm:max-h-[68dvh] w-auto max-w-[90vw] sm:max-w-[740px] rounded-xl sm:rounded-2xl bg-black"
                onPlay={() => {
                  setVideoPlaying(true);
                  setVideoError(null);
                }}
                onPause={() => setVideoPlaying(false)}
                onEnded={() => handleOpenFinale(0)}
                onError={() => {
                  setVideoPlaying(false);
                  setVideoError('Could not load the video right now. Please ensure the backend server is running and try again.');
                }}
              />

              {/* Subtle romantic Play overlay if autoplay is paused */}
              {!videoPlaying && !videoError && (
                <button
                  type="button"
                  onClick={() => {
                    videoRef.current?.play().then(() => setVideoPlaying(true)).catch(() => {});
                  }}
                  aria-label="Play your special video"
                  className="absolute inset-0 flex items-center justify-center bg-black/30 hover:bg-black/20 transition-colors cursor-pointer group"
                >
                  <span className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-rose-500/85 group-hover:bg-rose-500 border-2 border-rose-100/70 shadow-[0_0_36px_rgba(244,63,94,0.75)] flex items-center justify-center text-white text-2xl sm:text-3xl pl-1 transition-transform group-hover:scale-110">
                    ▶
                  </span>
                </button>
              )}

              {videoError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/85 p-6 text-center">
                  <span className="text-3xl">💝</span>
                  <p className="text-xs sm:text-sm text-rose-100 max-w-xs leading-relaxed">
                    {videoError}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setVideoError(null);
                      videoRef.current?.load();
                      videoRef.current?.play().then(() => setVideoPlaying(true)).catch(() => {});
                    }}
                    className="px-4 py-2 rounded-full bg-rose-500 hover:bg-rose-400 text-white text-xs font-semibold"
                  >
                    Retry Video
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => handleOpenFinale(0)}
              className="hp-btn-magic min-h-[42px] px-5 py-2 rounded-full text-white text-xs sm:text-sm font-semibold transition-all hover:scale-[1.03] touch-manipulation"
            >
              ✨ Watch Ending Scene
            </button>
            <button
              type="button"
              onClick={handleRestartPuzzle}
              className="min-h-[42px] px-5 py-2 rounded-full bg-white/8 hover:bg-white/15 border border-rose-300/30 text-rose-100 text-xs sm:text-sm font-semibold transition-all touch-manipulation"
            >
              ↺ Replay Heart Puzzle
            </button>
            {onContinueToCollection && (
              <button
                type="button"
                onClick={onContinueToCollection}
                className="min-h-[42px] px-5 py-2 rounded-full bg-rose-500/25 hover:bg-rose-500/40 border border-rose-300/40 text-rose-50 text-xs sm:text-sm font-semibold transition-all touch-manipulation"
              >
                Explore Special Collection ↑
              </button>
            )}
          </div>
        </div>
      )}

      {/* =================================================================
          STAGE 5 — SEAMLESS DUDU & BUBU MOUNTAIN FINALE
         ================================================================= */}
      {stage === 'finale' && puzzleCompleted && (
        <div className="hp-cinema-in relative z-10 w-full max-w-4xl flex flex-col items-center text-center gap-4 sm:gap-5 py-3 sm:py-5">
          <div className="space-y-1 px-2">
            <p className="text-[11px] sm:text-xs uppercase tracking-[0.26em] text-pink-200/75 font-semibold">
              Dudu &amp; Bubu • Special Ending
            </p>
            <h2 className="special-serif text-lg sm:text-2xl md:text-3xl font-bold tracking-[0.05em] text-transparent bg-clip-text bg-gradient-to-r from-rose-100 via-pink-100 to-amber-100 drop-shadow-[0_0_20px_rgba(244,114,182,0.5)]">
              UNTIL THIS DREAM BECOMES OUR REALITY ❤️
            </h2>
          </div>

          {/* 16:9 Cinematic Mountain Continuation Frame */}
          <div className="hp-cinema-frame relative w-full aspect-video rounded-2xl sm:rounded-3xl bg-[#06010a] overflow-hidden select-none">
            {/* Layer 0: Walking together on the snowy mountain path */}
            <img
              key={`walk-${finaleBeat === 0 ? 'on' : 'off'}`}
              src={finaleUrl('scene1_walk.png')}
              alt="Dudu and Bubu walking together on the snowy mountain path"
              className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-[1400ms] ease-in-out ${
                finaleBeat === 0 ? 'opacity-100 hp-kb-walk' : 'opacity-0'
              }`}
            />

            {/* Layer 1: Stopped, smiling lovingly into each other's eyes */}
            <img
              key={`heart-${finaleBeat === 1 ? 'on' : 'off'}`}
              src={finaleUrl('scene2_heart.png')}
              alt="Dudu and Bubu smiling warmly together on the mountain"
              className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-[1400ms] ease-in-out ${
                finaleBeat === 1 ? 'opacity-100 hp-kb-heart' : 'opacity-0'
              }`}
            />

            {/* Layer 2: Standing together beneath the glowing fireworks */}
            <img
              key={`together-${finaleBeat === 2 ? 'on' : 'off'}`}
              src={finaleUrl('scene3_heart.png')}
              alt="Dudu and Bubu holding hands under glowing mountain fireworks"
              className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-[1400ms] ease-in-out ${
                finaleBeat === 2 ? 'opacity-100 hp-kb-hug' : 'opacity-0'
              }`}
            />

            {/* Layer 3: Wide romantic mountain finale */}
            <img
              key={`wide-${finaleBeat === 3 ? 'on' : 'off'}`}
              src={finaleUrl('scene4_wide.png')}
              alt="Dudu and Bubu standing together on the mountain with magical lights"
              className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-[1600ms] ease-in-out ${
                finaleBeat === 3 ? 'opacity-100 hp-kb-wide' : 'opacity-0'
              }`}
            />

            {/* Soft romantic vignette & atmospheric glow */}
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  finaleBeat === 1
                    ? 'radial-gradient(circle at 50% 34%, rgba(244,114,182,0.18), rgba(6,2,12,0.42) 68%, rgba(4,1,8,0.68) 100%)'
                    : 'linear-gradient(180deg, rgba(6,2,12,0.18) 0%, transparent 45%, rgba(6,2,12,0.68) 100%)',
              }}
            />

            {/* Drifting snowflakes & warm fairy lights */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              {FINALE_SNOW.map((s) => (
                <span
                  key={s.id}
                  className="hp-snow absolute top-[-8%] rounded-full"
                  style={{
                    left: s.left,
                    width: s.size,
                    height: s.size,
                    backgroundColor: s.warm ? '#fde68a' : '#fff1f2',
                    boxShadow: s.warm ? '0 0 10px #fde68a, 0 0 18px #fb7185' : '0 0 6px #ffffff',
                    ['--hp-dur' as string]: s.dur,
                    ['--hp-delay' as string]: s.delay,
                    ['--hp-drift' as string]: s.drift,
                  }}
                />
              ))}
            </div>

            {/* BEAT 0 CAPTION */}
            {finaleBeat === 0 && (
              <div className="pointer-events-none absolute inset-x-0 bottom-4 sm:bottom-8 px-4 flex justify-center">
                <p className="hp-finale-text-fade special-serif italic text-sm sm:text-xl text-rose-50 bg-black/40 backdrop-blur-sm border border-rose-200/20 rounded-full px-5 py-2 shadow-lg">
                  Walking hand in hand into a brand new year... ✨
                </p>
              </div>
            )}

            {/* BEAT 1 — GLOWING HEART WITH EXACT HANDWRITTEN MESSAGE */}
            {finaleBeat === 1 && (
              <div
                className="hp-finale-heart-bloom pointer-events-none absolute left-1/2 top-[38%] sm:top-[30%] w-[90%] max-w-[490px] flex items-center justify-center px-2"
              >
                <div className="relative w-full flex flex-col items-center justify-center">
                  {/* Soft luminous glowing heart backdrop */}
                  <div
                    className="hp-aura-breath pointer-events-none absolute inset-[-22%] rounded-full"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(251,113,133,0.48) 0%, rgba(236,72,153,0.22) 45%, transparent 72%)',
                    }}
                  />
                  <div
                    className="relative rounded-[2.2rem] border border-pink-200/55 bg-[#2a0719]/80 backdrop-blur-md px-5 py-4 sm:px-7 sm:py-5 text-center shadow-[0_0_42px_rgba(244,63,94,0.52),inset_0_0_24px_rgba(255,228,230,0.14)]"
                  >
                    <svg
                      className="mx-auto mb-1.5 w-7 h-7 sm:w-8 sm:h-8 text-rose-300 hp-heartbeat drop-shadow-[0_0_12px_rgba(251,113,133,0.9)]"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                    >
                      <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
                    </svg>
                    <p
                      className="hp-finale-text-fade special-script text-[1.08rem] sm:text-[1.42rem] md:text-[1.58rem] text-rose-50 leading-snug drop-shadow-[0_1px_12px_rgba(244,114,182,0.55)]"
                    >
                      {FINALE_MESSAGE_LINE1}
                    </p>
                    <p
                      className="hp-finale-text-fade special-script text-[1.02rem] sm:text-[1.32rem] md:text-[1.48rem] text-amber-100 leading-snug mt-1.5 drop-shadow-[0_1px_12px_rgba(253,224,138,0.45)]"
                      style={{ animationDelay: '2.2s', animationFillMode: 'both' }}
                    >
                      {FINALE_MESSAGE_LINE2}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* BEAT 2 CAPTION */}
            {finaleBeat === 2 && (
              <div className="pointer-events-none absolute inset-x-0 bottom-4 sm:bottom-8 px-4 flex justify-center">
                <p className="hp-finale-text-fade special-serif italic text-sm sm:text-xl text-rose-50 bg-black/45 backdrop-blur-sm border border-rose-200/25 rounded-full px-5 py-2 shadow-lg">
                  Smiling together, hearts close as one... ❤️
                </p>
              </div>
            )}

            {/* BEAT 3 WIDE FINALE CAPTION */}
            {finaleBeat === 3 && (
              <div className="pointer-events-none absolute inset-x-0 top-5 sm:top-9 px-4 flex flex-col items-center gap-1">
                <p className="hp-finale-text-fade special-script text-2xl sm:text-4xl md:text-5xl text-rose-50 drop-shadow-[0_0_24px_rgba(244,114,182,0.8)]">
                  Happy New Year, my Angry Bird ❤️
                </p>
                <p
                  className="hp-finale-text-fade special-serif italic text-xs sm:text-base text-amber-100/95 drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)]"
                  style={{ animationDelay: '1.8s', animationFillMode: 'both' }}
                >
                  One day, this dream will be our reality ✨
                </p>
              </div>
            )}
          </div>

          {/* Scene Timeline Selector */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            {FINALE_BEATS.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setFinaleBeat(b.id)}
                className={`min-h-[34px] px-3.5 py-1 rounded-full text-[11px] sm:text-xs font-semibold border transition-all touch-manipulation ${
                  finaleBeat === b.id
                    ? 'bg-rose-500/35 border-rose-300/65 text-white shadow-[0_0_16px_rgba(244,63,94,0.4)]'
                    : 'bg-white/5 border-rose-300/20 text-rose-200/75 hover:bg-white/10 hover:text-white'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>

          {/* Playback & Navigation Controls */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setFinalePaused((p) => !p)}
              className="min-h-[40px] px-4 py-2 rounded-full bg-white/8 hover:bg-white/15 border border-rose-300/30 text-rose-100 text-xs sm:text-sm font-semibold transition-all touch-manipulation"
            >
              {finalePaused ? '▶ Resume' : '⏸ Pause'}
            </button>
            <button
              type="button"
              onClick={() => {
                setFinaleBeat(0);
                setFinalePaused(false);
              }}
              className="min-h-[40px] px-4 py-2 rounded-full bg-white/8 hover:bg-white/15 border border-rose-300/30 text-rose-100 text-xs sm:text-sm font-semibold transition-all touch-manipulation"
            >
              ↺ Replay Ending
            </button>
            <button
              type="button"
              onClick={() => setStage('video')}
              className="min-h-[40px] px-4 py-2 rounded-full bg-white/8 hover:bg-white/15 border border-rose-300/30 text-rose-100 text-xs sm:text-sm font-semibold transition-all touch-manipulation"
            >
              🎬 Back to Video
            </button>
            {onContinueToCollection && (
              <button
                type="button"
                onClick={onContinueToCollection}
                className="min-h-[40px] px-5 py-2 rounded-full bg-rose-500/25 hover:bg-rose-500/40 border border-rose-300/40 text-rose-50 text-xs sm:text-sm font-semibold transition-all touch-manipulation"
              >
                Explore Special Collection ↑
              </button>
            )}
          </div>

          {/* ===========================================================
              3 SPECIAL FINAL HEARTS (Permission • NY Blast • Floating Wish)
             =========================================================== */}
          <div className="w-full max-w-3xl mt-4 pt-6 border-t border-rose-300/20 space-y-5">
            <div className="space-y-1">
              <p className="text-[11px] uppercase tracking-[0.24em] text-amber-200/80 font-semibold">
                At Last • Three Little Hearts For You
              </p>
              <p className="special-serif italic text-sm sm:text-lg text-rose-100/90">
                Tap each glowing heart one by one... 💝
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3 sm:gap-6 max-w-lg mx-auto">
              {[
                {
                  id: 1 as const,
                  emoji: '💝',
                  title: '1st Heart',
                  subtitle: permSaved ? 'Answered ✓' : 'One Question',
                  ring: 'from-pink-400/40 to-rose-600/40 border-pink-300/50',
                },
                {
                  id: 2 as const,
                  emoji: '💖',
                  title: '2nd Heart',
                  subtitle: 'Tap to Blast',
                  ring: 'from-amber-300/35 to-rose-500/45 border-amber-200/55',
                },
                {
                  id: 3 as const,
                  emoji: '💗',
                  title: '3rd Heart',
                  subtitle: wishMessages.length > 0 ? `${wishMessages.length} Floating` : 'Leave a Wish',
                  ring: 'from-fuchsia-400/35 to-pink-500/45 border-pink-200/55',
                },
              ].map((h) => {
                const active = activeFinalHeart === h.id;
                const blastsForHeart = heartBlasts.filter((b) => b.target === h.id);
                return (
                  <div key={h.id} className="relative flex flex-col items-center">
                    <button
                      type="button"
                      onClick={() => handleOpenFinalHeart(h.id)}
                      className={`group relative w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-gradient-to-br ${h.ring} border-2 flex items-center justify-center shadow-[0_0_28px_rgba(244,63,94,0.38)] transition-all duration-300 hover:scale-110 active:scale-95 touch-manipulation ${
                        active ? 'scale-105 ring-2 ring-amber-200/70' : 'hp-heartbeat'
                      }`}
                    >
                      <span className="text-3xl sm:text-4xl drop-shadow-[0_4px_12px_rgba(0,0,0,0.45)] group-hover:scale-110 transition-transform">
                        {h.emoji}
                      </span>
                    </button>

                    {blastsForHeart.map((bl) => (
                      <div key={bl.id} className="pointer-events-none absolute left-1/2 top-10 sm:top-12 z-40">
                        <span className="hp-blast-ring absolute w-20 h-20 rounded-full border-2 border-amber-200/90" />
                        {bl.particles.map((pt) => (
                          <span
                            key={pt.id}
                            className="hp-blast-particle absolute select-none"
                            style={{
                              fontSize: pt.size,
                              filter: `drop-shadow(0 0 8px ${pt.color})`,
                              ['--bx' as string]: `${pt.bx}px`,
                              ['--by' as string]: `${pt.by}px`,
                              ['--br' as string]: `${pt.br}deg`,
                            }}
                          >
                            {pt.char}
                          </span>
                        ))}
                      </div>
                    ))}

                    <span className="mt-2 text-xs sm:text-sm font-bold text-rose-100">{h.title}</span>
                    <span className="text-[10px] sm:text-xs text-pink-200/75">{h.subtitle}</span>
                  </div>
                );
              })}
            </div>

            {activeFinalHeart === 1 && (
              <div className="hp-stage-enter rounded-3xl border border-pink-300/40 bg-[#230615]/90 backdrop-blur-xl p-5 sm:p-7 max-w-xl mx-auto text-center space-y-4 shadow-[0_0_48px_rgba(244,114,182,0.3)]">
                <span className="text-4xl inline-block hp-heartbeat">💝</span>
                <h3 className="special-serif text-lg sm:text-2xl font-bold text-rose-50 leading-snug">
                  Can I use &ldquo;Ennodaiya&rdquo; before that word... with your permission? ❤️
                </h3>

                <form onSubmit={handleSavePermission} className="space-y-3.5 text-left">
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setPermChoice('yes');
                        autoSavePermission('yes', permCustom, true);
                      }}
                      className={`min-h-[46px] rounded-2xl border font-bold text-sm transition-all touch-manipulation ${
                        permChoice === 'yes'
                          ? 'bg-gradient-to-r from-rose-500 to-pink-500 border-pink-200 text-white shadow-[0_0_20px_rgba(244,63,94,0.5)] scale-[1.02]'
                          : 'bg-white/5 border-pink-300/30 text-pink-100 hover:bg-white/10'
                      }`}
                    >
                      Yes ❤️
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPermChoice('no');
                        autoSavePermission('no', permCustom, true);
                      }}
                      className={`min-h-[46px] rounded-2xl border font-bold text-sm transition-all touch-manipulation ${
                        permChoice === 'no'
                          ? 'bg-gradient-to-r from-zinc-600 to-rose-900 border-rose-300 text-white scale-[1.02]'
                          : 'bg-white/5 border-pink-300/30 text-pink-100 hover:bg-white/10'
                      }`}
                    >
                      No 🙈
                    </button>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-[11px] uppercase tracking-wider text-pink-200/80 font-semibold">
                        Your own answer (optional)
                      </label>
                      {permAutoState !== 'idle' && (
                        <span className="text-[11px] text-amber-200/90 font-medium">
                          {permAutoState === 'saving' ? 'Saving...' : '✓ Saved automatically'}
                        </span>
                      )}
                    </div>
                    <textarea
                      rows={3}
                      maxLength={500}
                      value={permCustom}
                      onChange={(e) => {
                        const v = e.target.value;
                        setPermCustom(v);
                        autoSavePermission(permChoice, v, false);
                      }}
                      placeholder="Write your own answer here..."
                      className="w-full rounded-2xl bg-black/45 border border-pink-300/30 px-4 py-3 text-sm text-rose-50 placeholder-pink-200/45 focus:outline-none focus:border-pink-300 focus:ring-1 focus:ring-pink-300 resize-none"
                    />
                  </div>

                  {permFeedback && (
                    <p className="text-xs sm:text-sm text-center text-amber-100 bg-rose-500/20 border border-rose-300/35 rounded-xl px-3.5 py-2">
                      {permFeedback}
                    </p>
                  )}

                  {permSaved && (
                    <div className="rounded-2xl bg-gradient-to-br from-rose-500/20 via-pink-500/15 to-amber-400/10 border border-pink-200/35 px-4 py-3.5 text-center space-y-1.5">
                      <p className="text-xs text-pink-100/90">
                        <span className="font-semibold text-amber-200">Saved Answer:</span>{' '}
                        <span>
                          {permSaved.choice === 'yes' ? 'Yes ❤️' : permSaved.choice === 'no' ? 'No 🙈' : ''}
                          {permSaved.choice && permSaved.custom_answer ? ' • ' : ''}
                          {permSaved.custom_answer}
                        </span>
                      </p>
                      {permissionReplyText(permSaved.choice, permSaved.custom_answer) && (
                        <p className="special-script text-lg sm:text-xl text-rose-50 leading-snug pt-0.5">
                          {permissionReplyText(permSaved.choice, permSaved.custom_answer)}
                        </p>
                      )}
                      {permSaved.saved_at && (
                        <p className="text-[10px] text-pink-200/65">
                          {formatKeepsakeTime(permSaved.saved_at)}
                        </p>
                      )}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={permBusy}
                    className="hp-btn-magic w-full min-h-[46px] rounded-full text-white font-bold text-sm tracking-wide transition-all disabled:opacity-50 touch-manipulation"
                  >
                    {permBusy ? 'Saving...' : 'Save My Answer 💌'}
                  </button>
                </form>
              </div>
            )}

            {activeFinalHeart === 2 && (
              <div className="hp-stage-enter relative overflow-hidden rounded-3xl border border-amber-200/45 bg-gradient-to-br from-[#2d0719] via-[#3c0a1f] to-[#1a0411] p-6 sm:p-8 max-w-xl mx-auto text-center space-y-4 shadow-[0_0_58px_rgba(251,113,133,0.4)]">
                <div className="flex items-center justify-center gap-2 text-3xl sm:text-4xl">
                  <span className="hp-heartbeat">💖</span>
                  <span>🎆</span>
                  <span className="hp-heartbeat">❤️</span>
                </div>
                <p className="special-script text-2xl sm:text-4xl text-transparent bg-clip-text bg-gradient-to-r from-amber-100 via-pink-100 to-rose-200 leading-snug drop-shadow-[0_0_18px_rgba(244,114,182,0.55)]">
                  Happy New Year to my Angry Bird! ❤️
                </p>
                <p className="special-serif italic text-base sm:text-xl text-rose-50 leading-relaxed">
                  2026 ended with more happiness because of you onlyyyyy...
                </p>
                <p className="special-serif italic text-base sm:text-xl text-amber-100 leading-relaxed">
                  2027 started with infinity more happiness because of you! ✨💖
                </p>
                <button
                  type="button"
                  onClick={() => triggerHeartBlast(2)}
                  className="min-h-[40px] px-5 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-amber-200/45 text-amber-100 text-xs sm:text-sm font-semibold transition-all active:scale-95 touch-manipulation"
                >
                  💥 Blast Again!
                </button>
              </div>
            )}

            {activeFinalHeart === 3 && (
              <div className="hp-stage-enter rounded-3xl border border-pink-200/45 bg-[#240616]/92 backdrop-blur-xl p-5 sm:p-7 max-w-xl mx-auto text-center space-y-4 shadow-[0_0_50px_rgba(236,72,153,0.34)]">
                <span className="text-4xl inline-block hp-heartbeat">💗</span>
                <h3 className="special-serif text-lg sm:text-2xl font-bold text-rose-50">
                  Write anything here... it will live inside a floating heart 💗
                </h3>
                <form onSubmit={handleSaveWish} className="space-y-3">
                  <div className="space-y-1">
                    {wishAutoState !== 'idle' && (
                      <p className="text-right text-[11px] text-amber-200/90 font-medium px-1">
                        {wishAutoState === 'saving' ? 'Saving message...' : '✓ Saved automatically'}
                      </p>
                    )}
                    <textarea
                      rows={3}
                      maxLength={500}
                      value={wishDraft}
                      onChange={(e) => {
                        const v = e.target.value;
                        setWishDraft(v);
                        autoSaveWishDraft(v);
                      }}
                      placeholder="You can say anything here... ❤️"
                      className="w-full rounded-2xl bg-black/45 border border-pink-300/35 px-4 py-3 text-sm text-rose-50 placeholder-pink-200/45 focus:outline-none focus:border-pink-300 focus:ring-1 focus:ring-pink-300 resize-none"
                    />
                  </div>
                  {wishFeedback && (
                    <p className="text-xs sm:text-sm text-amber-100 bg-pink-500/20 border border-pink-300/35 rounded-xl px-3.5 py-2">
                      {wishFeedback}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={wishBusy}
                    className="hp-btn-magic w-full min-h-[46px] rounded-full text-white font-bold text-sm tracking-wide transition-all disabled:opacity-50 touch-manipulation"
                  >
                    {wishBusy ? 'Saving...' : 'Save Into Floating Heart 💗'}
                  </button>
                </form>
              </div>
            )}

            {wishMessages.length > 0 && (
              <div className="rounded-3xl border border-pink-300/25 bg-black/30 p-5 sm:p-6 space-y-4">
                <p className="text-[11px] uppercase tracking-[0.22em] text-pink-200/80 font-semibold">
                  💗 Your Floating Heart Messages ({wishMessages.length})
                </p>
                <div className="flex flex-wrap items-center justify-center gap-4 py-2">
                  {wishMessages.map((msg, idx) => (
                    <button
                      key={msg.id}
                      type="button"
                      onClick={() => {
                        setReadingWish(msg);
                        setIsEditingWish(false);
                        setEditingWishText(msg.text);
                        setConfirmDeleteWish(false);
                        setWishActionError(null);
                      }}
                      style={{
                        ['--wf-dur' as string]: `${4.2 + (idx % 4) * 0.65}s`,
                        ['--wf-delay' as string]: `${(idx % 5) * 0.35}s`,
                      }}
                      className="hp-wish-float max-w-[235px] rounded-full px-5 py-3 bg-gradient-to-br from-rose-500/35 via-pink-500/30 to-fuchsia-500/30 border border-pink-200/50 shadow-[0_0_26px_rgba(244,114,182,0.4)] hover:scale-105 transition-transform text-center touch-manipulation"
                    >
                      <span className="block text-xl leading-none mb-1">💗</span>
                      <span className="block special-script text-base sm:text-lg text-rose-50 line-clamp-2 leading-snug">
                        {msg.text}
                      </span>
                      {msg.saved_at && (
                        <span className="block text-[9px] text-pink-100/70 mt-1">
                          {formatKeepsakeTime(msg.saved_at, msg.edited_at)}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {readingWish && (
              <div
                className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
                onClick={() => {
                  setReadingWish(null);
                  setIsEditingWish(false);
                  setConfirmDeleteWish(false);
                }}
              >
                <div
                  className="hp-stage-enter max-w-md w-full rounded-3xl border border-pink-200/50 bg-gradient-to-b from-[#2f071b] to-[#17030d] p-6 sm:p-8 text-center space-y-4 shadow-[0_0_65px_rgba(244,114,182,0.45)]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="space-y-1">
                    <span className="text-5xl inline-block hp-heartbeat">💗</span>
                    {readingWish.saved_at && (
                      <p className="text-[11px] uppercase tracking-wider text-amber-200/80 font-medium">
                        {formatKeepsakeTime(readingWish.saved_at, readingWish.edited_at)}
                      </p>
                    )}
                  </div>

                  {isEditingWish ? (
                    <form onSubmit={handleSaveEditedWish} className="space-y-3 text-left">
                      <textarea
                        rows={4}
                        maxLength={500}
                        value={editingWishText}
                        onChange={(e) => setEditingWishText(e.target.value)}
                        className="w-full rounded-2xl bg-black/45 border border-pink-300/40 px-4 py-3 text-sm text-rose-50 placeholder-pink-200/45 focus:outline-none focus:border-pink-300 resize-none"
                      />
                      {wishActionError && (
                        <p className="text-xs text-rose-200 text-center">{wishActionError}</p>
                      )}
                      <div className="flex items-center justify-center gap-2.5">
                        <button
                          type="submit"
                          disabled={wishActionBusy}
                          className="hp-btn-magic min-h-[40px] px-5 py-2 rounded-full text-white text-xs sm:text-sm font-bold disabled:opacity-50"
                        >
                          {wishActionBusy ? 'Saving...' : 'Save Changes 💗'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsEditingWish(false);
                            setEditingWishText(readingWish.text);
                            setWishActionError(null);
                          }}
                          className="min-h-[40px] px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-rose-100 text-xs sm:text-sm font-semibold"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <p className="special-script text-2xl sm:text-3xl text-rose-50 leading-relaxed whitespace-pre-line">
                        {readingWish.text}
                      </p>

                      {confirmDeleteWish ? (
                        <div className="rounded-2xl bg-rose-950/70 border border-rose-400/40 p-3.5 space-y-2.5">
                          <p className="text-xs text-rose-100">Delete this floating heart message?</p>
                          <div className="flex items-center justify-center gap-2.5">
                            <button
                              type="button"
                              disabled={wishActionBusy}
                              onClick={handleDeleteWish}
                              className="min-h-[38px] px-4 py-1.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold disabled:opacity-50"
                            >
                              {wishActionBusy ? 'Deleting...' : 'Yes, Delete'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteWish(false)}
                              className="min-h-[38px] px-4 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-rose-100 text-xs font-semibold"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingWishText(readingWish.text);
                              setIsEditingWish(true);
                              setWishActionError(null);
                            }}
                            className="min-h-[40px] px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-pink-200/30 text-pink-100 text-xs sm:text-sm font-semibold"
                          >
                            ✏️ Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteWish(true)}
                            className="min-h-[40px] px-4 py-2 rounded-full bg-rose-950/60 hover:bg-rose-900/70 border border-rose-400/35 text-rose-200 text-xs sm:text-sm font-semibold"
                          >
                            🗑️ Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setReadingWish(null)}
                            className="min-h-[40px] px-5 py-2 rounded-full bg-rose-500/30 hover:bg-rose-500/50 border border-pink-200/40 text-rose-50 text-xs sm:text-sm font-semibold"
                          >
                            Close 💗
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
