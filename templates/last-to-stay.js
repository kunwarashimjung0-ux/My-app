'use strict';
/**
 * Template: LAST TO STAY
 *
 * The elimination format. A field of clubs sits in a ring; one is cut every
 * beat, its crest flying down into a ribbon that fills across the bottom like a
 * progress bar. The field shrinks until a single club is left standing.
 *
 * The metric is stated plainly on screen at all times, because an elimination
 * video is only as good as its rule: "MOST SEASONS IN THE PREMIER LEAGUE" or
 * "MOST POINTS", with the countdown readout showing the value that is being
 * beaten as the number to survive.
 */

const T = require('../lib/theme');
const D = require('../lib/draw');
const { club, shortDisplay } = require('../lib/clubs');

const META = {
  id: 'last-to-stay',
  name: 'Last to stay',
  blurb: 'The whole field in a ring, eliminated one by one until one club stands.',
  input: 'none',
  dataset: 'elimination',
  refs: 'v02 / v06',
};

const G = {
  kickerY: 262,
  ringCx: 540,
  ringCy: 790,
  ringRx: 384,
  ringRy: 336,
  crestMin: 26,
  crestMax: 46,
  ribbonY: 1276,
  ribbonH: 26,
  readoutY: 1400,
  footY: 1750,
};

/** Seconds between eliminations. Fast while the field is big, slower at the end. */
function beatAt(i, count) {
  // compress the early cuts: 0.22s each while 46 are up, stretching to 0.62s
  // for the final few so the last names have time to be read
  const t = i / Math.max(count - 1, 1);
  return T.lerp(0.20, 0.62, Math.pow(t, 1.5));
}

function timing(elim) {
  const n = elim.order.length;
  const intro = 2.2;
  let t = intro;
  const beats = [];
  for (let i = 0; i < n; i++) {
    const dur = beatAt(i, n);
    beats.push({ i, at: t, dur });
    t += dur;
  }
  const elimEnd = t;              // last club cut: only the winner remains
  return {
    total: Math.ceil(elimEnd + 5.0),
    intro, beats, elimEnd,
    winnerAt: elimEnd + 0.5,
    endAt: elimEnd + 4.4,
  };
}

const duration = (elim) => timing(elim).total;

function fitText(ctx, text, weight, size, maxWidth, family) {
  let s = size;
  ctx.font = `${weight} ${s}px ${family}`;
  while (ctx.measureText(text).width > maxWidth && s > 14) {
    s -= 1;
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

/** How many have been eliminated by time t. */
function cutCount(t, tm) {
  let n = 0;
  for (const b of tm.beats) if (t >= b.at) n = b.i + 1;
  return n;
}

function draw(ctx, t, elim, opts = {}) {
  const tm = timing(elim);
  background(ctx, t, opts.bg || 'midnight');

  const total = elim.order.length;
  const cut = cutCount(t, tm);
  const survivors = elim.order.slice(cut);
  const lastCut = cut > 0 ? elim.order[cut - 1] : null;

  /* ---------------- header ---------------- */
  const hp = T.win(t, 0.1, 1.0);
  D.withFade(ctx, hp, T.lerp(-22, 0, T.easeOut(hp)), () => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `800 26px ${T.FONT.bold}`;
    ctx.fillStyle = rgba('#ff2bd1', 0.9);
    ctx.fillText('LAST TO STAY WINS', T.W / 2, G.kickerY);

    ctx.font = `800 44px ${T.FONT.black}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(elim.label, T.W / 2, G.kickerY + 56);

    ctx.font = `600 21px ${T.FONT.semi}`;
    ctx.fillStyle = 'rgba(255,255,255,0.36)';
    ctx.fillText(`ALL ${total} CLUBS · ${elim.first} → ${elim.last}`, T.W / 2, G.kickerY + 94);
  });

  /* ---------------- the ring ---------------- */
  const n = Math.max(survivors.length, 1);
  const radius = n <= 6 ? G.crestMax + 8 : T.lerp(G.crestMax, G.crestMin, Math.min(n / 46, 1));

  survivors.forEach((row, i) => {
    // keep the ring positions stable as the field shrinks: survivors re-space
    // evenly, which keeps the ring readable at every size
    const angle = -Math.PI / 2 + (i / n) * Math.PI * 2;
    const x = G.ringCx + Math.cos(angle) * G.ringRx;
    const y = G.ringCy + Math.sin(angle) * G.ringRy;
    const c = club(row.team);

    // the most recently cut club leaves a fading ghost so the eye can follow it
    const isFinalFew = survivors.length <= 3;
    // Badges in the ring: same neon arc + ball unit as everywhere else. The
    // football is cheap (a handful of paths), so 46 of them a frame is fine;
    // uploaded crests are only ever a couple of clubs at a time.
    const img = crestFor(row.team, opts.assets, elim);
    D.badge(ctx, x, y, radius, c, {
      image: img,
      // the ring slows its spin for the final few, which reads as breathing
      spin: -Math.PI / 2 + (survivors.length <= 6 ? Math.sin(t * 1.6) * 0.5 : 0),
      gapAngle: Math.PI * (survivors.length <= 6 ? 0.62 : 0.5),
    });

    if (isFinalFew) {
      // name the last few clubs still standing
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const size = fitText(ctx, shortDisplay(row.team), 700, 19, 150, T.FONT.bold);
      ctx.font = `700 ${size}px ${T.FONT.bold}`;
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      ctx.fillText(shortDisplay(row.team), x, y + radius + 24);
    }
  });

  /* ---------------- the cut: name + value ---------------- */
  if (lastCut) {
    const beat = tm.beats[cut - 1];
    const since = t - beat.at;
    const p = T.clamp(since / 0.22);
    if (p < 1.6) {
      const alpha = since < 0.45 ? 1 : T.clamp(1 - (since - 0.45) / 0.3);
      ctx.save();
      ctx.globalAlpha = alpha * T.easeOut(T.clamp(p * 2));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 22px ${T.FONT.bold}`;
      ctx.fillStyle = '#ff3b5c';
      ctx.fillText('OUT', T.W / 2, G.ringCy - 46);

      const name = shortDisplay(lastCut.team).toUpperCase();
      const size = fitText(ctx, name, 800, 46, T.W - 220, T.FONT.black);
      ctx.font = `800 ${size}px ${T.FONT.black}`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(name, T.W / 2, G.ringCy + 4);

      ctx.font = `700 20px ${T.FONT.bold}`;
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.fillText(`${lastCut.score} ${elim.unit}`, T.W / 2, G.ringCy + 44);
      ctx.restore();
    }
  }

  /* ---------------- the ribbon ---------------- */
  const rx = 90;
  const rw = T.W - 180;
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  D.roundRect(ctx, rx, G.ribbonY, rw, G.ribbonH, G.ribbonH / 2);
  ctx.fill();

  const filled = (cut / total) * rw;
  if (filled > 1) {
    const g = ctx.createLinearGradient(rx, 0, rx + rw, 0);
    g.addColorStop(0, '#ff3b5c');
    g.addColorStop(0.6, '#ff2bd1');
    g.addColorStop(1, '#00e5ff');
    ctx.fillStyle = g;
    D.roundRect(ctx, rx, G.ribbonY, Math.max(filled, G.ribbonH), G.ribbonH, G.ribbonH / 2);
    ctx.fill();
  }
  ctx.restore();

  /* ---------------- readouts ---------------- */
  D.withFade(ctx, T.win(t, 1.4, 2.0), 0, () => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // how many are left
    for (let k = 0; k < 2; k++) {
      const x = k === 0 ? 200 : T.W - 200;
      ctx.font = `800 15px ${T.FONT.bold}`;
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.fillText(k === 0 ? 'STILL IN' : 'ELIMINATED', x, G.readoutY - 26);

      D.counterRise(ctx, x, G.readoutY + 22, k === 0 ? survivors.length : cut, {
        size: 54, colour: k === 0 ? '#ffffff' : 'rgba(255,255,255,0.55)',
        t, font: T.FONT.black, changedAt: k === 0 ? (tm.beats[cut - 1] || { at: 0 }).at : 0,
      });
    }

    // The number to beat is what the next club out would have to beat: the
    // LOWEST score still standing. elim.order is worst-first (that is the
    // elimination order), so slice(cut) keeps that order and the weakest club
    // still standing is survivors[0]. Reading the last element showed the
    // current LEADER — so the readout said "Barcelona 9" while Barcelona was
    // winning, which made the countdown look broken.
    if (survivors.length > 1) {
      const weakest = survivors[0];
      ctx.textAlign = 'center';
      ctx.font = `700 15px ${T.FONT.bold}`;
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.fillText('NEXT ONE OUT', T.W / 2, G.readoutY - 26);
      D.counterRise(ctx, T.W / 2, G.readoutY + 22, weakest.score, {
        size: 54, colour: '#ffd447', t, font: T.FONT.black,
        changedAt: (tm.beats[cut - 1] || { at: 0 }).at,
      });
      // say who it is, so the number has a face
      ctx.font = `600 15px ${T.FONT.semi}`;
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillText(shortDisplay(weakest.team), T.W / 2, G.readoutY + 62);
    }
  });

  /* ---------------- the winner ---------------- */
  if (t >= tm.winnerAt) {
    const w = elim.winner;
    const c = club(w.team);
    const p = T.win(t, tm.winnerAt, tm.winnerAt + 0.7);

    // The base is painted at full opacity BEFORE any fade, so the outgoing ring
    // and its readouts can never ghost through the winner card. Fading the base
    // with everything else was showing the old numbers underneath.
    // Opaque wash so the outgoing ring cannot ghost through, in the palette of
    // THIS video — otherwise a deep-red La Liga reveal snaps back to indigo.
    ctx.fillStyle = D.wash(ctx, opts.bg);
    ctx.fillRect(0, 0, T.W, T.H);

    ctx.save();
    ctx.globalAlpha = T.easeOut(p);

    D.glow(ctx, T.W / 2, 790, 520, rgba('#ffd447', 0.22 * p));

    // the winner gets a full badge, ball-or-crest, sized to sit under the trophy
    D.badge(ctx, T.W / 2, 790, 120, c, {
      image: crestFor(w.team, opts.assets, elim),
      spin: -Math.PI / 2 + Math.sin(t * 1.1) * 0.22,
      gapAngle: Math.PI * 0.56,
    });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 22px ${T.FONT.bold}`;
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fillText('LAST TO STAY', T.W / 2, 962);

    const name = shortDisplay(w.team).toUpperCase();
    const size = fitText(ctx, name, 800, 68, T.W - 160, T.FONT.black);
    ctx.font = `800 ${size}px ${T.FONT.black}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(name, T.W / 2, 1052);

    // Several clubs can survive every season in the data. When that happens the
    // honest card is the shared record plus who else is level, not a silent
    // tie-break dressed up as a solo winner.
    const tied = elim.tieCount > 1;
    ctx.font = `800 30px ${T.FONT.black}`;
    ctx.fillStyle = '#ffd447';
    ctx.fillText(tied ? `= ${w.score} ${elim.unit}` : `${w.score} ${elim.unit}`, T.W / 2, 1126);

    ctx.font = `600 21px ${T.FONT.semi}`;
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    ctx.fillText(
      tied
        ? `JOINT RECORD WITH ${elim.tieCount - 1} OTHER${elim.tieCount > 2 ? 'S' : ''}`
        : `${w.titles} TITLES · BEST FINISH ${ord(w.best)} · ${w.seasons} SEASONS`,
      T.W / 2, 1186,
    );

    if (tied) {
      // name the clubs that share it, so the video never overstates one club
      const others = elim.tied.slice(1).map((r) => shortDisplay(r.team));
      const shown = others.slice(0, 4).join(' · ') + (others.length > 4 ? ` +${others.length - 4}` : '');
      const line = fitText(ctx, shown, 19, 26, T.W - 180, T.FONT.semi);
      ctx.font = `600 ${line}px ${T.FONT.semi}`;
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.fillText(shown, T.W / 2, 1232);
    }

    ctx.font = `700 24px ${T.FONT.bold}`;
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.fillText(opts.credits && opts.credits.question ? opts.credits.question : 'DID YOU GUESS IT?', T.W / 2, 1320);
    ctx.restore();
  }

  /* ---------------- footer ---------------- */
  if (t < tm.winnerAt) {
    D.withFade(ctx, T.win(t, 0.5, 1.2), 0, () => {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `600 19px ${T.FONT.semi}`;
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      ctx.fillText(`${(opts.credits && opts.credits.watermark) || 'BALLS OF NEON'} · openfootball · public domain`, T.W / 2, G.footY);
    });
  }
}

function ord(p) {
  return p === 1 ? '1ST' : p === 2 ? '2ND' : p === 3 ? '3RD' : `${p}TH`;
}

/** Asset key for a club, so an uploaded crest can be found by team name. */
function crestKey(team) {
  return 'crest_' + String(team).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

/**
 * The crest to put inside a club's badge, or null to keep the drawn football.
 *
 * Accepts either a per-club key (`crest_manchester_united`, used by the CLI and
 * by any caller that knows every club) or the app's two upload slots, where A
 * is the winner and B the runner-up — the only two clubs a viewer can name up
 * front in an elimination video.
 */
function crestFor(team, assets, elim) {
  const a = assets || {};
  // A crest bound to a club by name is authoritative; the generic A/B slots are
  // only a fallback for callers that never say which club an upload is for.
  // Without this order, a crest uploaded FOR Arsenal would also be drawn on the
  // winner's badge just because it arrived in slot A.
  const named = Object.keys(a).some((k) => /^crest_/.test(k));
  const byName = a[crestKey(team)];
  if (byName) return byName;
  if (named) return null;
  if (elim && elim.winner && team === elim.winner.team && a.crestA) return a.crestA;
  if (elim && elim.runnerUp && team === elim.runnerUp.team && a.crestB) return a.crestB;
  return null;
}

module.exports = { META, duration, timing, draw, background, cutCount, crestKey, crestFor };
