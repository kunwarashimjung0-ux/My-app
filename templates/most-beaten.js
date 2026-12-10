'use strict';
/**
 * Template: MOST BEATEN
 *
 * One club, every opponent it has beaten, as a ladder that unlocks from the
 * bottom up. Tier one is #1 to #9 — nine rows, nine numbers — and the biggest
 * one is withheld: the row builds to the last digit, the number falls out of the
 * card, and a "CHECK THE PINNED COMMENT" bar takes its place.
 *
 * Tier two is everything below the top nine, grouped by how many wins they took:
 * opponents you have beaten more than 20 times, then 10+, then everyone else.
 * That is the honest way to show forty-five opponents without printing forty-
 * five numbers a viewer cannot read.
 *
 * Why a withheld number rather than just printing it: it is what the reference
 * video does, and it is the difference between a stat card and a video that
 * makes you comment. The data is real either way.
 */

const T = require('../lib/theme');
const D = require('../lib/draw');
const { club, shortDisplay } = require('../lib/clubs');
const { competitionName } = require('../lib/stats');

const META = {
  id: 'most-beaten',
  name: 'Most beaten',
  blurb: 'Who one club has beaten the most — top nine revealed, the leader withheld.',
  input: 'single',
  dataset: 'beaten',    // one club's record against every opponent
  refs: 'v05 Arsenal\'s most beaten teams',
};

const G = {
  crestY: 132, crestR: 52,
  titleY: 246, subY: 294,
  kickerY: 330,
  rowTop: 386,
  rowH: 104,
  rowGap: 14,
  revealBar: 438,         // centre of the #1 row — the bar covers it exactly
  footY: 1856,
};

const VISIBLE = 9;        // tier one: the nine biggest

function timing(b) {
  const rows = Math.min(VISIBLE, b.ladder.length);
  return {
    intro: 1.4,
    step: 0.92,             // one row unlocks every 0.92 s, bottom up
    rows,
    revealAt: 1.4 + rows * 1.05 + 0.35,
    tierAt: null,           // filled below
    endAt: null,            // filled below
    total: 0,               // filled below
  };
}

/** The ladder timing depends on the row count, so it is computed once. */
function timingFor(b) {
  const t = timing(b);
  t.revealAt = t.intro + t.rows * t.step + 0.3;
  t.tierAt = t.revealAt + 2.6;
  t.endAt = t.tierAt + 4.4;
  t.total = Math.ceil(t.endAt + 3.4);
  return t;
}

const duration = (b) => timingFor(b).total;

function fitText(ctx, text, weight, size, maxWidth, family) {
  let s = size;
  ctx.font = `${weight} ${s}px ${family}`;
  while (ctx.measureText(text).width > maxWidth && s > 18) {
    s -= 2;
    ctx.font = `${weight} ${s}px ${family}`;
  }
  return s;
}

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

function yOfRow(i) {
  return G.rowTop + i * (G.rowH + G.rowGap) + G.rowH / 2;
}

/* ------------------------------------------------------------------ rows */

/**
 * One ladder row. `unlock` is 0..1 — the card slides in and the name types out,
 * then the number counts up. The reference reveals rows one at a time rather
 * than dumping the list, which is what gives the video its rhythm.
 */
function drawRow(ctx, t, row, rank, unlock, A, opts = {}) {
  if (unlock <= 0) return;
  const c = club(row.team);
  const y = yOfRow(rank);
  const slide = T.lerp(46, 0, T.easeOut(unlock));
  const alpha = T.clamp(unlock * 1.6);
  const isWithheld = !!opts.withheld;
  const isLeader = rank === 0;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(0, slide);

  // plate — the top row is wider and warmer than the rest
  const inset = isLeader ? 44 : 64;
  const h = G.rowH + (isLeader ? 12 : 0);
  const yy = y - h / 2;
  const grad = ctx.createLinearGradient(inset, 0, T.W - inset, 0);
  grad.addColorStop(0, isLeader ? 'rgba(255,212,71,0.16)' : 'rgba(255,255,255,0.055)');
  grad.addColorStop(1, isLeader ? 'rgba(255,212,71,0.05)' : 'rgba(255,255,255,0.02)');
  ctx.fillStyle = grad;
  D.roundRect(ctx, inset, yy, T.W - inset * 2, h, 16);
  ctx.fill();

  if (isLeader) {
    ctx.strokeStyle = 'rgba(255,212,71,0.42)';
    ctx.lineWidth = 1.6;
    D.roundRect(ctx, inset, yy, T.W - inset * 2, h, 16);
    ctx.stroke();
  }

  // badge
  const bx = inset + 58;
  D.badge(ctx, bx, y, isLeader ? 30 : 26, c, {
    image: (opts.assets || {})[`crest_${row.team.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`] || null,
    glow: isLeader ? 1 : 0.5,
    spin: -Math.PI / 2,
  });

  // name
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const nm = shortDisplay(row.team).toUpperCase();
  const nameSize = fitText(ctx, nm, isLeader ? 800 : 700, isLeader ? 34 : 30, 430, isLeader ? T.FONT.black : T.FONT.bold);
  ctx.font = `${isLeader ? 800 : 700} ${nameSize}px ${isLeader ? T.FONT.black : T.FONT.bold}`;
  ctx.fillStyle = isLeader ? '#ffffff' : 'rgba(255,255,255,0.9)';
  ctx.fillText(nm, bx + 52, y - 8);

  // W / D / L under the name, so the row is a record and not just a number
  ctx.font = `600 20px ${T.FONT.semi}`;
  ctx.fillStyle = 'rgba(255,255,255,0.34)';
  ctx.fillText(`${row.wins}W · ${row.draws}D · ${row.loses}L`, bx + 52, y + 22);

  // the number
  ctx.textAlign = 'right';
  if (isWithheld) {
    // counts up to the last digit, then the bar takes over
    ctx.font = `800 ${isLeader ? 54 : 44}px ${T.FONT.black}`;
    ctx.fillStyle = '#ffd447';
    const shown = Math.round(row.wins * T.clamp(opts.countP));
    ctx.fillText(String(shown), T.W - inset - 26, y + 2);
  } else {
    D.counter(ctx, T.W - inset - 26, y + 2, row.wins, {
      size: isLeader ? 54 : 44,
      colour: isLeader ? '#ffd447' : 'rgba(255,255,255,0.82)',
      t, changedAt: opts.at || 0, font: T.FONT.black, align: 'right',
    });
  }

  ctx.restore();
}

/** Draw only the "and the rest" tier, grouped by win count band. */
function drawTiers(ctx, t, b, tm) {
  const p = T.win(t, tm.tierAt, tm.tierAt + 0.9);
  if (p <= 0) return;
  const rest = b.ladder.slice(VISIBLE);
  const bands = [
    { min: 20, label: 'BEATEN MORE THAN 20 TIMES', colour: '#ff2bd1' },
    { min: 10, label: '10 TO 20 TIMES', colour: '#00e5ff' },
    { min: 1, label: 'ONCE OR TWICE', colour: 'rgba(255,255,255,0.4)', max: 2 },
  ];

  const grouped = bands.map((band) => ({
    ...band,
    teams: rest.filter((r) => r.wins >= band.min && (band.max == null || r.wins <= band.max)),
  })).filter((g) => g.teams.length);

  D.withFade(ctx, p, T.lerp(24, 0, T.easeOut(p)), () => {
    // measure the block first, then centre it in the frame so the scene never
    // sits high or low depending on how many bands this club has
    const c = club(b.team);
    const HDR = 58 * 2 + 40 + 56 + 62;         // badge, gap, headline, subline
    let stack = 0;
    for (const g of grouped) {
      const names = g.teams.map((r) => shortDisplay(r.team)).join('  ·  ');
      const lines = D.wrap(ctx, names, T.W - 200).slice(0, 4).length;
      stack += 92 + lines * 38 + 40;
    }
    stack += 110;                               // closer
    const top = Math.max(200, (T.H - (HDR + stack)) / 2 + 40);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    D.badge(ctx, T.W / 2, top + 58, 58, c, { image: null });
    ctx.font = `800 56px ${T.FONT.black}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText('AND THE REST', T.W / 2, top + 176);
    ctx.font = `600 25px ${T.FONT.semi}`;
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillText('every other opponent, by how often they were beaten', T.W / 2, top + 226);

    // bands, each one a card so the eye separates them at a glance
    let y = top + HDR + 10;
    for (const g of grouped) {
      const names = g.teams.map((r) => shortDisplay(r.team)).join('  ·  ');
      const wrapped = D.wrap(ctx, names, T.W - 200).slice(0, 4);
      ctx.font = `600 26px ${T.FONT.semi}`;
      ctx.textAlign = 'center';
      const h = 92 + wrapped.length * 38;
      D.card(ctx, 60, y, T.W - 120, h, {
        radius: 20,
        fill: 'rgba(255,255,255,0.05)',
        stroke: g.colour.replace(/rgba?\(([^)]+)\)/, 'rgba($1,0.28)'),
        lineWidth: 1.4,
      });
      ctx.font = `800 24px ${T.FONT.bold}`;
      ctx.fillStyle = g.colour;
      ctx.fillText(g.label, T.W / 2, y + 34);
      ctx.font = `600 26px ${T.FONT.semi}`;
      ctx.fillStyle = 'rgba(255,255,255,0.78)';
      wrapped.forEach((line, i) => ctx.fillText(line, T.W / 2, y + 76 + i * 38));
      y += h + 40;
    }

    // closer
    ctx.font = `800 26px ${T.FONT.black}`;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText(
      `${b.opponentCount} OPPONENTS  ·  ${b.total} WINS  ·  ${b.played} MATCHES`,
      T.W / 2, y + 52,
    );
    ctx.font = `600 22px ${T.FONT.semi}`;
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    ctx.fillText(`${b.comp ? competitionName(b.comp) : 'All competitions'} only · every season in the data`, T.W / 2, y + 92);
  });
}

/** The pinned-comment bar that grows over the withheld number. */
function drawWithheld(ctx, t, b, tm, opts) {
  const p = T.win(t, tm.revealAt, tm.revealAt + 0.55);
  if (p <= 0) return;
  const leader = b.leader;
  const label = opts.credits && opts.credits.pinText ? opts.credits.pinText : 'WHO IS #1?  CHECK THE PINNED COMMENT';

  D.withFade(ctx, T.easeOut(p), 0, () => {
    ctx.save();
    ctx.beginPath();
    const w = T.W - 80;
    const h = 128;
    const x = 40;
    const y = G.revealBar - h / 2;
    D.roundRect(ctx, x, y, w * T.easeOut(p), h, 18);
    ctx.clip();

    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, '#ff2bd1');
    g.addColorStop(1, '#7c4dff');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 30px ${T.FONT.black}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, T.W / 2, y + h / 2 - 8);

    ctx.font = `600 20px ${T.FONT.semi}`;
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.fillText(`the number that takes top spot is in the comments`, T.W / 2, y + h / 2 + 28);
    ctx.restore();
  });
}

/* ------------------------------------------------------------------- draw */

function draw(ctx, t, b, opts = {}) {
  const A = club(b.team);
  const tm = timingFor(b);
  const assets = opts.assets || {};

  background(ctx, t, opts.bg || 'midnight');

  /* --- who we are talking about --- */
  const cp = T.win(t, 0.05, 0.85);
  D.withFade(ctx, T.clamp(cp * 1.5), 0, () => {
    D.badge(ctx, T.W / 2, G.crestY, G.crestR, A, { image: assets.crestA || null });
  });

  const hp = T.win(t, 0.25, 1.0);
  D.withFade(ctx, hp, T.lerp(-30, 0, T.easeOut(hp)), () => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const line = shortDisplay(b.team).toUpperCase();
    const size = fitText(ctx, line, 800, 58, T.W - 140, T.FONT.black);
    ctx.font = `800 ${size}px ${T.FONT.black}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(line, T.W / 2, G.titleY);

    ctx.font = `600 25px ${T.FONT.semi}`;
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillText(
      `${b.comp ? competitionName(b.comp).toUpperCase() : 'ALL COMPETITIONS'} · ${b.total} WINS · ${b.opponentCount} OPPONENTS`,
      T.W / 2, G.subY,
    );
  });

  /* --- tier one, unlocked bottom up --- */
  const shown = Math.min(VISIBLE, b.ladder.length);
  const kp = T.win(t, 0.7, 1.4);
  D.withFade(ctx, kp, 0, () => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 21px ${T.FONT.bold}`;
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    ctx.fillText(`MOST BEATEN  ·  TOP ${shown}`, T.W / 2, G.kickerY);
  });

  for (let rank = shown - 1; rank >= 0; rank--) {
    const row = b.ladder[rank];
    // bottom row first: rank shown-1 unlocks at intro, rank 0 last
    const at = tm.intro + (shown - 1 - rank) * tm.step;
    const unlock = T.win(t, at, at + 0.42);
    const isTop = rank === 0 && b.ladder.length > 1;
    drawRow(ctx, t, row, rank, unlock, A, {
      withheld: isTop,
      countP: T.win(t, at + 0.1, tm.revealAt - 0.15),
      assets,
      at,
    });
  }

  /* --- the withheld leader --- */
  drawWithheld(ctx, t, b, tm, opts);

  /* --- and the rest: a clean scene, drawn opaque on its own background so the
         ladder and the tier list can never bleed into each other --- */
  if (t >= tm.tierAt) {
    background(ctx, t, opts.bg || 'midnight');
    drawTiers(ctx, t, b, tm);
  }

  /* --- footer --- */
  D.withFade(ctx, T.win(t, 1.0, 1.7), 0, () => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 20px ${T.FONT.semi}`;
    ctx.fillStyle = 'rgba(255,255,255,0.24)';
    ctx.fillText(
      `${(opts.credits && opts.credits.watermark) || 'BALLS OF NEON'} · league games only · openfootball · public domain`,
      T.W / 2, G.footY,
    );
  });
}

module.exports = { META, duration, timing: timingFor, draw, background };
