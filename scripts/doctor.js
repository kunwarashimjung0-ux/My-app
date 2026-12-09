'use strict';
/**
 * Preflight check — tells you exactly what is missing instead of failing
 * halfway through a render.
 */
const fs = require('fs');
const path = require('path');
const ffmpeg = require('../lib/ffmpeg');

const ok = (m) => console.log(`  \x1b[32m✓\x1b[0m ${m}`);
const bad = (m, fix) => {
  console.log(`  \x1b[31m✗\x1b[0m ${m}`);
  if (fix) console.log(`      \x1b[33m→\x1b[0m ${fix}`);
};

let problems = 0;

console.log('\n\x1b[1mBalls of Neon — doctor\x1b[0m\n');

// node
const major = parseInt(process.versions.node.split('.')[0], 10);
if (major >= 18) ok(`node ${process.versions.node}`);
else { bad(`node ${process.versions.node} is too old`, 'install Node 18 or newer'); problems++; }

// deps
try {
  require.resolve('@napi-rs/canvas');
  require.resolve('express');
  ok('dependencies installed');
} catch {
  bad('dependencies missing', 'run: npm install');
  problems++;
}

// ffmpeg
const ff = ffmpeg.find();
const ver = ffmpeg.version();
if (ver) ok(`ffmpeg — ${ver.split(' ').slice(0, 3).join(' ')} (${ff})`);
else {
  bad('ffmpeg not found', 'install ffmpeg, then either put it on PATH, set FFMPEG_PATH, or drop a binary at bin/ffmpeg');
  problems++;
}

// fonts
const fonts = ['Montserrat-Black.ttf', 'Montserrat-Bold.ttf', 'Montserrat-SemiBold.ttf', 'Montserrat-Medium.ttf'];
const missingFonts = fonts.filter((f) => !fs.existsSync(path.join(__dirname, '..', 'fonts', f)));
if (!missingFonts.length) ok('Montserrat fonts present');
else { bad(`fonts missing: ${missingFonts.join(', ')}`, 're-clone the repo — fonts are committed'); problems++; }

// data
const dataFile = path.join(__dirname, '..', 'data', 'matches.json');
if (fs.existsSync(dataFile)) {
  const d = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
  ok(`match data — ${d.meta.matchCount.toLocaleString()} matches, ${d.meta.seasonCount} seasons`);
} else {
  bad('match data missing', 'run: npm run ingest');
  problems++;
}

// music bed (generates itself, so only a warning)
const bed = path.join(__dirname, '..', 'media', 'audio', 'lofi.mp3');
if (fs.existsSync(bed)) ok('music bed present');
else if (ver) ok('music bed will be generated on first start');
else { bad('music bed missing and ffmpeg is unavailable', 'install ffmpeg first'); problems++; }

// write access
try {
  fs.mkdirSync(path.join(__dirname, '..', 'media'), { recursive: true });
  fs.accessSync(path.join(__dirname, '..', 'media'), fs.constants.W_OK);
  ok('media/ is writable');
} catch { bad('media/ is not writable', 'check folder permissions'); problems++; }

console.log(problems === 0
  ? '\n\x1b[32mAll good — run: npm start\x1b[0m\n'
  : `\n\x1b[31m${problems} problem(s) — see the fixes above\x1b[0m\n`);
process.exit(problems ? 1 : 0);
