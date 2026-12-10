'use strict';
/**
 * Generates the bundled royalty-free music bed, procedurally.
 *
 * No third-party track, no licence, no download: a 32-second loop is
 * synthesised with FM chords, a sub bass and a kick/hi-hat pattern, then
 * written to media/audio/lofi.mp3. The renderer loops and loudness-normalises
 * it to -14 LUFS / -1 dBTP.
 */

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const ffmpeg = require('../lib/ffmpeg');

const SR = 44100;
const BPM = 84;
const BARS = 8;
const BEAT = 60 / BPM;
const SECONDS = BARS * 4 * BEAT; // 8 bars of 4/4
const N = Math.ceil(SECONDS * SR);

// a minor 9 - gentle, cinematic, suits the dark neon look
const CHORDS = [
  [220.00, 261.63, 329.63, 415.30], // Am9-ish
  [174.61, 220.00, 261.63, 349.23], // Fmaj7
  [196.00, 246.94, 293.66, 392.00], // G
  [164.81, 196.00, 246.94, 329.63], // Em7
];

const buf = new Float32Array(N);

function addKick(at, gain) {
  const len = Math.floor(0.34 * SR);
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const env = Math.exp(-t * 11);
    const f = 118 * Math.exp(-t * 24) + 44;
    buf[at + i] += Math.sin(2 * Math.PI * f * t) * env * gain;
  }
}
function addHat(at, gain) {
  const len = Math.floor(0.05 * SR);
  for (let i = 0; i < len; i++) {
    const env = Math.exp(-(i / SR) * 90);
    buf[at + i] += (Math.random() * 2 - 1) * env * gain;
  }
}
function addPad(start, dur, freqs, gain) {
  const len = Math.floor(dur * SR);
  for (const f of freqs) {
    for (let i = 0; i < len; i++) {
      const t = i / SR;
      const att = Math.min(1, t / 0.5);
      const rel = Math.min(1, (dur - t) / 0.7);
      const env = att * rel;
      // two detuned oscillators + a fifth above, gently tremolo'd
      const trem = 1 + 0.06 * Math.sin(2 * Math.PI * 3.1 * t);
      const s =
        Math.sin(2 * Math.PI * f * t) * 0.6 +
        Math.sin(2 * Math.PI * f * 1.004 * t) * 0.4 +
        Math.sin(2 * Math.PI * f * 2 * t) * 0.12;
      buf[start + i] += s * env * gain * trem;
    }
  }
}
function addSub(start, dur, freq, gain) {
  const len = Math.floor(dur * SR);
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const att = Math.min(1, t / 0.08);
    const rel = Math.min(1, (dur - t) / 0.4);
    buf[start + i] += Math.sin(2 * Math.PI * freq * t) * att * rel * gain;
  }
}

// arrangement
const beatSamples = Math.floor(BEAT * SR);
for (let bar = 0; bar < BARS; bar++) {
  const barStart = bar * 4 * beatSamples;
  const chord = CHORDS[bar % CHORDS.length];

  // pad, one per bar, slight overlap
  addPad(barStart, BEAT * 4.2, chord, 0.14);
  // sub bass root, on beats 1 and 3
  addSub(barStart, BEAT * 1.6, chord[0] / 2, 0.30);
  addSub(barStart + 2 * beatSamples, BEAT * 1.6, chord[0] / 2, 0.24);

  // drums: kick on 1 and 3, hats on 8ths (skip the first bar for a softer intro)
  if (bar > 0) {
    addKick(barStart, 0.62);
    addKick(barStart + 2 * beatSamples, 0.5);
    for (let e = 0; e < 8; e++) {
      const g = e % 2 === 0 ? 0.055 : 0.03;
      addHat(barStart + Math.floor(e * BEAT * 0.5 * SR), g);
    }
  }
}

// gentle fade in/out so the loop point is inaudible
const fade = Math.floor(0.6 * SR);
for (let i = 0; i < fade; i++) {
  const g = i / fade;
  buf[i] *= g;
  buf[N - 1 - i] *= g;
}

// soft clip and normalise to a safe pre-normalisation peak
let peak = 0;
for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(buf[i]));
const pre = 0.85 / (peak || 1);
const pcm = Buffer.alloc(N * 2);
for (let i = 0; i < N; i++) {
  let s = buf[i] * pre;
  s = Math.tanh(s * 1.2) * 0.9; // gentle saturation
  pcm.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(s * 32767))), i * 2);
}

const outDir = process.env.BON_MEDIA_DIR
  ? path.join(path.resolve(process.env.BON_MEDIA_DIR), 'audio')
  : path.join(__dirname, '..', 'media', 'audio');
fs.mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, 'lofi.mp3');

const args = [
  '-y', '-hide_banner', '-loglevel', 'error',
  '-f', 's16le', '-ar', String(SR), '-ac', '1', '-i', '-',
  '-af', 'loudnorm=I=-16:TP=-1.5:LRA=9',
  '-c:a', 'libmp3lame', '-b:a', '192k', out,
];

const p = spawn(ffmpeg.find(), args, { stdio: ['pipe', 'ignore', 'inherit'] });
p.stdin.end(pcm);
p.on('close', (c) => {
  if (c !== 0) { console.error('audio encode failed', c); process.exit(1); }
  const size = fs.statSync(out).size;
  console.log(`[audio] wrote ${out} — ${SECONDS.toFixed(2)}s loop, ${(size / 1024).toFixed(0)} KB`);
});
