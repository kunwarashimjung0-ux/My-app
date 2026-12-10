'use strict';
/**
 * ffmpeg resolution.
 *
 * Order of preference:
 *   1. FFMPEG_PATH environment variable
 *   2. a vendored binary at bin/ffmpeg (put one there to make the app portable)
 *   3. the ffmpeg-static npm package, if it installed
 *   4. imageio-ffmpeg's bundled binary (pip)
 *   5. ffmpeg on PATH
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

let cached = null;

function exists(p) {
  try { return p && fs.existsSync(p); } catch { return false; }
}

/** True when the binary at p actually executes. */
function runs(p) {
  try {
    const out = execFileSync(p, ['-version'], { encoding: 'utf8', timeout: 15000 });
    return /^ffmpeg version/im.test(out);
  } catch {
    return false;
  }
}

function find() {
  if (cached) return cached;

  const candidates = [];
  if (process.env.FFMPEG_PATH) candidates.push(process.env.FFMPEG_PATH);
  candidates.push(path.join(__dirname, '..', 'bin', 'ffmpeg'));

  // @ffmpeg-installer ships the binary inside the npm tarball, which is what
  // a serverless build needs: ffmpeg-static downloads its binary in a
  // postinstall script, and hosts that block install scripts (Vercel logs
  // "install-scripts not covered by allowScripts") leave that path empty.
  // ffmpeg-static also returns its path whether or not the file is there, so
  // it is only consulted after this one.
  try { candidates.push(require('@ffmpeg-installer/ffmpeg').path); } catch { /* not installed */ }
  try { candidates.push(require('ffmpeg-static')); } catch { /* not installed */ }

  // A bundled binary can exist and still not run (wrong arch, or an install
  // script that was blocked before it could chmod the file). Prove it runs.
  for (const c of candidates) {
    if (!exists(c)) continue;
    if (runs(c)) { cached = c; return cached; }
  }

  // imageio-ffmpeg (python) — locate at runtime
  try {
    const p = execFileSync('python3', [
      '-c',
      'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())',
    ], { encoding: 'utf8' }).trim();
    if (exists(p)) { cached = p; return cached; }
  } catch { /* ignore */ }

  cached = 'ffmpeg';
  return cached;
}

function version() {
  try {
    const out = execFileSync(find(), ['-version'], { encoding: 'utf8' });
    return out.split('\n')[0];
  } catch {
    return null;
  }
}

module.exports = { find, version };
