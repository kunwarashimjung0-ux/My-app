'use strict';
/**
 * Balls of Neon — server
 *
 * Serves the UI, the team/stat API, a live frame preview, and the renderer.
 * Everything the browser needs is a relative URL, so it works unchanged
 * behind a preview proxy.
 */

const express = require('express');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const stats = require('./lib/stats');
const images = require('./lib/images');
const R = require('./lib/render');
const { club, shortDisplay, fromNickname, NICKS } = require('./lib/clubs');
const ffmpeg = require('./lib/ffmpeg');

const TEMPLATES = {
  'h2h-counter': require('./templates/h2h-counter'),
  'club-journey': require('./templates/club-journey'),
  'alltime-race': require('./templates/alltime-race'),
  'record-breakers': require('./templates/record-breakers'),
  'match-deep-dive': require('./templates/match-deep-dive'),
  'season-recap': require('./templates/season-recap'),
  'last-to-stay': require('./templates/last-to-stay'),
  'most-beaten': require('./templates/most-beaten'),
};

/**
 * A template declares how many clubs it needs via META.input:
 *   'pair'   two clubs  -> stats.headToHead(a, b)
 *   'single' one club   -> stats.clubJourney(a)
 * Defaults to 'pair' so older templates keep working unchanged.
 */
const inputOf = (tpl) => (tpl.META && tpl.META.input) || 'pair';

/** Build the stats bundle a template wants, or null if there is no data. */
function bundleFor(tpl, a, b, third) {
  const kind = inputOf(tpl);
  if (kind === 'none') {
    // league-wide templates pick their own dataset
    if (tpl.META.dataset === 'elimination') {
      const metric = third === 'points' ? 'points' : 'seasons';
      return stats.elimination(metric);
    }
    if (tpl.META.dataset === 'season') {
      const season = stats.seasonList('pl').find((x) => x.season === third)
        || stats.seasonList('pl')[0];
      const recap = stats.seasonRecap(season.season, 'pl');
      if (recap) recap.movers = stats.seasonMovers(season.season, 'pl');
      return recap;
    }
    return tpl.META.dataset === 'records' ? stats.records() : stats.allTimeTable('pl');
  }
  if (kind === 'single') {
    // a single club can be asked for its journey or its record against everyone
    if (tpl.META.dataset === 'beaten') return stats.beaten(a, { comp: third !== 'all' ? 'pl' : null });
    return stats.clubJourney(a);
  }
  // a template can ask for one specific meeting rather than the whole record
  if (tpl.META.dataset === 'meeting') return stats.matchDeepDive(a, b, third);
  return stats.headToHead(a, b);
}

/** Resolve a user-supplied team string to a canonical name in the index. */
function resolveTeam(input) {
  const raw = String(input || '').trim();
  if (!raw) return null;
  const list = stats.teams();
  const q = raw.toLowerCase();
  const exact = list.find((t) => t.name.toLowerCase() === q);
  if (exact) return exact.name;
  const byShort = list.find((t) => shortDisplay(t.name).toLowerCase() === q);
  if (byShort) return byShort.name;
  const byCode = list.find((t) => club(t.name).short.toLowerCase() === q);
  if (byCode) return byCode.name;
  const nick = fromNickname(q);
  if (nick && list.some((t) => t.name === nick)) return nick;
  const partial = list.find((t) => t.name.toLowerCase().includes(q) || shortDisplay(t.name).toLowerCase().includes(q));
  return partial ? partial.name : null;
}

const PORT = process.env.PORT || 3000;
const app = express();
app.use(express.json({ limit: '4mb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/media', express.static(R.OUT_DIR, { maxAge: '1h' }));
app.use('/media/uploads', express.static(path.join(__dirname, 'media', 'uploads'), { maxAge: '1h' }));

/* ------------------------------------------------------------------ data */

app.get('/api/health', (req, res) => {
  let dataMeta = null;
  try { dataMeta = stats.meta(); } catch (e) { /* ingest not run yet */ }
  res.json({
    ok: true,
    ffmpeg: ffmpeg.version(),
    data: dataMeta,
    templates: Object.entries(TEMPLATES).map(([id, t]) => ({ id, ...t.META })),
    presets: R.PRESETS,
  });
});

app.get('/api/teams', (req, res) => {
  const q = String(req.query.q || '').toLowerCase().trim();
  let list = stats.teams();
  if (q) list = list.filter((t) => t.name.toLowerCase().includes(q));
  const out = list.slice(0, 200).map((t) => {
    const c = club(t.name);
    // nicknames that point at this club, so the UI can search "spurs"
    const nicks = Object.entries(NICKS).filter(([, target]) => target === t.name).map(([k]) => k);
    return {
      name: t.name,
      short: shortDisplay(t.name),
      code: c.short,
      c1: c.c1,
      c2: c.c2,
      nicks,
      first: t.first,
      last: t.last,
      matches: t.n,
    };
  });
  res.json({ count: out.length, teams: out });
});

function playersFromQuery(req) {
  try { return req.query.players ? JSON.parse(req.query.players) : []; } catch { return []; }
}

/** Preview payload for any template. `a` is required; `b` only for pair templates. */
function preview(req, res) {
  const template = String(req.query.template || 'h2h-counter');
  const tpl = TEMPLATES[template];
  if (!tpl) return res.status(400).json({ error: 'unknown template' });

  const kind = inputOf(tpl);
  const a = kind === 'none' ? null : resolveTeam(req.query.a);
  const pair = kind === 'pair';
  const b = pair ? resolveTeam(req.query.b) : null;
  if (kind !== 'none' && !a) return res.status(400).json({ error: 'unknown_team', message: 'Could not find that club.' });
  if (pair && !b) return res.status(400).json({ error: 'unknown_team', message: 'Could not find one of those clubs.' });
  if (pair && a === b) return res.status(400).json({ error: 'pick two different clubs' });

  const full = bundleFor(tpl, a, b, req.query.season || req.query.meeting);
  if (!full) {
    return res.status(404).json({
      error: 'no_meetings',
      message: `${a} and ${b} have never met in the available data (2000-01 onward).`,
    });
  }
  if (kind === 'none') {
    // Two league-wide datasets so far: the all-time table and the record book.
    if (tpl.META.dataset === 'elimination') {
      // the preview only needs the shape of the field, not all 46 rows twice
      const { order, field, ...rest } = full;
      return res.json({
        template,
        input: 'none',
        ...rest,
        previewOrder: order.slice(0, 6).map((r) => ({ team: r.team, score: r.score })),
        duration: tpl.duration(full, {}),
      });
    }
    if (tpl.META.dataset === 'season') {
      const { table, top4, bottom3, ...rest } = full;
      return res.json({
        template,
        input: 'none',
        ...rest,
        seasonCount: stats.seasonList('pl').length,
        duration: tpl.duration(full, {}),
      });
    }
    if (tpl.META.dataset === 'records') {
      // the match list is huge; the preview only needs the headline extremes
      const { byTotal, byMargin, ...rest } = full;
      return res.json({
        template,
        input: 'none',
        ...rest,
        duration: tpl.duration(full, {}),
      });
    }
    const { frames, final, ...rest } = full;
    return res.json({
      template,
      input: 'none',
      ...rest,
      top: final.slice(0, 12),
      duration: tpl.duration(full, {}),
    });
  }

  if (kind === 'single') {
    if (tpl.META.dataset === 'beaten') {
      // the ladder is what the preview shows; the chips per opponent are the
      // bulk of the payload and the preview never draws them
      const { ladder, rows, ...rest } = full;
      return res.json({
        template,
        input: 'single',
        ...rest,
        aClub: club(full.team),
        previewLadder: ladder.slice(0, 9).map((r) => ({
          team: r.team, wins: r.wins, draws: r.draws, loses: r.loses,
        })),
        duration: tpl.duration(full, {}),
      });
    }
    const { seasons, ...rest } = full;
    return res.json({
      template,
      input: 'single',
      ...rest,
      seasonCount: seasons.length,
      aClub: club(full.team),
      previewSeasons: seasons.slice(0, 10),
      duration: tpl.duration(full, {}),
    });
  }

  if (inputOf(tpl) === 'pair' && tpl.META.dataset === 'meeting') {
    const { meetings, before, after, ...rest } = full;
    return res.json({
      template,
      input: 'pair',
      meeting: true,
      ...rest,
      aClub: club(full.match.home),
      bClub: club(full.match.away),
      meetingCount: meetings.length,
      duration: tpl.duration(full, {}),
    });
  }

  const { chips, series, ...rest } = full;
  res.json({
    template,
    input: 'pair',
    ...rest,
    aClub: club(full.a),
    bClub: club(full.b),
    previewChips: chips.slice(0, 10),
    duration: tpl.duration(full, { features: playersFromQuery(req) }),
  });
}

app.get('/api/preview', preview);
app.get('/api/h2h', preview);   // kept for older clients

/** Every recorded meeting between two clubs — powers the meeting picker. */
app.get('/api/meetings', (req, res) => {
  const a = resolveTeam(req.query.a);
  const b = resolveTeam(req.query.b);
  if (!a || !b) return res.status(400).json({ error: 'unknown_team' });
  const list = stats.meetings(a, b);
  res.json({
    count: list.length,
    meetings: list.map((m, i) => ({
      i, date: m.date, season: m.season, comp: m.comp,
      home: m.home, away: m.away, hg: m.hg, ag: m.ag, label: m.label,
    })),
  });
});

/** Seasons available for the recap picker. */
app.get('/api/seasons', (req, res) => {
  res.json({ seasons: stats.seasonList(String(req.query.comp || 'pl')) });
});

/** A single frame as PNG — powers the scrubber preview. */
app.get('/api/frame', async (req, res) => {
  try {
    const { a, b, t = '0', bg = 'midnight', template = 'h2h-counter', question } = req.query;
    let assets = {}; let players = [];
    try { if (req.query.assets) assets = JSON.parse(req.query.assets); } catch { /* ignore */ }
    try { if (req.query.players) players = JSON.parse(req.query.players); } catch { /* ignore */ }
    const tpl = TEMPLATES[template];
    if (!tpl) return res.status(404).json({ error: 'unknown template' });
    const kind = inputOf(tpl);
    const pair = kind === 'pair';
    const ra = kind === 'none' ? null : resolveTeam(a);
    const rb = pair ? resolveTeam(b) : null;
    if (kind !== 'none' && !ra) return res.status(400).json({ error: 'unknown_team' });
    if (pair && !rb) return res.status(400).json({ error: 'unknown_team' });
    const h = bundleFor(tpl, ra, rb, req.query.season || req.query.meeting);
    if (!h) return res.status(404).json({ error: 'no_meetings' });
    const dur = tpl.duration(h, { features: pair ? players : [] });
    const tt = Math.max(0, Math.min(parseFloat(t) || 0, dur - 0.05));
    const png = await R.stillWithAssets(tpl, h, tt, 'standard', { bg, question, assets, features: players });
    res.set('Content-Type', 'image/png');
    res.set('Cache-Control', 'public, max-age=86400');
    res.send(png);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/* --------------------------------------------------------------- uploads */

const rawImage = express.raw({ type: ['image/*', 'application/octet-stream'], limit: 12 * 1024 * 1024 });

app.post('/api/upload/crest', rawImage, async (req, res) => {
  try {
    if (!req.body || !req.body.length) return res.status(400).json({ error: 'empty_body', message: 'No file received.' });
    const out = await images.saveCrest(req.body, req.get('x-filename') || 'crest');
    // A crest belongs to a CLUB, not to a slot. The browser says which club the
    // logo is for (x-club); without that a 46-club video has no way to know
    // which badge the upload belongs to.
    const asked = (req.get('x-club') || '').trim();
    if (asked) {
      const name = resolveTeam(asked);
      if (name) out.club = name;
      else out.clubWarning = `No club called "${asked}" in the data — the crest is kept but belongs to no club.`;
    }
    res.json(out);
  } catch (e) {
    res.status(e.code === 413 ? 413 : 400).json({ error: 'upload_failed', message: e.message });
  }
});

app.post('/api/upload/player', rawImage, async (req, res) => {
  try {
    if (!req.body || !req.body.length) return res.status(400).json({ error: 'empty_body', message: 'No file received.' });
    const out = await images.savePlayer(req.body, req.get('x-filename') || 'player');
    res.json(out);
  } catch (e) {
    res.status(e.code === 413 ? 413 : 400).json({ error: 'upload_failed', message: e.message });
  }
});

app.delete('/api/upload/:id', (req, res) => {
  const n = images.removeUpload(String(req.params.id));
  res.json({ removed: n });
});

/* ---------------------------------------------------------------- render */

const jobs = new Map();

/** Start a render; returns a job id to poll. */
app.post('/api/render', (req, res) => {
  const {
    a, b, preset = 'standard', bg = 'midnight', template = 'h2h-counter',
    audio = 'lofi', question = 'DID YOU GUESS IT?', watermark = 'BALLS OF NEON',
    assets = {}, players = [],
  } = req.body || {};

  const tpl = TEMPLATES[template];
  if (!tpl) return res.status(400).json({ error: 'unknown template' });
  const kind = inputOf(tpl);
  const pair = kind === 'pair';
  const ra = kind === 'none' ? null : resolveTeam(a);
  const rb = pair ? resolveTeam(b) : null;
  if (kind !== 'none' && !ra) {
    return res.status(400).json({ error: 'unknown_team', message: 'Could not find that club.' });
  }
  if (pair && !rb) {
    return res.status(400).json({ error: 'unknown_team', message: 'Could not find one of those clubs.' });
  }

  const h = bundleFor(tpl, ra, rb, (req.body && (req.body.season || req.body.meeting)));
  if (!h) return res.status(404).json({ error: 'no_meetings' });

  const id = crypto.randomBytes(8).toString('hex');
  const job = { id, state: 'running', progress: 0, started: Date.now(), a: ra, b: rb || null, template, preset };
  jobs.set(id, job);

  const audioPath = audio !== 'none'
    ? path.join(__dirname, 'media', 'audio', `${audio}.mp3`)
    : null;
  const audioArg = audioPath && fs.existsSync(audioPath) ? { path: audioPath } : null;

  R.render({
    template: tpl,
    stats: h,
    preset,
    bg,
    audio: audioArg,
    assets,
    credits: { question, watermark, features: pair && Array.isArray(players) ? players : [] },
    onProgress: (p) => { job.progress = p; },
  })
    .then((r) => { Object.assign(job, { state: 'done', result: r }); })
    .catch((e) => { Object.assign(job, { state: 'error', error: e.message }); });

  res.json({ id });
});

app.get('/api/render/:id', (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return res.status(404).json({ error: 'unknown job' });
  res.json(job);
});

/** Synchronous render for scripting / testing. */
app.post('/api/render-sync', async (req, res) => {
  try {
    const { a, b, preset = 'draft', bg = 'midnight', template = 'h2h-counter', question } = req.body || {};
    const tpl = TEMPLATES[template];
    if (!tpl) return res.status(400).json({ error: 'bad request' });
    const kind = inputOf(tpl);
    const pair = kind === 'pair';
    const ra = kind === 'none' ? null : resolveTeam(a);
    const rb = pair ? resolveTeam(b) : null;
    if (kind !== 'none' && !ra) return res.status(400).json({ error: 'bad request' });
    if (pair && !rb) return res.status(400).json({ error: 'bad request' });
    const h = bundleFor(tpl, ra, rb, (req.body || {}).season || (req.body || {}).meeting);
    if (!h) return res.status(400).json({ error: 'bad request' });
    const r = await R.render({ template: tpl, stats: h, preset, bg, credits: { question } });
    res.json(r);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// generate the bundled music bed on first boot so a fresh clone just works
(function ensureAudio() {
  const bed = path.join(__dirname, 'media', 'audio', 'lofi.mp3');
  if (fs.existsSync(bed)) return;
  try {
    console.log('[balls-of-neon] generating music bed…');
    require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'scripts', 'make_audio.js')], { stdio: 'inherit' });
  } catch (e) {
    console.warn('[balls-of-neon] could not generate the music bed:', e.message);
  }
})();

app.listen(PORT, '0.0.0.0', () => {
  const meta = (() => { try { return stats.meta(); } catch { return null; } })();
  console.log(`[balls-of-neon] listening on 0.0.0.0:${PORT}`);
  console.log(`[balls-of-neon] ffmpeg: ${ffmpeg.version() || 'NOT FOUND'}`);
  console.log(`[balls-of-neon] data: ${meta ? `${meta.matchCount} matches, ${meta.teamCount} teams` : 'NOT INGESTED — run npm run ingest'}`);
});
