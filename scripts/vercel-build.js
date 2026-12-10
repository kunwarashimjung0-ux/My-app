'use strict';
/**
 * Build step for a read-only deployment (Vercel).
 *
 * The music bed is normally synthesised on first boot into media/audio. That
 * cannot happen on a serverless host: the deployment filesystem is read-only
 * and a cold start should not spend CPU on it. So it is generated once here,
 * at build time, and shipped inside the deployment.
 *
 * Exits 0 even when ffmpeg is unavailable, so a missing bed degrades to a
 * silent video rather than failing the whole deployment — the renderer already
 * treats a missing audio file as `audio: null`.
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

// The bed must live in the repo (not /tmp) so it is captured in the build
// output; api/index.js redirects runtime writes to /tmp separately.
delete process.env.BON_MEDIA_DIR;

/**
 * Copy the bundled ffmpeg into bin/ffmpeg.
 *
 * Vercel's bundler traces requires, and a binary reached through
 * path.join(pkgDir, 'ffmpeg') is not statically resolvable — the build can
 * succeed with the binary present and the function still ship without it.
 * bin/ is named in vercel.json's includeFiles, so putting the binary there
 * makes its inclusion explicit instead of a bundler heuristic.
 *
 * The copy is taken from @ffmpeg-installer (which ships the binary inside its
 * npm tarball) rather than from whatever ffmpeg is on the build machine's
 * PATH, so the build and the function run the same bytes.
 */
function stageFfmpeg() {
  const dest = path.join(__dirname, '..', 'bin', 'ffmpeg');
  if (fs.existsSync(dest)) return dest;

  let src = null;
  try { src = require('@ffmpeg-installer/ffmpeg').path; } catch { /* not installed */ }
  if (!src || !fs.existsSync(src)) {
    // fall back to whatever resolves, but say which one it was
    src = require('../lib/ffmpeg').find();
    console.warn(`[vercel-build] @ffmpeg-installer missing; falling back to ${src}`);
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  fs.chmodSync(dest, 0o755);

  // prove the copy runs before a deploy depends on it
  const out = execFileSync(dest, ['-version'], { encoding: 'utf8' });
  if (!/^ffmpeg version/im.test(out)) throw new Error('staged ffmpeg does not run');
  console.log(`[vercel-build] staged ffmpeg -> bin/ffmpeg (${(fs.statSync(dest).size / 1e6).toFixed(0)} MB from ${src})`);
  return dest;
}

try { stageFfmpeg(); } catch (e) {
  console.error('[vercel-build] could not stage ffmpeg:', e.message);
}

const ffmpeg = require('../lib/ffmpeg');
const outDir = path.join(__dirname, '..', 'media', 'audio');
const bed = path.join(outDir, 'lofi.mp3');

try {
  if (!ffmpeg.version()) {
    console.warn('[vercel-build] no ffmpeg available; skipping the music bed');
    process.exit(0);
  }
  fs.mkdirSync(outDir, { recursive: true });
  if (fs.existsSync(bed)) {
    console.log(`[vercel-build] music bed already present (${(fs.statSync(bed).size / 1024).toFixed(0)} KB)`);
    process.exit(0);
  }
  execFileSync(process.execPath, [path.join(__dirname, 'make_audio.js')], { stdio: 'inherit' });
  const kb = (fs.statSync(bed).size / 1024).toFixed(0);
  console.log(`[vercel-build] music bed ready: ${kb} KB`);
} catch (e) {
  // never fail the deployment over the soundtrack
  console.warn('[vercel-build] could not prepare the music bed:', e.message);
}
process.exit(0);
