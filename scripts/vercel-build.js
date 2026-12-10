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
