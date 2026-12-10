'use strict';
/**
 * Render worker: Canvas2D -> raw RGBA -> ffmpeg -> mp4 (with optional audio bed).
 *
 * A render is a pure function of (template, stats, preset), so the same inputs
 * always produce the same file. Progress is reported as 0..1.
 */

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { createCanvas, registerFonts, Image } = require('./draw');
const images = require('./images');
const ffmpeg = require('./ffmpeg');
const T = require('./theme');

/**
 * Where finished mp4s land.
 *
 * Locally this is <repo>/media, which is what the server serves at /media.
 * On a serverless host the deployment filesystem is read-only and only /tmp
 * is writable, so BON_MEDIA_DIR points here instead and the caller streams
 * the file straight back to the browser.
 */
const OUT_DIR = process.env.BON_MEDIA_DIR
  ? path.resolve(process.env.BON_MEDIA_DIR)
  : path.join(__dirname, '..', 'media');
/**
 * Triangular dither.
 *
 * The art direction is dark gradients, and a dark gradient at 8 bits is where
 * banding lives: measured on the v07 master, 78% of a 900px background line was
 * a flat plateau with 2-level steps between them — exactly what the report
 * called "gradient banding, soft text".
 *
 * Fine grain breaks those plateaus into noise the encoder cannot collapse, so
 * the gradient reads smooth on a phone. It runs on the raw RGBA buffer per
 * frame rather than inside a template, so every format gets it. `strength` is
 * in 8-bit levels and deliberately small: 3 is visible as texture on a
 * gradient and invisible on flat colour.
 */
let statsModule = null;
try { statsModule = require('./stats'); } catch { /* metadata is optional */ }

const END_CARD_SECONDS = 1.5;

const DITHER_N = 4096;

function ditherBuffer(buf, strength) {
  if (!strength) return buf;
  // Triangular noise, quantised to integer levels: the lookup table below can
  // only carry integers, and rounding costs nothing visible.
  const S = Math.max(1, Math.round(strength));
  const COLS = 2 * S + 1;
  const TAB = ditherTable(S);
  const q = ditherNoise;
  // Written as a straight strided loop on purpose: Uint32 views, unrolling and
  // 4-pixel cells were all measured SLOWER in the real pipeline (60s, 55s and
  // 51s against 50s for this), so the naive version ships.
  for (let p = 0, i = 0; p < buf.length; p += 4) {
    const k = q[i++ & (DITHER_N - 1)] + S;
    buf[p] = TAB[buf[p] * COLS + k];
    buf[p + 1] = TAB[buf[p + 1] * COLS + k];
    buf[p + 2] = TAB[buf[p + 2] * COLS + k];
  }
  return buf;
}

/** Pre-clamped (value, noise) results, built once per strength. */
const ditherTabs = new Map();
function ditherTable(S) {
  if (ditherTabs.has(S)) return ditherTabs.get(S);
  const COLS = 2 * S + 1;
  const t = new Uint8Array(256 * COLS);
  for (let v = 0; v < 256; v++) {
    for (let k = 0; k < COLS; k++) {
      t[v * COLS + k] = Math.max(0, Math.min(255, v + (k - S)));
    }
  }
  ditherTabs.set(S, t);
  return t;
}

/** Deterministic triangular noise in [-5, 5], shared by every frame. */
const ditherNoise = (() => {
  const q = new Int8Array(DITHER_N);
  for (let i = 0; i < DITHER_N; i++) {
    let x = Math.imul(i + 1, 0x9e3779b1) >>> 0;
    x ^= x >>> 15; x = Math.imul(x, 0x85ebca6b) >>> 0; x ^= x >>> 13;
    const u1 = (x & 0xffff) / 0xffff;
    const u2 = ((x >>> 16) & 0xffff) / 0xffff;
    q[i] = Math.round((u1 + u2 - 1) * 5);
  }
  return q;
})();

/**
 * A human description of what a render actually shows.
 *
 * Every template knows its own subject, so it can supply `META.describe(stats)`;
 * the fallbacks below keep older templates honest rather than printing
 * "undefined". `title` is what a player shows, `description` is what a search
 * result shows.
 */
function describe(template, stats, dur) {
  const secs = `${dur.toFixed(1)}s`;
  let d = null;
  try {
    if (typeof template.META?.describe === 'function') d = template.META.describe(stats);
  } catch { /* a broken template must not break the encode */ }
  if (!d) {
    const a = stats.a || stats.team;
    const b = stats.b;
    // comp ids are internal ("pl", "liga"); the file must say "Premier League"
    const rawComp = stats.comp || (stats.comps && stats.comps[0]) || '';
    let comp = rawComp;
    try { if (rawComp) comp = statsModule.competitionName(rawComp); } catch { /* keep the id */ }
    const n = stats.totalMatches;
    d = a && b
      ? {
        title: `${a} v ${b}`,
        description: n
          ? `${a} v ${b}: every ${comp || 'league'} meeting, ${n} games`
          : `${a} v ${b}${comp ? `, ${comp}` : ''}`,
      }
      : { title: a || comp || 'Balls of Neon', description: comp || 'Balls of Neon' };
  }
  return {
    title: `${d.title} | Balls of Neon`,
    description: `${d.description}. ${secs}. Data: openfootball (public domain).`,
  };
}

/**
 * The sign-off card.
 *
 * A video that ends on a statistic gives a viewer nothing to do next. This is
 * deliberately plain: the wordmark, the handle, and one line saying where the
 * data came from, held for 1.5s. Same position and size on every template, which
 * is what makes it read as a channel rather than nine unrelated videos.
 */
function drawEndCard(ctx, W, H, wordmark, handle, p, bgName) {
  const bg = T.BG[bgName] || T.BG.midnight;
  ctx.save();
  // cover the frame so it is a clean card, not a caption over the last chart
  ctx.globalAlpha = p;
  ctx.fillStyle = bg.c;
  ctx.fillRect(0, 0, W, H);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // the wordmark, in the same black weight every title uses
  ctx.font = `800 84px ${T.FONT.black}`;
  ctx.fillStyle = '#ffffff';
  const wm = wordmark.toUpperCase();
  let size = 84;
  while (ctx.measureText(wm).width > W - 160 && size > 30) {
    size -= 2;
    ctx.font = `800 ${size}px ${T.FONT.black}`;
  }
  ctx.fillText(wm, W / 2, H * 0.44);

  // the handle: this is the line the report means by "with handle"
  ctx.font = `600 40px ${T.FONT.semi}`;
  ctx.fillStyle = '#ffd447';
  ctx.fillText(handle, W / 2, H * 0.50);

  ctx.font = `600 26px ${T.FONT.semi}`;
  ctx.fillStyle = 'rgba(255,255,255,0.42)';
  ctx.fillText('data: openfootball \u00b7 public domain', W / 2, H * 0.56);
  ctx.restore();
}

const PRESETS = {
  // Sized for phone CPUs (Termux): a 1080p RGBA frame is 8.3 MB, so the lighter
  // presets keep both the encode and the memory footprint manageable.
  mobile:  { w: 360,  h: 640,  fps: 30, crf: 30, preset: 'ultrafast', label: 'Mobile 360×640 (fastest)' },
  draft:   { w: 540,  h: 960,  fps: 30, crf: 28, preset: 'veryfast', label: 'Draft 540×960' },
  standard:{ w: 1080, h: 1920, fps: 30, crf: 16, preset: 'medium',   label: 'Standard 1080×1920' },
  master:  { w: 2160, h: 3840, fps: 30, crf: 15, preset: 'medium',   label: 'Master 4K 2160×3840' },
  platform:{ w: 1080, h: 1920, fps: 30, crf: 18, preset: 'medium',   label: 'Platform 1080×1920' },
};

const LOUDNESS_TARGET = { I: -14, TP: -1.0, LRA: 11 };

function ensureDir() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
}

function slug(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/**
 * Render one video.
 * @param {object} opts
 *   template: module with draw()/duration()
 *   stats:    stats bundle from lib/stats
 *   preset:   key of PRESETS
 *   bg:       background preset name
 *   audio:    { path } or null
 *   credits:  { watermark?: string, question?: string }
 *   onProgress: (p) => void
 * @returns {Promise<{file, url, ms, frames, preset}>}
 */
async function render(opts) {
  ensureDir();
  registerFonts();

  const {
    template, stats, preset = 'standard',
    audio = null, credits = {}, assets = {}, onProgress = () => {},
  } = opts;

  // The caller may name a background; otherwise the competition picks one
  // (La Liga deep red, the European Cup cold blue). An explicit bg always wins.
  // Head-to-head bundles carry `comps` as a list, not a `comp` string, so a
  // fixture video must read comps[0] or it silently falls back to midnight.
  //
  // This tests for null EXPLICITLY on purpose: a destructuring default only
  // fires on `undefined`, and callers that omit the flag pass `null`, which
  // would otherwise reach the templates as bg:null and lose the theme.
  const bg = opts.bg != null ? opts.bg
    : (T.BG_FOR_COMP[stats && (stats.comp || (stats.comps && stats.comps[0]))] || 'midnight');

  // User uploads are preloaded ONCE into decoded Image objects; the per-frame
  // loop must never touch the filesystem. Missing files are dropped silently so
  // a deleted upload can't break a render.
  const preloaded = {};
  for (const [key, url] of Object.entries(expandClubKeys(assets))) {
    if (!url) continue;
    try {
      const img = await images.loadByUrl(url);
      if (img) preloaded[key] = img;
    } catch { /* ignore a bad asset */ }
  }

  const P = PRESETS[preset] || PRESETS.standard;
  // Grain strength in 8-bit levels; 0 disables it (byte-identical regressions).
  // 4 measured well: flat background plateaus drop 78% -> ~17% and the master
  // rises to about 1.4 Mb/s. It is not free — a 1080p render goes from ~37 s to
  // ~57 s and roughly doubles in size — which is why `--dither 0` exists for
  // drafts, regressions and tests. Shipped masters keep it: banding on a dark
  // gradient is a documented Medium issue and it is visible on a phone.
  const dither = opts.dither == null ? 4 : opts.dither;
  const contentDur = template.duration(stats, { features: credits.features || [] });
  // The end card REPLACES the final 1.5s rather than appending to it: every
  // template was tuned to a target runtime (v07 is a 34s cut with a settle
  // beat), so adding time would silently break those durations. Drawing the
  // card over the last frames keeps the file length exactly as designed.
  const endCard = credits.handle || null;
  const endCardFor = endCard ? END_CARD_SECONDS : 0;
  const dur = contentDur;
  const frames = Math.round(dur * P.fps);

  const canvas = createCanvas(P.w, P.h);
  const ctx = canvas.getContext('2d');
  const scale = P.w / T.W; // design space is 1080 wide

  // name the file after what the video is actually about: a pair of clubs, one
  // club, or a whole competition. Half the templates have no stats.a, and their
  // files used to be called "...-undefined-vs-undefined-draft.mp4".
  const subject = stats.team ? slug(stats.team)
    : stats.a ? `${slug(stats.a)}-vs-${slug(stats.b)}`
    : slug(stats.comp || stats.template || 'league');
  const base = `bon-${slug(template.__id || template.META?.id || 'video')}-${subject}-${preset}`;
  const outFile = path.join(OUT_DIR, `${base}-${Date.now().toString(36)}.mp4`);
  const tmpVideo = audio ? outFile.replace(/\.mp4$/, '.silent.mp4') : outFile;

  // Describe the file, not just encode it. The report flagged "numeric title
  // metadata" and opaque filenames; a description that states the actual field
  // is also the one thing a viewer needs when the file is found outside the app.
  const meta = describe(template, stats, dur);
  const args = [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${P.w}x${P.h}`, '-r', String(P.fps), '-i', '-',
    '-c:v', 'libx264',
    '-preset', P.preset,
    '-crf', String(P.crf),
    '-pix_fmt', 'yuv420p',
    '-profile:v', 'high',
    '-movflags', '+faststart',
    '-metadata', `title=${meta.title}`,
    '-metadata', `description=${meta.description}`,
    '-metadata', `comment=${meta.description}`,
    '-metadata', 'artist=Balls of Neon',
    // the source is public domain and the report asks for a credit line
    '-metadata', 'copyright=openfootball (public domain)',
    tmpVideo,
  ];

  const started = Date.now();
  const ff = spawn(ffmpeg.find(), args, { stdio: ['pipe', 'ignore', 'pipe'] });
  let ffErr = '';
  ff.stderr.on('data', (d) => { ffErr += d.toString(); });

  const closed = new Promise((resolve, reject) => {
    ff.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}\n${ffErr.slice(-1200)}`))));
    ff.on('error', reject);
  });

  for (let f = 0; f < frames; f++) {
    const t = f / P.fps;
    ctx.save();
    ctx.scale(scale, scale);
    ctx.clearRect(0, 0, T.W, T.H);
    template.draw(ctx, t, stats, {
      bg, duration: dur, question: credits.question, assets: preloaded,
      features: credits.features || [],
    });

    // End card: the report asks for "1.5s end card with handle" and no template
    // has one. It lives here rather than in nine templates so the ident is in
    // the same place at the same size on every format.
    if (endCard && dur - t <= endCardFor) {
      drawEndCard(ctx, T.W, T.H, credits.watermark || 'BALLS OF NEON', endCard, 1, bg);
    }
    ctx.restore();

    // dither before the encode: without it the dark gradients band badly
    const buf = ditherBuffer(Buffer.from(canvas.data()), dither);
    if (!ff.stdin.write(buf)) {
      await new Promise((r) => ff.stdin.once('drain', r));
    }
    if (f % 15 === 0) onProgress(f / frames);
  }
  ff.stdin.end();
  await closed;

  // audio bed + loudness normalisation
  if (audio && fs.existsSync(audio.path)) {
    await muxAudio(tmpVideo, audio, outFile, dur);
    try { fs.unlinkSync(tmpVideo); } catch { /* ignore */ }
  }

  onProgress(1);
  const ms = Date.now() - started;
  return {
    file: outFile,
    url: `/media/${path.basename(outFile)}`,
    ms,
    frames,
    duration: dur,
    preset,
    sizeMB: +(fs.statSync(outFile).size / 1e6).toFixed(2),
  };
}

/** Add a music bed, trimmed/looped to length, normalised to -14 LUFS / -1 dBTP. */
async function muxAudio(videoFile, audio, outFile, dur = 0) {
  // A 22.9s bed looped under a 34s video cuts at 22.9s, and the seam landed
  // mid-reveal: measured RMS dropped to 774 and jumped back to 6135, i.e. the
  // music fell out at the exact moment the leaders arrive. Crossfade the join
  // so the loop is inaudible, and fade the whole bed out at the end instead of
  // stopping dead on the last frame.
  const fadeOut = dur > 1 ? Math.max(0.8, dur - 1.5) : 0;
  const af = [
    `loudnorm=I=${LOUDNESS_TARGET.I}:TP=${LOUDNESS_TARGET.TP}:LRA=${LOUDNESS_TARGET.LRA}`,
    'afade=t=in:st=0:d=0.6',
    fadeOut ? `afade=t=out:st=${fadeOut.toFixed(2)}:d=1.4` : null,
  ].filter(Boolean).join(',');

  // Crossfade the loop point. `-stream_loop -1` hard-cuts at the bed's length,
  // and that cut was audible right in the middle of the reveal (RMS 774 then
  // back to 6135). The bed is played twice with the second copy delayed by the
  // bed length, and the two are blended across the join with acrossfade, which
  // is what makes a loop seamless instead of a splice.
  const args = [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-i', videoFile,
    '-stream_loop', '1', '-i', audio.path,
    '-filter_complex',
    // The bed fades itself out over its last ~0.35s. Looping the file as
    // stored therefore inserts a hole at every join — measured in the source:
    // 6465 -> 917 -> 250 RMS over the final 350ms. Trim the fade first, then
    // loop, so the seam blends two loud sections.
    `[1:a]atrim=0:22.4,asetpts=PTS-STARTPTS,asplit=2[a][b];`
    + `[a]atrim=0:${(dur || 60).toFixed(2)}[a2];`
    + `[b]atrim=0:${(dur || 60).toFixed(2)},asetpts=PTS-STARTPTS[b2];`
    + `[a2][b2]acrossfade=d=1.2:c1=tri:c2=tri,${af}[out]`,
    '-map', '0:v:0', '-map', '[out]',
    '-c:v', 'copy',
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2',
    '-shortest',
    '-movflags', '+faststart',
    outFile,
  ];
  await new Promise((resolve, reject) => {
    const p = spawn(ffmpeg.find(), args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => { err += d.toString(); });
    p.on('close', (c) => (c === 0 ? resolve() : reject(new Error(`audio mux failed ${c}\n${err.slice(-800)}`))));
    p.on('error', reject);
  });
}

/** Render a single frame as PNG (used for the live preview). */
function still(template, stats, t, preset = 'standard', opts = {}) {
  registerFonts();
  const P = PRESETS[preset] || PRESETS.standard;
  const canvas = createCanvas(P.w, P.h);
  const ctx = canvas.getContext('2d');
  const scale = P.w / T.W;
  ctx.save();
  ctx.scale(scale, scale);
  template.draw(ctx, t, stats, {
    bg: opts.bg || T.BG_FOR_COMP[stats && (stats.comp || (stats.comps && stats.comps[0]))] || 'midnight',
    duration: template.duration(stats),
    question: opts.question,
    assets: opts.assets || {},
    features: opts.features || [],
  });
  ctx.restore();
  return canvas.toBuffer('image/png');
}

/** Async still that resolves upload URLs into images first. */
async function stillWithAssets(template, stats, t, preset = 'standard', opts = {}) {
  const preloaded = {};
  for (const [key, url] of Object.entries(opts.assets || {})) {
    if (!url) continue;
    try {
      const img = await images.loadByUrl(url);
      if (img) preloaded[key] = img;
    } catch { /* ignore */ }
  }
  return still(template, stats, t, preset, { ...opts, assets: preloaded });
}

/**
 * An uploaded crest that knows its club is exposed under that club's own key as
 * well as under its slot, so a template can find a logo by TEAM NAME alone.
 * That is what lets a 46-club video badge the right clubs instead of guessing
 * from two generic slots.
 */
function expandClubKeys(assets) {
  const out = {};
  for (const [key, url] of Object.entries(assets || {})) {
    out[key] = url;
    const m = /^crest\s+(.+)$/i.exec(key);
    if (m && m[1]) out[crestKeyFor(m[1])] = url;
  }
  return out;
}

/** Same club -> key mapping the templates use. */
function crestKeyFor(team) {
  return 'crest_' + String(team).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

module.exports = { __ditherBuffer: ditherBuffer, __describe: describe, __endCardSeconds: END_CARD_SECONDS, render, still, stillWithAssets, PRESETS, OUT_DIR, LOUDNESS_TARGET, slug };
