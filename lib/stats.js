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

/* ------------------------------------------------------------------ tables */

/**
 * Build a league table for one season+competition from the match index.
 * Only seasons with a complete set of fixtures produce a meaningful table, so
 * clubs that were outside the division simply have no entry for that year.
 */
function seasonTable(season, comp) {
  const idx = load();
  const rows = new Map();
  const row = (team) => {
    if (!rows.has(team)) {
      rows.set(team, { team, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 });
    }
    return rows.get(team);
  };

  let played = 0;
  for (const m of idx.matches) {
    if (m.s !== season) continue;
    if (comp && m.c !== comp) continue;
    played++;
    const h = row(m.h);
    const a = row(m.a);
    h.p++; a.p++;
    h.gf += m.hg; h.ga += m.ag;
    a.gf += m.ag; a.ga += m.hg;
    if (m.hg > m.ag) { h.w++; a.l++; h.pts += 3; }
    else if (m.hg < m.ag) { a.w++; h.l++; a.pts += 3; }
    else { h.d++; a.d++; h.pts++; a.pts++; }
  }

  const table = [...rows.values()].map((r) => ({ ...r, gd: r.gf - r.ga }));
  table.sort((x, y) => y.pts - x.pts || y.gd - x.gd || y.gf - x.gf || x.team.localeCompare(y.team));
  table.forEach((r, i) => { r.pos = i + 1; });
  return { season, comp, table, matchCount: played };
}

/** Every season a club appears in, most recent last. */
function clubSeasons(team) {
  const idx = load();
  const seen = new Map();
  for (const m of idx.matches) {
    if (m.h !== team && m.a !== team) continue;
    const key = m.s + '|' + m.c;
    if (!seen.has(key)) seen.set(key, { season: m.s, comp: m.c });
  }
  return [...seen.values()].sort((a, b) => a.season.localeCompare(b.season));
}

/**
 * A club's journey: where they finished in every season they appear in, with
 * the division, points and the outcome that matters (title, promoted,
 * relegated). This is what the journey template draws as a rising line.
 */
function clubJourney(team) {
  const seasons = clubSeasons(team);
  if (!seasons.length) return null;

  const out = [];
  for (const { season, comp } of seasons) {
    const { table, matchCount } = seasonTable(season, comp);
    const row = table.find((r) => r.team === team);
    if (!row) continue;
    const size = table.length;
    // A full double round-robin is size*(size-1) matches. Upstream files
    // occasionally carry a handful of play-off ties (2023-24 Championship has
    // five), and the missing 2024-25 season means a season can also be short.
    // Treat >=90% of the fixtures as a complete table and flag anything less so
    // the template never congratulates a club on a title it might not have won.
    const complete = matchCount >= 0.9 * size * (size - 1);
    const outcome = !complete ? null
      : row.pos === 1 ? 'champions'
      : row.pos >= size - 2 ? 'relegated'   // bottom three of either division
      : null;
    out.push({
      season, comp, pos: row.pos, size,
      pts: row.pts, p: row.p, w: row.w, d: row.d, l: row.l,
      gf: row.gf, ga: row.ga, gd: row.gd, complete, outcome,
    });
  }

  // Promotions and relegations are changes of division between consecutive
  // seasons. The first appearance in the data has no predecessor, so it can
  // never be called a promotion — that avoids crediting a club for arriving.
  for (let i = 1; i < out.length; i++) {
    const prev = out[i - 1];
    const cur = out[i];
    if (prev.comp === 'champ' && cur.comp === 'pl') cur.movement = 'promoted';
    else if (prev.comp === 'pl' && cur.comp === 'champ') cur.movement = 'relegated';
    else cur.movement = null;
  }
  if (out.length) out[0].movement = null;

  const champions = out.filter((s) => s.outcome === 'champions').length;
  // a Premier League title is worth calling out separately from a Championship
  const titles = out.filter((s) => s.outcome === 'champions' && s.comp === 'pl').length;
  const promotions = out.filter((s) => s.movement === 'promoted').length;
  const relegations = out.filter((s) => s.outcome === 'relegated').length;
  const best = out.reduce((b, s) => (!b || s.pos < b.pos ? s : b), null);
  const worst = out.reduce((w, s) => (!w || s.pos > w.pos ? s : w), null);

  return {
    team, seasons: out, first: out[0].season, last: out[out.length - 1].season,
    champions, titles, promotions,
    // relegation can be read two ways: finishing in the drop zone, or dropping a
    // division. They agree except where the data has a gap, so prefer the
    // division change and fall back to the table position.
    relegations: out.filter((s) => s.movement === 'relegated').length
      || out.filter((s) => s.outcome === 'relegated').length,
    best, worst,
    peakPts: out.reduce((b, s) => (!b || s.pts > b.pts ? s : b), null),
  };
}

module.exports.clubJourney = clubJourney;
module.exports.seasonTable = seasonTable;
module.exports.clubSeasons = clubSeasons;

/* ------------------------------------------------------- all-time PL table */

/**
 * Every club that has played in the Premier League, ranked by all-time points,
 * plus the season-by-season cumulative scoreline that drives the race chart.
 *
 * Only complete seasons are counted. If the table for a season is short (the
 * data has a gap, or the file carries extra play-off ties) then including it
 * would credit some clubs with points others never had the chance to earn, so
 * those seasons are skipped and reported in `skipped` rather than silently
 * distorting the ranking.
 */
function allTimeTable(comp = 'pl') {
  const idx = load();
  const seasons = [...new Set(idx.matches.filter((m) => m.c === comp).map((m) => m.s))].sort();

  const totals = new Map();
  const totalsFor = (team) => {
    if (!totals.has(team)) {
      totals.set(team, {
        team, pts: 0, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0,
        seasons: 0, bestPos: 99, bestSeason: null, titles: 0, first: null, last: null,
      });
    }
    return totals.get(team);
  };

  const frames = [];
  const skipped = [];

  for (const season of seasons) {
    const { table, matchCount } = seasonTable(season, comp);
    const size = table.length;
    // same completeness rule as the journey: a full double round-robin
    const complete = matchCount >= 0.9 * size * (size - 1);
    if (!complete) { skipped.push({ season, matchCount, size }); continue; }

    for (const r of table) {
      const t = totalsFor(r.team);
      t.pts += r.pts; t.p += r.p; t.w += r.w; t.d += r.d; t.l += r.l;
      t.gf += r.gf; t.ga += r.ga; t.seasons++;
      if (r.pos < t.bestPos) { t.bestPos = r.pos; t.bestSeason = season; }
      if (r.pos === 1) t.titles++;
      if (!t.first || season < t.first) t.first = season;
      if (!t.last || season > t.last) t.last = season;
    }

    // a frame is the ranking as it stood at the end of this season
    const ranked = [...totals.values()]
      .sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf)
      .map((t, i) => ({
        team: t.team, pts: t.pts, pos: i + 1,
        seasons: t.seasons, titles: t.titles,
      }));
    frames.push({ season, ranked });
  }

  const final = [...totals.values()]
    .sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf)
    .map((t, i) => ({ ...t, gd: t.gf - t.ga, pos: i + 1 }));

  // how much the top of the table actually moved, so the template can aim the
  // tension at the part of the ladder that is genuinely contested
  let changes = 0;
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1].ranked.slice(0, 10).map((r) => r.team);
    const b = frames[i].ranked.slice(0, 10).map((r) => r.team);
    if (a.join() !== b.join()) changes++;
  }

  return {
    comp,
    seasons: frames.map((f) => f.season),
    frames,
    final,
    skipped,
    teamCount: final.length,
    leader: final[0],
    churn: changes,
    first: frames.length ? frames[0].season : null,
    last: frames.length ? frames[frames.length - 1].season : null,
  };
}

module.exports.allTimeTable = allTimeTable;
