'use strict';
/**
 * Design system for Balls of Neon.
 *
 * Deliberately encodes the lessons from the reference-set analysis:
 *  - safe box: all content between 12% and 80% of height (no notch / caption collisions)
 *  - minimum type size: 34px at 1080x1920 (~72px at 4K), never the 2-12px chips we measured
 *  - one loudness/contrast ladder instead of eight ad-hoc looks
 */

const W = 1080;
const H = 1920;
const SAFE = { top: 0.12, bottom: 0.80, side: 0.06 };

const TYPE = {
  hero: 132,
  title: 74,
  subtitle: 40,
  card: 96,
  chip: 34,      // minimum legible size at 1080x1920
  label: 26,
  micro: 24,
};

const FONT = {
  black: 'Montserrat-Black',
  xbold: 'Montserrat-ExtraBold',
  bold: 'Montserrat-Bold',
  semi: 'Montserrat-SemiBold',
  med: 'Montserrat-Medium',
  reg: 'Montserrat-Regular',
};

const BASE = {
  ink: '#ffffff',
  inkDim: 'rgba(255,255,255,0.72)',
  inkFaint: 'rgba(255,255,255,0.45)',
  card: 'rgba(255,255,255,0.055)',
  cardLine: 'rgba(255,255,255,0.14)',
  win: '#3dffab',
  draw: '#8b7bff',
  loss: '#ff4d6d',
  gold: '#ffd84d',
  neonPink: '#ff2bd1',
  neonCyan: '#00e5ff',
  neonViolet: '#7c4dff',
};

/** Background presets keyed by name. */
const BG = {
  midnight: { a: '#0a0918', b: '#1b1040', c: '#2a0f3d', blob1: 'rgba(255,43,209,0.30)', blob2: 'rgba(0,229,255,0.24)' },
  plum:     { a: '#12040f', b: '#2d0a2b', c: '#3d0f2a', blob1: 'rgba(255,43,209,0.34)', blob2: 'rgba(124,77,255,0.26)' },
  abyss:    { a: '#02040f', b: '#061428', c: '#0b1f3a', blob1: 'rgba(0,229,255,0.28)', blob2: 'rgba(124,77,255,0.22)' },
  ember:    { a: '#150404', b: '#2e0a10', c: '#3d1218', blob1: 'rgba(255,77,109,0.30)', blob2: 'rgba(255,216,77,0.18)' },
};

/**
 * The background that suits a competition, used when the caller does not pick
 * one. A La Liga video reads deep red (v06's identity), the European Cup reads
 * cold blue, and everything else stays on the house midnight.
 */
const BG_FOR_COMP = {
  liga: 'ember', liga2: 'ember',
  ucl: 'abyss',
  ligue1: 'plum',
};

/** Easing + interpolation helpers (no deps) */
const clamp = (v, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = (t) => 1 - Math.pow(1 - clamp(t), 3);
const easeInOut = (t) => {
  t = clamp(t);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
const easeOutBack = (t) => {
  t = clamp(t);
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
/** progress of `t` through a window [start, end] seconds */
const win = (t, start, end) => clamp((t - start) / Math.max(end - start, 1e-6));

/** format helpers */
const num = (n) => n.toLocaleString('en-US');

module.exports = { W, H, SAFE, TYPE, FONT, BASE, BG, BG_FOR_COMP, clamp, lerp, easeOut, easeInOut, easeOutBack, win, num };
