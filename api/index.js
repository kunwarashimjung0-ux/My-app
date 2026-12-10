'use strict';
/**
 * Vercel serverless entrypoint.
 *
 * On a traditional host `node server.js` binds a port and renders in the
 * background while the browser polls /api/render/:id. That does not survive
 * contact with serverless: every request may land on a different instance, so
 * the in-memory job map is not guaranteed to be there on the next poll.
 *
 * Here the same Express app is mounted, with two differences:
 *   - the render happens inside the request and the mp4 is streamed back
 *     (the 4.5 MB response cap does not apply to streamed responses);
 *   - everything writable lives in /tmp, because the deployment filesystem
 *     is read-only.
 *
 * VERBATIM=1? No: the app is mounted at the root so /api/*, /media/* and the
 * static UI keep the same relative URLs they use locally.
 */

const os = require('os');
const path = require('path');
const fs = require('fs');

// Serverless filesystems are read-only except /tmp. Point every writer there
// before the app (and its module-level constants) load.
process.env.BON_MEDIA_DIR = process.env.BON_MEDIA_DIR || path.join(os.tmpdir(), 'bon-media');
process.env.BON_SKIP_AUDIO_BOOT = '1';

// Tell the UI to render inside the request and stream the file back, because
// the in-memory job map does not survive between two invocations.
process.env.BON_SYNC_RENDER = '1';

// A Hobby function is 2 GB / 1 vCPU and stops at 300 s. The heaviest preset
// measured ~57 s locally on a fast box, so keep the default to something that
// finishes with real headroom instead of a 504 mid-render.
process.env.BON_DEFAULT_PRESET = process.env.BON_DEFAULT_PRESET || 'standard';

const { app } = require('../server');

fs.mkdirSync(process.env.BON_MEDIA_DIR, { recursive: true });

module.exports = app;
