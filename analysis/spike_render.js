// Spike: render a "Balls of Neon"-style frame at 1080x1920 with Canvas2D,
// pipe raw RGBA into ffmpeg -> H.264 mp4. Measures real throughput.
const { createCanvas } = require('/tmp/t1/node_modules/@napi-rs/canvas');
const { spawn } = require('child_process');
const fs = require('fs');

const FF = '/usr/local/lib/python3.11/dist-packages/imageio_ffmpeg/binaries/ffmpeg-linux-x86_64-v9.0.2';
const W = 1080, H = 1920, FPS = 30, SECS = 2;

const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');

function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function drawFrame(t) {
  const p = t / (SECS);
  // background: deep navy -> violet, like the source videos
  const bg = ctx.createLinearGradient(0, 0, W * 0.6, H);
  bg.addColorStop(0, '#0b0a1f');
  bg.addColorStop(0.55, '#1a1140');
  bg.addColorStop(1, '#2a0f3d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // soft neon bloom blobs
  for (const [x, y, col] of [[W * 0.8, H * 0.15, 'rgba(255,43,209,0.35)'], [W * 0.15, H * 0.8, 'rgba(0,229,255,0.28)']]) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, W * 0.7);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // title (safe area: y 12%)
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 62px sans-serif';
  ctx.fillText('EVERY ARSENAL vs', W / 2, H * 0.135);
  ctx.fillStyle = '#ffd84d';
  ctx.fillText('MAN CITY GAME', W / 2, H * 0.135 + 74);

  // three stat cards
  const n = Math.round(101 * p), d = Math.round(50 * p), a = Math.round(67 * p);
  const cards = [['ARSENAL WINS', n, '#ff2b4e'], ['DRAWS', d, '#8b7bff'], ['MAN CITY WINS', a, '#3ad9ff']];
  cards.forEach(([label, val, col], i) => {
    const cw = W * 0.27, gap = W * 0.035, total = cw * 3 + gap * 2;
    const x = (W - total) / 2 + i * (cw + gap), y = H * 0.21, ch = 250;
    ctx.save();
    ctx.shadowColor = col; ctx.shadowBlur = 28;
    ctx.strokeStyle = col; ctx.lineWidth = 4;
    rr(ctx, x, y, cw, ch, 26); ctx.stroke();
    ctx.restore();
    const g = ctx.createLinearGradient(x, y, x, y + ch);
    g.addColorStop(0, 'rgba(255,255,255,0.10)');
    g.addColorStop(1, 'rgba(255,255,255,0.02)');
    ctx.fillStyle = g; rr(ctx, x, y, cw, ch, 26); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = '600 22px sans-serif';
    ctx.fillText(label, x + cw / 2, y + 48);
    ctx.fillStyle = col;
    ctx.font = '800 96px sans-serif';
    ctx.fillText(String(val), x + cw / 2, y + 165);
  });

  // match chips streaming in
  for (let i = 0; i < 14; i++) {
    const appear = 0.05 + i * 0.05;
    if (p < appear) continue;
    const k = Math.min((p - appear) / 0.08, 1);
    const col = i % 3;
    const x = W * (0.06 + col * 0.31);
    const y = H * 0.34 + Math.floor(i / 3) * 96 * (1 - Math.pow(1 - k, 3));
    ctx.globalAlpha = k;
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    rr(ctx, x, y, W * 0.27, 76, 14); ctx.fill();
    ctx.fillStyle = '#e9e9ff';
    ctx.font = '700 26px sans-serif';
    ctx.fillText(`${1970 + i}`, x + 20, y + 34);
    ctx.font = '800 30px sans-serif';
    ctx.fillText(`${1 + (i % 4)}–${i % 3}`, x + 110, y + 50);
    ctx.globalAlpha = 1;
  }
}

async function main() {
  const out = '/tmp/t1/spike_1080p.mp4';
  const ff = spawn(FF, ['-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(FPS), '-i', '-',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });

  const t0 = Date.now();
  const total = FPS * SECS;
  for (let f = 0; f < total; f++) {
    drawFrame(f / FPS);
    const buf = canvas.data(); // raw RGBA
    if (!ff.stdin.write(Buffer.from(buf))) {
      await new Promise(r => ff.stdin.once('drain', r));
    }
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
  const ms = Date.now() - t0;
  const sz = fs.statSync(out).size;
  console.log(`rendered ${total} frames @${W}x${H} in ${(ms / 1000).toFixed(2)}s`);
  console.log(`=> ${(total / (ms / 1000)).toFixed(1)} fps, ${(ms / total).toFixed(0)} ms/frame`);
  console.log(`=> 60s video would take ~${((60 * FPS) * ms / total / 1000 / 60).toFixed(1)} min`);
  console.log(`=> ${out}  ${(sz / 1e6).toFixed(2)} MB  (${(sz * 8 / SECS / 1e6).toFixed(1)} Mb/s)`);
}
main();
