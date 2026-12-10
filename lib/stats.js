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

/** The human name of a competition id, e.g. 'ligue1' -> 'Ligue 1'. */
function competitionName(comp) {
  const found = (meta().competitions || []).find((c) => c.id === comp);
  return found ? found.name : String(comp || '').toUpperCase();
}

/**
 * The short label a template paints in caps: 'PREMIER LEAGUE', 'CHAMPIONS
 * LEAGUE'. Templates used to hardcode these two and every new league came out
 * labelled 'CHAMPIONSHIP'.
 */
function competitionShort(comp) {
  const map = { pl: 'PREMIER LEAGUE', champ: 'CHAMPIONSHIP', ucl: 'CHAMPIONS LEAGUE', liga2: 'LA LIGA 2' };
  return map[comp] || competitionName(comp).toUpperCase();
}

/** What a title in this competition is called: 'PL TITLES' vs 'EUROPEAN CUPS'. */
function titleLabel(comp) {
  if (CUP_COMPS.has(comp)) return 'EUROPEAN CUPS';
  const map = {
    pl: 'PL TITLES', champ: 'DIVISION TITLES', liga: 'LA LIGA TITLES',
    liga2: 'DIVISION TITLES', seriea: 'SCUDETTI', bundesliga: 'BUNDESLIGA TITLES',
    ligue1: 'LIGUE 1 TITLES',
  };
  return map[comp] || `${competitionShort(comp)} TITLES`;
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

/**
 * Is this competition a league (every club plays every other home and away) or a
 * cup (group stage + knockout, where a "complete" flag means nothing)?
 *
 * The distinction matters because the completeness check that protects league
 * tables would reject every Champions League season as incomplete.
 */
const CUP_COMPS = new Set(['ucl']);
const isCup = (comp) => CUP_COMPS.has(comp);

/**
 * The domestic pyramid each competition belongs to.
 *
 * A club's journey is not its top-flight journey: Leicester City spends seasons
 * in the Championship, and without that division there are no promotions to
 * count. Asking for "the Premier League journey" therefore means "the English
 * pyramid", with the top flight in front so the headline is about the top flight.
 */
const PYRAMID = {
  pl: ['pl', 'champ'],
  champ: ['pl', 'champ'],
  liga: ['liga', 'liga2'],
  liga2: ['liga', 'liga2'],
  seriea: ['seriea'],
  bundesliga: ['bundesliga'],
  ligue1: ['ligue1'],
  ucl: ['ucl'],
};
const TIER = { pl: 1, champ: 2, liga: 1, liga2: 2, seriea: 1, bundesliga: 1, ligue1: 1 };
const pyramidOf = (comp) => PYRAMID[comp] || [comp];
/**
 * The competitions a video about `comp` should draw on: its whole division
 * ladder for a league, just itself for a cup. Callers that build a picker and
 * callers that build the payload must use the same frame or the picker will
 * offer meetings the video excludes.
 */
const frameFor = (comp) => (isCup(comp) ? [comp] : pyramidOf(comp));

/**
 * Did this club win the final of a cup competition in this season?
 *
 * A shootout win is a trophy but NOT a win, so the drawn final is settled by
 * the pens flag rather than by treating the scoreline as a victory.
 */
function wonFinal(team, season, comp) {
  const { matches } = load();
  for (const m of matches) {
    if (m.c !== comp || m.s !== season || m.stage !== 'Final') continue;
    if (m.h !== team && m.a !== team) continue;
    if (m.hg > m.ag) return m.h === team;
    if (m.ag > m.hg) return m.a === team;
    // level after extra time: a shootout decides it, and the winner is the
    // club recorded first in upstream's "home pens, away pens" convention
    return m.pens ? m.h === team : false;
  }
  return false;
}

/**
 * Every season a club appears in, oldest first.
 *
 * With the continental data loaded a club can appear in BOTH its domestic
 * league and the Champions League in one season, so a caller that wants a
 * journey must say which competition it means. `comp: null` means every
 * competition, which is only right for "what has this club ever played in".
 */
function clubSeasons(team, comp = 'pl') {
  const idx = load();
  const want = Array.isArray(comp) ? new Set(comp) : comp ? new Set([comp]) : null;
  const seen = new Map();
  for (const m of idx.matches) {
    if (want && !want.has(m.c)) continue;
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
function clubJourney(team, comp = 'pl') {
  // the journey spans the club's whole division ladder, not one division of it
  const seasons = clubSeasons(team, isCup(comp) ? comp : comp ? pyramidOf(comp) : null);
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
    const complete = isCup(comp) ? matchCount > 0 : matchCount >= 0.9 * size * (size - 1);
    // A cup has no league table to win, so the winner is whoever won the final.
    const cupWin = isCup(comp) ? wonFinal(team, season, comp) : false;
    const outcome = isCup(comp) ? (cupWin ? 'champions' : null)
      : !complete ? null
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
    // promotion/relegation is only knowable where the two divisions are both
    // in the data (England). A move between, say, La Liga and the Champions
    // League is not a relegation, so it never sets a movement.
    const sameLadder = pyramidOf(prev.comp).includes(cur.comp);
    const up = sameLadder && (TIER[prev.comp] || 1) > (TIER[cur.comp] || 1);
    const down = sameLadder && (TIER[prev.comp] || 1) < (TIER[cur.comp] || 1);
    if (up) cur.movement = 'promoted';
    else if (down) cur.movement = 'relegated';
    else cur.movement = null;
  }
  if (out.length) out[0].movement = null;

  const champions = out.filter((s) => s.outcome === 'champions').length;
  // a top-flight title is worth calling out separately from a second division
  const TOP_FLIGHT = ['pl', 'liga', 'seriea', 'bundesliga', 'ligue1'];
  const titles = out.filter((s) => s.outcome === 'champions'
    && (TOP_FLIGHT.includes(s.comp) || isCup(s.comp))).length;
  const promotions = out.filter((s) => s.movement === 'promoted').length;
  const relegations = out.filter((s) => s.outcome === 'relegated').length;
  const best = out.reduce((b, s) => (!b || s.pos < b.pos ? s : b), null);
  const worst = out.reduce((w, s) => (!w || s.pos > w.pos ? s : w), null);

  return {
    team, comp, seasons: out, first: out[0].season, last: out[out.length - 1].season,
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
module.exports.frameFor = frameFor;
module.exports.competitionName = competitionName;
module.exports.competitionShort = competitionShort;
module.exports.titleLabel = titleLabel;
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
    // same completeness rule as the journey: a full double round-robin. Cups
    // have no such shape, so a cup season is complete as long as it has games.
    const complete = isCup(comp) ? matchCount > 0 : matchCount >= 0.9 * size * (size - 1);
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

/* ---------------------------------------------------------------- records */

/** A match, flattened for the records template. */
function recordOf(m) {
  const margin = Math.abs(m.hg - m.ag);
  const total = m.hg + m.ag;
  const winner = m.hg > m.ag ? m.h : m.ag > m.hg ? m.a : null;
  const loser = m.hg > m.ag ? m.a : m.ag > m.hg ? m.h : null;
  return {
    date: m.t, year: year(m.t), season: m.s, comp: m.c,
    home: m.h, away: m.a, hg: m.hg, ag: m.ag,
    margin, total, winner, loser,
    label: `${m.hg}-${m.ag}`,
    scoreline: `${m.h} ${m.hg}-${m.ag} ${m.a}`,
    sortDate: m.t,
  };
}

/**
 * The record book: the extremes of the whole match index. Everything the
 * record-breakers video needs, computed once.
 */
/** The record book for one competition (or the whole index when comp is null). */
function records(comp = 'pl') {
  const idx = load();
  // "the Premier League's records" has always meant both English divisions:
  // the 9-0s, the 10-goal games and the wildest scorelines are spread across
  // them. Restricting this to one division silently shrank the dataset.
  const want = comp ? new Set(pyramidOf(comp)) : null;
  const scoped = want ? idx.matches.filter((m) => want.has(m.c)) : idx.matches;
  const all = scoped.map(recordOf);

  const byMargin = [...all].sort((a, b) => b.margin - a.margin || b.total - a.total);
  const byTotal = [...all].sort((a, b) => b.total - a.total || b.margin - a.margin);

  // biggest win in each direction, without letting one club flood the list
  const biggestWins = [];
  const seen = new Set();
  for (const r of byMargin) {
    if (r.winner && seen.has(r.winner)) continue;
    seen.add(r.winner || '');
    biggestWins.push(r);
    if (biggestWins.length >= 6) break;
  }

  // a club's heaviest defeat, one per club
  const heaviestDefeats = [];
  const seenLoser = new Set();
  for (const r of byMargin) {
    if (r.loser && seenLoser.has(r.loser)) continue;
    seenLoser.add(r.loser || '');
    heaviestDefeats.push(r);
    if (heaviestDefeats.length >= 6) break;
  }

  // highest scoring games, one per fixture pairing so 7-4 and 6-4 don't both land
  const highestScoring = [];
  const seenPair = new Set();
  for (const r of byTotal) {
    const pair = [r.home, r.away].sort().join('|') + '|' + r.total;
    if (seenPair.has(pair)) continue;
    seenPair.add(pair);
    highestScoring.push(r);
    if (highestScoring.length >= 6) break;
  }

  // most goals in a season by one club
  const seasonGoals = new Map();
  for (const m of scoped) {
    if (comp && m.c !== comp) continue;
    seasonGoals.set(m.h + '|' + m.s, (seasonGoals.get(m.h + '|' + m.s) || 0) + m.hg);
    seasonGoals.set(m.a + '|' + m.s, (seasonGoals.get(m.a + '|' + m.s) || 0) + m.ag);
  }
  const bestSeason = [...seasonGoals.entries()]
    .map(([k, goals]) => { const [team, season] = k.split('|'); return { team, season, goals }; })
    .sort((a, b) => b.goals - a.goals)
    .slice(0, 6);

  // biggest single-season points totals
  const bestPoints = [];
  for (const season of [...new Set(idx.matches.filter((m) => m.c === 'pl').map((m) => m.s))]) {
    const { table, matchCount } = seasonTable(season, 'pl');
    if (matchCount < 0.9 * table.length * (table.length - 1)) continue;
    for (const r of table) bestPoints.push({ team: r.team, season, pts: r.pts, pos: r.pos });
  }
  bestPoints.sort((a, b) => b.pts - a.pts);

  // goals per game across the whole index, as a background stat
  const goals = all.reduce((n, r) => n + r.total, 0);

  return {
    matchCount: all.length,
    goals,
    goalsPerGame: +(goals / all.length).toFixed(2),
    biggestWins,
    heaviestDefeats,
    highestScoring,
    mostGoals: byMargin.filter((r) => r.margin >= 9),
    nines: byMargin.filter((r) => r.margin === 9),
    bestSeason,
    bestPoints: bestPoints.slice(0, 6),
    byTotal,
    byMargin,
  };
}

module.exports.records = records;

/* ------------------------------------------------------------ one match */

/**
 * Every recorded meeting between two clubs, newest first, so the app can offer
 * a fixture picker instead of making the user type a score.
 */
function meetings(a, b, comps = null) {
  const idx = load();
  const set = comps && comps.length ? new Set(comps) : null;
  const out = [];
  for (const m of idx.matches) {
    if (set && !set.has(m.c)) continue;
    if ((m.h === a && m.a === b) || (m.h === b && m.a === a)) {
      out.push({ ...recordOf(m), homeIsA: m.h === a });
    }
  }
  out.sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : 0));
  return out;
}

/**
 * One match, deep dive.
 *
 * The data holds a final scoreline and a date — no goal times, no scorers, no
 * half-time score. So this deliberately does NOT invent a minute-by-minute
 * story. Instead it builds the genuinely knowable context around the game:
 * where each club finished that season, the reverse fixture, their record
 * against each other either side of this match, and how unusual the score was.
 *
 * `pick` is the index into `meetings(a, b)` (0 = most recent). When omitted the
 * most recent meeting is used.
 */
function matchDeepDive(a, b, pick = 0, comps = ['pl']) {
  // A deep dive is about two clubs, so it follows their whole domestic ladder by
  // default: Southampton v Leicester in the Championship belong in the same
  // history as the Premier League meetings. An explicit `comps` still wins.
  const frame = comps && comps.length
    ? [...new Set(comps.flatMap((c) => frameFor(c)))]
    : null;
  const list = meetings(a, b, frame);
  if (!list.length) return null;
  const match = list[Math.max(0, Math.min(Math.round(pick) || 0, list.length - 1))];

  // both clubs' seasons around this match
  // The season promised by the video is the season the CLUB had, and that may
  // be in the division below (a cup tie between clubs from different tiers).
  const seasonOf = (team, season, comp) => {
    for (const c of isCup(comp) ? [comp] : pyramidOf(comp)) {
      const { table, matchCount } = seasonTable(season, c);
      const row = table.find((r) => r.team === team);
      if (!row) continue;
      const complete = isCup(c) ? matchCount > 0 : matchCount >= 0.9 * table.length * (table.length - 1);
      return { ...row, complete, size: table.length, comp: c };
    }
    return null;
  };

  const homeSeason = seasonOf(match.home, match.season, match.comp);
  const awaySeason = seasonOf(match.away, match.season, match.comp);

  // the reverse fixture in the same season, if it exists
  const idx = load();
  const reverse = idx.matches.find((m) =>
    m.s === match.season && m.c === match.comp
    && m.h === match.away && m.a === match.home);

  // form: the five meetings before this one, and the five after
  const i = list.indexOf(match);
  const before = list.slice(i + 1, i + 6);
  const after = list.slice(Math.max(i - 5, 0), i);

  // how rare is this score across the competition(s) in play? Measuring it
  // against the whole index would mix eight competitions into a "1 in 40787".
  const scope = frame ? new Set(frame) : null;
  const all = scope ? idx.matches.filter((m) => scope.has(m.c)) : idx.matches;
  const sameScore = all.filter((m) => m.hg === match.hg && m.ag === match.ag).length;
  const asBig = all.filter((m) => Math.abs(m.hg - m.ag) >= match.margin).length;
  const asWild = all.filter((m) => m.hg + m.ag >= match.total).length;

  return {
    match, pick: i, total: list.length,
    meetings: list,
    homeSeason, awaySeason,
    reverse: reverse ? (() => {
      const r = recordOf(reverse);
      // express the reverse from the ORIGINAL match's perspective, so a reader
      // comparing the two sees the same club on the same side: `score` is always
      // original-home goals first.
      const score = r.home === match.home ? `${r.hg}-${r.ag}` : `${r.ag}-${r.hg}`;
      return { ...r, score, scoreline: `${match.home} ${score} ${match.away}` };
    })() : null,
    before, after,
    rarity: { sameScore, asBig, asWild, of: all.length },
    kicker: match.margin >= 5 ? 'THRASHING' : match.total >= 8 ? 'GOALFEST' : match.margin === 0 ? 'STALEMATE' : 'MEETING',
  };
}

module.exports.meetings = meetings;
module.exports.matchDeepDive = matchDeepDive;

/* ------------------------------------------------------------- a season */

/** Every completed season available, newest first, for the season picker. */
function seasonList(comp = 'pl') {
  const idx = load();
  const seen = new Map();
  for (const m of idx.matches) {
    if (comp && m.c !== comp) continue;
    if (!seen.has(m.s)) seen.set(m.s, { season: m.s, comp: m.c, matches: 0 });
    seen.get(m.s).matches++;
  }
  // Ignore fragments. The 300-match floor assumes a 20-club double round-robin,
  // which silently emptied the Champions League (about 125 matches a season), so
  // a cup only has to clear "a real competition's worth of games".
  return [...seen.values()]
    .filter((x) => x.matches >= (isCup(comp) ? 60 : 300))
    .sort((a, b) => b.season.localeCompare(a.season));
}

/**
 * A whole season: the final table, the extremes, and the stories worth telling.
 * This is the most reusable template in the set — every club, every season.
 */
function seasonRecap(season, comp = 'pl') {
  // A cup has no season table: ranking 36 clubs by points across a group stage
  // and a knockout would be a table that never existed. Say no rather than lie.
  if (isCup(comp)) return null;
  const idx = load();
  const { table, matchCount } = seasonTable(season, comp);
  if (!table.length) return null;

  const size = table.length;
  const complete = matchCount >= 0.9 * size * (size - 1);
  const games = idx.matches.filter((m) => m.s === season && m.c === comp).map(recordOf);

  const goals = games.reduce((n, g) => n + g.total, 0);
  const byMargin = [...games].sort((a, b) => b.margin - a.margin || b.total - a.total);
  const byTotal = [...games].sort((a, b) => b.total - a.total || b.margin - a.margin);
  const draws = games.filter((g) => g.margin === 0).length;
  const homeWins = games.filter((g) => g.hg > g.ag).length;
  const awayWins = games.filter((g) => g.ag > g.hg).length;
  const cleanSheets = 0; // not derivable without per-team aggregation, kept out

  // points gap between 1st and 2nd, and the drop
  const champion = table[0];
  const runnerUp = table[1];
  const bottom = table[table.length - 1];
  const gapTop = champion.pts - (runnerUp ? runnerUp.pts : 0);
  const gapBottom = (table[table.length - 2] ? table[table.length - 2].pts : 0) - bottom.pts;

  // the biggest single-club season stats
  const bestAttack = [...table].sort((a, b) => b.gf - a.gf)[0];
  const bestDefence = [...table].sort((a, b) => a.ga - b.ga)[0];

  return {
    season, comp, complete, matchCount,
    table, size,
    champion, runnerUp, bottom,
    top4: table.slice(0, 4),
    bottom3: table.slice(-3),
    gapTop, gapBottom,
    goals, goalsPerGame: +(goals / Math.max(games.length, 1)).toFixed(2),
    draws, homeWins, awayWins,
    biggestWin: byMargin[0] || null,
    wildest: byTotal[0] || null,
    bestAttack, bestDefence,
    // the team that moved furthest up / down the table vs the season before
    ordinal: table.map((r) => r.pos),
  };
}

/**
 * Who moved most compared with the previous season in the same division. Only
 * clubs present in both tables are compared, so promotions do not show up as
 * a 20-place climb from nowhere.
 */
function seasonMovers(season, comp = 'pl') {
  const list = seasonList(comp);
  const at = list.findIndex((s) => s.season === season);
  if (at < 0 || at + 1 >= list.length) return { up: null, down: null, previous: null };

  const prevSeason = list[at + 1].season;
  const now = seasonTable(season, comp);
  const prev = seasonTable(prevSeason, comp);
  if (!now.table.length || !prev.table.length) return { up: null, down: null, previous: null };

  const prevPos = new Map(prev.table.map((r) => [r.team, r.pos]));
  const deltas = [];
  for (const r of now.table) {
    const was = prevPos.get(r.team);
    if (was == null) continue;
    deltas.push({ team: r.team, from: was, to: r.pos, delta: was - r.pos, pts: r.pts });
  }
  deltas.sort((a, b) => b.delta - a.delta);
  return {
    previous: prevSeason,
    up: deltas[0] || null,
    down: deltas[deltas.length - 1] || null,
    deltas,
  };
}

module.exports.seasonList = seasonList;
module.exports.seasonRecap = seasonRecap;
module.exports.seasonMovers = seasonMovers;

/* --------------------------------------------------------- eliminations */

/**
 * "Last to stay" — the whole field ordered worst-to-best by one of two honest
 * measures, so a ring of clubs can be eliminated one at a time until only the
 * winner is left.
 *
 *   seasons — how many completed seasons of `comp` the club appeared in
 *   points  — total points won in `comp`
 *
 * `comp` defaults to the Premier League so existing videos are unchanged, but
 * every league in the index can be the field.
 *
 * Ties are broken by the other measure, then by name, so the order is fully
 * deterministic and the same video renders the same way every time.
 */
function elimination(metric = 'seasons', comp = 'pl') {
  const totals = allTimeTable(comp).final;
  const by = metric === 'points'
    ? (a, b) => b.pts - a.pts || b.seasons - a.seasons
    : (a, b) => b.seasons - a.seasons || b.pts - a.pts;

  const ranked = [...totals]
    .sort((a, b) => by(a, b) || a.team.localeCompare(b.team))
    .map((r, i) => ({
      team: r.team,
      seasons: r.seasons,
      pts: r.pts,
      titles: r.titles,
      best: r.bestPos,
      first: r.first,
      last: r.last,
      rank: i + 1,
      score: metric === 'points' ? r.pts : r.seasons,
    }));

  // Ties matter for an elimination video. "Most seasons" is a survival metric
  // and several clubs routinely survive every season in the data (six had all
  // 25 Premier League seasons), so declaring one winner from the tie-break
  // would be the video lying about its own rule.
  const coLeaders = ranked.filter((r) => r.score === ranked[0].score);

  return {
    metric,
    field: ranked,
    winner: ranked[0],
    // everyone who finished level with the winner, winner first
    tied: coLeaders,
    tieCount: coLeaders.length,
    runnerUp: ranked.find((r) => r.score !== ranked[0].score) || coLeaders[1],
    count: ranked.length,
    // survival order: worst first, so index 0 is eliminated first
    order: [...ranked].reverse(),
    // a short human label for what the metric means
    label: metric === 'points' ? 'MOST POINTS' : 'MOST SEASONS',
    unit: metric === 'points' ? 'PTS' : 'SEASONS',
    comp,
    // the span the field actually covers, so the subtitle cannot claim years
    // this competition does not have
    first: allTimeTable(comp).first,
    last: allTimeTable(comp).last,
  };
}

module.exports.elimination = elimination;

/* ------------------------------------------------- most beaten opponents */

/**
 * One club's most-beaten opponents, as a ladder.
 *
 * For `team`, count how many times they have beaten each opponent. Chips (every
 * scoreline) are attached per opponent so the video can *reveal* the ladder
 * rather than just printing it — the reference video's trick is that rows
 * unlock bottom-up and the leader is withheld.
 *
 * `comp` is 'pl' for league-only or null for every competition in the index.
 */
function beaten(team, opts = {}) {
  const idx = load();
  // default to the club's own top flight, so a Premier League club's tally is
  // not silently topped up by Champions League wins; pass comp: null for all
  const comp = opts.comp === undefined ? 'pl' : opts.comp;
  const per = new Map();
  let total = 0;
  let played = 0;
  let goalsFor = 0;
  let goalsAgainst = 0;

  for (const m of idx.matches) {
    if (comp && m.c !== comp) continue;
    if (m.h !== team && m.a !== team) continue;
    played++;
    const home = m.h === team;
    const gf = home ? m.hg : m.ag;
    const ga = home ? m.ag : m.hg;
    goalsFor += gf; goalsAgainst += ga;
    if (gf <= ga) continue;                      // only wins
    total++;
    const opp = home ? m.a : m.h;
    const e = per.get(opp) || { team: opp, wins: 0, loses: 0, draws: 0, goals: 0, conceded: 0, chips: [] };
    e.wins++;
    e.goals += gf;
    e.conceded += ga;
    e.chips.push({
      date: m.t,
      season: m.s,
      score: `${gf}-${ga}`,
      venue: home ? 'H' : 'A',
      margin: gf - ga,
      total: gf + ga,
    });
    per.set(opp, e);
  }

  // the three results for every opponent, so a row can show W/D/L honestly
  for (const m of idx.matches) {
    if (comp && m.c !== comp) continue;
    if (m.h !== team && m.a !== team) continue;
    const home = m.h === team;
    const gf = home ? m.hg : m.ag;
    const ga = home ? m.ag : m.hg;
    if (gf > ga) continue;                       // wins already counted
    const opp = home ? m.a : m.h;
    const e = per.get(opp);
    if (!e) continue;
    if (gf === ga) e.draws++; else e.loses++;
  }

  const rows = [...per.values()]
    .map((e) => ({ ...e, played: e.wins + e.draws + e.loses }))
    .sort((a, b) => b.wins - a.wins || b.goals - a.goals || String(a.team).localeCompare(String(b.team)));

  // biggest win in the fixture, for a highlight on the row
  for (const r of rows) {
    r.chips.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    r.biggest = r.chips.reduce((best, c) => (!best || c.margin > best.margin ? c : best), null);
    r.top = r.biggest;
  }

  const first = idx.matches
    .filter((m) => (!comp || m.c === comp) && (m.h === team || m.a === team))
    .reduce((min, m) => (!min || m.t < min ? m.t : min), null);

  return {
    team,
    comp,
    total,                                   // wins in scope
    played,
    goalsFor,
    goalsAgainst,
    first,
    opponentCount: rows.length,
    rows,
    // the ladder the video shows: everyone with at least one win, biggest first
    ladder: rows.filter((r) => r.wins > 0),
    leader: rows[0] || null,
  };
}

module.exports.beaten = beaten;

/* ------------------------------------------------------- country standings */

/**
 * All-time international record for every national team in the index, ranked by
 * wins. This is the field the "country maze" video races.
 *
 * `min` drops the micro-nations that would otherwise top a percentage table on
 * one lucky game — a side needs a century of matches to be called the world's
 * most successful. Counts come from both ends of every fixture, so a country is
 * credited whether it was the listed home team or not.
 */
function countryStandings(opts = {}) {
  const min = opts.min == null ? 100 : opts.min;
  const comp = opts.comp || 'intl';
  const idx = load();
  const rows = new Map();
  const touch = (team) => {
    if (!rows.has(team)) rows.set(team, { team, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, first: null, last: null });
    return rows.get(team);
  };
  for (const m of idx.matches) {
    if (comp && m.c !== comp) continue;
    const h = touch(m.h);
    const a = touch(m.a);
    h.p++; a.p++;
    h.gf += m.hg; h.ga += m.ag;
    a.gf += m.ag; a.ga += m.hg;
    if (m.hg > m.ag) { h.w++; a.l++; } else if (m.hg < m.ag) { a.w++; h.l++; } else { h.d++; a.d++; }
    for (const t of [h, a]) {
      if (!t.first || m.t < t.first) t.first = m.t;
      if (!t.last || m.t > t.last) t.last = m.t;
    }
  }
  const all = [...rows.values()].map((r) => ({
    ...r,
    pts: r.w * 3 + r.d,
    winPct: r.p ? r.w / r.p : 0,
    firstYear: r.first ? +r.first.slice(0, 4) : null,
    lastYear: r.last ? +r.last.slice(0, 4) : null,
  }));
  const field = all.filter((r) => r.p >= min).sort((x, y) => (y.w - x.w) || (x.p - y.p) || x.team.localeCompare(y.team));
  field.forEach((r, i) => { r.rank = i + 1; });
  return {
    all,
    field,
    min,
    totalTeams: all.length,
    // Real fixture count for the competition, not a sum over the filtered
    // field: summing field games double-counts derbies and halves to a .5.
    matches: (() => {
      const ix = load();
      return ix.matches.reduce((n, m) => n + (comp && m.c !== comp ? 0 : 1), 0);
    })(),
    fieldTeams: field.length,
    leader: field[0] || null,
    span: field.length
      ? [Math.min(...field.map((r) => r.firstYear)), Math.max(...field.map((r) => r.lastYear))]
      : null,
  };
}

module.exports.countryStandings = countryStandings;
