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

const DATA_DIR = path.join(__dirname, '..', 'data');
const CACHE = path.join(DATA_DIR, 'cache');

/**
 * Sources. Each repo publishes its fixture lists as plain text, one folder per
 * season (or flat `<season>_<file>.txt` files, which is how France ships).
 *
 * `style` picks the line grammar:
 *   'score-middle'  Home   2-1  Away        (England)
 *   'v-separator'   Home   v Away   2-1     (everywhere else)
 *
 * The big five leagues use the SAME id prefix so per-competition lookups work
 * no matter which country asked: 'pl', 'liga', 'seriea', 'bundesliga', 'ligue1'.
 */
const SOURCES = [
  {
    repo: 'openfootball/england', branch: 'master', dir: '',
    comps: [
      { id: 'pl', name: 'Premier League', country: 'England', file: '1-premierleague.txt' },
      { id: 'champ', name: 'Championship', country: 'England', file: '2-championship.txt' },
    ],
  },
  {
    repo: 'openfootball/espana', branch: 'master', dir: '',
    comps: [
      { id: 'liga', name: 'La Liga', country: 'Spain', file: '1-liga.txt', style: 'v-separator' },
      { id: 'liga2', name: 'La Liga 2', country: 'Spain', file: '2-liga2.txt', style: 'v-separator' },
    ],
  },
  {
    repo: 'openfootball/italy', branch: 'master', dir: '',
    comps: [
      { id: 'seriea', name: 'Serie A', country: 'Italy', file: '1-seriea.txt', style: 'v-separator' },
    ],
  },
  {
    repo: 'openfootball/deutschland', branch: 'master', dir: '',
    comps: [
      { id: 'bundesliga', name: 'Bundesliga', country: 'Germany', file: '1-bundesliga.txt', style: 'v-separator' },
    ],
  },
  {
    repo: 'openfootball/europe', branch: 'master', dir: 'france',
    // France ships flat files named `<season>_fr1.txt` rather than a folder.
    comps: [
      { id: 'ligue1', name: 'Ligue 1', country: 'France', flat: '_fr1.txt', style: 'v-separator' },
    ],
  },
  {
    repo: 'openfootball/champions-league', branch: 'master', dir: '',
    comps: [
      { id: 'ucl', name: 'Champions League', country: 'Europe', file: 'cl.txt', style: 'v-separator' },
    ],
  },
  {
    // National teams. Unlike the club repos this one is a folder per TOURNAMENT
    // holding flat `<year>_<name>.txt` files, and the date lines carry no year
    // except in the header, so `yearFromFile` supplies it.
    repo: 'openfootball/internationals', branch: 'master', dir: '',
    style: 'intl',
    comps: [
      { id: 'intl', name: 'Internationals', country: 'World', tournamentDirs: true, yearFromFile: true },
    ],
  },
];

/** Everything the old single-repo constant used to express. */
const COMPS = SOURCES.flatMap((s) => s.comps.map((c) => ({ ...c, repo: s.repo })));

/** The five big domestic leagues, used as the default scope. */
const BIG_FIVE = ['pl', 'liga', 'seriea', 'bundesliga', 'ligue1'];

function sh(cmd, args) {
  return execFileSync(cmd, args, { maxBuffer: 1 << 28 });
}

/** Download + extract a repo tarball via codeload (the allowed GitHub host). */
function fetchRepo(repo, branch) {
  fs.mkdirSync(CACHE, { recursive: true });
  const slug = repo.split('/').pop();
  const tar = path.join(CACHE, `${slug}.tar.gz`);
  if (!fs.existsSync(tar) || fs.statSync(tar).size < 10000) {
    console.log('[ingest] downloading', repo);
    const url = `https://codeload.github.com/${repo}/tar.gz/refs/heads/${branch}`;
    sh('curl', ['-sL', '--max-time', '180', '-o', tar, url]);
  }
  const out = path.join(CACHE, 'src', slug);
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
function parseSeason(text, season, style = 'score-middle') {
  const matches = [];
  let curDate = null; // "Sat Aug 14"

  const MONTHS = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
  const startYear = parseInt(season.slice(0, 4), 10);

  const lines = text.split(/\r?\n/);
  let curStage = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    // stage marker: "▪ Matchday 1", "▪ Group A", "▪ Round of 16", "▪ Final".
    // Cups need this: a league table cannot tell you who won the final.
    const sm = line.match(/^[▪▫\-*\u25aa]+\s*(.+)$/) || line.match(/^#+\s*(.+)$/);
    if (sm && !/\d{1,2}-\d{1,2}/.test(sm[1])) {
      curStage = sm[1].replace(/\s+/g, ' ').trim();
      continue;
    }

    // Third grammar, used only by the national-team repo:
    //   "  Qatar                  0-2 Ecuador                  @ Al Khor, Qatar"
    // Splitting on runs of 2+ spaces is far more robust than one regex here,
    // and the away name lives in the SAME cell as the score.
    if (style === 'intl') {
      const dmI = line.match(/^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+([A-Z][a-z]{2})\s+(\d{1,2})$/);
      if (dmI) {
        const mon = MONTHS[dmI[1]];
        // Tournaments sit inside one calendar year, supplied by the file. No
        // rollover here: a "# Date" range in this repo never spans two years,
        // so a January fixture in the 1873 file really is January 1873.
        curDate = { y: startYear, m: mon + 1, d: parseInt(dmI[2], 10) };
        continue;
      }
      const cells = line.split(/\s{2,}/).filter((c) => c.trim());
      if (cells.length < 2) continue;
      const sc = cells[1].match(/^(\d{1,2})-(\d{1,2})\s+(.+)$/);
      if (!sc || !curDate) continue;
      const h = cells[0].trim();
      const a = sc[3].trim();
      if (!h || !a || h === a) continue;
      matches.push({ y: curDate.y, m: curDate.m, d: curDate.d, home: h, away: a, hg: +sc[1], ag: +sc[2], pens: false, stage: curStage });
      continue;
    }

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



    // Two grammars in the wild:
    //   score-middle  "  16:00  Manchester City   0-3 (0-1)  Arsenal FC"
    //   v-separator   "    20:30  Málaga CF   v Sevilla FC   0-0"
    // Both can carry a half-time bracket and a "pen." shootout marker.
    let home = null, away = null, hg = null, ag = null, pens = false;

    if (style === 'v-separator') {
      const mm = line.match(
        /^(?:\d{1,2}:\d{2}\s+)?(.+?)\s+v\s+(.+?)\s+(\d{1,2})-(\d{1,2})(.*)$/
      );
      if (!mm) continue;
      home = mm[1].trim();
      away = mm[2].trim();
      hg = parseInt(mm[3], 10);
      ag = parseInt(mm[4], 10);
      // a shootout line reads "8-7 pen. 0-0 a.e.t." — the 8-7 is the shootout,
      // not the result, so the goals are the a.e.t. score that follows it
      const tail = mm[5] || '';
      if (/pen\./i.test(tail)) {
        pens = true;
        const et = tail.match(/pen\.\s*(\d{1,2})-(\d{1,2})/i);
        if (et) { hg = parseInt(et[1], 10); ag = parseInt(et[2], 10); }
      }
    } else {
      const mm = line.match(
        /^(?:\d{1,2}:\d{2}\s+)?(.+?)\s{2,}(\d{1,2})-(\d{1,2})(?:\s*\((\d{1,2})-(\d{1,2})\))?\s{2,}(.+)$/
      );
      if (!mm) continue;
      home = mm[1].trim();
      away = mm[6].trim();
      hg = parseInt(mm[2], 10);
      ag = parseInt(mm[3], 10);
    }

    if (!curDate) continue;
    if (!home || !away || home === away) continue;
    if (hg == null || ag == null || Number.isNaN(hg) || Number.isNaN(ag)) continue;
    // skip stray headings that look like fixtures
    if (/^(Matchday|Round|Final|Semi|Quarter)/i.test(home)) continue;
    matches.push({
      y: curDate.y, m: curDate.m, d: curDate.d,
      home, away, hg, ag, pens, stage: curStage,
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

/**
 * Club names differ per source, and the SAME club appears in several — Real
 * Madrid in La Liga and again in the Champions League. These aliases fold every
 * spelling onto one canonical name, so a club's record is continuous wherever
 * it played. Names not listed here keep their source spelling.
 */
const CONTINENTAL = {
  // --- Spain: strip the CA/CF/UD/CD/RC/SD noise, keep the recognisable word
  'Málaga CF': 'Málaga',
  'Espanyol Barcelona': 'Espanyol',
  'RC Celta': 'Celta Vigo',
  'Deportivo La Coruña': 'Deportivo La Coruña',
  'Real Betis': 'Real Betis',
  'Villarreal CF': 'Villarreal',
  'Valencia CF': 'Valencia',
  'Sevilla FC': 'Sevilla',
  'Granada CF': 'Granada',
  'Levante UD': 'Levante',
  'Rayo Vallecano': 'Rayo Vallecano',
  'Real Sociedad': 'Real Sociedad',
  'SD Eibar': 'Eibar',
  'UD Las Palmas': 'Las Palmas',
  'Getafe CF': 'Getafe',
  'Sporting Gijón': 'Sporting Gijón',
  'Athletic Club': 'Athletic Bilbao',
  'Athletic Bilbao': 'Athletic Bilbao',
  'FC Barcelona': 'Barcelona',
  'Real Madrid': 'Real Madrid',
  'Atlético Madrid': 'Atlético Madrid',
  'Atlético de Madrid': 'Atlético Madrid',

  // --- Italy
  'AC Milan': 'AC Milan',
  'ACF Fiorentina': 'Fiorentina',
  'AS Roma': 'Roma',
  'Lazio Roma': 'Lazio',
  'SSC Napoli': 'Napoli',
  'Bologna FC': 'Bologna',
  'Carpi FC': 'Carpi',
  'Chievo Verona': 'Chievo',
  'Empoli FC': 'Empoli',
  'Frosinone Calcio': 'Frosinone',
  'Genoa CFC': 'Genoa',
  'Hellas Verona': 'Hellas Verona',
  'Inter': 'Inter Milan',
  'Internazionale': 'Inter Milan',
  'Juventus': 'Juventus',
  'Sampdoria': 'Sampdoria',
  'Sassuolo Calcio': 'Sassuolo',
  'Torino FC': 'Torino',
  'US Palermo': 'Palermo',
  'Udinese Calcio': 'Udinese',
  'Atalanta': 'Atalanta',

  // --- Germany
  'Bayern München': 'Bayern Munich',
  'Borussia Dortmund': 'Borussia Dortmund',
  'Bor. Mönchengladbach': 'Borussia Mönchengladbach',
  '1899 Hoffenheim': 'Hoffenheim',
  'Bayer Leverkusen': 'Bayer Leverkusen',
  'FC Schalke 04': 'Schalke 04',
  'Eintracht Frankfurt': 'Eintracht Frankfurt',
  'Werder Bremen': 'Werder Bremen',
  'Hamburger SV': 'Hamburger SV',
  'Hannover 96': 'Hannover 96',
  'Hertha BSC': 'Hertha Berlin',
  'VfB Stuttgart': 'VfB Stuttgart',
  'VfL Wolfsburg': 'VfL Wolfsburg',
  '1. FC Köln': 'FC Köln',
  '1. FSV Mainz 05': 'Mainz 05',
  'FC Augsburg': 'Augsburg',
  'FC Ingolstadt 04': 'Ingolstadt',
  'SV Darmstadt 98': 'Darmstadt',
  'RB Leipzig': 'RB Leipzig',
  'SC Freiburg': 'Freiburg',
  '1. FC Union Berlin': 'Union Berlin',
  'Fortuna Düsseldorf': 'Fortuna Düsseldorf',
  'SC Paderborn 07': 'Paderborn',
  'Arminia Bielefeld': 'Arminia Bielefeld',
  'VfL Bochum': 'VfL Bochum',
  'SpVgg Greuther Fürth': 'Greuther Fürth',

  // --- France
  'Lille OSC': 'Lille',
  'FC Nantes': 'Nantes',
  'Girondins Bordeaux': 'Bordeaux',
  'Olympique Lyonnais': 'Lyon',
  'Olympique Marseille': 'Marseille',
  'Paris Saint-Germain': 'Paris Saint-Germain',
  'AS Monaco': 'Monaco',
  'AS Saint-Étienne': 'Saint-Étienne',
  'Angers SCO': 'Angers',
  'EA Guingamp': 'Guingamp',
  'ESTAC Troyes': 'Troyes',
  'FC Lorient': 'Lorient',
  'Gazélec FC Ajaccio': 'Gazélec Ajaccio',
  'Montpellier HSC': 'Montpellier',
  'OGC Nice': 'Nice',
  'SC Bastia': 'Bastia',
  'SM Caen': 'Caen',
  'Stade Rennais': 'Rennes',
  'Stade de Reims': 'Reims',
  'Toulouse FC': 'Toulouse',
  'Racing Club de Lens': 'Lens',
  'RC Lens': 'Lens',
  'RC Strasbourg Alsace': 'Strasbourg',
  'Stade Brestois 29': 'Brest',
  'FC Metz': 'Metz',
  'Amiens SC': 'Amiens',
  'Nîmes Olympique': 'Nîmes',
  'Dijon FCO': 'Dijon',
  'AS Nancy Lorraine': 'Nancy',
  'Clermont Foot': 'Clermont',
  'ESTAC': 'Troyes',

  // --- Champions League spellings (country tag stripped separately)
  'KAA Gent': 'Gent',
  'SL Benfica': 'Benfica',
  'PSV Eindhoven': 'PSV',
  'Zenit St. Petersburg': 'Zenit',
  'Shakhtar Donetsk': 'Shakhtar Donetsk',
  'Malmö FF': 'Malmö',
  'FC København': 'Copenhagen',
  'FC Copenhagen': 'Copenhagen',
  'Dinamo Zagreb': 'Dinamo Zagreb',
  'GNK Dinamo Zagreb': 'Dinamo Zagreb',
  'BATE Borisov': 'BATE Borisov',
  'FC Basel': 'Basel',
  'FC Porto': 'Porto',
  'Sporting CP': 'Sporting Lisbon',
  'Ajax': 'Ajax',
  'Ajax Amsterdam': 'Ajax',
  'Celtic FC': 'Celtic',
  'RSC Anderlecht': 'Anderlecht',
  'Fenerbahçe': 'Fenerbahçe',
  'Galatasaray': 'Galatasaray',
  'Beşiktaş': 'Beşiktaş',
  'Olympiacos': 'Olympiacos',
  'APOEL Nicosia': 'APOEL',
  'FK Rostov': 'Rostov',
  'CSKA Moskva': 'CSKA Moscow',
  'CSKA Moscow': 'CSKA Moscow',
  'Ludogorets': 'Ludogorets',
  'FC Astra Giurgiu': 'Astra Giurgiu',
  'FC Viktoria Plzeň': 'Viktoria Plzeň',
  'Legia Warsaw': 'Legia Warsaw',
  'Legia Warszawa': 'Legia Warsaw',
  'AS Trenčín': 'Trenčín',
  'Hapoel Be\'er Sheva': 'Hapoel Be\'er Sheva',
  'Dundalk FC': 'Dundalk',
  'FC Salzburg': 'RB Salzburg',
  'Red Bull Salzburg': 'RB Salzburg',
  'FC Astana': 'Astana',
  'Spartak Moskva': 'Spartak Moscow',
  'Spartak Moscow': 'Spartak Moscow',
  'Sevilla FC': 'Sevilla',
  'FC Barcelona': 'Barcelona',
};

/** Strip a trailing country tag: "Real Madrid (ESP)" -> "Real Madrid". */
function stripCountry(name) {
  return String(name).replace(/\s*\([A-Z]{3}\)\s*$/, '').trim();
}

function normaliseTeam(name, country) {
  let n = stripCountry(name);
  n = n
    .replace(/\s+(FC|AFC|CF|SC)$/i, '')
    .replace(/^AFC\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  n = ALIASES[n] || n;
  if (CONTINENTAL[n]) n = CONTINENTAL[n];
  // "Arsenal FC" -> "Arsenal", "Chelsea FC" -> "Chelsea"
  n = n.replace(/\s+FC$/i, '').trim();
  return n;
}

function main() {
  const matches = [];
  const compsUsed = [];
  const seasonSet = new Set();

  for (const source of SOURCES) {
    let src;
    try {
      src = fetchRepo(source.repo, source.branch);
    } catch (e) {
      console.warn(`[ingest] SKIP ${source.repo}: ${e.message.split('\n')[0]}`);
      continue;
    }
    const root = source.dir ? path.join(src, source.dir) : src;
    if (!fs.existsSync(root)) {
      console.warn(`[ingest] SKIP ${source.repo}: no ${source.dir}/`);
      continue;
    }

    // National teams: one folder per tournament, each holding flat files whose
    // name starts with the calendar year ("2022_fifa_world_cup.txt").
    const intlComps = source.comps.filter((c) => c.tournamentDirs);
    if (intlComps.length) {
      for (const d of fs.readdirSync(root)) {
        const dir = path.join(root, d);
        let st;
        try { st = fs.statSync(dir); } catch { continue; }
        if (!st.isDirectory() || d.startsWith('.')) continue;
        for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.txt'))) {
          const ym = f.match(/^(\d{4})_/);
          if (!ym) continue;
          const year = ym[1];
          seasonSet.add(year);
          for (const comp of intlComps) {
            const parsed = parseSeason(fs.readFileSync(path.join(dir, f), 'utf8'), year, source.style);
            if (!parsed.length) continue;
            compsUsed.push(`${year}/${comp.id}:${parsed.length}`);
            pushAll(matches, parsed, year, comp);
          }
        }
      }
      continue;
    }

    const entries = fs.readdirSync(root);
    // folder-per-season repos (England, Spain, Italy, Germany, UCL)
    const seasonDirs = entries.filter((d) => /^\d{4}-\d{2}$/.test(d)).sort();
    // flat-file repos (France): 2015-16_fr1.txt
    const flatFiles = entries.filter((f) => /^\d{4}-\d{2}_.+\.txt$/.test(f)).sort();

    for (const season of seasonDirs) {
      seasonSet.add(season);
      for (const comp of source.comps) {
        const f = path.join(root, season, comp.file);
        if (!fs.existsSync(f)) continue;
        const parsed = parseSeason(fs.readFileSync(f, 'utf8'), season, comp.style);
        if (!parsed.length) continue;
        compsUsed.push(`${season}/${comp.id}:${parsed.length}`);
        pushAll(matches, parsed, season, comp);
      }
    }

    for (const file of flatFiles) {
      const season = file.slice(0, 7);
      seasonSet.add(season);
      for (const comp of source.comps) {
        if (!file.endsWith(comp.flat)) continue;
        const parsed = parseSeason(fs.readFileSync(path.join(root, file), 'utf8'), season, comp.style);
        if (!parsed.length) continue;
        compsUsed.push(`${season}/${comp.id}:${parsed.length}`);
        pushAll(matches, parsed, season, comp);
      }
    }
  }

  const seasons = [...seasonSet].sort();
  // "2024-25" style seasons and bare calendar years (internationals) both land
  // in seasonSet; split them so the log and the meta are not misleading
  const years = seasons.filter((x) => /^\d{4}$/.test(x));
  const seasonLabels = seasons.filter((x) => /^\d{4}-\d{2}$/.test(x));
  console.log(`[ingest] ${seasonLabels.length} seasons (${seasonLabels[0]} .. ${seasonLabels[seasonLabels.length - 1]})`
    + (years.length ? ` + ${years.length} years (${years[0]} .. ${years[years.length - 1]})` : ''));

  // stable chronological order
  matches.sort((x, y) => (x.t < y.t ? -1 : x.t > y.t ? 1 : 0));

  // team registry with first/last appearance. `comps` lets a league picker offer
  // only the clubs that actually played in that competition.
  const teams = new Map();
  for (const m of matches) {
    for (const name of [m.h, m.a]) {
      const t = teams.get(name) || { name, first: m.t, last: m.t, n: 0, comps: [] };
      t.first = t.first < m.t ? t.first : m.t;
      t.last = t.last > m.t ? t.last : m.t;
      t.n++;
      if (!t.comps.includes(m.c)) t.comps.push(m.c);
      teams.set(name, t);
    }
  }
  for (const t of teams.values()) t.comps.sort();

  // per-competition season coverage, so the app can offer only real options
  const coverage = {};
  for (const m of matches) {
    const c = coverage[m.c] || (coverage[m.c] = { seasons: new Set(), matches: 0 });
    c.seasons.add(m.s);
    c.matches++;
  }

  const payload = {
    meta: {
      sources: SOURCES.map((s) => `https://github.com/${s.repo}`),
      licence: 'public domain (CC0)',
      built: new Date().toISOString(),
      // Seasons and calendar years are different units and the index now holds
      // both ("2024-25" for leagues, "1872" for internationals). Report each
      // honestly instead of calling the earliest year a season label.
      seasons: [seasons.find((x) => /^\d{4}-\d{2}$/.test(x)) || seasons[0],
        seasons.filter((x) => /^\d{4}-\d{2}$/.test(x)).pop() || seasons[seasons.length - 1]],
      seasonCount: seasons.filter((x) => /^\d{4}-\d{2}$/.test(x)).length,
      years: [years[0], years[years.length - 1]],
      yearCount: years.length,
      matchCount: matches.length,
      teamCount: teams.size,
      competitions: COMPS.map((c) => ({
        id: c.id,
        name: c.name,
        country: c.country,
        matches: coverage[c.id] ? coverage[c.id].matches : 0,
        seasonCount: coverage[c.id] ? coverage[c.id].seasons.size : 0,
      })),
      bigFive: BIG_FIVE,
    },
    teams: [...teams.values()].sort((a, b) => a.name.localeCompare(b.name)),
    matches,
  };

  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(path.join(DATA_DIR, 'matches.json'), JSON.stringify(payload));
  console.log(`[ingest] ${matches.length} matches, ${teams.size} teams -> data/matches.json`);
  console.log('[ingest] competitions:', COMPS.map((c) => `${c.id}:${coverage[c.id] ? coverage[c.id].matches : 0}`).join(' '));
  const size = fs.statSync(path.join(DATA_DIR, 'matches.json')).size;
  console.log(`[ingest] file size ${(size / 1024).toFixed(0)} KB`);
}

/** Append parsed matches for one competition, applying that country's aliases. */
function pushAll(out, parsed, season, comp) {
  for (const m of parsed) {
    out.push({
      s: season,
      c: comp.id,
      t: `${m.y}-${String(m.m).padStart(2, '0')}-${String(m.d).padStart(2, '0')}`,
      h: normaliseTeam(m.home, comp.country),
      a: normaliseTeam(m.away, comp.country),
      hg: m.hg,
      ag: m.ag,
      // cup rounds are only meaningful if we keep which round it was
      ...(m.pens ? { pens: 1 } : {}),
      ...(m.stage && comp.id === 'ucl' ? { stage: m.stage.replace(/^Finals?,\s*/i, '') } : {}),
    });
  }
}

main();
