'use strict';
/**
 * Template: CLUB JOURNEY
 *
 * One club across every season in the data, as a line through the league
 * ladder — position 1 at the top, 24th at the bottom. A comet traces the line
 * left to right; each time it passes a title, promotion or relegation, that
 * event fires and the tally underneath counts up.
 *
 * The line breaks wherever the club was outside the division, so the shape
 * reads honestly: Leicester's yo-yo, City's climb, Portsmouth's fall.
 */

const T = require('../lib/theme');
const D = require('../lib/draw');
const { club, shortDisplay } = require('../lib/clubs');
const { competitionShort, titleLabel } = require('../lib/stats');

const META = {
  id: 'club-journey',
  name: 'Club journey',
  blurb: 'One club, every season, as a line through the league ladder.',
  input: 'single',
  refs: 'v01 Arsenal 2000-01 → 2025-26',
};

const G = {
  crestY: 138, crestR: 54,
  titleY: 252, subY: 300,
  cardY: 344, cardH: 150,
  chartTop: 542, chartBottom: 1240,
  ladderMax: 24,          // deepest division row drawn
  axisY: 1300,            // season labels, below the ladder so they never collide
  tallyY: 1360, tallyH: 146,
  footY: 1640,            // below the tallies; the h2h template uses 1672
};

/** Seasons arrive left to right. Slower for longer careers. */
function timing(j) {
  const n = j.seasons.length;
  const intro = 1.5;
  const step = Math.min(Math.max(12.4 / Math.max(n, 1), 0.34), 0.72);
  const traceStart = intro + 0.8;
  const traceEnd = traceStart + step * Math.max(n - 1, 1);

  return {
    total: Math.ceil(traceEnd + 4.2),
    intro, step, traceStart, traceEnd,
    endStart: traceEnd + 2.0,
    n,
  };
}

const duration = (j, opts = {}) => timing(j).total;

function fitText(ctx, text, weight, size, maxWidth, family) {
  let s = size;
  ctx.font = `${weight} ${s}px ${family}`;
  while (ctx.measureText(text).width > maxWidth && s > 20) {
    s -= 2;
    ctx.font = `${weight} ${s}px ${family}`;
  }
  return s;
}

const shortName = shortDisplay;

/** Background — same visual family as every other Balls of Neon video. */
function background(ctx, t, name) {
  const bg = T.BG[name] || T.BG.midnight;
  const g = ctx.createLinearGradient(0, 0, T.W * 0.55, T.H);
  g.addColorStop(0, bg.a);
  g.addColorStop(0.52, bg.b);
  g.addColorStop(1, bg.c);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, T.W, T.H);

  const drift = Math.sin(t * 0.35) * 46;
  D.glow(ctx, T.W * 0.86 + drift, T.H * 0.12, T.W * 0.95, bg.blob1);
  D.glow(ctx, T.W * 0.1 - drift, T.H * 0.74, T.W * 0.85, bg.blob2);

  const v = ctx.createRadialGradient(T.W / 2, T.H * 0.44, T.W * 0.3, T.W / 2, T.H * 0.44, T.W * 1.1);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, T.W, T.H);
}

/* ------------------------------------------------------------------ chart */

const PAD_L = 108;
const PAD_R = 66;

function xOf(i, n) {
  if (n <= 1) return (T.W - PAD_L - PAD_R) / 2 + PAD_L;
  return PAD_L + (i / (n - 1)) * (T.W - PAD_L - PAD_R);
}

/** Vertical position on the ladder: 1st at the top, `ladderMax` at the bottom. */
function yOf(pos) {
  const p = T.clamp(pos, 1, G.ladderMax);
  return G.chartTop + ((p - 1) / (G.ladderMax - 1)) * (G.chartBottom - G.chartTop);
}

const OUTCOME = {
  champions: { colour: '#ffd447', label: 'TITLE', glyph: 'trophy' },
  promoted: { colour: '#48f0a0', label: 'PROMOTED', glyph: 'up' },
  relegated: { colour: '#ff3b5c', label: 'RELEGATED', glyph: 'down' },
};

/** Montserrat ships no geometric glyphs, so the markers are drawn. */
function glyphPath(ctx, kind, x, y, r) {
  ctx.beginPath();
  if (kind === 'trophy') {
    // handled separately by D.trophy, which draws its own path
    return;
  } else if (kind === 'up') {
    ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.86, y + r * 0.6); ctx.lineTo(x - r * 0.86, y + r * 0.6);
    ctx.closePath();
  } else {
    ctx.moveTo(x, y + r); ctx.lineTo(x + r * 0.86, y - r * 0.6); ctx.lineTo(x - r * 0.86, y - r * 0.6);
    ctx.closePath();
  }
}

/** How far the trace has got, as a continuous season index. */
function headAt(t, tm) {
  const raw = (t - tm.traceStart) / tm.step;
  return T.clamp(raw, 0, tm.n - 1);
}

function drawChart(ctx, t, j, tm, A) {
  const n = j.seasons.length;

  /* --- the ladder grid --- */
  const rowsToDraw = [1, 5, 10, 15, 20, 24].filter((p) => p <= G.ladderMax);
  D.withFade(ctx, T.win(t, 0.5, 1.3), 0, () => {
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const p of rowsToDraw) {
      const y = yOf(p);
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(PAD_L - 18, y);
      ctx.lineTo(T.W - PAD_R + 14, y);
      ctx.stroke();

      ctx.font = `700 24px ${T.FONT.bold}`;
      ctx.fillStyle = 'rgba(255,255,255,0.26)';
      ctx.fillText(`${p}${p === 1 ? 'ST' : p === 2 ? 'ND' : p === 3 ? 'RD' : 'TH'}`, PAD_L - 28, y);
    }
    // the top row is the prize: give it a warm edge
    const y1 = yOf(1);
    const g = ctx.createLinearGradient(0, y1, T.W, y1);
    g.addColorStop(0, 'rgba(255,212,71,0)');
    g.addColorStop(0.35, 'rgba(255,212,71,0.34)');
    g.addColorStop(1, 'rgba(255,212,71,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, y1 - 1, T.W, 2);
  });

  /* --- season ticks --- */
  const head = headAt(t, tm);
  const reveal = T.clamp(head / Math.max(n - 1, 1));
  D.withFade(ctx, T.win(t, 0.6, 1.4), 0, () => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 22px ${T.FONT.semi}`;
    for (let i = 0; i < n; i++) {
      if (i % 5 !== 0 && i !== n - 1) continue;
      if (i / (n - 1) > reveal + 0.001) continue;
      const x = xOf(i, n);
      ctx.fillStyle = 'rgba(255,255,255,0.24)';
      ctx.fillText(j.seasons[i].season.slice(0, 4), x, G.axisY);
    }
  });

  /* --- the path, drawn up to the comet --- */
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  let prev = null;
  for (let i = 0; i < n; i++) {
    const s = j.seasons[i];
    const x = xOf(i, n);
    const y = yOf(s.pos);
    const at = i / Math.max(n - 1, 1);

    if (at > reveal + 1e-6) break;

    if (prev) {
      // a gap in seasons (club outside the data) is a gap in the line
      const contiguous = prev.s.season === s.season || sameIndex(prev.i, i, j);
      if (contiguous) {
        // a soft team-coloured glow under a crisp core, so the trail stays
        // legible right up against the bright comet head
        ctx.strokeStyle = rgba(A.c1, 0.30);
        ctx.lineWidth = 15;
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(x, y);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255,255,255,0.62)';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(x, y);
        ctx.stroke();
      } else {
        // faint dotted bridge so the eye still connects the two eras
        ctx.save();
        ctx.setLineDash([4, 12]);
        ctx.strokeStyle = 'rgba(255,255,255,0.13)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.restore();
      }
    }
    prev = { x, y, s, i };
  }
  ctx.restore();

  /* --- outcome markers --- */
  for (let i = 0; i < n; i++) {
    const s = j.seasons[i];
    // champions from the table, promotions/relegations from the division change
    const kind = s.outcome === 'champions' ? 'champions' : s.movement || s.outcome;
    const o = OUTCOME[kind];
    if (!o) continue;
    const at = i / Math.max(n - 1, 1);
    if (at > reveal + 1e-6) break;
    const x = xOf(i, n);
    const y = yOf(s.pos);
    // fire exactly when the school of the comet reaches it
    const since = (head - i) * tm.step;
    const pop = T.clamp(since / 0.34);
    if (pop <= 0) continue;
    const r = 9 * T.easeOutBack(pop);

    D.glow(ctx, x, y, 46 * pop, rgba(o.colour, 0.5 * pop));
    ctx.beginPath();
    ctx.arc(x, y, Math.max(r, 0.1), 0, Math.PI * 2);
    ctx.fillStyle = o.colour;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(10,8,22,0.9)';
    ctx.stroke();

    D.withFade(ctx, T.clamp((since - 0.05) / 0.4), 0, () => {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 20px ${T.FONT.xbold}`;
      ctx.fillStyle = o.colour;
      const above = y > G.chartTop + 60;
      const gy = above ? y - 40 : y + 42;
      if (o.glyph === 'trophy') {
        D.trophy(ctx, x, gy, 32, { fill: '#ffd447', line: 'rgba(28,18,2,0.62)' });
      } else {
        glyphPath(ctx, o.glyph, x, gy, 13);
        ctx.fillStyle = o.colour;
        ctx.fill();
      }
    });
  }

  /* --- the comet --- */
  const ci = Math.floor(head);
  const cf = head - ci;
  const c0 = j.seasons[Math.min(ci, n - 1)];
  const c1 = j.seasons[Math.min(ci + 1, n - 1)];
  const cx = T.lerp(xOf(ci, n), xOf(Math.min(ci + 1, n - 1), n), cf);
  const cy = T.lerp(yOf(c0.pos), yOf(c1.pos), cf);

  if (t >= tm.traceStart) {
    D.glow(ctx, cx, cy, 96, rgba(A.c1, 0.5));
    D.glow(ctx, cx, cy, 46, rgba('#ffffff', 0.28));
    ctx.beginPath();
    ctx.arc(cx, cy, 13, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, 21, 0, Math.PI * 2);
    ctx.strokeStyle = rgba(A.c1, 0.85);
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  return { head, cx, cy, c0 };
}

/** Are seasons i and j adjacent entries with no missing season between them? */
function sameIndex(i, k, j) {
  if (k !== i + 1) return true;
  const a = j.seasons[i].season;
  const b = j.seasons[k].season;
  const ya = parseInt(a.slice(0, 4), 10);
  const yb = parseInt(b.slice(0, 4), 10);
  return yb - ya <= 1;
}

function rgba(hex, a) {
  const [r, g, b] = D.hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

/* ------------------------------------------------------------------ scene */

function draw(ctx, t, j, opts = {}) {
  const A = club(j.team);
  const assets = opts.assets || {};
  const tm = timing(j);

  background(ctx, t, opts.bg || 'midnight');

  const n = j.seasons.length;

  /* --- crest + name --- */
  const cp = T.win(t, 0.05, 0.85);
  D.withFade(ctx, T.clamp(cp * 1.5), 0, () => {
    D.badge(ctx, T.W / 2, G.crestY, G.crestR, A, { image: assets.crestA || null });
  });

  const hp = T.win(t, 0.25, 1.0);
  D.withFade(ctx, hp, T.lerp(-30, 0, T.easeOut(hp)), () => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const line = shortName(j.team).toUpperCase();
    const size = fitText(ctx, line, 800, 64, T.W - 140, T.FONT.black);
    ctx.font = `800 ${size}px ${T.FONT.black}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(line, T.W / 2, G.titleY);

    ctx.font = `600 28px ${T.FONT.semi}`;
    ctx.fillStyle = 'rgba(255,255,255,0.52)';
    ctx.fillText(`${n} SEASONS · ${j.first} → ${j.last}`, T.W / 2, G.subY);
  });

  /* --- the live season readout --- */
  const chart = drawChart(ctx, t, j, tm, A);
  const cur = j.seasons[Math.min(Math.round(chart.head), n - 1)];

  const cardAt = tm.traceStart - 0.15;
  const ap = T.win(t, cardAt, cardAt + 0.55);
  if (ap > 0) {
    const x0 = 90;
    const w = T.W - 180;
    D.withFade(ctx, T.easeOut(ap), T.lerp(40, 0, T.easeOut(ap)), () => {
      D.card(ctx, x0, G.cardY, w, G.cardH, {
        radius: 22,
        fill: 'rgba(255,255,255,0.055)',
        stroke: rgba(A.c1, 0.34),
        lineWidth: 1.6,
      });

      // season label, left
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = `700 26px ${T.FONT.bold}`;
      ctx.fillStyle = 'rgba(255,255,255,0.44)';
      ctx.fillText(cur.season, x0 + 34, G.cardY + 46);
      const div = competitionShort(cur.comp);
      ctx.font = `600 20px ${T.FONT.semi}`;
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillText(div, x0 + 34, G.cardY + 76);
      ctx.font = `600 20px ${T.FONT.semi}`;
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillText(`${cur.pts} PTS · ${cur.w}W ${cur.d}D ${cur.l}L`, x0 + 34, G.cardY + 108);

      // finishing position, right — the headline number
      const o = OUTCOME[cur.outcome];
      ctx.textAlign = 'right';
      ctx.font = `800 14px ${T.FONT.bold}`;
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.fillText('FINISHED', x0 + w - 34, G.cardY + 40);

      ctx.textAlign = 'right';
      const posTxt = `${cur.pos}`;
      ctx.font = `800 76px ${T.FONT.black}`;
      const pw = ctx.measureText(posTxt).width;
      ctx.fillStyle = o ? o.colour : '#ffffff';
      ctx.fillText(posTxt, x0 + w - 96, G.cardY + 88);

      ctx.font = `800 24px ${T.FONT.bold}`;
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.fillText(`${ord(cur.pos)}`, x0 + w - 34, G.cardY + 96);

      ctx.font = `600 19px ${T.FONT.semi}`;
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.fillText(`OF ${cur.size}`, x0 + w - 34, G.cardY + 126);
    });
  }

  /* --- the three tallies --- */
  drawTallies(ctx, t, j, tm, A);

  /* --- footer --- */
  D.withFade(ctx, T.win(t, tm.traceEnd + 0.4, tm.traceEnd + 1.2), 0, () => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 22px ${T.FONT.semi}`;
    ctx.fillStyle = 'rgba(255,255,255,0.26)';
    ctx.fillText(`${opts.credits && opts.credits.watermark || 'BALLS OF NEON'} · openfootball · public domain`, T.W / 2, G.footY);
  });
}

function ord(p) {
  if (p === 1) return 'ST';
  if (p === 2) return 'ND';
  if (p === 3) return 'RD';
  return 'TH';
}

function drawTallies(ctx, t, j, tm, A) {
  const items = [
    { key: 'titles', label: titleLabel(j.comp), colour: '#ffd447' },
    { key: 'promotions', label: 'PROMOTED', colour: '#48f0a0' },
    { key: 'relegations', label: 'RELEGATED', colour: '#ff3b5c' },
  ].filter((it) => j.comp !== 'ucl' || it.key === 'titles');

  // count up as the comet passes each event
  const n = j.seasons.length;
  const head = headAt(t, tm);
  const reachedTitle = () => {
    let v = 0;
    for (let i = 0; i < n; i++) {
      const x = j.seasons[i];
      // count only the top flight (or the cup) as a title: a Championship win
      // is a division title, not the trophy this video is counting
      const topTier = x.comp === 'pl' || x.comp === 'liga' || x.comp === 'seriea'
        || x.comp === 'bundesliga' || x.comp === 'ligue1' || x.comp === 'ucl';
      if (x.outcome !== 'champions' || !topTier || head < i) continue;
      v++;
    }
    return v;
  };
  const reachedMovement = (kind) => {
    let v = 0;
    for (let i = 0; i < n; i++) {
      if (j.seasons[i].movement !== kind || head < i) continue;
      v++;
    }
    return v;
  };

  const gap = 22;
  // a cup journey reports one tally, not three: size the row to what is drawn
  const cols = Math.max(items.length, 1);
  const w = (T.W - 180 - gap * (cols - 1)) / cols;

  items.forEach((item, i) => {
    const value = item.key === 'titles' ? reachedTitle()
      : item.key === 'promotions' ? reachedMovement('promoted')
      : reachedMovement('relegated');

    const x = 90 + i * (w + gap);
    const ap = T.win(t, tm.traceStart - 0.2 + i * 0.08, tm.traceStart + 0.3 + i * 0.08);
    if (ap <= 0) return;

    D.withFade(ctx, T.easeOut(ap), T.lerp(30, 0, T.easeOut(ap)), () => {
      D.card(ctx, x, G.tallyY, w, G.tallyH, {
        radius: 20,
        fill: 'rgba(255,255,255,0.045)',
        stroke: rgba(item.colour, 0.24),
        lineWidth: 1.4,
      });
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      D.counterRise(ctx, x + w / 2, G.tallyY + 62, value, {
        size: 54, colour: item.colour, t, font: T.FONT.black, changedAt: 0,
      });

      ctx.textAlign = 'center';
      ctx.font = `700 17px ${T.FONT.bold}`;
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.fillText(item.label, x + w / 2, G.tallyY + 118);
    });
  });
}

module.exports = { META, duration, timing, draw, background, shortName };
