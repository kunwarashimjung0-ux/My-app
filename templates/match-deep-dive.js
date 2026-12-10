'use strict';
/**
 * Template: MATCH DEEP DIVE
 *
 * One game, told honestly. The data holds a final score and a date — no goal
 * times, no scorers — so this does NOT fake a minute-by-minute story. It
 * builds the context that is genuinely knowable and just as revealing:
 *
 *   1. the score, stamped
 *   2. how rare that score actually is, across 20,553 matches
 *   3. where both clubs finished that season
 *   4. the reverse fixture, and the run of results either side of it
 *
 * Input: two clubs, and optionally which meeting (0 = most recent).
 */

const T = require('../lib/theme');
const D = require('../lib/draw');
const { club, shortDisplay } = require('../lib/clubs');

const META = {
  id: 'match-deep-dive',
  name: 'One match',
  blurb: 'One game in full context — the score, the rarity, the season around it.',
  input: 'pair',
  dataset: 'meeting',   // one specific meeting, not the whole record
  refs: 'v01 Southampton 0-9 Leicester',
};

const G = {
  crestY: 196, crestR: 58,
  titleY: 356, titleY2: 428, subY: 494,
  scoreY: 650,
  kickerY: 768,
  rareCardY: 848, rareH: 156,
  seasonY: 1070, seasonH: 208,
  formY: 1340, formH: 176,
  footY: 1748,
};

function timing(dive) {
  return {
    total: 32,
    intro: 1.4,
    scoreAt: 1.4,
    rareAt: 4.4,
    seasonAt: 8.6,
    formAt: 14.4,
    closeAt: 20.4,
  };
}

const duration = (dive) => timing(dive).total;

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

function prettyDate(iso) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const y = iso.slice(0, 4);
  const m = parseInt(iso.slice(5, 7), 10) - 1;
  const d = parseInt(iso.slice(8, 10), 10);
  return `${d} ${months[m]} ${y}`;
}

function draw(ctx, t, dive, opts = {}) {
  const tm = timing(dive);
  const assets = opts.assets || {};
  const m = dive.match;
  const A = club(m.home);
  const B = club(m.away);
  background(ctx, t, opts.bg || 'midnight');

  /* ---------------- crests + score ---------------- */
  const cp = T.win(t, 0.05, 0.85);
  D.withFade(ctx, T.clamp(cp * 1.5), 0, () => {
    D.badge(ctx, T.W / 2 - 268, G.crestY, G.crestR, A, { image: assets.crestA || null });
    D.badge(ctx, T.W / 2 + 268, G.crestY, G.crestR, B, { image: assets.crestB || null });
  });

  const hp = T.win(t, 0.2, 0.95);
  D.withFade(ctx, hp, T.lerp(-26, 0, T.easeOut(hp)), () => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const l1 = shortDisplay(m.home).toUpperCase();
    const l2 = shortDisplay(m.away).toUpperCase();
    const s1 = fitText(ctx, l1, 800, 54, T.W - 200, T.FONT.black);
    ctx.font = `800 ${s1}px ${T.FONT.black}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(l1, T.W / 2, G.titleY);
    const s2 = fitText(ctx, l2, 800, 54, T.W - 200, T.FONT.black);
    ctx.font = `800 ${s2}px ${T.FONT.black}`;
    ctx.fillStyle = D.luminance(B.c1) < 0.18 ? D.shade(B.c1, 0.55) : B.c1;
    ctx.fillText(l2, T.W / 2, G.titleY2);

    ctx.font = `600 26px ${T.FONT.semi}`;
    ctx.fillStyle = 'rgba(255,255,255,0.46)';
    ctx.fillText(`${prettyDate(m.date)} · ${m.season}`, T.W / 2, G.subY);
  });

  // the scoreline, stamped
  const sp = T.win(t, tm.scoreAt, tm.scoreAt + 0.4);
  if (sp > 0) {
    const scale = T.lerp(1.18, 1, T.easeOut(sp));
    ctx.save();
    ctx.globalAlpha = T.easeOut(sp);
    ctx.translate(T.W / 2, G.scoreY);
    ctx.scale(scale, scale);
    const big = `${m.hg}-${m.ag}`;
    const size = fitText(ctx, big, 800, 230, T.W - 160, T.FONT.black);
    D.glow(ctx, 0, 0, 300, rgba(A.c1, 0.24 * sp));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${size}px ${T.FONT.black}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(big, 0, 0);
    ctx.restore();

    D.withFade(ctx, T.clamp((t - tm.scoreAt - 0.15) / 0.4), 0, () => {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 22px ${T.FONT.bold}`;
      ctx.fillStyle = rgba(m.margin >= 5 ? '#ff3b5c' : m.margin === 0 ? '#8b7bff' : '#48f0a0', 0.95);
      ctx.fillText(dive.kicker, T.W / 2, G.kickerY);
    });
  }

  /* ---------------- how rare ---------------- */
  const rp = T.win(t, tm.rareAt, tm.rareAt + 0.6);
  if (rp > 0) {
    D.withFade(ctx, T.easeOut(rp), T.lerp(30, 0, T.easeOut(rp)), () => {
      D.card(ctx, 90, G.rareCardY, T.W - 180, G.rareH, {
        radius: 22,
        fill: 'rgba(255,255,255,0.05)',
        stroke: 'rgba(255,255,255,0.10)',
        lineWidth: 1.4,
      });
      ctx.textBaseline = 'middle';

      const r = dive.rarity;
      const cells = [
        { v: r.sameScore, l: `times ${m.hg}-${m.ag} has happened` },
        { v: r.asBig, l: 'matches with a margin that big' },
        { v: r.asWild, l: 'matches with that many goals' },
      ];

      cells.forEach((c, i) => {
        const x = 90 + (T.W - 180) * ((i + 0.5) / 3);
        ctx.textAlign = 'center';
        D.counterRise(ctx, x, G.rareCardY + 58, c.v, {
          size: 44, colour: '#ffffff', t, font: T.FONT.black, changedAt: tm.rareAt + i * 0.12,
        });
        ctx.textAlign = 'center';
        ctx.font = `600 16px ${T.FONT.semi}`;
        ctx.fillStyle = 'rgba(255,255,255,0.36)';
        const words = D.wrap(ctx, c.l, (T.W - 180) / 3 - 26);
        words.slice(0, 2).forEach((line, k) => {
          ctx.fillText(line, x, G.rareCardY + 100 + k * 20);
        });
      });

      ctx.textAlign = 'center';
      ctx.font = `600 17px ${T.FONT.semi}`;
      ctx.fillStyle = 'rgba(255,255,255,0.24)';
      ctx.fillText(`OUT OF ${dive.rarity.of.toLocaleString()} MATCHES`, T.W / 2, G.rareCardY + G.rareH - 14);
    });
  }

  /* ---------------- both seasons ---------------- */
  const snp = T.win(t, tm.seasonAt, tm.seasonAt + 0.6);
  if (snp > 0) {
    D.withFade(ctx, T.easeOut(snp), T.lerp(30, 0, T.easeOut(snp)), () => {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 20px ${T.FONT.bold}`;
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.fillText(`WHERE THEY FINISHED IN ${m.season}`, T.W / 2, G.seasonY - 18);

      const sides = [
        { s: dive.homeSeason, c: A, name: shortDisplay(m.home), x: 90 },
        { s: dive.awaySeason, c: B, name: shortDisplay(m.away), x: T.W / 2 + 12 },
      ];

      sides.forEach((side, i) => {
        const w = T.W / 2 - 102;
        D.card(ctx, side.x, G.seasonY, w, G.seasonH, {
          radius: 20,
          fill: 'rgba(255,255,255,0.045)',
          stroke: rgba(side.c.c1, 0.3),
          lineWidth: 1.4,
        });
        if (!side.s) {
          ctx.textAlign = 'center';
          ctx.font = `600 20px ${T.FONT.semi}`;
          ctx.fillStyle = 'rgba(255,255,255,0.3)';
          ctx.fillText('no table data', side.x + w / 2, G.seasonY + G.seasonH / 2);
          return;
        }

        ctx.textAlign = 'left';
        ctx.font = `700 21px ${T.FONT.bold}`;
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.fillText(side.name, side.x + 24, G.seasonY + 34);

        ctx.font = `800 62px ${T.FONT.black}`;
        ctx.fillStyle = '#ffffff';
        ctx.fillText(`${side.s.pos}`, side.x + 24, G.seasonY + 100);
        const pw = ctx.measureText(`${side.s.pos}`).width;
        ctx.font = `800 20px ${T.FONT.bold}`;
        ctx.fillStyle = 'rgba(255,255,255,0.36)';
        ctx.fillText(ord(side.s.pos), side.x + 30 + pw, G.seasonY + 104);

        ctx.font = `600 18px ${T.FONT.semi}`;
        ctx.fillStyle = 'rgba(255,255,255,0.34)';
        ctx.fillText(`${side.s.pts} pts · ${side.s.w}W ${side.s.d}D ${side.s.l}L`, side.x + 24, G.seasonY + 148);
        ctx.textAlign = 'right';
        ctx.fillText(`OF ${side.s.size}`, side.x + w - 24, G.seasonY + 148);
      });
    });
  }

  /* ---------------- the run of results ---------------- */
  const fp = T.win(t, tm.formAt, tm.formAt + 0.6);
  if (fp > 0) {
    D.withFade(ctx, T.easeOut(fp), T.lerp(30, 0, T.easeOut(fp)), () => {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 20px ${T.FONT.bold}`;
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.fillText('THE OTHER MEETINGS AROUND IT', T.W / 2, G.formY - 18);

      D.card(ctx, 90, G.formY, T.W - 180, G.formH, {
        radius: 20,
        fill: 'rgba(255,255,255,0.04)',
        stroke: 'rgba(255,255,255,0.09)',
        lineWidth: 1.3,
      });

      // oldest -> newest, left to right, with this match highlighted in the middle
      const seq = [...dive.before.slice().reverse(), { current: true }, ...dive.after.slice().reverse()];
      const n = Math.max(seq.length, 1);
      const cellW = Math.min(74, (T.W - 240) / n);

      seq.forEach((row, i) => {
        const cx = T.W / 2 + (i - (n - 1) / 2) * cellW;
        const cy = G.formY + 62;
        if (row.current) {
          ctx.beginPath();
          ctx.arc(cx, cy, 24, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = `800 18px ${T.FONT.black}`;
          ctx.fillStyle = '#0b0a16';
          ctx.fillText(`${m.hg}-${m.ag}`, cx, cy);
          return;
        }
        ctx.beginPath();
        ctx.arc(cx, cy, 20, 0, Math.PI * 2);
        ctx.fillStyle = row.winner === m.home ? rgba(A.c1, 0.85)
          : row.winner === m.away ? rgba(B.c1, 0.85)
          : 'rgba(255,255,255,0.14)';
        ctx.fill();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `700 15px ${T.FONT.bold}`;
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.fillText(row.label, cx, cy);
        ctx.font = `600 13px ${T.FONT.semi}`;
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.fillText(String(row.year).slice(2), cx, cy + 34);
      });

      if (!dive.before.length && !dive.after.length) {
        ctx.textAlign = 'center';
        ctx.font = `600 19px ${T.FONT.semi}`;
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.fillText('this was their only recorded meeting', T.W / 2, G.formY + G.formH / 2 + 40);
      }
    });
  }

  /* ---------------- closing strip ---------------- */
  const clp = T.win(t, tm.closeAt, tm.closeAt + 0.7);
  if (clp > 0) {
    ctx.save();
    ctx.globalAlpha = clp;
    const base = ctx.createLinearGradient(0, G.footY - 90, 0, G.footY + 40);
    base.addColorStop(0, 'rgba(9,7,20,0)');
    base.addColorStop(1, 'rgba(9,7,20,0.9)');
    ctx.fillStyle = base;
    ctx.fillRect(0, G.footY - 90, T.W, 150);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 24px ${T.FONT.bold}`;
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    // label the reverse clearly: it is the return game, written with the same
    // club first as the headline score above, so the two compare directly
    const rev = dive.reverse
      ? `the return game: ${dive.reverse.scoreline}`
      : 'no return fixture in the data';
    ctx.fillText(rev, T.W / 2, G.footY - 18);
    ctx.restore();
  }

  /* ---------------- footer ---------------- */
  D.withFade(ctx, T.win(t, 0.6, 1.3), 0, () => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 20px ${T.FONT.semi}`;
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillText(`${(opts.credits && opts.credits.watermark) || 'BALLS OF NEON'} · openfootball · public domain`, T.W / 2, G.footY + 44);
  });
}

function ord(p) {
  return p === 1 ? 'ST' : p === 2 ? 'ND' : p === 3 ? 'RD' : 'TH';
}

module.exports = { META, duration, timing, draw, background, prettyDate };
