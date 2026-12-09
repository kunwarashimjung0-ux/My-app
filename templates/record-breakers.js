'use strict';
/**
 * Template: RECORD BREAKERS
 *
 * The extremes of 20,553 matches, as a fast-cut countdown. Deliberately the
 * opposite pacing to the other two templates — big numbers stamp in, the
 * scoreline slams, the year snaps under it, and it is gone. No slow build.
 *
 *   OPEN   1.6s   title, then "54,000 GOALS" as a dot-matrix reveal
 *   ACT 1  nines  the three 9-0s in the entire history of the data
 *   ACT 2  ...    the heaviest defeats, one per club
 *   ACT 3  ...    the highest scoring games ever played
 *   ACT 4  ...    the best seasons: goals, then points
 *   CLOSE  ...    the headline numbers, held
 */

const T = require('../lib/theme');
const D = require('../lib/draw');
const { club, shortDisplay } = require('../lib/clubs');

const META = {
  id: 'record-breakers',
  name: 'Record breakers',
  blurb: 'The biggest thrashings, wildest games and best seasons in the data.',
  input: 'none',
  dataset: 'records',   // which league-wide bundle the server should build
  refs: 'v01 the record book',
};

const G = {
  kickerY: 356,
  bigY: 604,          // the giant centrepiece number/scoreline
  subY: 748,          // who
  yearY: 846,         // when — clear of the "v Reading" line
  stripTop: 916,      // the list of other records
  stripH: 96,
  stripGap: 14,
  footY: 1700,
};

/** A card beats for `hold` seconds and takes `snap` to arrive. */
const BEAT_SNAP = 0.30;
const BEAT_HOLD = 1.55;
const STRIP_PER = 0.62;     // one strip row every 0.62s: readable, not rushed

const SECTIONS = [
  { key: 'nines', kicker: 'NINE GOALS', note: 'only three times in 26 years' },
  { key: 'heavy', kicker: 'HEAVIEST DEFEATS', note: 'one per club, worst first' },
  { key: 'wild', kicker: 'WILDEST GAMES', note: 'the highest scoring ever played' },
  { key: 'season', kicker: 'MOST GOALS', note: 'in a single Premier League season' },
  { key: 'points', kicker: 'MOST POINTS', note: 'the great point-totals' },
];

function rowsFor(rec, key) {
  if (key === 'nines') return rec.nines.map((r) => ({ big: r.label, line: r.winner, sub: `vs ${shortDisplay(r.loser)}`, year: r.season, colour: club(r.winner).c1 }));
  if (key === 'heavy') return rec.heaviestDefeats.map((r) => ({ big: r.label, line: r.winner, sub: `beat ${shortDisplay(r.loser)}`, year: r.season, colour: club(r.winner).c1 }));
  if (key === 'wild') return rec.highestScoring.map((r) => ({ big: r.label, line: shortDisplay(r.home), sub: `v ${shortDisplay(r.away)}`, year: r.season, colour: club(r.winner || r.home).c1 }));
  if (key === 'season') return rec.bestSeason.map((r) => ({ big: String(r.goals), line: r.team, sub: 'goals scored', year: r.season, colour: club(r.team).c1 }));
  return rec.bestPoints.map((r) => ({ big: String(r.pts), line: r.team, sub: r.pos === 1 ? 'champions' : `finished ${ord(r.pos)}`, year: r.season, colour: club(r.team).c1 }));
}

function ord(p) {
  return p === 1 ? '1st' : p === 2 ? '2nd' : p === 3 ? '3rd' : `${p}th`;
}

function timing(rec) {
  // The beat structure per act:
  //   0 .. BEAT_SNAP*0.7      the hero number lands
  //   then one strip row every STRIP_PER until the list is complete,
  //   then TAIL_HOLD of quiet before the next act cuts in.
  // Without the tail the last row has no time to settle; with too much the
  // video stalls, which is what an earlier cut of this did.
  const intro = 2.5;
  const TAIL_HOLD = 0.75;
  const acts = SECTIONS.map((s) => rowsFor(rec, s.key).length);
  // the first row of each act gets the big treatment; the rest run as a strip
  const beats = acts.reduce((n, k) => n + 1 + Math.max(k - 1, 0) * 0.62, 0);
  const actLen = new Map();
  let t = intro;
  const schedule = [];
  SECTIONS.forEach((s, i) => {
    const rows = rowsFor(rec, s.key);
    const start = t;
    const firstRowAt = BEAT_SNAP * 0.7;
    const stripDur = Math.max(rows.length - 1, 0) * STRIP_PER;
    const total = firstRowAt + stripDur + 0.26 + TAIL_HOLD;
    schedule.push({ ...s, start, dur: total, rows });
    t += total;
  });
  const last = schedule[schedule.length - 1];
  return {
    total: Math.ceil(last.start + last.dur + 3.4),
    intro, schedule,
    closeStart: last.start + last.dur,
    beats,
  };
}

const duration = (rec) => timing(rec).total;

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

/** Squared-off burst behind a hero number. */
function burst(ctx, cx, cy, r, colour, strength) {
  if (strength <= 0) return;
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, rgba(colour, 0.34 * strength));
  g.addColorStop(0.55, rgba(colour, 0.14 * strength));
  g.addColorStop(1, rgba(colour, 0));
  ctx.fillStyle = g;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
}

function draw(ctx, t, rec, opts = {}) {
  const tm = timing(rec);
  background(ctx, t, opts.bg || 'midnight');

  /* ---------------- opening ---------------- */
  if (t < tm.schedule[0].start) {
    const p = T.win(t, 0.15, 1.05);
    D.withFade(ctx, p, T.lerp(-26, 0, T.easeOut(p)), () => {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.font = `800 64px ${T.FONT.black}`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText('RECORD', T.W / 2, 720);
      ctx.fillStyle = D.shade('#ff2bd1', 0.3);
      ctx.font = `800 64px ${T.FONT.black}`;
      ctx.fillText('BREAKERS', T.W / 2, 796);
    });

    // the goal count, climbing — completes well before the first act cuts in
    const gp = T.win(t, 0.45, 1.85);
    if (gp > 0) {
      const v = Math.round(rec.goals * T.easeOut(gp));
      D.withFade(ctx, T.clamp(gp * 2), 0, () => {
        D.counterRise(ctx, T.W / 2, 946, v, {
          size: 108, colour: '#00e5ff', t, font: T.FONT.black, changedAt: 0,
        });
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `700 26px ${T.FONT.bold}`;
        ctx.fillStyle = 'rgba(255,255,255,0.42)';
        ctx.fillText(`GOALS IN ${rec.matchCount.toLocaleString()} MATCHES`, T.W / 2, 1032);
      });
    }
    return;
  }

  /* ---------------- one act at a time ---------------- */
  // the closing beat takes over completely; no act bleeds through behind it
  if (t >= tm.closeStart) {
    drawClose(ctx, t, rec, tm);
    return;
  }

  const act = tm.schedule.find((s) => t >= s.start && t < s.start + s.dur) || tm.schedule[tm.schedule.length - 1];
  const lt = t - act.start;
  const hero = act.rows[0];

  // act kicker
  const kp = T.clamp(lt / 0.30);
  D.withFade(ctx, T.easeOut(kp), T.lerp(-18, 0, T.easeOut(kp)), () => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 25px ${T.FONT.bold}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(act.kicker, T.W / 2, G.kickerY);
    ctx.font = `600 20px ${T.FONT.semi}`;
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    ctx.fillText(act.note, T.W / 2, G.kickerY + 36);
  });

  // hero scoreline / number
  const hp = T.clamp(lt / BEAT_SNAP);
  if (hp > 0) {
    const scale = T.lerp(1.22, 1, T.easeOut(hp));
    const size = fitText(ctx, hero.big, 800, 230, T.W - 140, T.FONT.black);
    ctx.save();
    ctx.globalAlpha = T.easeOut(hp);
    ctx.translate(T.W / 2, G.bigY);
    ctx.scale(scale, scale);
    burst(ctx, 0, 0, 400, hero.colour, hp);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${size}px ${T.FONT.black}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(hero.big, 0, 0);
    ctx.restore();
  }

  // who and when
  const sp = T.clamp((lt - 0.10) / 0.30);
  if (sp > 0) {
    D.withFade(ctx, T.easeOut(sp), T.lerp(18, 0, T.easeOut(sp)), () => {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const name = hero.line;
      const sz = fitText(ctx, name, 800, 44, T.W - 180, T.FONT.black);
      ctx.font = `800 ${sz}px ${T.FONT.black}`;
      ctx.fillStyle = D.luminance(hero.colour) < 0.18 ? D.shade(hero.colour, 0.55) : hero.colour;
      ctx.fillText(name, T.W / 2, G.subY);

      ctx.font = `600 24px ${T.FONT.semi}`;
      ctx.fillStyle = 'rgba(255,255,255,0.44)';
      ctx.fillText(hero.sub, T.W / 2, G.subY + 46);

      ctx.font = `700 22px ${T.FONT.bold}`;
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.fillText(hero.year, T.W / 2, G.yearY);
    });
  }

  // the rest of the act, as a strip that advances one row at a time
  const rest = act.rows.slice(1);
  if (rest.length && lt > BEAT_SNAP * 0.7) {
    const firstAt = BEAT_SNAP * 0.7;
    const per = STRIP_PER;
    const shown = Math.min(rest.length, Math.floor((lt - firstAt) / per) + 1);
    rest.slice(0, shown).forEach((row, i) => {
      const rowT = lt - firstAt - i * per;
      const p = T.clamp(rowT / 0.26);
      if (p <= 0) return;
      const y = G.stripTop + i * (G.stripH + G.stripGap);
      D.withFade(ctx, T.easeOut(p), T.lerp(26, 0, T.easeOut(p)), () => {
        D.card(ctx, 90, y, T.W - 180, G.stripH, {
          radius: 16,
          fill: 'rgba(255,255,255,0.045)',
          stroke: rgba(row.colour, 0.26),
          lineWidth: 1.2,
        });
        ctx.textBaseline = 'middle';
        // colour bar
        ctx.fillStyle = rgba(row.colour, 0.9);
        D.roundRect(ctx, 90, y + 12, 6, G.stripH - 24, 3);
        ctx.fill();

        ctx.textAlign = 'left';
        ctx.font = `800 30px ${T.FONT.black}`;
        ctx.fillStyle = '#ffffff';
        ctx.fillText(row.big, 116, y + G.stripH / 2);

        const named = fitText(ctx, row.line, 700, 26, 360, T.FONT.bold);
        ctx.font = `700 ${named}px ${T.FONT.bold}`;
        ctx.fillStyle = 'rgba(255,255,255,0.78)';
        ctx.fillText(row.line, 258, y + G.stripH / 2);

        ctx.textAlign = 'right';
        ctx.font = `600 23px ${T.FONT.semi}`;
        ctx.fillStyle = 'rgba(255,255,255,0.34)';
        ctx.fillText(row.year, T.W - 118, y + G.stripH / 2);
      });
    });
  }

  /* ---------------- footer ---------------- */
  D.withFade(ctx, T.win(t, 0.3, 1.0), 0, () => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 21px ${T.FONT.semi}`;
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillText(`${(opts.credits && opts.credits.watermark) || 'BALLS OF NEON'} · openfootball · public domain`, T.W / 2, G.footY);
  });
}

/**
 * The closing beat, drawn on a clean slate. Three headline numbers, stacked,
 * each with its own label immediately under it and enough room that they can
 * never touch.
 */
function drawClose(ctx, t, rec, tm) {
  const since = t - tm.closeStart;
  const p = T.clamp(since / 0.45);

  // opaque base — this is a hard cut, not a crossfade, so nothing shows through
  ctx.save();
  ctx.globalAlpha = T.easeOut(p);
  const base = ctx.createLinearGradient(0, 0, T.W * 0.5, T.H);
  base.addColorStop(0, 'rgba(9,7,20,1)');
  base.addColorStop(0.55, 'rgba(17,11,36,1)');
  base.addColorStop(1, 'rgba(24,10,34,1)');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, T.W, T.H);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = `800 24px ${T.FONT.bold}`;
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.fillText('ACROSS 26 YEARS OF ENGLISH FOOTBALL', T.W / 2, 470);

  const rows = [
    { v: rec.matchCount.toLocaleString(), label: 'MATCHES', colour: '#ffffff', y: 646 },
    { v: rec.goals.toLocaleString(), label: 'GOALS', colour: '#00e5ff', y: 900 },
    { v: rec.goalsPerGame.toFixed(2), label: 'GOALS A GAME', colour: '#ff2bd1', y: 1154 },
  ];

  rows.forEach((row, i) => {
    const at = tm.closeStart + 0.10 + i * 0.30;
    if (t < at) return;
    const rp = T.clamp((t - at) / 0.40);
    ctx.save();
    ctx.globalAlpha = T.easeOut(rp);
    D.counterRise(ctx, T.W / 2, row.y, row.v, {
      size: 96, colour: row.colour, t, font: T.FONT.black, changedAt: at,
    });
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 23px ${T.FONT.bold}`;
    ctx.fillStyle = 'rgba(255,255,255,0.38)';
    ctx.fillText(row.label, T.W / 2, row.y + 78);
    ctx.restore();
  });

  ctx.font = `600 21px ${T.FONT.semi}`;
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillText('openfootball · public domain', T.W / 2, 1660);
  ctx.restore();
}

module.exports = { META, duration, timing, draw, background, rowsFor };
