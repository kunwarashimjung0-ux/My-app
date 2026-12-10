'use strict';
/**
 * Template: GOAL RACE  (reference v08 — El Clásico goals)
 *
 * Two clubs' goal totals climb together while every scoreline in the fixture's
 * history streams past underneath. v08's distinguishing move is that it reports
 * RESULTS as well as goals: a W/D/L ladder ticks up alongside the totals, so the
 * video answers "who has scored more" AND "who has won more".
 *
 * Deliberately NOT a copy of v08's 92.8 s runtime: that ran well past the
 * Shorts sweet spot (~25-60 s) and the report flagged it. This one is built to
 * land around 40 s regardless of fixture size.
 *
 * The header states the real window ("2012-13 -> 2025-26") because the data
 * only goes back so far. v08 claimed ~100 years of history; this must never
 * imply a span it does not have.
 */

const T = require('../lib/theme');
const D = require('../lib/draw');
const { club, shortDisplay } = require('../lib/clubs');
const { competitionShort } = require('../lib/stats');

const META = {
  id: 'goal-race',
  name: 'Goal race',
  blurb: 'Two clubs\u2019 goal totals race each other, with the win-draw-loss ladder alongside.',
  input: 'pair',
  refs: 'v08 Real Madrid vs Barcelona goals',
  // what the file says about itself: the real window, not a century of history
  describe: (st) => ({
    title: `${st.a} v ${st.b} - ${st.aGoals}-${st.bGoals} in goals`,
    description: `Every ${st.a} v ${st.b} meeting from ${st.firstYear} to ${st.lastYear}, `
      + `${st.totalMatches} games, racing goal totals (${st.aGoals}-${st.bGoals})`,
  }),
};

// Laid out for 1920px of height with no dead band: crest, title, the two bars,
// the goal numbers, the W/D/L ladder, then the scoreline chips. Measured rather
// than guessed — the first pass left ~200px of empty space below the ladder.
const G = {
  crestY: 104, crestR: 46,
  titleY: 212,
  subY: 258,
  barTop: 330,
  barH: 540,
  barW: 104,
  railGap: 290,
  scoreY: 962,
  labelY: 1018,
  ladderY: 1090,
  ladderH: 150,
  chipsY: 1308,        // two rows of 46px + 10px gap ends at 1430
  verdictY: 1508,      // below the chips, never on top of them
  verdictSubY: 1554,
  questionY: 1676,
  footY: 1790,
};

/**
 * One aim: 32 s, whatever the fixture size.
 *
 * v08 ran 92.8 s and the report flagged that it drifts well past the Shorts
 * sweet spot; the race also finishes around 18 s, so a longer total just held a
 * static card. 32 s keeps the reveal close behind the last scoreline.
 */
const TARGET = 32;

function timing(st, opts = {}) {
  const n = Math.max(st.totalMatches, 1);
  const intro = 2.4;
  // every meeting advances the race; the pace slows a touch as it nears the end
  const race = Math.min(26, 8 + n * 0.42);
  const raceStart = intro;
  const raceEnd = raceStart + race;
  // The ladder runs WITH the race, not after it. Sequencing it afterwards left
  // a large dead area in the middle of the frame for the whole race.
  const ladderStart = raceStart;
  const ladderEnd = raceEnd;
  const finalStart = raceEnd + 0.5;
  return {
    total: TARGET,
    intro, raceStart, raceEnd, race, ladderStart, ladderEnd, finalStart,
    n,
  };
}

const duration = (st, opts = {}) => timing(st, opts).total;

/* ---------------------------------------------------------------- helpers */

function fitText(ctx, text, weight, size, maxWidth, family) {
  let s = size;
  ctx.font = `${weight} ${s}px ${family}`;
  while (ctx.measureText(text).width > maxWidth && s > 16) {
    s -= 1;
    ctx.font = `${weight} ${s}px ${family}`;
  }
  return s;
}

function rgba(hex, a) {
  const [r, g, b] = D.hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

/**
 * How many of the meetings have been played out by time t.
 *
 * Chips arrive in the same order as the race, so this single number drives the
 * chips, the totals AND the W/D/L ladder — they can never disagree.
 */
function progress(st, tm, t) {
  if (t <= tm.raceStart) return 0;
  if (t >= tm.raceEnd) return tm.n;
  const k = (t - tm.raceStart) / tm.race;
  return Math.min(tm.n, Math.floor(k * tm.n));
}

/** Running totals after `played` meetings. */
function totalsAfter(st, played) {
  let aGoals = 0, bGoals = 0, aw = 0, dr = 0, bw = 0;
  for (let i = 0; i < played; i++) {
    const c = st.chips[i];
    if (!c) break;
    aGoals += c.aScore;
    bGoals += c.bScore;
    if (c.result === 'a') aw++;
    else if (c.result === 'd') dr++;
    else bw++;
  }
  return { aGoals, bGoals, aw, dr, bw };
}

/* ------------------------------------------------------------------- draw */

function draw(ctx, t, st, opts = {}) {
  const tm = timing(st, opts);
  const bgName = opts.bg || 'midnight';
  const bg = T.BG[bgName] || T.BG.midnight;

  // background
  const g = ctx.createLinearGradient(0, 0, T.W * 0.55, T.H);
  g.addColorStop(0, bg.a);
  g.addColorStop(0.52, bg.b);
  g.addColorStop(1, bg.c);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, T.W, T.H);

  const ca = club(st.a);
  const cb = club(st.b);
  const played = progress(st, tm, t);
  const live = totalsAfter(st, played);
  const done = played >= tm.n;

  /* ---------------- header ---------------- */
  const hp = T.win(t, 0.1, 0.9);
  D.withFade(ctx, hp, T.lerp(-18, 0, T.easeOut(hp)), () => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // two crest badges, facing each other
    D.badge(ctx, T.W / 2 - 148, G.crestY, G.crestR, ca, {
      image: opts.assets && opts.assets[st.a] && opts.assets[st.a].crest,
      spin: -Math.PI / 2,
    });
    D.badge(ctx, T.W / 2 + 148, G.crestY, G.crestR, cb, {
      image: opts.assets && opts.assets[st.b] && opts.assets[st.b].crest,
      spin: -Math.PI / 2,
    });

    ctx.font = `800 34px ${T.FONT.black}`;
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillText('VS', T.W / 2, G.crestY);

    ctx.font = `800 62px ${T.FONT.black}`;
    ctx.fillStyle = '#ffffff';
    const title = `${shortDisplay(st.a).toUpperCase()} v ${shortDisplay(st.b).toUpperCase()}`;
    ctx.font = `800 ${fitText(ctx, title, 800, 62, T.W - 120, T.FONT.black)}px ${T.FONT.black}`;
    ctx.fillText(title, T.W / 2, G.titleY);

    // the honest window, plus where the goals come from
    const span = st.firstYear === st.lastYear ? `${st.firstYear}` : `${st.firstYear}\u2013${String(st.lastYear).slice(2)}`;
    ctx.font = `600 25px ${T.FONT.semi}`;
    ctx.fillStyle = 'rgba(255,255,255,0.46)';
    ctx.fillText(
      `${competitionShort(st.comps && st.comps[0])} \u00b7 ${st.totalMatches} MEETINGS \u00b7 ${span}`,
      T.W / 2, G.subY,
    );
  });

  /* ---------------- the twin goal race ---------------- */
  const maxGoals = Math.max(st.aGoals, st.bGoals, 1);
  const topOf = (v) => G.barTop + G.barH * (1 - v / maxGoals);
  const xa = T.W / 2 - G.railGap / 2 - G.barW / 2;
  const xb = T.W / 2 + G.railGap / 2 - G.barW / 2;

  const rail = (x) => {
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    D.roundRect(ctx, x, G.barTop, G.barW, G.barH, G.barW / 2);
    ctx.fill();
  };
  rail(xa); rail(xb);

  const bar = (x, value, colour, reveal) => {
    const h = (G.barH * value) / maxGoals * reveal;
    if (h < 2) return;
    const y = G.barTop + G.barH - h;
    const grd = ctx.createLinearGradient(0, G.barTop + G.barH, 0, G.barTop);
    grd.addColorStop(0, rgba(colour, 0.28));
    grd.addColorStop(1, colour);
    ctx.fillStyle = grd;
    D.roundRect(ctx, x, y, G.barW, Math.max(h, G.barW / 2), G.barW / 2);
    ctx.fill();
    // a hot cap so the growing edge reads on a phone. The radius must track the
    // bar, or a short bar gets a tall haze above it that looks like a ghost fill.
    D.glow(ctx, x + G.barW / 2, y, Math.min(120, 40 + h * 0.35), rgba(colour, 0.4));
  };

  const reveal = T.easeOut(T.clamp((t - tm.raceStart) / Math.max(tm.raceEnd - tm.raceStart, 0.001)));
  bar(xa, live.aGoals, ca.c1, reveal);
  bar(xb, live.bGoals, cb.c1, reveal);

  /* ---------------- the numbers ---------------- */
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const scoreSize = 96;
  const drawSide = (x, value, colour, label, isLeader) => {
    ctx.font = `800 ${scoreSize}px ${T.FONT.black}`;
    ctx.fillStyle = isLeader && done ? '#ffd447' : '#ffffff';
    ctx.fillText(String(value), x, G.scoreY);
    ctx.font = `700 22px ${T.FONT.bold}`;
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fillText(label, x, G.labelY);
  };
  const aLead = live.aGoals > live.bGoals;
  const bLead = live.bGoals > live.aGoals;
  drawSide(T.W / 2 - G.railGap / 2, live.aGoals, ca.c1, 'GOALS', aLead);
  drawSide(T.W / 2 + G.railGap / 2, live.bGoals, cb.c1, 'GOALS', bLead);

  /* ---------------- the W/D/L ladder ---------------- */
  // driven by the same `played` count as the totals and chips — one source of
  // truth, so the ladder can never disagree with the bar
  const lp = T.clamp(t <= tm.raceStart ? 0 : played / Math.max(tm.n, 1));
  const lw = T.W - 180;
  const x0 = 90;
  const cellW = lw / 3;
  const cells = [
    { key: 'w', label: 'WINS', value: live.aw, colour: ca.c1 },
    { key: 'd', label: 'DRAWS', value: live.dr, colour: '#ffd447' },
    { key: 'l', label: 'WINS', value: live.bw, colour: cb.c1 },
  ];
  cells.forEach((c, i) => {
    const ap = T.easeOut(T.clamp(lp * 3 - i * 0.5));
    if (ap <= 0) return;
    const cx = x0 + cellW * (i + 0.5);
    ctx.save();
    ctx.globalAlpha = ap;
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    D.roundRect(ctx, x0 + cellW * i + 8, G.ladderY, cellW - 16, G.ladderH, 18);
    ctx.fill();
    ctx.font = `800 46px ${T.FONT.black}`;
    ctx.fillStyle = c.colour;
    ctx.fillText(String(c.value), cx, G.ladderY + 46);
    ctx.font = `700 17px ${T.FONT.bold}`;
    ctx.fillStyle = 'rgba(255,255,255,0.36)';
    ctx.fillText(c.label, cx, G.ladderY + 94);
    ctx.restore();
  });

  /* ---------------- the scoreline chips ---------------- */
  // the last few meetings stream past, newest last, so the race has a texture
  const chipW = 120, chipH = 46, chipGap = 10;
  const perRow = 5;
  const startIdx = Math.max(0, played - perRow * 2);
  const recent = (st.chips || []).slice(startIdx, played);
  recent.forEach((c, i) => {
    const row = Math.floor(i / perRow);
    const col = i % perRow;
    const x = T.W / 2 - (perRow * (chipW + chipGap) - chipGap) / 2 + col * (chipW + chipGap);
    const y = G.chipsY + row * (chipH + chipGap);
    // colour the chip by which CLUB won it, so a reader can scan the rows.
    // Using a fixed palette made every Real Madrid win look like a draw.
    const who = c.result === 'a' ? ca : c.result === 'b' ? cb : null;
    const col3 = who ? who.c1 : '#ffd447';
    // a stronger border: at 14% fill the winner was only readable on a good
    // screen, and the whole point of the row is scanning WHO won each game
    ctx.fillStyle = rgba(col3, 0.2);
    D.roundRect(ctx, x, y, chipW, chipH, 10);
    ctx.fill();
    ctx.strokeStyle = rgba(col3, 0.85);
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.font = `700 20px ${T.FONT.bold}`;
    ctx.fillStyle = who ? '#ffffff' : 'rgba(255,255,255,0.72)';
    ctx.fillText(c.label.replace('\u2013', '-'), x + chipW / 2, y + chipH / 2);
  });

  /* ---------------- the verdict ---------------- */
  if (t >= tm.finalStart) {
    const p = T.easeOut(T.clamp((t - tm.finalStart) / 0.8));
    ctx.save();
    ctx.globalAlpha = p;
    const diff = st.aGoals - st.bGoals;
    const leadClub = diff > 0 ? st.a : diff < 0 ? st.b : null;
    const verdict = diff === 0
      ? 'ALL SQUARE ON GOALS'
      : `${shortDisplay(leadClub).toUpperCase()} +${Math.abs(diff)} GOALS`;
    ctx.font = `800 34px ${T.FONT.black}`;
    const size = fitText(ctx, verdict, 800, 34, T.W - 140, T.FONT.black);
    ctx.font = `800 ${size}px ${T.FONT.black}`;
    ctx.fillStyle = '#ffd447';
    ctx.fillText(verdict, T.W / 2, G.verdictY);

    ctx.font = `600 21px ${T.FONT.semi}`;
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fillText(
      `${st.aGoals} \u2013 ${st.bGoals} OVER ${st.totalMatches} MEETINGS`,
      T.W / 2, G.verdictSubY,
    );

    ctx.font = `700 22px ${T.FONT.bold}`;
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillText(opts.question || 'WHO HAS SCORED MORE?', T.W / 2, G.questionY);
    ctx.restore();
  }

  /* ---------------- footer ---------------- */
  D.withFade(ctx, T.win(t, 0.6, 1.4), 0, () => {
    ctx.textAlign = 'center';
    ctx.font = `600 18px ${T.FONT.semi}`;
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillText(`${opts.watermark || 'BALLS OF NEON'} \u00b7 openfootball \u00b7 public domain`, T.W / 2, G.footY);
  });
}

module.exports = { META, duration, timing, draw, progress, totalsAfter };
