'use strict';
/**
 * CLI renderer — same engine as the web app, no server needed.
 *
 *   node scripts/render-cli.js "Arsenal" "Man City" \
 *     --preset standard --bg midnight --audio lofi --out my-video.mp4
 */

const path = require('path');
const fs = require('fs');
const stats = require('../lib/stats');
const R = require('../lib/render');
const { shortDisplay, fromNickname } = require('../lib/clubs');

function arg(flag, dflt) {
  const i = process.argv.indexOf(flag);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : dflt;
}

function resolve(input) {
  const list = stats.teams();
  const q = String(input).toLowerCase();
  const hit =
    list.find((t) => t.name.toLowerCase() === q) ||
    list.find((t) => shortDisplay(t.name).toLowerCase() === q) ||
    (fromNickname(q) && list.find((t) => t.name === fromNickname(q))) ||
    list.find((t) => t.name.toLowerCase().includes(q));
  return hit ? hit.name : null;
}

(async () => {
  const rawA = process.argv[2];
  const rawB = process.argv[3];
  const a = resolve(rawA);
  const b = resolve(rawB);
  if (!a || !b) {
    console.error(`Could not resolve: ${!a ? rawA : rawB}`);
    process.exit(1);
  }

  const h = stats.headToHead(a, b);
  if (!h) {
    console.error(`No meetings between ${a} and ${b} in the available data.`);
    process.exit(1);
  }

  const template = require('../templates/h2h-counter');
  const preset = arg('--preset', 'standard');
  const bg = arg('--bg', 'midnight');
  const audioName = arg('--audio', 'lofi');
  const question = arg('--question', 'DID YOU GUESS IT?');
  const out = arg('--out', null);

  const bed = audioName !== 'none' ? path.join(__dirname, '..', 'media', 'audio', `${audioName}.mp3`) : null;
  if (bed && !fs.existsSync(bed)) {
    console.log('[cli] music bed missing — generating it');
    require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'make_audio.js')], { stdio: 'inherit' });
  }

  console.log(`[cli] ${a} vs ${b} — ${h.totalMatches} matches, ${h.aWins}/${h.draws}/${h.bWins}`);
  let last = -1;
  const res = await R.render({
    template,
    stats: h,
    preset,
    bg,
    audio: bed && fs.existsSync(bed) ? { path: bed } : null,
    credits: { question },
    onProgress: (p) => {
      const pct = Math.round(p * 100);
      if (pct !== last && pct % 10 === 0) {
        process.stdout.write(`\r[cli] ${pct}%`);
        last = pct;
      }
    },
  });

  let finalPath = res.file;
  if (out) {
    finalPath = path.resolve(out);
    fs.copyFileSync(res.file, finalPath);
    fs.unlinkSync(res.file);
  }
  console.log(`\n[cli] done in ${(res.ms / 1000).toFixed(1)}s — ${res.frames} frames, ${res.sizeMB} MB`);
  console.log(`[cli] ${finalPath}`);
})();
