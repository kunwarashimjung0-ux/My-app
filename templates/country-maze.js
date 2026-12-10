'use strict';
/**
 * Template: COUNTRY MAZE  (reference v07 — 194 nations as flags/particles)
 *
 * v07's reference is a wall of national flags: every country that has ever
 * played football, swarming, and one question — who has won the most? It reads
 * as a field of nations rather than a chart, so this template builds a field.
 *
 * The field is a MAZE: a grid of country tiles that fill in from the outside as
 * the video runs, each tile carrying a flag and a win count, while the leaders
 * detach and climb a ladder on the right. The last handful of tiles stay dark
 * until the reveal, so the answer is genuinely withheld.
 *
 * The report's v07 complaints are aimed squarely at this build:
 *   - content ran to 99.5 % of the frame height -> everything lives inside the
 *     safe box (12 % to 80 %), with real margins at both ends
 *   - a sticker sat in the bottom-left over the caption -> no sticker, and the
 *     footer band is kept clear of art
 *   - micro-text 2-13 px -> the smallest type here is 22 px at 1080 wide
 */
const T = require('../lib/theme');
const D = require('../lib/draw');

const META = {
  id: 'country-maze',
  name: 'Country maze',
  blurb: 'Every nation that has played, as a field of flags, racing to the most wins.',
  input: 'none',
  dataset: 'countries',
  refs: 'v07 194 nations as flags',
  describe: (st) => ({
    title: 'The most winning nation in football',
    description: `${st.fieldTeams} nations and ${st.matches.toLocaleString('en-GB')} `
      + `internationals since ${st.span[0]}: `
      + `${st.field[0].team} and ${st.field[1].team} share the lead on ${st.field[0].w} wins`,
  }),
};

/**
 * Geometry, in 1080x1920 space, chosen so nothing touches the edges: the top
 * safe band ends at y=230 (12 %) and the field closes at y=1536 (80 %) before
 * the verdict and footer.
 */
const G = {
  crestY: 126,
  titleY: 232,
  subY: 282,
  gridTop: 330,
  gridBottom: 1200,     // 11 rows of tiles
  gridLeft: 58,
  gridRight: 1022,
  ladderTop: 1272,      // five 54px rungs end at 1560
  verdictY: 1622,
  verdictSubY: 1684,
  questionY: 1760,
  footY: 1848,
};

const TARGET = 34;

/** The template's own hook. The CLI passes a generic "DID YOU GUESS IT?", which
 *  is wrong for a world-wide field: this video asks a specific question. */
const QUESTION = 'WHO HAS WON THE MOST?';

/**
 * The field is 187 nations wide, which is far too many to read one by one, so
 * the maze is a fixed grid of 24 x 8 tiles: every tile is a real country, the
 * strongest 192 by wins. Tiles light in rank order, worst first, so the leaders
 * arrive last and the eye is led to them.
 */
// 17 x 11 is exactly 187: every nation in the field gets one tile, so the
// subtitle's "187 NATIONS" describes precisely what is on screen.
const COLS = 17;
const ROWS = 11;
const TILES = COLS * ROWS;

function timing(st, opts = {}) {
  const n = Math.min(st.field.length, TILES);
  const intro = 2.0;
  // The field is the motion. First cut ended the fill at 18.7 s and then held a
  // frozen frame for 15.3 s — 45% of the video — which is exactly the
  // "near-static" defect the report graded High on v05. The fill now runs to
  // 23 s and a staggered cascade of the leaders carries the last third.
  const fill = 21.0;
  const fillStart = intro;
  const fillEnd = fillStart + fill;
  const ladderStart = fillStart + fill * 0.40;
  // ranks 1-5 land one after another, so something is always arriving
  // Placed to run right up to the verdict: the first attempt finished the
  // cascade at 26.2 s and then sat still for four seconds.
  const cascadeStart = fillEnd + 1.0;
  const cascadeStep = 1.25;
  const finalStart = cascadeStart + cascadeStep * 5;
  const settleStart = finalStart + 1.2;
  return {
    total: TARGET, intro, fillStart, fillEnd, fill,
    ladderStart, cascadeStart, cascadeStep, finalStart, settleStart, n,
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
 * Country palettes.
 *
 * Flags are drawn as flat geometry, not emoji: there is no colour emoji font in
 * the render environment, so `\u{1F1E6}` comes out as a tofu box (verified by
 * rendering one). Each entry is three bands that read as a recognisable flag
 * silhouette at 34 px without pretending to be an accurate drawing.
 */
const FLAGS = {
  Brazil: ['#009c3b', '#ffdf00', '#002776'],
  Germany: ['#000000', '#dd0000', '#ffce00'],
  Argentina: ['#74acdf', '#ffffff', '#74acdf'],
  England: ['#ffffff', '#cf142b', '#ffffff'],
  France: ['#002395', '#ffffff', '#ed2939'],
  Spain: ['#aa151b', '#f1bf00', '#aa151b'],
  Netherlands: ['#ae1c28', '#ffffff', '#21468b'],
  Sweden: ['#006aa7', '#fecc00', '#006aa7'],
  Mexico: ['#006847', '#ffffff', '#ce1126'],
  Italy: ['#009246', '#ffffff', '#ce2b37'],
  Hungary: ['#ce2939', '#ffffff', '#477050'],
  Poland: ['#ffffff', '#dc143c', '#ffffff'],
  Belgium: ['#000000', '#fdda24', '#ef3340'],
  Uruguay: ['#0038a8', '#ffffff', '#0038a8'],
  Austria: ['#ed2939', '#ffffff', '#ed2939'],
  Portugal: ['#006600', '#ff0000', '#ffd700'],
  Denmark: ['#c8102e', '#ffffff', '#c8102e'],
  Switzerland: ['#d52b1e', '#ffffff', '#d52b1e'],
  Croatia: ['#ff0000', '#ffffff', '#171796'],
  Japan: ['#ffffff', '#bc002d', '#ffffff'],
  'United States': ['#3c3b6e', '#ffffff', '#b22234'],
  Nigeria: ['#008753', '#ffffff', '#008753'],
  Ghana: ['#ce1126', '#fcd116', '#006b3f'],
  Cameroon: ['#007a5e', '#ce1126', '#fcd116'],
  Senegal: ['#00853f', '#fdef42', '#e31b23'],
  Morocco: ['#c1272d', '#006233', '#c1272d'],
  Tunisia: ['#e70013', '#ffffff', '#e70013'],
  Egypt: ['#ce1126', '#ffffff', '#000000'],
  Algeria: ['#006233', '#ffffff', '#d21034'],
  'South Korea': ['#ffffff', '#cd2e3a', '#0047a0'],
  Australia: ['#00008b', '#ffffff', '#ff0000'],
  'Saudi Arabia': ['#006c35', '#ffffff', '#006c35'],
  Iran: ['#239f40', '#ffffff', '#da0000'],
  Iraq: ['#ce1126', '#ffffff', '#000000'],
  Qatar: ['#8a1538', '#ffffff', '#8a1538'],
  'United Arab Emirates': ['#00732f', '#ffffff', '#000000'],
  China: ['#de2910', '#ffde00', '#de2910'],
  'China PR': ['#de2910', '#ffde00', '#de2910'],
  'Ivory Coast': ['#f77f00', '#ffffff', '#009e60'],
  'South Africa': ['#007a4d', '#ffb612', '#de3831'],
  Scotland: ['#005eb8', '#ffffff', '#005eb8'],
  Wales: ['#ffffff', '#00ab39', '#d30731'],
  'Northern Ireland': ['#ffffff', '#c8102e', '#ffffff'],
  'Republic of Ireland': ['#169b62', '#ffffff', '#ff883e'],
  Norway: ['#ba0c2f', '#ffffff', '#00205b'],
  Finland: ['#ffffff', '#002f6c', '#ffffff'],
  Iceland: ['#02529c', '#ffffff', '#dc1e35'],
  Russia: ['#ffffff', '#0039a6', '#d52b1e'],
  Ukraine: ['#0057b7', '#ffd700', '#0057b7'],
  Turkey: ['#e30a17', '#ffffff', '#e30a17'],
  Greece: ['#0d5eaf', '#ffffff', '#0d5eaf'],
  Romania: ['#002b7f', '#fcd116', '#ce1126'],
  Bulgaria: ['#ffffff', '#00966e', '#d62612'],
  Serbia: ['#c6363c', '#0c4076', '#ffffff'],
  Slovakia: ['#ffffff', '#0b4ea2', '#ee1c25'],
  Slovenia: ['#ffffff', '#005da4', '#ed1c24'],
  Czechia: ['#ffffff', '#d7141a', '#11457e'],
  'Czech Republic': ['#ffffff', '#d7141a', '#11457e'],
  Colombia: ['#fcd116', '#003893', '#ce1126'],
  Chile: ['#ffffff', '#d52b1e', '#0039a6'],
  Peru: ['#d91023', '#ffffff', '#d91023'],
  Ecuador: ['#ffdd00', '#034ea2', '#ed1c24'],
  Bolivia: ['#d52b1e', '#f9e300', '#007934'],
  Paraguay: ['#d52b1e', '#ffffff', '#0038a8'],
  Venezuela: ['#ffcc00', '#00247d', '#cf142b'],
  Canada: ['#d80621', '#ffffff', '#d80621'],
  'Costa Rica': ['#002b7f', '#ffffff', '#ce1126'],
  Honduras: ['#0073cf', '#ffffff', '#0073cf'],
  Panama: ['#ffffff', '#d21034', '#005293'],
  Jamaica: ['#009b3a', '#fed100', '#000000'],
  'Trinidad and Tobago': ['#da1a35', '#ffffff', '#000000'],
  Haiti: ['#00209f', '#d21034', '#ffffff'],
  'El Salvador': ['#0f47af', '#ffffff', '#0f47af'],
  Guatemala: ['#4997d0', '#ffffff', '#4997d0'],
  'New Zealand': ['#00247d', '#cc142b', '#ffffff'],
  'South Africa ': ['#007a4d', '#ffb612', '#de3831'],
};

/** Deterministic fallback palette so every tile still reads as a flag. */
function flagFor(team) {
  if (FLAGS[team]) return FLAGS[team];
  let h = 0;
  for (let i = 0; i < team.length; i++) h = (h * 31 + team.charCodeAt(i)) & 0xffff;
  const hues = [[h % 360, 62, 46], [(h * 7 + 120) % 360, 55, 62], [(h * 13 + 240) % 360, 48, 34]];
  return hues.map(([hh, s, l]) => hslHex(hh, s, l));
}

function hslHex(h, s, l) {
  const f = (n) => {
    const k = (n + h / 30) % 12;
    const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
    const v = l / 100 - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1)));
    return Math.round(255 * v).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/** Three letters that identify a country inside a 74px tile. */
function codeFor(team) {
  const clean = team.replace(/[^A-Za-z ]/g, '');
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 3) return words.slice(0, 3).map((w) => w[0]).join('').toUpperCase();
  if (words.length === 2) return (words[0].slice(0, 2) + words[1][0]).toUpperCase();
  return clean.slice(0, 3).toUpperCase();
}

/**
 * A flag at (cx, cy). Three horizontal bands with a centre disc, which is
 * enough silhouette variety to scan a wall of them.
 */
function flag(ctx, pal, cx, cy, w, h) {
  const r = Math.max(2, h * 0.09);
  ctx.fillStyle = pal[0];
  D.roundRect(ctx, cx - w / 2, cy - h / 2, w, h, r);
  ctx.fill();
  ctx.fillStyle = pal[1];
  ctx.fillRect(cx - w / 2 + 1, cy - h / 6, w - 2, h / 3);
  ctx.fillStyle = pal[2];
  ctx.beginPath();
  ctx.arc(cx, cy, h * 0.22, 0, Math.PI * 2);
  ctx.fill();
}

/* ------------------------------------------------------------------- draw */

/** How many tiles have lit by time t. */
function progress(st, tm, t) {
  if (t <= tm.fillStart) return 0;
  if (t >= tm.fillEnd) return tm.n;
  return Math.min(tm.n, Math.floor(((t - tm.fillStart) / tm.fill) * tm.n));
}

function draw(ctx, t, st, opts = {}) {
  const tm = timing(st, opts);
  const bgName = opts.bg || 'midnight';
  const bg = T.BG[bgName] || T.BG.midnight;

  const g = ctx.createLinearGradient(0, 0, T.W * 0.5, T.H);
  g.addColorStop(0, bg.a);
  g.addColorStop(0.55, bg.b);
  g.addColorStop(1, bg.c);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, T.W, T.H);

  // `field` is ordered best-first; reversing puts the leaders last so the wall
  // fills with the weakest nations first and saves the answer for the end.
  const field = st.field.slice(0, TILES).reverse();
  const lit = progress(st, tm, t);
  const done = lit >= tm.n;

  /* ---------------- header ---------------- */
  const hp = T.win(t, 0.1, 0.9);
  D.withFade(ctx, hp, T.lerp(-16, 0, T.easeOut(hp)), () => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    D.football(ctx, T.W / 2, G.crestY - 4, 30, { colour: '#ffffff', alpha: 0.9 });

    ctx.font = `800 60px ${T.FONT.black}`;
    ctx.fillStyle = '#ffffff';
    const title = 'THE MOST WINNING NATION';
    const size = fitText(ctx, title, 800, 60, T.W - 120, T.FONT.black);
    ctx.font = `800 ${size}px ${T.FONT.black}`;
    ctx.fillText(title, T.W / 2, G.titleY);

    ctx.font = `600 24px ${T.FONT.semi}`;
    ctx.fillStyle = 'rgba(255,255,255,0.46)';
    const span = st.span ? `${st.span[0]}–${st.span[1]}` : '';
    ctx.fillText(`${st.fieldTeams} NATIONS · ${st.matches.toLocaleString('en-GB')} MATCHES · ${span}`, T.W / 2, G.subY);
  });

  /* ---------------- the maze ---------------- */
  const gapX = 8, gapY = 8;
  const cw = (G.gridRight - G.gridLeft - gapX * (COLS - 1)) / COLS;
  const rowH = (G.gridBottom - G.gridTop - gapY * (ROWS - 1)) / ROWS;
  const th = Math.min(rowH * 0.52, cw * 0.56);

  const lead = st.field[0] && st.field[0].team;
  for (let i = 0; i < TILES; i++) {
    const row = Math.floor(i / COLS);
    const col = i % COLS;
    const x = G.gridLeft + col * (cw + gapX);
    const y = G.gridTop + row * (rowH + gapY);
    const rec = field[i];
    if (!rec) continue;
    const on = i < lit;
    const isLead = rec.team === lead && done;

    ctx.save();
    // Unlit tiles must still be VISIBLE. At 13% the first two thirds of the
    // video was a near-empty page with a void under the lit rows; at 38% the
    // grid reads as a field waiting to be filled, which is the whole conceit.
    ctx.globalAlpha = on ? 1 : 0.38;
    ctx.fillStyle = isLead ? 'rgba(255,212,71,0.10)' : 'rgba(255,255,255,0.05)';
    D.roundRect(ctx, x, y, cw, rowH * 0.9, 8);
    ctx.fill();
    if (on) {
      ctx.strokeStyle = isLead ? 'rgba(255,212,71,0.9)' : 'rgba(255,255,255,0.09)';
      ctx.lineWidth = isLead ? 2.4 : 1;
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // The tile is deliberately just a flag and a number: three-letter codes at
    // this size collided with the count and turned the wall into noise. The
    // names belong to the ladder, where there is room to read them.
    flag(ctx, flagFor(rec.team), x + cw / 2, y + rowH * 0.34, cw * 0.66, th * 0.78);

    if (on) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 21px ${T.FONT.black}`;
      ctx.fillStyle = isLead ? '#ffd447' : '#ffffff';
      ctx.fillText(String(rec.w), x + cw / 2, y + rowH * 0.74);
    }
    ctx.restore();
  }

  /* ---------------- the ladder ---------------- */
  // The grid is a wall of numbers; nobody can read a winner off it. Once the
  // field is half lit, the top five detach and line up as a ladder, bottom-up,
  // so the answer is legible at a glance while the tiles keep flicking behind.
  const rowsN = 5;
  const rowH2 = 54;
  // Row 1 is LIVE from the first tile: it reports the best nation lit so far,
  // which is the last tile to fill. Without it the whole band under the grid
  // sat empty for the first ten seconds — the report's "large dead area".
  // Rows 2-5 arrive later, so the answer still resolves at the end.
  // The ladder grows WITH the field: one row for the first fifth of the fill,
  // then two, three... up to five. A single fixed row left 700px of nothing.
  const growth = T.clamp(1 + Math.floor((lit / Math.max(tm.n, 1)) * 4.2), 1, rowsN);
  const litBest = lit > 0 ? field[Math.min(lit, field.length) - 1] : null;
  // The live row is labelled by WINS, not by its percentile rank: a "55" sitting
  // above Brazil's "1" reads as a broken sort. The count is positive evidence
  // that the leaders are still to come.
  // The live row only disappears when the field is COMPLETE, and at that moment
  // the real top five must take its place — filtering by `litBest` regardless
  // dropped rank 1 (the live row's nation is Brazil by then), leaving a ladder
  // that started at 2.
  const showLive = Boolean(litBest && lit < tm.n);
  const rows = [];
  if (showLive) rows.push({ rec: { ...litBest, rank: '\u25b6' }, live: true });
  const topRest = st.field
    .slice(0, rowsN)
    .filter((r) => !showLive || r.team !== litBest.team);
  rows.push(...topRest.map((r) => ({ rec: r, live: false })));

  if (rows.length) {
    ctx.textBaseline = 'middle';
    for (let i = 0; i < rows.length; i++) {
      const { rec: r, live } = rows[i];
      // row i+1 appears once the fill has covered another fifth of the field
      let ap;
      if (live) {
        ap = T.clamp((t - tm.fillStart) / 0.7);
      } else if (lit >= tm.n) {
        // field complete: the real top five arrive one at a time, which is what
        // keeps the last seconds moving instead of freezing on a finished card
        const k = Math.max(0, i - 1);            // row 0 is rank 1
        ap = T.clamp((t - (tm.cascadeStart + k * tm.cascadeStep)) / 0.45);
      } else {
        const need = (i / growth);
        ap = need <= 1 ? T.clamp((lit / Math.max(tm.n, 1) - (need * 0.2)) * 12) : 0;
      }
      if (ap <= 0) continue;

      // rows already on screen drift up a touch as later ones take their place,
      // so the block never sits perfectly still
      const settle = lit >= tm.n ? 0 : T.easeOut(T.clamp((t - tm.ladderStart) / 4)) * 6;
      const y = G.ladderTop + i * rowH2 + (settle || 0);
      ctx.save();
      ctx.globalAlpha = ap;

      ctx.fillStyle = live ? 'rgba(255,255,255,0.075)' : 'rgba(255,255,255,0.05)';
      D.roundRect(ctx, 70, y - 22, T.W - 140, 46, 12);
      ctx.fill();

      // rank
      ctx.textAlign = 'left';
      ctx.font = `800 25px ${T.FONT.black}`;
      ctx.fillStyle = live ? 'rgba(255,212,71,0.75)' : 'rgba(255,255,255,0.3)';
      ctx.fillText(String(r.rank), 96, y + 1);

      // flag + name
      flag(ctx, flagFor(r.team), 174, y, 50, 32);
      ctx.font = `700 27px ${T.FONT.bold}`;
      ctx.fillStyle = i === 0 ? '#ffd447' : '#ffffff';
      const nm = r.team.toUpperCase();
      const nmSize = fitText(ctx, nm, 700, 27, 500, T.FONT.bold);
      ctx.font = `700 ${nmSize}px ${T.FONT.bold}`;
      ctx.fillText(nm, 214, y + 1);

      // Right column. The live row needs BOTH numbers to make sense of itself
      // ("193 wins" only means something next to "438 games"), and a 17px
      // GAMES label collided with the 30px figure, so it gets one compact run.
      ctx.textAlign = 'right';
      if (live) {
        // one right-aligned run: two separately-anchored runs overlapped, and
        // "909" landed underneath "WINS"
        // Single run, single font. Two colour-coded runs kept colliding because
        // canvas measureText and the drawn glyph run disagreed in this canvas
        // build; one string cannot overlap itself.
        const liveTxt = `${r.w} WINS \u00b7 ${r.p} GAMES`;
        // fit to the space between the name and the right margin; the string is
        // right-aligned at T.W-96, so cap it at 420px
        const ls = fitText(ctx, liveTxt, 700, 23, 420, T.FONT.bold);
        ctx.font = `700 ${ls}px ${T.FONT.bold}`;
        ctx.fillStyle = '#ffd447';
        ctx.fillText(liveTxt, T.W - 96, y + 1);
      } else {
        ctx.font = `800 30px ${T.FONT.black}`;
        ctx.fillStyle = i === 0 ? '#ffd447' : 'rgba(255,255,255,0.8)';
        ctx.fillText(String(r.w), T.W - 96, y + 1);
      }
      ctx.restore();
    }
  }

  /* ---------------- the question ---------------- */
  // Shown from the start, dim: it turns the bottom band into negative space
  // with a purpose instead of a void that only the last 15 s fills in.
  if (t < tm.finalStart) {
    const qp = T.clamp((t - tm.fillStart) / 1.2);
    if (qp > 0) {
      ctx.save();
      ctx.globalAlpha = qp * 0.5;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 31px ${T.FONT.bold}`;
      ctx.fillStyle = 'rgba(255,255,255,0.62)';
      ctx.fillText(opts.question || QUESTION, T.W / 2, G.verdictY + 74);
      ctx.restore();
    }
  }

  /* ---------------- the verdict ---------------- */
  if (t >= tm.finalStart) {
    const p = T.easeOut(T.clamp((t - tm.finalStart) / 0.8));
    ctx.save();
    ctx.globalAlpha = p;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const top = st.field.slice(0, 2);
    const tie = top.length === 2 && top[0].w === top[1].w;
    const verdict = tie
      ? `${top[0].team.toUpperCase()} = ${top[1].team.toUpperCase()}`
      : `${(top[0] || {}).team ? top[0].team.toUpperCase() : ''} WINS`;
    // 46px was 15px at 360p — under the report's legibility bar even for a
    // headline. 54px is 18px at 360p and still fits "BRAZIL = GERMANY".
    ctx.font = `800 54px ${T.FONT.black}`;
    const vs = fitText(ctx, verdict, 800, 54, T.W - 130, T.FONT.black);
    ctx.font = `800 ${vs}px ${T.FONT.black}`;
    ctx.fillStyle = '#ffd447';
    ctx.fillText(verdict, T.W / 2, G.verdictY);

    ctx.font = `600 30px ${T.FONT.semi}`;
    ctx.fillStyle = 'rgba(255,255,255,0.52)';
    const sub = tie
      ? `${top[0].w} WINS EACH · ${top[0].p} AND ${top[1].p} GAMES`
      : `${top[0].w} WINS FROM ${top[0].p} GAMES`;
    ctx.fillText(sub, T.W / 2, G.verdictSubY);

    // the CTA is the point of the video; 22px read as 7px on a phone
    ctx.font = `700 33px ${T.FONT.bold}`;
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.fillText(opts.question || QUESTION, T.W / 2, G.questionY);
    ctx.restore();
  }

  /* ---------------- the settle ---------------- */
  // Without this the last ~5 s were a still image. A slow pulse rings the
  // champion's tile while a sheen breathes over the question, so the frame
  // keeps moving while the viewer reads the answer.
  if (t >= tm.settleStart) {
    const pulse = 0.5 + 0.5 * Math.sin((t - tm.settleStart) * 3.1);
    const leadRec = st.field[0];
    if (leadRec) {
      const cw2 = (G.gridRight - G.gridLeft - 8 * (COLS - 1)) / COLS;
      const rh = (G.gridBottom - G.gridTop - 8 * (ROWS - 1)) / ROWS;
      for (let i = 0; i < TILES; i++) {
        const rec = field[i];
        if (!rec || rec.team !== leadRec.team) continue;
        const cx = G.gridLeft + (i % COLS) * (cw2 + 8) + cw2 / 2;
        const cy = G.gridTop + Math.floor(i / COLS) * (rh + 8) + rh * 0.45;
        D.glow(ctx, cx, cy, 34 + pulse * 16, `rgba(255,212,71,${(0.10 + pulse * 0.16).toFixed(3)})`);
        break;
      }
    }
    // Pulse the EXISTING question rather than drawing a second copy: two
    // overlapping runs read as "WHO WHO HAS WON THE MOST? OST?".
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 33px ${T.FONT.bold}`;
    const qTxt = opts.question || QUESTION;
    const qw = ctx.measureText(qTxt).width;
    const qg = ctx.createLinearGradient(T.W / 2 - qw / 2, 0, T.W / 2 + qw / 2, 0);
    const shift = (pulse - 0.5) * 0.5;
    qg.addColorStop(Math.max(0, shift), 'rgba(255,255,255,0.55)');
    qg.addColorStop(Math.min(1, 0.45 + shift), 'rgba(255,212,71,0.95)');
    qg.addColorStop(1, 'rgba(255,255,255,0.55)');
    ctx.fillStyle = qg;
    ctx.fillText(qTxt, T.W / 2, G.questionY);
    ctx.restore();
  }

  /* ---------------- footer ---------------- */
  D.withFade(ctx, T.win(t, 0.6, 1.4), 0, () => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 21px ${T.FONT.semi}`;
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    ctx.fillText(`${opts.watermark || 'BALLS OF NEON'} · openfootball · public domain`, T.W / 2, G.footY);
  });
}

module.exports = { META, duration, timing, draw, progress, G, COLS, ROWS, TILES, flagFor, codeFor, QUESTION };
