'use strict';
/**
 * Image pipeline for user uploads: crests and player pictures.
 *
 * Everything is handled at upload time, never at render time, so a 12 MP phone
 * photo never slows a frame loop.
 *
 *   - decode PNG / JPEG / WebP / SVG
 *   - auto-orient, supersample down to the sizes the video actually needs
 *   - two variants for picture uploads:
 *       `cut`  — background knocked out, so faces sit on the neon background
 *       `raw`  — the original framing, used if the cutout would damage the image
 *   - optional circular face crop (`--face`)
 *   - light unsharp mask, so downscaled photos stay crisp on screen
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const ffmpeg = require('./ffmpeg');
const { spawnSync } = require('child_process');

const UPLOAD_DIR = process.env.BON_MEDIA_DIR
  ? path.join(path.resolve(process.env.BON_MEDIA_DIR), 'uploads')
  : path.join(__dirname, '..', 'media', 'uploads');
const MAX_BYTES = 12 * 1024 * 1024;

const SIZES = {
  crest: { out: 320 },      // drawn at r=54 in a 1080-wide frame -> 108px; 3x for 4K
  player: { w: 640, h: 800 },
  playerHead: { out: 400 },
};

function ensureDir() {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

function newId() {
  return crypto.randomBytes(8).toString('hex');
}

function sniff(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50) return 'png';
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'jpeg';
  if (buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP') return 'webp';
  const head = buf.slice(0, 300).toString('utf8').trim().toLowerCase();
  if (head.startsWith('<svg') || head.startsWith('<?xml')) return 'svg';
  return null;
}

/** One pass of a small unsharp mask (box-blur based, adequate at these sizes). */
function unsharp(canvas, amount = 0.35) {
  const ctx = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  const src = ctx.getImageData(0, 0, w, h);
  const out = ctx.createImageData(w, h);
  const s = src.data;
  const o = out.data;
  const r = 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      let rr = 0, gg = 0, bb = 0, n = 0;
      for (let dy = -r; dy <= r; dy++) {
        const yy = Math.min(h - 1, Math.max(0, y + dy));
        for (let dx = -r; dx <= r; dx++) {
          const xx = Math.min(w - 1, Math.max(0, x + dx));
          const j = (yy * w + xx) * 4;
          rr += s[j]; gg += s[j + 1]; bb += s[j + 2]; n++;
        }
      }
      rr /= n; gg /= n; bb /= n;
      o[i] = Math.max(0, Math.min(255, s[i] + (s[i] - rr) * amount));
      o[i + 1] = Math.max(0, Math.min(255, s[i + 1] + (s[i + 1] - gg) * amount));
      o[i + 2] = Math.max(0, Math.min(255, s[i + 2] + (s[i + 2] - bb) * amount));
      o[i + 3] = s[i + 3];
    }
  }
  ctx.putImageData(out, 0, 0);
  return canvas;
}

/** Downscale an image with high-quality resampling. */
function resize(img, w, h, smoothing = 'high') {
  const c = createCanvas(w, h);
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = true;
  x.imageSmoothingQuality = smoothing;
  x.drawImage(img, 0, 0, w, h);
  return c;
}

/* ------------------------------------------------------------- background
 * Knock out near-uniform backgrounds (studio shots, plain walls) by flood
 * filling from the edges. Deliberately conservative: if it would remove too
 * much, we keep the original and let the template use the `raw` variant.
 */
function cutout(img, opts = {}) {
  const maxRemove = opts.maxRemove != null ? opts.maxRemove : 0.7;
  const maxSide = 512;
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));

  const c = createCanvas(w, h);
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0, w, h);
  const id = x.getImageData(0, 0, w, h);
  const d = id.data;

  const at = (i, j) => (j * w + i) * 4;

  // Sample the full 2px border ring — every pixel, no stepping, or a shirt or
  // fringe at the edge skews the estimate.
  const ring = [];
  const push = (i, j) => {
    const o = at(i, j);
    ring.push([d[o], d[o + 1], d[o + 2]]);
  };
  for (let i = 0; i < w; i++) { push(i, 0); push(i, 1); push(i, h - 1); push(i, h - 2); }
  for (let j = 0; j < h; j++) { push(0, j); push(1, j); push(w - 1, j); push(w - 2, j); }

  // The background is the DOMINANT colour on that ring, not the average — an
  // average smears a white wall and a dark shirt into a colour that matches
  // neither. Bucket into 16-level bins and take the biggest bucket.
  const bins = new Map();
  for (const [r, g, b] of ring) {
    const key = `${r >> 4},${g >> 4},${b >> 4}`;
    const e = bins.get(key) || { n: 0, r: 0, g: 0, b: 0 };
    e.n++; e.r += r; e.g += g; e.b += b;
    bins.set(key, e);
  }
  let top = { n: 0, r: 0, g: 0, b: 0 };
  for (const e of bins.values()) if (e.n > top.n) top = e;
  const bg = [top.r / top.n, top.g / top.n, top.b / top.n];

  // how much of the ring agrees with that dominant colour?
  let agree = 0, spread = 0;
  for (const s of ring) {
    const dist = Math.abs(s[0] - bg[0]) + Math.abs(s[1] - bg[1]) + Math.abs(s[2] - bg[2]);
    spread += dist;
    if (dist < 60) agree++;
  }
  spread /= ring.length;
  const agreeFrac = agree / ring.length;
  // A real photo almost always has something touching the frame — hair, a
  // shoulder — so `spread` is only a sanity ceiling. What matters is that a
  // clear majority of the border is one colour.
  const uniform = agreeFrac >= 0.58 && spread < 190;

  const tol = 34;
  const close2 = (o) =>
    Math.abs(d[o] - bg[0]) + Math.abs(d[o + 1] - bg[1]) + Math.abs(d[o + 2] - bg[2]) < tol * 3;

  // flood fill from all border pixels
  const seen = new Uint8Array(w * h);
  const stack = [];
  for (let i = 0; i < w; i++) { stack.push(i, 0); stack.push(i, h - 1); }
  for (let j = 0; j < h; j++) { stack.push(0, j); stack.push(w - 1, j); }

  let removed = 0;
  while (stack.length) {
    const j = stack.pop();
    const i = stack.pop();
    if (i < 0 || j < 0 || i >= w || j >= h) continue;
    const p = j * w + i;
    if (seen[p]) continue;
    const o = p * 4;
    if (!close2(o)) continue;
    seen[p] = 1;
    d[o + 3] = 0;
    removed++;
    stack.push(i + 1, j, i - 1, j, i, j + 1, i, j - 1);
  }

  // soft edge: feather pixels next to removed ones
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const p = j * w + i;
      if (seen[p]) continue;
      let near = 0;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const ii = i + di, jj = j + dj;
          if (ii < 0 || jj < 0 || ii >= w || jj >= h) continue;
          if (seen[jj * w + ii]) near++;
        }
      }
      if (near >= 3) d[p * 4 + 3] = Math.min(d[p * 4 + 3], 150);
    }
  }

  x.putImageData(id, 0, 0);
  const frac = removed / (w * h);

  // if we destroyed more than 70% of the frame, the "background" was the subject
  if (!uniform || frac > maxRemove || frac < 0.02) {
    return { canvas: resize(img, w, h), ok: false, removed: frac, uniform };
  }
  return { canvas: c, ok: true, removed: frac, uniform };
}

/**
 * The rectangle a transparent image actually occupies. Trimming the empty
 * margin lets a crest that arrived padded across a wide canvas still fill the
 * badge instead of shrinking to the middle third.
 */
function contentBox(img) {
  const w = img.width, h = img.height;
  const c = createCanvas(w, h);
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      if (d[(j * w + i) * 4 + 3] > 8) {
        if (i < x0) x0 = i;
        if (i > x1) x1 = i;
        if (j < y0) y0 = j;
        if (j > y1) y1 = j;
      }
    }
  }
  if (x1 < 0) return { x: 0, y: 0, w, h };           // fully opaque, nothing to trim
  // one pixel of breathing room so the neon ring never clips an edge
  const pad = 1;
  const bx = Math.max(0, x0 - pad);
  const by = Math.max(0, y0 - pad);
  const bx1 = Math.min(w - 1, x1 + pad);
  const by1 = Math.min(h - 1, y1 + pad);
  return { x: bx, y: by, w: bx1 - bx + 1, h: by1 - by + 1 };
}

/* ---------------------------------------------------------------- uploads */

/**
 * Save an uploaded crest.
 * @returns {{id, url, width, height, kind}}
 */
async function saveCrest(buffer, originalName = 'crest') {
  ensureDir();
  if (buffer.length > MAX_BYTES) throw Object.assign(new Error('File is larger than 12 MB'), { code: 413 });
  const kind = sniff(buffer);
  if (!kind) throw Object.assign(new Error('Unsupported image — use PNG, JPG, WebP or SVG'), { code: 415 });

  const img = await loadImage(buffer);
  if (!img.width || !img.height) throw Object.assign(new Error('Could not read that image'), { code: 415 });

  // Logos off the web are usually a crest floating on a white box. Knock that
  // background out (the same conservative flood fill the player photos use, but
  // allowed to remove more of the frame — a crest is mostly empty space), then
  // trim the now-empty margin so the crest is as large as the ring allows.
  // If the fill isn't confident the original is kept, white box and all.
  const co = cutout(img, { maxRemove: 0.92 });
  const art = co.ok ? co.canvas : img;

  // Fit, don't crop: real crests are taller than wide (a shield, a badge with a
  // crown) and a square centre-crop slices the bottom clean off.
  const box = contentBox(art);
  const bw = box.w, bh = box.h;
  const side = Math.max(bw, bh);
  const sq = createCanvas(side, side);
  const sctx = sq.getContext('2d');
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = 'high';
  const k = Math.min(side / bw, side / bh);
  const dw = bw * k;
  const dh = bh * k;
  sctx.drawImage(art, box.x, box.y, bw, bh, (side - dw) / 2, (side - dh) / 2, dw, dh);

  const out = resize(sq, SIZES.crest.out, SIZES.crest.out);
  unsharp(out, 0.3);

  const id = newId();
  const file = path.join(UPLOAD_DIR, `crest-${id}.png`);
  fs.writeFileSync(file, out.toBuffer('image/png'));
  return { id, url: `/media/uploads/${path.basename(file)}`, width: out.width, height: out.height, kind, originalName };
}

/**
 * Save an uploaded player picture: a cutout for the neon background plus a raw
 * fallback, and optionally a circular head crop.
 */
async function savePlayer(buffer, originalName = 'player', opts = {}) {
  ensureDir();
  if (buffer.length > MAX_BYTES) throw Object.assign(new Error('File is larger than 12 MB'), { code: 413 });
  const kind = sniff(buffer);
  if (!kind) throw Object.assign(new Error('Unsupported image — use PNG, JPG, WebP or SVG'), { code: 415 });

  const img = await loadImage(buffer);
  if (!img.width || !img.height) throw Object.assign(new Error('Could not read that image'), { code: 415 });

  const id = newId();
  const { w, h } = SIZES.player;

  // raw: cover-fit into the portrait box, biased toward the top (faces live high)
  const fit = (fillBias = 0.28) => {
    const targetAR = w / h;
    const srcAR = img.width / img.height;
    let sw = img.width, sh = img.height, sx = 0, sy = 0;
    if (srcAR > targetAR) {
      sw = Math.round(img.height * targetAR);
      sx = Math.round((img.width - sw) / 2);
    } else {
      sh = Math.round(img.width / targetAR);
      sy = Math.round((img.height - sh) * fillBias);
    }
    const c = createCanvas(w, h);
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = 'high';
    x.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
    return c;
  };

  const raw = fit();
  unsharp(raw, 0.3);
  const rawFile = path.join(UPLOAD_DIR, `player-${id}-raw.png`);
  fs.writeFileSync(rawFile, raw.toBuffer('image/png'));

  // cutout attempt on a working copy, then upscale to the portrait box
  const co = cutout(img);
  let cutUrl = null;
  let cutOk = false;
  if (co.ok) {
    const cw = co.canvas.width, ch = co.canvas.height;
    // cover the same region as `raw`, in cutout-canvas coordinates
    const scale = cw / img.width;
    const targetAR = w / h;
    const srcAR = img.width / img.height;
    let sw = img.width, sh = img.height, sx = 0, sy = 0;
    if (srcAR > targetAR) {
      sw = Math.round(img.height * targetAR);
      sx = Math.round((img.width - sw) / 2);
    } else {
      sh = Math.round(img.width / targetAR);
      sy = Math.round((img.height - sh) * 0.28);
    }
    const c2 = createCanvas(w, h);
    const x2 = c2.getContext('2d');
    x2.imageSmoothingEnabled = true;
    x2.imageSmoothingQuality = 'high';
    x2.drawImage(co.canvas, sx * scale, sy * scale, sw * scale, sh * scale, 0, 0, w, h);
    const cutFile = path.join(UPLOAD_DIR, `player-${id}-cut.png`);
    fs.writeFileSync(cutFile, c2.toBuffer('image/png'));
    cutUrl = `/media/uploads/${path.basename(cutFile)}`;
    cutOk = true;
  }

  // circular head crop, centred on the upper third
  const headSide = Math.min(img.width, img.height);
  const hx = (img.width - headSide) / 2;
  const hy = Math.max(0, Math.min(img.height - headSide, img.height * 0.16));
  const hc = createCanvas(SIZES.playerHead.out, SIZES.playerHead.out);
  const hctx = hc.getContext('2d');
  hctx.imageSmoothingEnabled = true;
  hctx.imageSmoothingQuality = 'high';
  hctx.beginPath();
  hctx.arc(SIZES.playerHead.out / 2, SIZES.playerHead.out / 2, SIZES.playerHead.out / 2, 0, Math.PI * 2);
  hctx.clip();
  hctx.drawImage(img, hx, hy, headSide, headSide, 0, 0, SIZES.playerHead.out, SIZES.playerHead.out);
  unsharp(hc, 0.3);
  const headFile = path.join(UPLOAD_DIR, `player-${id}-head.png`);
  fs.writeFileSync(headFile, hc.toBuffer('image/png'));

  return {
    id,
    kind,
    originalName,
    url: `/media/uploads/${path.basename(rawFile)}`,
    cutUrl,
    headUrl: `/media/uploads/${path.basename(headFile)}`,
    cutout: { applied: cutOk, removedFraction: +co.removed.toFixed(3), uniformBackground: co.uniform },
    width: img.width,
    height: img.height,
  };
}

/** Load a stored upload by its public URL, for the renderer. */
async function loadByUrl(url) {
  if (!url) return null;
  const base = path.basename(String(url));
  const file = path.join(UPLOAD_DIR, base);
  if (!fs.existsSync(file)) return null;
  const img = await loadImage(file);
  return img;
}

function listUploads() {
  ensureDir();
  return fs.readdirSync(UPLOAD_DIR).filter((f) => /\.png$/i.test(f)).sort();
}

function removeUpload(id) {
  ensureDir();
  let n = 0;
  for (const f of fs.readdirSync(UPLOAD_DIR)) {
    if (f.includes(id)) {
      try { fs.unlinkSync(path.join(UPLOAD_DIR, f)); n++; } catch { /* ignore */ }
    }
  }
  return n;
}

module.exports = {
  saveCrest, savePlayer, loadByUrl, listUploads, removeUpload,
  UPLOAD_DIR, MAX_BYTES, SIZES, cutout,
};
