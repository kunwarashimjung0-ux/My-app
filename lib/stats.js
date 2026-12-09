'use strict';
/**
 * Stats engine — turns the match index into everything the template needs.
 *
 * This is the "story" layer: given two clubs it produces the head-to-head
 * record, the chronological chip stream, the biggest wins, streaks and the
 * per-year timeline used to drive the counters.
 */

const fs = require('fs');
const path = require('path');

let INDEX = null;

function load() {
  if (INDEX) return INDEX;
  const file = path.join(__dirname, '..', 'data', 'matches.json');
  if (!fs.existsSync(file)) {
    throw new Error('data/matches.json missing — run `npm run ingest` first');
  }
  INDEX = JSON.parse(fs.readFileSync(file, 'utf8'));
  return INDEX;
}

function meta() {
  return load().meta;
}

function teams() {
  return load().teams;
}

function seasonLabel(dateStr) {
  if (!dateStr) return '';
  const y = parseInt(dateStr.slice(0, 4), 10);
  const m = parseInt(dateStr.slice(5, 7), 10);
  const start = m >= 7 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

function year(dateStr) {
  return parseInt(dateStr.slice(0, 4), 10);
}

/**
 * Head-to-head between two clubs.
 * Returns null when there is no meeting in the index.
 */
function headToHead(a, b, opts = {}) {
  const { matches, meta: m } = load();
  const comps = opts.comps && opts.comps.length ? new Set(opts.comps) : null;

  const games = [];
  for (const x of matches) {
    if (comps && !comps.has(x.c)) continue;
    if ((x.h === a && x.a === b) || (x.h === b && x.a === a)) games.push(x);
  }
  games.sort((x, y) => (x.t < y.t ? -1 : x.t > y.t ? 1 : 0));
  if (!games.length) return null;

  let aWins = 0, draws = 0, bWins = 0, aGoals = 0, bGoals = 0;
  const chips = [];
  let bestA = null, bestB = null;
  let runTeam = null, runLen = 0, longestRun = { team: null, len: 0 };

  for (const g of games) {
    const aIsHome = g.h === a;
    const ag = aIsHome ? g.hg : g.ag;
    const bg = aIsHome ? g.ag : g.hg;
    aGoals += ag;
    bGoals += bg;

    let result;
    if (ag > bg) { aWins++; result = 'a'; } else if (ag < bg) { bWins++; result = 'b'; } else { draws++; result = 'd'; }

    // streak tracking
    if (result === 'd') { runTeam = null; runLen = 0; }
    else {
      if (runTeam === result) runLen++;
      else { runTeam = result; runLen = 1; }
      if (runLen > longestRun.len) longestRun = { team: runTeam, len: runLen };
    }

    const margin = Math.abs(ag - bg);
    const rec = {
      date: g.t,
      year: year(g.t),
      season: g.s,
      home: g.h,
      away: g.a,
      hg: g.hg,
      ag: g.ag,
      aScore: ag,
      bScore: bg,
      aHome: aIsHome,
      result,
      margin,
      label: `${g.hg}–${g.ag}`,
    };
    chips.push(rec);

    if (ag > bg && (!bestA || margin > bestA.margin)) bestA = rec;
    if (bg > ag && (!bestB || margin > bestB.margin)) bestB = rec;
  }

  // cumulative series (one entry per match) — drives the animated counters
  const series = [];
  let ca = 0, cd = 0, cb = 0;
  for (const c of chips) {
    if (c.result === 'a') ca++; else if (c.result === 'd') cd++; else cb++;
    series.push({ i: series.length, year: c.year, aWins: ca, draws: cd, bWins: cb, label: c.label });
  }

  const first = games[0], last = games[games.length - 1];

  return {
    a, b,
    totalMatches: games.length,
    aWins, draws, bWins,
    aGoals, bGoals,
    aWinPct: Math.round((aWins / games.length) * 1000) / 10,
    drawPct: Math.round((draws / games.length) * 1000) / 10,
    bWinPct: Math.round((bWins / games.length) * 1000) / 10,
    goalsPerGame: Math.round(((aGoals + bGoals) / games.length) * 100) / 100,
    firstYear: year(first.t),
    lastYear: year(last.t),
    firstDate: first.t,
    lastDate: last.t,
    seasons: [...new Set(games.map((g) => g.s))],
    chips,
    series,
    bestA,
    bestB,
    longestRun,
    leader: aWins > bWins ? a : bWins > aWins ? b : null,
    leadMargin: Math.abs(aWins - bWins),
    dataWindow: `${year(first.t)}–${year(last.t)}`,
    comps: [...new Set(games.map((g) => g.c))],
    meta: { source: m.source, licence: m.licence, seasonCount: m.seasonCount },
  };
}

/** Compact stat bundle for previews (no chip payload). */
function summary(a, b) {
  const h = headToHead(a, b);
  if (!h) return null;
  const { chips, series, ...rest } = h;
  return rest;
}

module.exports = { headToHead, summary, teams, meta, seasonLabel, year, load };
