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

const OUT_DIR = path.join(__dirname, '..', 'media');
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
  const dur = template.duration(stats, { features: credits.features || [] });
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

  const args = [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${P.w}x${P.h}`, '-r', String(P.fps), '-i', '-',
    '-c:v', 'libx264',
    '-preset', P.preset,
    '-crf', String(P.crf),
    '-pix_fmt', 'yuv420p',
    '-profile:v', 'high',
    '-movflags', '+faststart',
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
    ctx.restore();

    const buf = Buffer.from(canvas.data());
    if (!ff.stdin.write(buf)) {
      await new Promise((r) => ff.stdin.once('drain', r));
    }
    if (f % 15 === 0) onProgress(f / frames);
  }
  ff.stdin.end();
  await closed;

  // audio bed + loudness normalisation
  if (audio && fs.existsSync(audio.path)) {
    await muxAudio(tmpVideo, audio, outFile);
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
async function muxAudio(videoFile, audio, outFile) {
  const af = [
    `loudnorm=I=${LOUDNESS_TARGET.I}:TP=${LOUDNESS_TARGET.TP}:LRA=${LOUDNESS_TARGET.LRA}`,
    'afade=t=in:st=0:d=0.6',
  ].join(',');

  const args = [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-i', videoFile,
    '-stream_loop', '-1', '-i', audio.path,
    '-af', af,
    '-map', '0:v:0', '-map', '1:a:0',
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

module.exports = { render, still, stillWithAssets, PRESETS, OUT_DIR, LOUDNESS_TARGET, slug };
