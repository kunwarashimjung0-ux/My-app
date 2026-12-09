'use strict';
/**
 * Template: HEAD-TO-HEAD COUNTER  (reference v01 / v03)
 *
 * Two hard scenes — LIVE and END — so nothing ever double-exposes:
 *
 *   LIVE  0.0-1.3   intro: crests slide in, headline stamps down
 *         1.3-...   counters climb while match chips stream into
 *                   win / draw / win columns
 *         ...-sEnd  biggest-win cards fly in, counters settle
 *   END   sEnd-...  full-bleed result card: record, verdict, goal split,
 *                   longest run, and the comment question
 *
 * Layout grid (design space 1080x1920, all inside the safe box 12%-80%):
 *   crests 118 · title 232/308 · subtitle 356 · cards 430 · headers 706
 *   chips 736-1382 · stats 1412 · footer 1600
 */

const T = require('../lib/theme');
const D = require('../lib/draw');
const { club, shortDisplay } = require('../lib/clubs');

const META = {
  id: 'h2h-counter',
  name: 'Head-to-head counter',
  blurb: 'Every meeting between two clubs, scored, animated into win / draw / win.',
  refs: 'v01 Arsenal vs Man City · v03 Liverpool vs Chelsea',
};

const G = {
  crestY: 118, crestR: 54,
  titleY: 236, titleY2: 312, subY: 362,
  cardsY: 434, cardH: 236, cardW: 232, cardGap: 26,
  headY: 708,
  chipsTop: 742, chipsBottom: 1382, rowH: 62, colW: 288, gapX: 20,
  statsY: 1420, statsH: 128,
  footY: 1596,
};

function streamSeconds(n) {
  return Math.min(Math.max(n * 0.5, 12), 42);
}

function timing(stats, opts = {}) {
  const n = stats.totalMatches;
  const intro = 1.3;
  // optional "player spotlight" beat, only when a picture was uploaded
  const features = opts.features || [];
  const spot = features.length ? 2.6 : 0;
  const streamStart = intro + 0.85 + spot;
  const stream = streamSeconds(n);
  const statsStart = streamStart + stream;
  const endStart = statsStart + 1.9;
  return {
    total: Math.ceil(endStart + (features.length ? 7.6 : 7.2)),
    intro, streamStart, streamEnd: streamStart + stream, statsStart, endStart,
    spotStart: intro + 0.5, spotEnd: intro + 0.85 + spot, features,
  };
}

const duration = (stats, opts = {}) => timing(stats, opts).total;

/* ---------------------------------------------------------------- helpers */

/** Fit type down until it fits maxWidth. */
function fitText(ctx, text, weight, size, maxWidth, family) {
  let s = size;
  ctx.font = `${weight} ${s}px ${family}`;
  while (ctx.measureText(text).width > maxWidth && s > 20) {
    s -= 2;
    ctx.font = `${weight} ${s}px ${family}`;
  }
  return s;
}

/** Display name for headlines — explicit map, never a fragile regex. */
const shortName = shortDisplay;

function chipsVisible(t, tm, n) {
  if (t < tm.streamStart) return 0;
  return Math.floor(T.clamp((t - tm.streamStart) / (tm.streamEnd - tm.streamStart)) * n);
}

/* ------------------------------------------------------------ background */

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

/* --------------------------------------------------------------- scenes */

function drawLive(ctx, t, stats, A, B, tm, assets = {}) {
  const crestA = assets.crestA || null;
  const crestB = assets.crestB || null;
  const shown = chipsVisible(t, tm, stats.totalMatches);
  const idx = Math.max(0, shown - 1);
  const cur = stats.series[idx] || { aWins: 0, draws: 0, bWins: 0 };
  const changedAt = tm.streamStart + (Math.max(0, shown - 1) / stats.totalMatches) * (tm.streamEnd - tm.streamStart);

  /* --- crests + VS --- */
  const crestP = T.win(t, 0.05, 0.8);
  const slide = T.easeOutBack(crestP);
  D.withFade(ctx, T.clamp(crestP * 1.6), 0, () => {
    D.crest(ctx, T.lerp(-90, T.W / 2 - 300, slide), G.crestY, G.crestR, A, { image: crestA });
    D.crest(ctx, T.lerp(T.W + 90, T.W / 2 + 300, slide), G.crestY, G.crestR, B, { image: crestB });
  });
  D.withFade(ctx, T.win(t, 0.5, 0.9), 0, () => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 30px ${T.FONT.bold}`;
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillText('VS', T.W / 2, G.crestY + 2);
  });

  /* --- headline --- */
  const hP = T.win(t, 0.25, 0.95);
  const drop = T.lerp(-34, 0, T.easeOut(hP));
  D.withFade(ctx, hP, drop, () => {
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'center';
    const l1 = `EVERY ${shortName(stats.a)} vs`.toUpperCase();
    const l2 = `${shortName(stats.b)} GAME`.toUpperCase();
    const s1 = fitText(ctx, l1, 800, 60, T.W - 150, T.FONT.black);
    ctx.font = `800 ${s1}px ${T.FONT.black}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(l1, T.W / 2, G.titleY);
    const s2 = fitText(ctx, l2, 800, 60, T.W - 150, T.FONT.black);
    ctx.font = `800 ${s2}px ${T.FONT.black}`;
    ctx.fillStyle = D.shade(B.c1, 0.4);
    ctx.fillText(l2, T.W / 2, G.titleY2);
  });

  D.withFade(ctx, T.win(t, 0.8, 1.4), 0, () => {
    ctx.textAlign = 'center';
    ctx.font = `600 27px ${T.FONT.semi}`;
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillText(`${stats.totalMatches} MEETINGS · ${stats.dataWindow}`, T.W / 2, G.subY);
  });

  /* --- counters --- */
  const cr = [A, { short: null }, B];
  const values = [cur.aWins, cur.draws, cur.bWins];
  const colours = [A.c1, T.BASE.draw, B.c1];
  const labels = [`${A.short} WINS`, 'DRAWS', `${B.short} WINS`];
  const x0 = (T.W - (G.cardW * 3 + G.cardGap * 2)) / 2;

  for (let i = 0; i < 3; i++) {
    const x = x0 + i * (G.cardW + G.cardGap);
    // cards arrive after the spotlight beat (if there is one)
    const cardAt = (tm.features && tm.features.length) ? tm.spotEnd - 0.15 : 0.95;
    const ap = T.win(t, cardAt + i * 0.1, cardAt + 0.5 + i * 0.1);
    if (ap <= 0) continue;
    D.withFade(ctx, T.easeOut(ap), T.lerp(46, 0, T.easeOut(ap)), () => {
      D.card(ctx, x, G.cardsY, G.cardW, G.cardH, {
        radius: 22,
        fill: 'rgba(255,255,255,0.055)',
        stroke: 'rgba(255,255,255,0.15)',
        glowColour: colours[i], glowSize: 26, glowStrength: 0.6,
      });
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 23px ${T.FONT.bold}`;
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillText(labels[i], x + G.cardW / 2, G.cardsY + 52);
      D.counter(ctx, x + G.cardW / 2, G.cardsY + 112, values[i], {
        size: 92, colour: '#ffffff', t, changedAt,
      });
    });
  }

  /* --- column headers + chips share their own centred grid --- */
  const chipsX0 = (T.W - (G.colW * 3 + G.gapX * 2)) / 2;
  D.withFade(ctx, T.win(t, Math.max(0.4, tm.streamStart - 0.7), Math.max(0.9, tm.streamStart - 0.1)), 0, () => {
    for (let i = 0; i < 3; i++) {
      const x = chipsX0 + i * (G.colW + G.gapX);
      ctx.textAlign = 'center';
      ctx.font = `700 22px ${T.FONT.bold}`;
      ctx.fillStyle = 'rgba(255,255,255,0.32)';
      ctx.fillText(['WIN', 'DRAW', 'WIN'][i], x + G.colW / 2, G.headY);
    }
  });

  /* --- chip stream --- */
  drawChips(ctx, t, tm, stats, A, B, shown, chipsX0);

  /* --- biggest wins --- */
  drawBiggestWins(ctx, t, tm, stats, A, B);

  /* --- player credits strip --- */
  drawCredits(ctx, t, tm, stats, A, B, assets);

  /* --- footer credit --- */
  D.withFade(ctx, T.win(t, 1.5, 2.2), 0, () => {
    ctx.textAlign = 'center';
    ctx.font = `600 21px ${T.FONT.med}`;
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fillText(`${stats.dataWindow} · openfootball · public domain`, T.W / 2, G.footY);
  });
}

/** Optional beat: uploaded players stand in a spotlight under each crest. */
function drawSpotlight(ctx, t, tm, stats, A, B, assets) {
  const feats = tm.features || [];
  if (!feats.length) return;
  const p = T.win(t, tm.spotStart, tm.spotEnd);
  if (p <= 0 || p >= 1) return;

  // occupy the empty stage between the subtitle and the grid, so nothing collides
  const cy = 700;
  const fade = Math.min(1, p * 4) * Math.min(1, (1 - p) * 4);

  feats.forEach((f, i) => {
    const side = f.side === 'b' ? 1 : 0;
    const club = side ? B : A;
    const img = (side ? assets.squadB : assets.squadA);
    const head = (side ? assets.headB : assets.headA);
    const cx = side ? T.W * 0.74 : T.W * 0.26;
    const enter = T.easeOutBack(T.clamp((p - i * 0.08) / 0.55));

    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(0, (1 - enter) * 70);

    // spotlight pool on the floor
    const poolY = cy + 200;
    const g = ctx.createRadialGradient(cx, poolY, 8, cx, poolY, 190);
    g.addColorStop(0, `rgba(${club.c1.slice(1).match(/../g).map((h) => parseInt(h, 16)).join(',')},0.38)`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - 200, poolY - 80, 400, 170);

    // the cutout, else the head crop
    const drewCut = D.playerCutout(ctx, img, cx - 175, cy - 230, 350, 420, { alpha: 1 });
    if (!drewCut) {
      D.playerHead(ctx, head, cx, cy - 10, 92, club);
    }

    // name plate
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `800 28px ${T.FONT.xbold}`;
    ctx.fillStyle = '#ffffff';
    const label = f.name ? f.name.toUpperCase() : 'PLAYER';
    const s2 = fitText(ctx, label, 800, 28, 300, T.FONT.xbold);
    ctx.font = `800 ${s2}px ${T.FONT.xbold}`;
    ctx.fillText(label, cx, cy + 248);
    if (f.number) {
      ctx.font = `800 46px ${T.FONT.black}`;
      ctx.fillStyle = D.shade(club.c1, 0.3);
      ctx.fillText(`#${f.number}`, cx, cy + 300);
    }
    ctx.restore();
  });
}

function drawChips(ctx, t, tm, stats, A, B, shown, x0) {
  const { chipsTop, chipsBottom, rowH, colW, gapX } = G;
  const rowsFit = Math.max(1, Math.floor((chipsBottom - chipsTop) / rowH));

  // assign columns, tracking a scrolling offset per column
  const colCount = [0, 0, 0];
  const place = new Array(shown);
  for (let i = 0; i < shown; i++) {
    const c = stats.chips[i];
    const col = c.result === 'a' ? 0 : c.result === 'd' ? 1 : 2;
    place[i] = { col, slot: colCount[col]++ };
  }
  const scroll = colCount.map((n) => Math.max(0, n - rowsFit));

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, chipsTop - 8, T.W, chipsBottom - chipsTop + 16);
  ctx.clip();

  for (let i = 0; i < shown; i++) {
    const c = stats.chips[i];
    const { col, slot } = place[i];
    const local = slot - scroll[col];
    if (local < 0) continue;

    const enterT = tm.streamStart + (i / stats.totalMatches) * (tm.streamEnd - tm.streamStart);
    const k = T.easeOut(T.clamp((t - enterT) / 0.24));
    if (k <= 0) continue;

    const x = x0 + col * (colW + gapX);
    const y = chipsTop + local * rowH;
    const accent = c.result === 'a' ? A.c1 : c.result === 'd' ? T.BASE.draw : B.c1;
    const fresh = T.clamp(1 - Math.abs(local - (rowsFit - 1)) / 2);

    ctx.save();
    ctx.globalAlpha = k;
    ctx.translate(0, (1 - k) * 22);

    D.card(ctx, x, y, colW, rowH - 10, {
      radius: 13,
      fill: `rgba(255,255,255,${0.05 + 0.05 * fresh})`,
      stroke: 'rgba(255,255,255,0.10)',
      lineWidth: 1.5,
    });
    ctx.fillStyle = accent;
    D.roundRect(ctx, x + 2, y + 2, 6, rowH - 14, 3);
    ctx.fill();

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `800 31px ${T.FONT.xbold}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(c.label, x + 24, y + (rowH - 10) / 2 + 1);

    ctx.textAlign = 'right';
    ctx.font = `600 24px ${T.FONT.semi}`;
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillText(String(c.year), x + colW - 18, y + (rowH - 10) / 2 + 1);

    ctx.restore();
  }
  ctx.restore();
}

function drawBiggestWins(ctx, t, tm, stats, A, B) {
  const p = T.win(t, tm.statsStart - 0.5, tm.statsStart + 0.9);
  if (p <= 0) return;
  const half = (T.W - 132 - 18) / 2;
  const items = [
    { chip: stats.bestA, accent: A.c1, short: A.short },
    { chip: stats.bestB, accent: B.c1, short: B.short },
  ];
  items.forEach((it, i) => {
    const cp = T.clamp((p - i * 0.18) / 0.82);
    if (cp <= 0) return;
    const x = 66 + i * (half + 18);
    ctx.save();
    ctx.globalAlpha = T.easeOut(cp);
    ctx.translate(0, T.lerp(30, 0, T.easeOut(cp)));
    D.card(ctx, x, G.statsY, half, G.statsH, {
      radius: 18,
      fill: 'rgba(255,255,255,0.05)',
      stroke: 'rgba(255,255,255,0.12)',
      glowColour: it.accent, glowSize: 18, glowStrength: 0.45,
    });
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `700 21px ${T.FONT.bold}`;
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillText(`BIGGEST ${it.short} WIN`, x + 24, G.statsY + 42);
    ctx.font = `800 48px ${T.FONT.xbold}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(it.chip ? it.chip.label : '—', x + 24, G.statsY + 100);
    if (it.chip) {
      ctx.textAlign = 'right';
      ctx.font = `600 24px ${T.FONT.semi}`;
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillText(String(it.chip.year), x + half - 24, G.statsY + 96);
    }
    ctx.restore();
  });
}

function drawCredits(ctx, t, tm, stats, A, B, assets) {
  const feats = tm.features || [];
  if (!feats.length) return;
  const p = T.win(t, tm.streamStart, tm.streamStart + 1.2);
  if (p <= 0) return;

  D.withFade(ctx, p, 0, () => {
    const r = 26;
    const labels = feats.map((f) => ({
      name: f.name || '', num: f.number || '',
      club: f.side === 'b' ? B : A,
      head: f.side === 'b' ? assets.headB : assets.headA,
    })).filter((f) => f.name);
    if (!labels.length) return;

    ctx.font = `700 22px ${T.FONT.bold}`;
    const widths = labels.map((l) => ctx.measureText(l.num ? `${l.name} ${l.num}` : l.name).width + r * 2 + 26);
    const total = widths.reduce((a, b) => a + b, 0) + 11 * (labels.length - 1);
    let x = (T.W - total) / 2;
    const y = G.footY - 52;

    labels.forEach((l, i) => {
      D.avatar(ctx, l.head, x + r, y, r, l.club);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = `700 22px ${T.FONT.bold}`;
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.fillText(l.num ? `${l.name} ${l.num}` : l.name, x + r * 2 + 12, y + 1);
      x += widths[i] + 11;
    });
  });
}

function drawEnd(ctx, t, tm, stats, A, B, question, assets = {}) {
  const p = T.win(t, tm.endStart, tm.endStart + 0.65);
  if (p <= 0) return;

  // opaque backdrop: the live scene is fully replaced, never overlaid
  ctx.fillStyle = '#07060f';
  ctx.globalAlpha = T.easeOut(p);
  ctx.fillRect(0, 0, T.W, T.H);
  ctx.globalAlpha = 1;

  const ep = T.easeOut(p);
  const cardW = T.W - 132;
  const x = 66;
  const y = 300;
  const cardH = 900;

  ctx.save();
  ctx.globalAlpha = T.clamp(ep * 1.2);
  ctx.translate(0, T.lerp(56, 0, ep));

  // atmosphere behind the card
  D.glow(ctx, T.W / 2, y + 150, T.W * 0.9, 'rgba(124,77,255,0.20)');

  D.card(ctx, x, y, cardW, cardH, {
    radius: 34,
    fill: 'rgba(20,18,40,0.92)',
    stroke: 'rgba(255,255,255,0.14)',
    glowColour: A.c1, glowSize: 40, glowStrength: 0.45,
  });

  // crests + VS
  D.crest(ctx, T.W / 2 - 108, y + 96, 48, A, { image: assets.crestA });
  D.crest(ctx, T.W / 2 + 108, y + 96, 48, B, { image: assets.crestB });
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 26px ${T.FONT.bold}`;
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fillText('VS', T.W / 2, y + 98);

  // big record
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'center';
  ctx.font = `800 96px ${T.FONT.black}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${stats.aWins} – ${stats.bWins}`, T.W / 2, y + 244);
  ctx.font = `600 25px ${T.FONT.semi}`;
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.fillText(`${stats.draws} DRAWS IN ${stats.totalMatches} GAMES`, T.W / 2, y + 288);

  // verdict
  const verdict = stats.leader
    ? `${shortName(stats.leader).toUpperCase()} LEAD BY ${stats.leadMargin}`
    : 'DEAD LEVEL';
  const vc1 = stats.leader === stats.a ? A.c1 : stats.leader === stats.b ? B.c1 : T.BASE.draw;
  D.gradientText(ctx, verdict, T.W / 2, y + 372, {
    size: fitText(ctx, verdict, 800, 44, cardW - 90, T.FONT.black),
    c1: D.shade(vc1, 0.45), c2: '#ffffff',
  });

  // goal split
  const barX = x + 48, barW = cardW - 96, barY = y + 430;
  const total = stats.aGoals + stats.bGoals || 1;
  const aw = Math.max((stats.aGoals / total) * barW, 8);
  D.roundRect(ctx, barX, barY, barW, 16, 8);
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fill();
  D.roundRect(ctx, barX, barY, aw, 16, 8);
  ctx.fillStyle = A.c1;
  ctx.fill();
  D.roundRect(ctx, barX + aw, barY, Math.max(barW - aw, 8), 16, 8);
  ctx.fillStyle = B.c1;
  ctx.fill();

  ctx.font = `700 24px ${T.FONT.bold}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = D.shade(A.c1, 0.35);
  ctx.fillText(`${A.short} ${stats.aGoals}`, barX, barY + 56);
  ctx.textAlign = 'right';
  ctx.fillStyle = D.shade(B.c1, 0.35);
  ctx.fillText(`${stats.bGoals} ${B.short}`, barX + barW, barY + 56);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.font = `600 19px ${T.FONT.med}`;
  ctx.fillText('GOALS SCORED', T.W / 2, barY + 100);

  // key facts
  const facts = [];
  if (stats.longestRun.team) {
    const who = stats.longestRun.team === 'a' ? A.short : B.short;
    facts.push(`${who} ${stats.longestRun.len} IN A ROW`);
  }
  facts.push(`${stats.goalsPerGame} GOALS / GAME`);
  facts.push(`${stats.seasons.length} SEASONS`);
  ctx.font = `700 22px ${T.FONT.bold}`;
  let fx = x + 48;
  facts.forEach((f) => {
    const w = ctx.measureText(f).width + 44;
    if (fx + w > x + cardW - 40) return;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    D.roundRect(ctx, fx, y + 520, w, 52, 26);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(f, fx + w / 2, y + 548);
    ctx.textBaseline = 'alphabetic';
    fx += w + 12;
  });

  // question / CTA
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 34px ${T.FONT.xbold}`;
  ctx.fillStyle = D.shade(T.BASE.gold, 0.05);
  ctx.fillText(question || 'DID YOU GUESS IT?', T.W / 2, y + 660);

  ctx.font = `600 22px ${T.FONT.med}`;
  ctx.fillStyle = 'rgba(255,255,255,0.34)';
  ctx.fillText(`${stats.dataWindow} · openfootball · public domain`, T.W / 2, y + 820);

  ctx.restore();

  // brand mark, always in the same safe spot
  D.withFade(ctx, T.win(t, tm.endStart + 0.5, tm.endStart + 1.1), 0, () => {
    ctx.textAlign = 'center';
    ctx.font = `700 24px ${T.FONT.bold}`;
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillText('BALLS OF NEON', T.W / 2, 1620);
  });
}

/* ------------------------------------------------------------------ main */

function draw(ctx, t, stats, opts = {}) {
  const A = club(stats.a);
  const B = club(stats.b);
  const assets = opts.assets || {};
  const features = opts.features || [];
  const tm = timing(stats, { features });

  background(ctx, t, opts.bg || 'midnight');

  if (t < tm.endStart) {
    drawLive(ctx, t, stats, A, B, tm, assets);
    drawSpotlight(ctx, t, tm, stats, A, B, assets);
  } else {
    // hold the last live frame as a silent backdrop for the crossfade
    drawLive(ctx, tm.endStart - 0.02, stats, A, B, tm, assets);
    drawEnd(ctx, t, tm, stats, A, B, opts.question, assets);
  }
}

module.exports = { META, duration, timing, draw, background, shortName };
