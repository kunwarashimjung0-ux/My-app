'use strict';
/**
 * Template: SEASON RECAP
 *
 * One season, told in four beats. The most reusable template in the set: any
 * club's fans, any of the 25 seasons in the data.
 *
 *   1. the final table, top to bottom, champions lit
 *   2. the story of the year — who rose, who fell, the gaps
 *   3. the extremes — biggest win, wildest game, best attack, best defence
 *   4. the numbers — goals, games, home wins
 *
 * Input: 'none', with the season chosen from a picker.
 */

const T = require('../lib/theme');
const D = require('../lib/draw');
const { club, shortDisplay } = require('../lib/clubs');
const { competitionShort } = require('../lib/stats');

const META = {
  id: 'season-recap',
  name: 'Season recap',
  blurb: 'One whole season: the table, the movers, the extremes, the numbers.',
  input: 'none',
  dataset: 'season',
  refs: 'v01 2015-16',
};

const G = {
  seasonY: 300,
  subY: 356,
  tableTop: 470,
  tableH: 780,          // the visible slice of the table
  rowH: 44,
  moversY: 1268,
  footY: 1810,
};

function timing(rec) {
  return {
    total: 34,
    tableAt: 1.5,
    moversAt: 12.2,
    extremesAt: 18.4,
    numbersAt: 25.4,
  };
}

const duration = (rec) => timing(rec).total;

function fitText(ctx, text, weight, size, maxWidth, family) {
  let s = size;
  ctx.font = `${weight} ${s}px ${family}`;
  while (ctx.measureText(text).width > maxWidth && s > 16) {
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

function draw(ctx, t, rec, opts = {}) {
  const tm = timing(rec);
  background(ctx, t, opts.bg || 'midnight');
  const champ = club(rec.champion.team);

  /* ---------------- header ---------------- */
  const hp = T.win(t, 0.1, 0.95);
  D.withFade(ctx, hp, T.lerp(-24, 0, T.easeOut(hp)), () => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const size = fitText(ctx, rec.season, 800, 132, T.W - 160, T.FONT.black);
    ctx.font = `800 ${size}px ${T.FONT.black}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(rec.season, T.W / 2, G.seasonY);

    ctx.font = `600 25px ${T.FONT.semi}`;
    ctx.fillStyle = 'rgba(255,255,255,0.46)';
    ctx.fillText(
      `${competitionShort(rec.comp)} · ${rec.matchCount} MATCHES`,
      T.W / 2, G.subY,
    );
  });

  /* ---------------- the table ---------------- */
  const tp = T.win(t, tm.tableAt, tm.tableAt + 0.5);
  if (tp > 0) {
    const rows = Math.min(rec.size, 16);
    const rowH = Math.min(G.rowH, (G.tableH - 70) / rows);
    const visible = rec.table.slice(0, rows);

    D.withFade(ctx, T.easeOut(tp), 0, () => {
      visible.forEach((r, i) => {
        const at = tm.tableAt + 0.15 + i * 0.10;
        const p = T.clamp((t - at) / 0.30);
        if (p <= 0) return;
        const y = G.tableTop + i * rowH;
        const c = club(r.team);
        const isChamp = r.pos === 1;

        ctx.save();
        ctx.globalAlpha = T.easeOut(p);
        ctx.translate(T.lerp(-22, 0, T.easeOut(p)), 0);

        if (isChamp) {
          // the champion's row gets a lit plate
          const g = ctx.createLinearGradient(70, 0, T.W - 70, 0);
          g.addColorStop(0, rgba(c.c1, 0.34));
          g.addColorStop(1, rgba(c.c1, 0.06));
          ctx.fillStyle = g;
          D.roundRect(ctx, 66, y - rowH / 2 + 2, T.W - 132, rowH - 4, 8);
          ctx.fill();
        } else if (r.pos === 2 || r.pos === 3) {
          ctx.fillStyle = 'rgba(255,255,255,0.025)';
          D.roundRect(ctx, 66, y - rowH / 2 + 2, T.W - 132, rowH - 4, 8);
          ctx.fill();
        }

        ctx.textBaseline = 'middle';
        ctx.textAlign = 'right';
        ctx.font = `800 ${isChamp ? 24 : 20}px ${T.FONT.black}`;
        ctx.fillStyle = isChamp ? '#ffd447' : 'rgba(255,255,255,0.32)';
        ctx.fillText(String(r.pos), 112, y);

        // club colour tick
        ctx.fillStyle = rgba(D.luminance(c.c1) < 0.10 ? D.shade(c.c1, 0.5) : c.c1, 0.95);
        D.roundRect(ctx, 128, y - 8, 5, 16, 2.5);
        ctx.fill();

        ctx.textAlign = 'left';
        ctx.font = `${isChamp ? 800 : 600} ${isChamp ? 25 : 22}px ${isChamp ? T.FONT.black : T.FONT.semi}`;
        ctx.fillStyle = isChamp ? '#ffffff' : 'rgba(255,255,255,0.82)';
        ctx.fillText(shortDisplay(r.team), 146, y);

        ctx.textAlign = 'right';
        ctx.font = `700 20px ${T.FONT.bold}`;
        ctx.fillStyle = isChamp ? '#ffd447' : 'rgba(255,255,255,0.72)';
        ctx.fillText(`${r.pts}`, T.W - 96, y);

        ctx.font = `600 15px ${T.FONT.semi}`;
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.fillText(`${r.gd >= 0 ? '+' : ''}${r.gd}`, T.W - 132, y);
        ctx.restore();
      });

      // if the table is longer than the visible slice, say so
      if (rec.size > rows) {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `600 17px ${T.FONT.semi}`;
        ctx.fillStyle = 'rgba(255,255,255,0.26)';
        ctx.fillText(`+ ${rec.size - rows} MORE`, T.W / 2, G.tableTop + rows * rowH + 14);
      }
    });
  }

  /* ---------------- the story: movers ---------------- */
  const mp = T.win(t, tm.moversAt, tm.moversAt + 0.6);
  if (mp > 0) {
    const moves = rec.movers || {};
    D.withFade(ctx, T.easeOut(mp), T.lerp(24, 0, T.easeOut(mp)), () => {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 19px ${T.FONT.bold}`;
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.fillText(`THE STORY OF ${rec.season}`, T.W / 2, G.moversY - 40);

      const cards = [
        moves.up ? {
          label: 'BIGGEST RISE', team: moves.up.team, from: moves.up.from, to: moves.up.to,
          colour: '#48f0a0', dir: 'up',
        } : null,
        { label: 'CHAMPIONS', team: rec.champion.team, pts: rec.champion.pts, colour: '#ffd447', dir: 'cup' },
        moves.down ? {
          label: 'BIGGEST FALL', team: moves.down.team, from: moves.down.from, to: moves.down.to,
          colour: '#ff3b5c', dir: 'down',
        } : null,
      ].filter(Boolean);

      const gap = 18;
      const w = (T.W - 120 - gap * (cards.length - 1)) / cards.length;
      cards.forEach((card, i) => {
        const x = 60 + i * (w + gap);
        const c = club(card.team);
        D.card(ctx, x, G.moversY, w, 210, {
          radius: 18,
          fill: 'rgba(255,255,255,0.045)',
          stroke: rgba(card.colour, 0.32),
          lineWidth: 1.4,
        });

        ctx.textAlign = 'center';
        ctx.font = `800 14px ${T.FONT.bold}`;
        ctx.fillStyle = rgba(card.colour, 0.9);
        ctx.fillText(card.label, x + w / 2, G.moversY + 26);

        // a badge on the champion's card, so the best club in the video carries
        // the same mark as everywhere else; the mover cards keep their arrows
        if (card.dir === 'cup') {
          D.badge(ctx, x + w / 2, G.moversY + 118, 38, c, {
            image: (opts.assets || {}).crestA || null,
            spin: -Math.PI / 2 + Math.sin(t * 1.1) * 0.2,
          });
        }

        const nm = fitText(ctx, shortDisplay(card.team), 800, 22, w - 30, T.FONT.black);
        ctx.font = `800 ${nm}px ${T.FONT.black}`;
        ctx.fillStyle = '#ffffff';
        ctx.fillText(shortDisplay(card.team), x + w / 2, G.moversY + 60);

        if (card.dir === 'cup') {
          D.trophy(ctx, x + w / 2 - 44, G.moversY + 178, 28, { fill: '#ffd447', line: 'rgba(28,18,2,0.6)' });
          ctx.textAlign = 'left';
          ctx.font = `800 21px ${T.FONT.black}`;
          ctx.fillStyle = '#ffd447';
          ctx.fillText(`${card.pts} PTS`, x + w / 2 - 22, G.moversY + 186);
          ctx.textAlign = 'center';
        } else {
          ctx.font = `800 34px ${T.FONT.black}`;
          ctx.fillStyle = card.colour;
          ctx.fillText(`${card.from}`, x + w / 2 - 26, G.moversY + 132);

          // an arrow drawn, not typed
          ctx.save();
          ctx.translate(x + w / 2 + 4, G.moversY + 132);
          ctx.beginPath();
          if (card.dir === 'up') {
            ctx.moveTo(0, -14); ctx.lineTo(9, 6); ctx.lineTo(-9, 6);
          } else {
            ctx.moveTo(0, 14); ctx.lineTo(9, -6); ctx.lineTo(-9, -6);
          }
          ctx.closePath();
          ctx.fillStyle = card.colour;
          ctx.fill();
          ctx.restore();

          ctx.font = `800 34px ${T.FONT.black}`;
          ctx.fillStyle = '#ffffff';
          ctx.fillText(`${card.to}`, x + w / 2 + 30, G.moversY + 132);

          ctx.font = `600 15px ${T.FONT.semi}`;
          ctx.fillStyle = 'rgba(255,255,255,0.34)';
          ctx.fillText(`${card.from}th → ${card.to}${ord(card.to)}`, x + w / 2, G.moversY + 176);
        }
      });
    });
  }

  /* ---------------- the extremes ---------------- */
  const ep = T.win(t, tm.extremesAt, tm.extremesAt + 0.6);
  if (ep > 0) {
    D.withFade(ctx, T.easeOut(ep), T.lerp(24, 0, T.easeOut(ep)), () => {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 19px ${T.FONT.bold}`;
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.fillText('AND THE EXTREMES', T.W / 2, G.moversY + 252);

      const items = [
        // the label is home-away, so name it that way: "Aston Villa 0-6 Liverpool"
        // reads correctly, "Liverpool beat Aston Villa" next to 0-6 does not
        rec.biggestWin ? { l: 'BIGGEST WIN', v: rec.biggestWin.label, s: `${shortDisplay(rec.biggestWin.home)} v ${shortDisplay(rec.biggestWin.away)}` } : null,
        rec.wildest ? { l: 'WILDEST GAME', v: rec.wildest.label, s: `${shortDisplay(rec.wildest.home)} v ${shortDisplay(rec.wildest.away)}` } : null,
        rec.bestAttack ? { l: 'BEST ATTACK', v: String(rec.bestAttack.gf), s: `${shortDisplay(rec.bestAttack.team)} goals` } : null,
        rec.bestDefence ? { l: 'BEST DEFENCE', v: String(rec.bestDefence.ga), s: `${shortDisplay(rec.bestDefence.team)} conceded` } : null,
      ].filter(Boolean);

      const gap = 12;
      const w = (T.W - 120 - gap * 3) / 4;
      items.forEach((item, i) => {
        const x = 60 + i * (w + gap);
        D.card(ctx, x, G.moversY + 276, w, 128, {
          radius: 16,
          fill: 'rgba(255,255,255,0.035)',
          stroke: 'rgba(255,255,255,0.08)',
          lineWidth: 1.2,
        });
        ctx.textAlign = 'center';
        ctx.font = `800 13px ${T.FONT.bold}`;
        ctx.fillStyle = 'rgba(255,255,255,0.34)';
        ctx.fillText(item.l, x + w / 2, G.moversY + 300);

        ctx.font = `800 40px ${T.FONT.black}`;
        ctx.fillStyle = '#ffffff';
        ctx.fillText(item.v, x + w / 2, G.moversY + 340);

        ctx.font = `600 13px ${T.FONT.semi}`;
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        const lines = D.wrap(ctx, item.s, w - 20);
        lines.slice(0, 2).forEach((line, k) => {
          ctx.fillText(line, x + w / 2, G.moversY + 372 + k * 16);
        });
      });
    });
  }

  /* ---------------- closing numbers ---------------- */
  const np = T.win(t, tm.numbersAt, tm.numbersAt + 0.7);
  if (np > 0) {
    // a hard cut to its own scene: at 0.72 alpha the table read through the
    // labels and collided with them
    ctx.save();
    ctx.globalAlpha = T.easeOut(np);
    const base = ctx.createLinearGradient(0, 0, T.W * 0.5, T.H);
    base.addColorStop(0, 'rgba(9,7,20,1)');
    base.addColorStop(0.55, 'rgba(17,11,36,1)');
    base.addColorStop(1, 'rgba(24,10,34,1)');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, T.W, T.H);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 20px ${T.FONT.bold}`;
    ctx.fillStyle = 'rgba(255,255,255,0.38)';
    ctx.fillText(`${rec.season} IN NUMBERS`, T.W / 2, 620);

    const nums = [
      { v: String(rec.matchCount), l: 'MATCHES' },
      { v: String(rec.goals), l: 'GOALS' },
      { v: rec.goalsPerGame.toFixed(2), l: 'GOALS A GAME' },
    ];
    nums.forEach((n, i) => {
      const y = 730 + i * 200;
      const at = tm.numbersAt + 0.1 + i * 0.25;
      if (t < at) return;
      D.counterRise(ctx, T.W / 2, y, n.v, {
        size: 82, colour: i === 1 ? '#00e5ff' : '#ffffff', t, font: T.FONT.black, changedAt: at,
      });
      ctx.textAlign = 'center';
      ctx.font = `700 21px ${T.FONT.bold}`;
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.fillText(n.l, T.W / 2, y + 66);
    });
    ctx.restore();
  }

  /* ---------------- footer ---------------- */
  D.withFade(ctx, T.win(t, 0.5, 1.2), 0, () => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 20px ${T.FONT.semi}`;
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillText(`${(opts.credits && opts.credits.watermark) || 'BALLS OF NEON'} · openfootball · public domain`, T.W / 2, G.footY);
  });
}

function ord(p) {
  return p === 1 ? 'ST' : p === 2 ? 'ND' : p === 3 ? 'RD' : 'TH';
}

module.exports = { META, duration, timing, draw, background };
