'use strict';
/**
 * Balls of Neon — data ingest
 *
 * Pulls openfootball (public-domain) fixture lists from GitHub and builds a
 * compact match index at data/matches.json.
 *
 * Source: https://github.com/openfootball/england  (CC0 / public domain)
 * Format is a plain-text fixture list, e.g.
 *     ▪ Matchday 1
 *     Sat Aug 14
 *       16:00  Manchester City          0-3 (0-1)  Arsenal FC
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const REPO = 'openfootball/england';
const BRANCH = 'master';
const DATA_DIR = path.join(__dirname, '..', 'data');
const CACHE = path.join(DATA_DIR, 'cache');

// competition id -> (folder in repo, filename prefix)
const COMPS = [
  { id: 'pl', name: 'Premier League', file: '1-premierleague.txt' },
  { id: 'champ', name: 'Championship', file: '2-championship.txt' },
];

function sh(cmd, args) {
  return execFileSync(cmd, args, { maxBuffer: 1 << 28 });
}

/** Download + extract the repo tarball via codeload (the allowed GitHub host). */
function fetchRepo() {
  fs.mkdirSync(CACHE, { recursive: true });
  const tar = path.join(CACHE, 'england.tar.gz');
  if (!fs.existsSync(tar) || fs.statSync(tar).size < 100000) {
    console.log('[ingest] downloading', REPO);
    const url = `https://codeload.github.com/${REPO}/tar.gz/refs/heads/${BRANCH}`;
    sh('curl', ['-sL', '-o', tar, url]);
  }
  const out = path.join(CACHE, 'src');
  if (!fs.existsSync(out)) {
    fs.mkdirSync(out, { recursive: true });
    sh('tar', ['xzf', tar, '-C', out, '--strip-components=1']);
  }
  return out;
}

/**
 * Parse one season file into matches.
 * Returns [{ y, m, d, home, away, hg, ag }] with team names as written.
 */
function parseSeason(text, season) {
  const matches = [];
  let curDate = null; // "Sat Aug 14"

  const MONTHS = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
  const startYear = parseInt(season.slice(0, 4), 10);

  const lines = text.split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    // date header: "Sat Aug 14" or "Sat Aug 14 2010"
    const dm = line.match(/^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+([A-Z][a-z]{2})\s+(\d{1,2})(?:\s+(\d{4}))?$/);
    if (dm) {
      const mon = MONTHS[dm[1]];
      const day = parseInt(dm[2], 10);
      let yr = dm[3] ? parseInt(dm[3], 10) : startYear;
      // seasons starting in Aug-Dec belong to the start year; Jan-May to start+1
      if (!dm[3]) yr = mon >= 6 ? startYear : startYear + 1;
      curDate = { y: yr, m: mon + 1, d: day };
      continue;
    }

    // match line: optional "HH:MM" then "Home  H-A  Away"
    //   "  16:00  Manchester City          0-3 (0-1)  Arsenal FC"
    //   "         Arsenal FC               0-0  Manchester City"
    const mm = line.match(
      /^(?:\d{1,2}:\d{2}\s+)?(.+?)\s{2,}(\d{1,2})-(\d{1,2})(?:\s*\((\d{1,2})-(\d{1,2})\))?\s{2,}(.+)$/
    );
    if (!mm || !curDate) continue;
    const home = mm[1].trim();
    const away = mm[6].trim();
    if (!home || !away || home === away) continue;
    // skip stray headings
    if (/^(Matchday|Round|Final|Semi|Quarter)/i.test(home)) continue;
    matches.push({
      y: curDate.y, m: curDate.m, d: curDate.d,
      home, away,
      hg: parseInt(mm[2], 10), ag: parseInt(mm[3], 10),
    });
  }
  return matches;
}

const ALIASES = {
  'Man City': 'Manchester City',
  'Man Utd': 'Manchester United',
  'Man United': 'Manchester United',
  'Newcastle': 'Newcastle United',
  'Newcastle Utd': 'Newcastle United',
  'Tottenham': 'Tottenham Hotspur',
  'Spurs': 'Tottenham Hotspur',
  'West Ham': 'West Ham United',
  'West Brom': 'West Bromwich Albion',
  'Sheffield Weds': 'Sheffield Wednesday',
  'QPR': 'Queens Park Rangers',
  'Stoke': 'Stoke City',
  'Swansea': 'Swansea City',
  'Hull': 'Hull City',
  'Cardiff': 'Cardiff City',
  'Norwich': 'Norwich City',
  'Leicester': 'Leicester City',
  'Wolves': 'Wolverhampton Wanderers',
  'Brighton': 'Brighton & Hove Albion',
  'Bournemouth': 'AFC Bournemouth',
  'Nottm Forest': "Nottingham Forest",
};

function normaliseTeam(name) {
  let n = name
    .replace(/\s+(FC|AFC|CF|SC)$/i, '')
    .replace(/^AFC\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  n = ALIASES[n] || n;
  // "Arsenal FC" -> "Arsenal", "Chelsea FC" -> "Chelsea"
  n = n.replace(/\s+FC$/i, '').trim();
  return n;
}

function main() {
  const src = fetchRepo();
  const seasons = fs.readdirSync(src).filter((d) => /^\d{4}-\d{2}$/.test(d)).sort();
  console.log(`[ingest] ${seasons.length} seasons found: ${seasons[0]} .. ${seasons[seasons.length - 1]}`);

  const matches = [];
  const compsUsed = [];
  for (const season of seasons) {
    for (const comp of COMPS) {
      const f = path.join(src, season, comp.file);
      if (!fs.existsSync(f)) continue;
      const parsed = parseSeason(fs.readFileSync(f, 'utf8'), season);
      if (!parsed.length) continue;
      compsUsed.push(`${season}/${comp.id}:${parsed.length}`);
      for (const m of parsed) {
        matches.push({
          s: season,
          c: comp.id,
          t: `${m.y}-${String(m.m).padStart(2, '0')}-${String(m.d).padStart(2, '0')}`,
          h: normaliseTeam(m.home),
          a: normaliseTeam(m.away),
          hg: m.hg,
          ag: m.ag,
        });
      }
    }
  }

  // stable chronological order
  matches.sort((x, y) => (x.t < y.t ? -1 : x.t > y.t ? 1 : 0));

  // team registry with first/last appearance
  const teams = new Map();
  for (const m of matches) {
    for (const name of [m.h, m.a]) {
      const t = teams.get(name) || { name, first: m.t, last: m.t, n: 0 };
      t.first = t.first < m.t ? t.first : m.t;
      t.last = t.last > m.t ? t.last : m.t;
      t.n++;
      teams.set(name, t);
    }
  }

  const payload = {
    meta: {
      source: `https://github.com/${REPO}`,
      licence: 'public domain (CC0)',
      built: new Date().toISOString(),
      seasons: [seasons[0], seasons[seasons.length - 1]],
      seasonCount: seasons.length,
      matchCount: matches.length,
      teamCount: teams.size,
      competitions: COMPS.map((c) => ({ id: c.id, name: c.name })),
    },
    teams: [...teams.values()].sort((a, b) => a.name.localeCompare(b.name)),
    matches,
  };

  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(path.join(DATA_DIR, 'matches.json'), JSON.stringify(payload));
  console.log(`[ingest] ${matches.length} matches, ${teams.size} teams -> data/matches.json`);
  console.log('[ingest] e.g.', matches.slice(0, 2));
  const size = fs.statSync(path.join(DATA_DIR, 'matches.json')).size;
  console.log(`[ingest] file size ${(size / 1024).toFixed(0)} KB`);
}

main();
