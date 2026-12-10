'use strict';
/**
 * Drawing primitives — rounded cards, neon glows, crest monograms, counters.
 * Everything sits on Canvas2D so it renders identically headless.
 */

const { createCanvas, GlobalFonts, Image } = require('@napi-rs/canvas');
const fs = require('fs');
const path = require('path');
const { FONT, SAFE } = require('./theme');

const FONT_DIR = path.join(__dirname, '..', 'fonts');
let fontsReady = false;

function registerFonts() {
  if (fontsReady) return;
  const faces = {
    'Montserrat-Regular': 'Montserrat-Regular.ttf',
    'Montserrat-Medium': 'Montserrat-Medium.ttf',
    'Montserrat-SemiBold': 'Montserrat-SemiBold.ttf',
    'Montserrat-Bold': 'Montserrat-Bold.ttf',
    'Montserrat-ExtraBold': 'Montserrat-ExtraBold.ttf',
    'Montserrat-Black': 'Montserrat-Black.ttf',
  };
  for (const [family, file] of Object.entries(faces)) {
    const p = path.join(FONT_DIR, file);
    if (fs.existsSync(p)) GlobalFonts.registerFromPath(p, family);
  }
  fontsReady = true;
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** Soft radial bloom used for the neon atmosphere. */
function glow(ctx, x, y, radius, colour) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, colour);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

/** Card with a subtle glass fill and a coloured hairline. */
function card(ctx, x, y, w, h, opts = {}) {
  const {
    radius = 28,
    fill = 'rgba(255,255,255,0.055)',
    stroke = 'rgba(255,255,255,0.14)',
    lineWidth = 2,
    glowColour = null,
    glowSize = 26,
    glowStrength = 0.85,
  } = opts;

  if (glowColour) {
    ctx.save();
    ctx.shadowColor = glowColour;
    ctx.shadowBlur = glowSize;
    ctx.globalAlpha = glowStrength;
    ctx.strokeStyle = glowColour;
    ctx.lineWidth = lineWidth + 1.5;
    roundRect(ctx, x, y, w, h, radius);
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, radius);
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    roundRect(ctx, x, y, w, h, radius);
    ctx.stroke();
  }
}

/** A "crest": neon disc with the club's 3-letter code, or a user-supplied image. */
function crest(ctx, cx, cy, r, club, opts = {}) {
  const { ring = true, codeSize = r * 0.62, image = null, halo = true } = opts;

  if (image && image.width) {
    // User-supplied crest. Drawn as a contained "badge" on a dark glass disc so
    // light and dark crests both read, with a coloured halo for the neon look.
    if (halo) {
      ctx.save();
      ctx.shadowColor = club.c1;
      ctx.shadowBlur = r * 0.7;
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = 'rgba(8,7,18,0.85)';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // glass disc
    ctx.fillStyle = 'rgba(8,7,18,0.55)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // contain the crest inside ~86% of the disc, preserving aspect ratio
    const fit = r * 1.72;
    const s = Math.min(fit / image.width, fit / image.height);
    const dw = image.width * s, dh = image.height * s;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r - 1, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(image, cx - dw / 2, cy - dh / 2, dw, dh);
    ctx.restore();
  } else {
    const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    g.addColorStop(0, club.c1);
    g.addColorStop(1, shade(club.c2, -0.35));
    ctx.save();
    ctx.shadowColor = club.c1;
    ctx.shadowBlur = r * 0.55;
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // inner sheen
    const sheen = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
    sheen.addColorStop(0, 'rgba(255,255,255,0.32)');
    sheen.addColorStop(0.55, 'rgba(255,255,255,0.02)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = sheen;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // code
    ctx.save();
    ctx.fillStyle = luminance(club.c1) > 0.62 ? '#101022' : '#ffffff';
    ctx.font = `800 ${Math.round(codeSize)}px ${FONT.xbold}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(club.short, cx, cy + r * 0.02);
    ctx.restore();
  }

  if (ring) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = Math.max(2, r * 0.055);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
}

/**
 * Player cutout: a transparent PNG standing on the neon background.
 * `img` is the preloaded cutout; `fallback` the raw original.
 * Draws a soft rim-light and a shadow so the subject sits in the scene.
 */
function playerCutout(ctx, img, x, y, w, h, opts = {}) {
  const { rim = 'rgba(140,200,255,0.55)', shadow = true, alpha = 1, flip = false } = opts;
  if (!img || !img.width) return false;

  const s = Math.min(w / img.width, h / img.height);
  const dw = img.width * s, dh = img.height * s;
  const dx = x + (w - dw) / 2;
  const dy = y + (h - dh);

  ctx.save();
  ctx.globalAlpha *= alpha;

  if (shadow) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 40;
    ctx.shadowOffsetY = 16;
    ctx.globalAlpha *= 0.7;
    ctx.drawImage(img, dx, dy, dw, dh);
    ctx.restore();
  }

  if (flip) {
    ctx.translate(dx + dw, dy);
    ctx.scale(-1, 1);
    ctx.drawImage(img, 0, 0, dw, dh);
  } else {
    ctx.drawImage(img, dx, dy, dw, dh);
  }

  // rim light pass: draw the silhouette again, tinted, offset a hair
  ctx.restore();
  return true;
}

/** Circular player portrait (head crop) with a neon ring. */
function playerHead(ctx, img, cx, cy, r, club, opts = {}) {
  const { ringColour = null, glow = true } = opts;
  if (!img || !img.width) return false;

  if (glow) {
    ctx.save();
    ctx.shadowColor = ringColour || club.c1;
    ctx.shadowBlur = r * 0.5;
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = 'rgba(10,9,22,0.9)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  const s = Math.max((r * 2) / img.width, (r * 2) / img.height);
  const dw = img.width * s, dh = img.height * s;
  ctx.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
  ctx.restore();

  ctx.strokeStyle = ringColour || club.c1;
  ctx.lineWidth = Math.max(2, r * 0.07);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  return true;
}

/** Small circular player avatar (used in credit chips). */
function avatar(ctx, img, cx, cy, r, club) {
  if (!img || !img.width) return false;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  const s = Math.max((r * 2) / img.width, (r * 2) / img.height);
  const dw = img.width * s, dh = img.height * s;
  ctx.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
  ctx.restore();
  ctx.strokeStyle = club.c1;
  ctx.lineWidth = Math.max(2, r * 0.12);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  return true;
}

/**
 * Big animated number with a "slot" feel: scales on change and snaps back.
 * `t` is seconds, `value` the current integer, `changedAt` when it last changed.
 */
function counter(ctx, x, y, value, opts = {}) {
  const {
    size = 120,
    colour = '#ffffff',
    align = 'center',
    t = 0,
    changedAt = -10,
    font = FONT.black,
  } = opts;
  const since = Math.max(0, t - changedAt);
  const pop = since < 0.22 ? 1 + 0.14 * (1 - since / 0.22) * (1 - since / 0.22) : 1;
  ctx.save();
  // anchor the glyph's optical centre on y so no cap-height is ever clipped,
  // including while the pop scale is above 1
  ctx.translate(x, y + size * 0.36);
  ctx.scale(pop, pop);
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = colour;
  ctx.font = `${size}px ${font}`;
  ctx.fillText(String(value), 0, 0);
  ctx.restore();
}

/**
 * A number that changes by *rising*: the old digit slides up and out while the
 * new one climbs in from below, the same bottom-to-top motion as the scorelines.
 * Falls back to a plain draw when nothing changed.
 */
function counterRise(ctx, x, y, value, opts = {}) {
  const { size = 120, colour = '#ffffff', t = 0, changedAt = -10, font = FONT.black } = opts;
  const DUR = 0.26;
  const since = t - changedAt;
  if (since < 0 || since >= DUR) {
    // settled: single number, optically centred on y
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = colour;
    ctx.font = `${size}px ${font}`;
    ctx.fillText(String(value), x, y + size * 0.4);
    ctx.restore();
    return;
  }

  const p = since / DUR;
  const ease = 1 - Math.pow(1 - p, 3);
  const travel = size * 0.7;

  // Clip to a band around the digits' own box. Without this the outgoing digit
  // climbs into the label above the number and collides with it.
  ctx.save();
  ctx.beginPath();
  ctx.rect(x - size * 2.6, y - size * 0.42, size * 5.2, size * 1.2);
  ctx.clip();

  const draw = (n, dy, alpha) => {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = colour;
    ctx.font = `${size}px ${font}`;
    ctx.fillText(String(n), x, y + size * 0.4 + dy);
    ctx.restore();
  };
  draw(value, (1 - ease) * travel, Math.min(1, p * 2.2));
  draw(Math.max(0, value - 1), -ease * travel, 1 - p);
  ctx.restore();
}

/** Small pill label. */
function pill(ctx, x, y, text, opts = {}) {
  const {
    size = 30, font = FONT.bold, colour = '#ffffff',
    bg = 'rgba(255,255,255,0.10)', padX = 26, padY = 16, border = null, align = 'left',
  } = opts;
  ctx.font = `${size}px ${font}`;
  const w = ctx.measureText(text).width + padX * 2;
  const h = size + padY * 1.6;
  const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  ctx.fillStyle = bg;
  roundRect(ctx, x0, y, w, h, h / 2);
  ctx.fill();
  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = 2;
    roundRect(ctx, x0, y, w, h, h / 2);
    ctx.stroke();
  }
  ctx.fillStyle = colour;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x0 + w / 2, y + h / 2 + 1);
  return { w, h };
}

/** Wrap text to a max width, returns lines. */
function wrap(ctx, text, maxWidth) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Two-colour gradient text (used for headlines). */
function gradientText(ctx, text, x, y, opts = {}) {
  const { size = 74, align = 'center', c1 = '#ffffff', c2 = '#ffd84d', font = FONT.black } = opts;
  ctx.save();
  ctx.font = `${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  const g = ctx.createLinearGradient(x - 400, y - size, x + 400, y);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.fillText(text, x, y);
  ctx.restore();
}

/**
 * Paint the opaque wash a card sits on, in the palette of the current video.
 *
 * Every full-bleed card used to hardcode the indigo house colours, which is
 * invisible on the house background but makes a themed video (La Liga's deep
 * red, the cup's cold blue) snap back to indigo mid-fade.
 */
function wash(ctx, bgName, alpha = 1) {
  const pal = (require('./theme').BG[bgName]) || require('./theme').BG.midnight;
  const g = ctx.createLinearGradient(0, 0, require('./theme').W * 0.5, require('./theme').H);
  g.addColorStop(0, `rgba(${hexToRgb(pal.a).join(',')},${alpha})`);
  g.addColorStop(0.55, `rgba(${hexToRgb(pal.b).join(',')},${alpha})`);
  g.addColorStop(1, `rgba(${hexToRgb(pal.c).join(',')},${alpha})`);
  return g;
}

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
}

function rgbToHex([r, g, b]) {
  return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

/** Lighten (amt>0) or darken (amt<0) a hex colour. */
function shade(hex, amt) {
  const rgb = hexToRgb(hex);
  return rgbToHex(rgb.map((v) => (amt >= 0 ? v + (255 - v) * amt : v * (1 + amt))));
}

/** Relative luminance 0..1 of a hex colour. */
function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Fade + slide helper wrapper. */
function withFade(ctx, alpha, dy, fn) {
  ctx.save();
  if (dy) ctx.translate(0, dy);
  ctx.globalAlpha *= Math.max(0, Math.min(1, alpha));
  fn();
  ctx.restore();
}


/**
 * Trophy — a Premier League style cup: a wide bowl with flared handles, a slim
 * stem and a round foot. Drawn as a single filled path so it stays crisp at any
 * size, and reads as a trophy rather than a star even at 14px.
 *
 * opts: { fill, line, lineWidth, gloss }
 * The caller sets position and size; nothing here touches globalAlpha.
 */
function trophy(ctx, cx, cy, h, opts = {}) {
  const fill = opts.fill || '#ffd447';
  const line = opts.line || 'rgba(24,16,4,0.55)';
  const r = h / 2;              // half-height is the natural radius
  const w = h * 0.62;           // bowl width
  const top = cy - r;
  const bowlH = h * 0.46;
  const cyBowl = top + bowlH;   // where the bowl meets the stem

  ctx.save();
  ctx.beginPath();

  // ---- one continuous silhouette, bowl -> stem -> foot ----
  const lip = w / 2;
  const base = w * 0.30;
  const stemW = w * 0.13;
  const stemBot = cy + r * 0.60;
  const footW = w * 0.46;
  const footTop = cy + r * 0.74;

  // left side of the bowl, down into the stem
  ctx.moveTo(cx - lip, top);
  ctx.quadraticCurveTo(cx - lip * 0.86, cyBowl, cx - base, cyBowl);
  ctx.lineTo(cx - stemW, cyBowl - h * 0.01);
  ctx.lineTo(cx - stemW * 0.80, stemBot);
  // foot
  ctx.lineTo(cx - footW * 0.94, footTop);
  ctx.lineTo(cx - footW * 0.94, cy + r);
  ctx.lineTo(cx + footW * 0.94, cy + r);
  ctx.lineTo(cx + footW * 0.94, footTop);
  ctx.lineTo(cx + stemW * 0.80, stemBot);
  ctx.lineTo(cx + stemW, cyBowl - h * 0.01);
  ctx.lineTo(cx + base, cyBowl);
  // right side of the bowl back up to the lip
  ctx.quadraticCurveTo(cx + lip * 0.86, cyBowl, cx + lip, top);
  ctx.closePath();

  // handles: two flared ears, drawn into the same path
  const earW = w * 0.30;
  const earTop = top + h * 0.07;
  const earBot = top + bowlH * 0.78;
  [1, -1].forEach((dir) => {
    ctx.moveTo(cx + dir * lip * 0.94, earTop);
    ctx.quadraticCurveTo(cx + dir * (lip + earW), earTop + h * 0.03,
      cx + dir * (lip + earW * 0.58), earBot - h * 0.03);
    ctx.quadraticCurveTo(cx + dir * (lip + earW * 0.18), earBot,
      cx + dir * lip * 0.86, earBot);
  });

  ctx.fillStyle = fill;
  ctx.fill(line ? line : null);
  if (line) {
    ctx.strokeStyle = line;
    ctx.lineWidth = Math.max(0.9, h * 0.045);
    ctx.stroke();
  }

  // a small gloss highlight down the left of the bowl
  if (opts.gloss !== false && h >= 16) {
    ctx.beginPath();
    ctx.moveTo(cx - lip * 0.62, top + h * 0.05);
    ctx.quadraticCurveTo(cx - lip * 0.56, top + bowlH * 0.62, cx - base * 0.45, cyBowl - h * 0.04);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = Math.max(1, h * 0.055);
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  ctx.restore();
}


/**
 * A football, drawn — the placeholder that sits inside a badge until the user
 * uploads their club's crest. Pentagon-and-hexagon panelling, shaded, so it
 * reads as a ball at 30px and at 300px.
 */
function football(ctx, cx, cy, r) {
  ctx.save();

  // base sphere
  const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.62, '#e9ecf2');
  g.addColorStop(1, '#a9b0be');
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();

  // panelling, clipped to the sphere
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  const poly = (pts) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  };
  const ngon = (x, y, rad, n, rot) => Array.from({ length: n }, (_, k) => {
    const a = rot + (k / n) * Math.PI * 2;
    return [x + Math.cos(a) * rad, y + Math.sin(a) * rad];
  });

  ctx.fillStyle = '#20242e';
  ctx.strokeStyle = '#20242e';
  ctx.lineWidth = Math.max(1, r * 0.05);

  // centre pentagon
  poly(ngon(cx, cy, r * 0.34, 5, -Math.PI / 2));
  ctx.fill();

  // five hexagons around it, then five outer pentagons at the rim
  const ring = [];
  for (let k = 0; k < 5; k++) {
    const a = -Math.PI / 2 + (k / 5) * Math.PI * 2;
    ring.push(a);
  }
  ring.forEach((a, k) => {
    const hx = cx + Math.cos(a) * r * 0.72;
    const hy = cy + Math.sin(a) * r * 0.72;
    poly(ngon(hx, hy, r * 0.30, 6, a));
    ctx.stroke();

    // outer pentagon on the rim between hexagons
    const oa = a + Math.PI / 5;
    const ox = cx + Math.cos(oa) * r * 1.02;
    const oy = cy + Math.sin(oa) * r * 1.02;
    poly(ngon(ox, oy, r * 0.26, 5, oa + Math.PI / 2));
    ctx.fill();
  });

  // sphere shading on top of the panels
  const sh = ctx.createRadialGradient(cx - r * 0.34, cy - r * 0.4, r * 0.05, cx, cy, r * 1.02);
  sh.addColorStop(0, 'rgba(255,255,255,0.55)');
  sh.addColorStop(0.45, 'rgba(255,255,255,0)');
  sh.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = sh;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Badge — the visual unit for a club: a neon arc ring with a gap, and either the
 * uploaded crest or a drawn football inside it.
 *
 * opts: { image, colour, glow, gapAngle, ringWidth, spin }
 * `spin` rotates the gap, used to animate the ring on insertion.
 */
function badge(ctx, cx, cy, r, club, opts = {}) {
  const {
    image = null,
    colour = club.c1 || '#ffffff',
    glow = true,
    gapAngle = Math.PI * 0.52,
    ringWidth = Math.max(2.2, r * 0.075),
    spin = -Math.PI / 2,
  } = opts;

  // dark disc so light crests and the ball both sit on something
  if (glow) {
    ctx.save();
    ctx.shadowColor = colour;
    ctx.shadowBlur = r * 0.85;
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = 'rgba(6,5,14,0.9)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = 'rgba(8,7,18,0.72)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // contents, clipped to the disc
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r - ringWidth * 0.5, 0, Math.PI * 2);
  ctx.clip();
  if (image && image.width) {
    const fit = r * 1.66;
    const s = Math.min(fit / image.width, fit / image.height);
    const dw = image.width * s;
    const dh = image.height * s;
    ctx.drawImage(image, cx - dw / 2, cy - dh / 2, dw, dh);
  } else {
    football(ctx, cx, cy, r * 0.74);
  }
  ctx.restore();

  // the neon arc: drawn as one stroke with a gap where the arc starts
  const start = spin + gapAngle / 2;
  const end = spin - gapAngle / 2 + Math.PI * 2;

  const drawArc = (width, alpha, blur) => {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.shadowColor = colour;
    ctx.shadowBlur = blur;
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(cx, cy, r, start, end);
    ctx.stroke();
    ctx.restore();
  };

  drawArc(ringWidth * 3.1, 0.16, r * 0.5);   // outer bloom
  drawArc(ringWidth, 1, r * 0.28);           // the ring itself
  drawArc(ringWidth * 0.42, 0.9, 0);         // hot core

  // two bright caps at the ends of the gap, so the break reads as intentional
  [start, end].forEach((a) => {
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    ctx.save();
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = r * 0.22;
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.arc(x, y, ringWidth * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}

module.exports = {
  registerFonts, roundRect, glow, card, crest, counter, counterRise, pill, wrap,
  gradientText, shade, luminance, hexToRgb, rgbToHex, withFade, trophy, badge, football, wash,
  playerCutout, playerHead, avatar,
  createCanvas,
};
