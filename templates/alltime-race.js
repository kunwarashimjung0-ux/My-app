'use strict';
/**
 * Template: ALL-TIME RACE
 *
 * Every club that has played in the Premier League, racing up an all-time
 * points table. One frame per completed season: the bars re-order, the years
 * tick past, and the clubs that spent their time in the lower half fall away
 * while the big four grind out a gap.
 *
 * The honest shape of this data is that the top four barely move after 2010 —
 * so the chart does not pretend otherwise. It shows the whole ladder, where
 * the movement actually is, and marks the moment each club was last
 * mathematically out of reach of the summit.
 */

const T = require('../lib/theme');
const D = require('../lib/draw');
const { club, shortDisplay } = require('../lib/clubs');
const { competitionShort } = require('../lib/stats');

const META = {
  id: 'alltime-race',
  name: 'All-time race',
  blurb: 'All 46 Premier League clubs racing up the all-time points table.',
  input: 'none',       // takes no club — it is the whole league
  refs: 'v01 2000-01 → 2025-26',
};

const G = {
  titleY: 214, titleY2: 288, subY: 340,
  cardY: 386, cardH: 108,
  listTop: 588,
  listBottom: 1470,
  barH: 62,
  barGap: 12,
  labelW: 240,          // club short name column
  barX: 420,
  barMaxW: 356,
  ptsX: 1004,
  footY: 1648,
};

/** How many bars are on screen. The rest of the table is below the fold. */
const SLOTS = 12;

function timing(race) {
  const n = race.frames.length;
  const intro = 1.6;
  const step = Math.min(Math.max(11.5 / Math.max(n, 1), 0.34), 0.62);
  const raceStart = intro + 0.7;
  const raceEnd = raceStart + step * Math.max(n - 1, 1);

  return {
    total: Math.ceil(raceEnd + 4.6),
    intro, step, raceStart, raceEnd, n,
    endStart: raceEnd + 1.6,
  };
}

const duration = (race) => timing(race).total;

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

function rgba(hex, a) {
  const [r, g, b] = D.hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

/** Continuous position in the race: 0 = first frame, n-1 = last. */
function headAt(t, tm) {
  return T.clamp((t - tm.raceStart) / tm.step, 0, tm.n - 1);
}

/**
 * Where a club is *right now*, interpolated between the two season frames it is
 * between, and how long it has been there. Ranking is by points, so a club that
 * did not exist yet in a frame simply has no entry and appears later.
 */
function snapshot(race, head) {
  const n = race.frames.length;
  const i = Math.floor(head);
  const f = head - i;
  const a = race.frames[Math.min(i, n - 1)];
  const b = race.frames[Math.min(i + 1, n - 1)];
  const cur = new Map();
  const prev = new Map();

  for (const r of a.ranked) { cur.set(r.team, { ...r }); prev.set(r.team, { ...r }); }
  for (const r of b.ranked) {
    const base = cur.get(r.team);
    if (!base) {
      // a club arriving in this step: it enters with its own points, not zero
      cur.set(r.team, { team: r.team, pts: r.pts, seasons: r.seasons, titles: r.titles, pos: r.pos, isNew: true });
    }
  }

  // interpolate points, then re-rank from the interpolated numbers so the
  // ordering is always internally consistent (never a stale position)
  const out = [];
  for (const [team, entry] of cur) {
    const from = prev.get(team);
    const nextPts = b.ranked.find((r) => r.team === team);
    const pts = from && nextPts ? T.lerp(from.pts, nextPts.pts, f) : entry.pts;
    out.push({ team, pts, seasons: nextPts ? nextPts.seasons : entry.seasons, titles: entry.titles, fromPos: from ? from.pos : null });
  }
  out.sort((x, y) => y.pts - x.pts);
  out.forEach((r, i2) => { r.pos = i2 + 1; });
  return { rows: out, season: a.season, nextSeason: b.season };
}

function draw(ctx, t, race, opts = {}) {
  const tm = timing(race);
  const assets = opts.assets || {};
  background(ctx, t, opts.bg || 'midnight');

  const total = race.final.length;
  const maxPts = race.final[0].pts;

  /* --- headline --- */
  const hp = T.win(t, 0.1, 0.95);
  D.withFade(ctx, hp, T.lerp(-30, 0, T.easeOut(hp)), () => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `800 66px ${T.FONT.black}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText('THE ALL-TIME', T.W / 2, G.titleY);
    ctx.font = `800 66px ${T.FONT.black}`;
    ctx.fillStyle = D.shade('#6cabdd', 0.35);
    ctx.fillText(competitionShort(race.comp), T.W / 2, G.titleY2);

    ctx.font = `600 28px ${T.FONT.semi}`;
    ctx.fillStyle = 'rgba(255,255,255,0.52)';
    ctx.fillText(`${total} CLUBS · ${race.seasons.length} SEASONS · BY POINTS WON`, T.W / 2, G.subY);
  });

  const head = headAt(t, tm);
  const snap = snapshot(race, head);
  const visible = snap.rows.slice(0, SLOTS);

  /* --- live season readout --- */
  const cardAt = tm.raceStart - 0.25;
  const ap = T.win(t, cardAt, cardAt + 0.6);
  if (ap > 0) {
    D.withFade(ctx, T.easeOut(ap), T.lerp(34, 0, T.easeOut(ap)), () => {
      D.card(ctx, 90, G.cardY, T.W - 180, G.cardH, {
        radius: 20,
        fill: 'rgba(255,255,255,0.05)',
        stroke: 'rgba(255,255,255,0.10)',
        lineWidth: 1.4,
      });
      ctx.textBaseline = 'middle';

      ctx.textAlign = 'left';
      ctx.font = `700 20px ${T.FONT.bold}`;
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.fillText('AFTER THE', 124, G.cardY + 34);

      const label = snap.season === snap.nextSeason ? snap.season : snap.season;
      ctx.font = `800 50px ${T.FONT.black}`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, 124, G.cardY + 68);

      // progress through the race
      ctx.textAlign = 'right';
      ctx.font = `700 20px ${T.FONT.bold}`;
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.fillText('SEASON', T.W - 124, G.cardY + 34);

      const pct = head / Math.max(tm.n - 1, 1);
      ctx.font = `800 40px ${T.FONT.black}`;
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillText(`${Math.round(pct * 100)}%`, T.W - 124, G.cardY + 68);

      // progress bar under the card
      const bw = T.W - 248;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      D.roundRect(ctx, 124, G.cardY + G.cardH - 14, bw, 5, 2.5);
      ctx.fill();
      const grad = ctx.createLinearGradient(124, 0, 124 + bw, 0);
      grad.addColorStop(0, '#ff2bd1');
      grad.addColorStop(1, '#00e5ff');
      ctx.fillStyle = grad;
      D.roundRect(ctx, 124, G.cardY + G.cardH - 14, Math.max(bw * pct, 3), 5, 2.5);
      ctx.fill();
    });
  }

  /* --- the ladder --- */
  const rowH = (G.listBottom - G.listTop) / SLOTS;

  // grid lines behind the bars
  D.withFade(ctx, T.win(t, 0.55, 1.25), 0, () => {
    for (let k = 1; k <= 4; k++) {
      const x = G.barX + (G.barMaxW * k) / 4;
      ctx.strokeStyle = 'rgba(255,255,255,0.045)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, G.listTop - 12);
      ctx.lineTo(x, G.listBottom + 16);
      ctx.stroke();
    }
  });

  visible.forEach((row, i) => {
    const y = G.listTop + i * rowH;
    const c = club(row.team);
    const w = Math.max((row.pts / maxPts) * G.barMaxW, 4);

    // staggered entrance
    const inAt = tm.raceStart - 0.5 + i * 0.045;
    const vis = T.clamp((t - inAt) / 0.35);
    if (vis <= 0) return;
    const slide = T.lerp(-26, 0, T.easeOut(vis));

    ctx.save();
    ctx.globalAlpha = T.easeOut(vis);
    ctx.translate(0, slide);

    // rank number
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${i < 3 ? 30 : 25}px ${T.FONT.black}`;
    ctx.fillStyle = i < 3 ? '#ffd447' : 'rgba(255,255,255,0.30)';
    ctx.fillText(String(row.pos), 108, y + G.barH / 2);

    // club short name — sits between the rank number and the bar, never under it
    ctx.textAlign = 'left';
    const nameSize = fitText(ctx, shortDisplay(row.team), 700, 26, G.barX - 152, T.FONT.bold);
    ctx.font = `700 ${nameSize}px ${T.FONT.bold}`;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillText(shortDisplay(row.team), 140, y + G.barH / 2);

    // the bar
    // Some clubs are genuinely near-black (Newcastle #241F20, Wolves #FDB913 is
    // fine but Newcastle vanishes). Lift any dark colour for the bar only, so
    // the chart stays legible without misrepresenting the club.
    const barColour = D.luminance(c.c1) < 0.10 ? D.shade(c.c1, 0.52) : c.c1;
    const barGrad = ctx.createLinearGradient(G.barX, 0, G.barX + w, 0);
    barGrad.addColorStop(0, rgba(barColour, 0.96));
    barGrad.addColorStop(1, rgba(barColour, 0.46));
    ctx.fillStyle = barGrad;
    D.roundRect(ctx, G.barX, y + 6, w, G.barH - 12, 7);
    ctx.fill();

    // a hairline rim keeps dark bars readable against the background
    ctx.strokeStyle = rgba(barColour, 0.5);
    ctx.lineWidth = 1;
    D.roundRect(ctx, G.barX, y + 6, w, G.barH - 12, 7);
    ctx.stroke();

    // a bright cap so the bar edge reads cleanly
    ctx.fillStyle = rgba('#ffffff', 0.18);
    D.roundRect(ctx, G.barX, y + 6, Math.min(w, 5), G.barH - 12, 2.5);
    ctx.fill();

    // titles as small stars on the leader's bar
    if (row.titles > 0) {
      // one trophy per title, capped by the room actually left before the digits
      const startX = G.barX + w + 12;
      ctx.font = `800 27px ${T.FONT.black}`;
      const ptsW = ctx.measureText(String(Math.round(row.pts))).width;
      const TROPHY_H = 26;
      const TROPHY_GAP = TROPHY_H * 0.92;
      const room = Math.max(0, G.ptsX - ptsW - 14 - startX);
      const count = Math.min(row.titles, Math.floor(room / TROPHY_GAP) + 1, 8);
      for (let k = 0; k < count; k++) {
        D.trophy(ctx, startX + k * TROPHY_GAP + TROPHY_H * 0.31, y + G.barH / 2, TROPHY_H, {
          fill: '#ffd447', line: 'rgba(28,18,2,0.6)',
        });
      }
    }

    // points
    ctx.textAlign = 'right';
    ctx.font = `800 27px ${T.FONT.black}`;
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fillText(String(Math.round(row.pts)), G.ptsX, y + G.barH / 2);

    ctx.restore();
  });

  /* --- the leaders called out at the end --- */
  if (t > tm.raceEnd + 0.5) {
    const cp = T.win(t, tm.raceEnd + 0.5, tm.raceEnd + 1.4);
    const champ = race.final[0];
    const cc = club(champ.team);
    D.withFade(ctx, cp, T.lerp(20, 0, T.easeOut(cp)), () => {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 20px ${T.FONT.bold}`;
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.fillText(`MOST POINTS IN ${competitionShort(race.comp)} HISTORY`, T.W / 2, G.listBottom + 36);

      // the champion's badge, ball until a crest is uploaded
      D.badge(ctx, T.W / 2, G.listBottom + 104, 52, cc, {
        image: (opts.assets || {}).crestA || null,
        spin: -Math.PI / 2 + Math.sin(t * 1.1) * 0.2,
      });

      const name = shortDisplay(champ.team).toUpperCase();
      const size = fitText(ctx, name, 800, 46, T.W - 200, T.FONT.black);
      ctx.font = `800 ${size}px ${T.FONT.black}`;
      ctx.fillStyle = cc.c1 === '#FFFFFF' ? '#ffffff' : D.shade(cc.c1, 0.4);
      ctx.fillText(name, T.W / 2, G.listBottom + 182);
    });
  }

  /* --- footer (hidden once the champion card takes the bottom) --- */
  if (t < tm.raceEnd + 0.5) D.withFade(ctx, T.win(t, 1.0, 1.7), 0, () => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 21px ${T.FONT.semi}`;
    ctx.fillStyle = 'rgba(255,255,255,0.24)';
    ctx.fillText(`${(opts.credits && opts.credits.watermark) || 'BALLS OF NEON'} · openfootball · public domain`, T.W / 2, G.footY);
  });
}

module.exports = { META, duration, timing, draw, background, snapshot };
