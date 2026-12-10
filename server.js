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
const T = require('./lib/theme');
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
  'goal-race': require('./templates/goal-race'),
  'country-maze': require('./templates/country-maze'),
};

/**
 * A template declares how many clubs it needs via META.input:
 *   'pair'   two clubs  -> stats.headToHead(a, b)
 *   'single' one club   -> stats.clubJourney(a)
 * Defaults to 'pair' so older templates keep working unchanged.
 */
const inputOf = (tpl) => (tpl.META && tpl.META.input) || 'pair';

/** Competitions the index actually has matches for. */
function knownComps() {
  return stats.meta().competitions.filter((c) => c.matches > 0).map((c) => c.id);
}

/** Clamp a caller-supplied competition to one we have data for. */
function compOf(raw, fallback = 'pl') {
  const known = knownComps();
  const c = String(raw || '').trim();
  return known.includes(c) ? c : fallback;
}

/**
 * Build the stats bundle a template wants, or null if there is no data.
 *
 * `comp` is the competition the video is about. Every league-wide template and
 * every per-club record is scoped to it, so a Premier League video stays a
 * Premier League video now that La Liga and the Champions League are loaded.
 */
function bundleFor(tpl, a, b, third, comp = 'pl') {
  const kind = inputOf(tpl);
  if (kind === 'none') {
    // league-wide templates pick their own dataset
    if (tpl.META.dataset === 'elimination') {
      const metric = third === 'points' ? 'points' : 'seasons';
      return stats.elimination(metric, comp);
    }
    if (tpl.META.dataset === 'countries') {
      return stats.countryStandings({ min: 100 });
    }
    if (tpl.META.dataset === 'season') {
      const list = stats.seasonList(comp);
      const season = list.find((x) => x.season === third) || list[0];
      if (!season) return null;
      const recap = stats.seasonRecap(season.season, comp);
      if (recap) recap.movers = stats.seasonMovers(season.season, comp);
      return recap;
    }
    return tpl.META.dataset === 'records' ? stats.records(comp) : stats.allTimeTable(comp);
  }
  if (kind === 'single') {
    // a single club can be asked for its journey or its record against everyone
    if (tpl.META.dataset === 'beaten') return stats.beaten(a, { comp: third === 'all' ? null : comp });
    return stats.clubJourney(a, comp);
  }
  // a template can ask for one specific meeting rather than the whole record
  if (tpl.META.dataset === 'meeting') return stats.matchDeepDive(a, b, third, [comp]);
  return stats.headToHead(a, b, { comps: [comp] });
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
    // Serverless can't park a finished render on disk for later polling, so a
    // render has to complete inside the request and come back in the response.
    // The UI reads these instead of assuming it is talking to a long-lived box.
    syncRender: process.env.BON_SYNC_RENDER === '1',
    maxRenderSeconds: Number(process.env.BON_MAX_RENDER_SECONDS || 0) || null,
    defaultPreset: process.env.BON_DEFAULT_PRESET || null,
  });
});

app.get('/api/teams', (req, res) => {
  const q = String(req.query.q || '').toLowerCase().trim();
  let list = stats.teams();
  if (q) list = list.filter((t) => t.name.toLowerCase().includes(q));
  // with eight competitions in one index, a picker for La Liga must not offer
  // Arsenal; comp is optional so the unscoped list still works
  const comp = req.query.comp ? compOf(req.query.comp, null) : null;
  if (comp) list = list.filter((t) => t.comps && t.comps.includes(comp));
  // No silent cap. The old 200-row slice was fine for 46 English clubs and is
  // catastrophic at 331: clubs falling alphabetically after the cut (Tottenham,
  // Yeovil) vanished from the picker entirely. The payload is small; send it all.
  const out = list.map((t) => {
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
      // which competitions this club plays in — lets the client keep sensible
      // defaults when the user switches league without hiding other clubs
      comps: t.comps || [],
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

  const comp = compOf(req.query.comp);
  const full = bundleFor(tpl, a, b, req.query.season || req.query.meeting, comp);
  if (!full) {
    // Three different empty cases, and "X and Y have never met" only fits one.
    if (kind === 'none') {
      const why = tpl.META.dataset === 'season'
        ? `${stats.competitionName(comp)} is a cup: it has no league table to recap. Pick a league.`
        : `No ${stats.competitionName(comp)} data for that request.`;
      return res.status(404).json({ error: 'no_dataset', message: why });
    }
    if (kind === 'single') {
      return res.status(404).json({
        error: 'no_seasons',
        message: `${a} has no ${stats.competitionName(comp)} seasons in the available data.`,
      });
    }
    return res.status(404).json({
      error: 'no_meetings',
      message: `${a} and ${b} have no ${stats.competitionName(comp)} meetings in the available data (2000-01 onward).`,
    });
  }
  if (kind === 'none') {
    // Two league-wide datasets so far: the all-time table and the record book.
    if (tpl.META.dataset === 'elimination') {
      // the preview only needs the shape of the field, not all 46 rows twice
      const { order, field, ...rest } = full;
      return res.json({
        template,
        comp,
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
        comp,
        input: 'none',
        ...rest,
        seasonCount: stats.seasonList(comp).length,
        duration: tpl.duration(full, {}),
      });
    }
    if (tpl.META.dataset === 'countries') {
      // the 187-row field is the whole payload; the preview needs the head and
      // the size, not every nation, so it ships the top 8 and the counts
      const { all, field, ...rest } = full;
      return res.json({
        template,
        comp,
        input: 'none',
        ...rest,
        top: field.slice(0, 8).map((r) => ({ team: r.team, w: r.w, p: r.p, rank: r.rank })),
        previewTiles: field.length,
        duration: tpl.duration(full, {}),
      });
    }
    if (tpl.META.dataset === 'records') {
      // the match list is huge; the preview only needs the headline extremes
      const { byTotal, byMargin, ...rest } = full;
      return res.json({
        template,
        comp,
        input: 'none',
        ...rest,
        duration: tpl.duration(full, {}),
      });
    }
    const { frames, final, ...rest } = full;
    return res.json({
      template,
      comp,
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
        comp,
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
      comp,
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
      comp,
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
    comp,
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
  // comp picks the frame: the domestic ladder by default, or one competition,
  // or everything. The picker must offer exactly what the deep dive will use.
  const comp = compOf(req.query.comp);
  const list = req.query.scope === 'all'
    ? stats.meetings(a, b)
    : stats.meetings(a, b, stats.frameFor(comp));
  res.json({
    comp,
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
    const { a, b, t = '0', template = 'h2h-counter', question } = req.query;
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
    const comp = compOf(req.query.comp);
    // an explicit bg wins; otherwise the competition's own background applies,
    // exactly as lib/render.js does it for the finished video
    const bg = req.query.bg || T.BG_FOR_COMP[comp] || 'midnight';
    const h = bundleFor(tpl, ra, rb, req.query.season || req.query.meeting, comp);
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

/**
 * Turn a request body into the arguments lib/render wants.
 *
 * Shared by the polling and the streaming endpoints so the two can never drift
 * apart on template validation, team resolution or end-card handling.
 *
 * @returns {{status:number, body:object}|{opts:object, summary:object}}
 */
function renderRequest(body) {
  const {
    a, b, preset = 'standard', bg = 'midnight', template = 'h2h-counter',
    audio = 'lofi', question = 'DID YOU GUESS IT?', watermark = 'BALLS OF NEON',
    // handle turns on the 1.5s end card; without it the video keeps the
    // template's own last beat
    handle = null,
    assets = {}, players = [],
  } = body || {};

  const tpl = TEMPLATES[template];
  if (!tpl) return { status: 400, body: { error: 'unknown template' } };
  const kind = inputOf(tpl);
  const pair = kind === 'pair';
  const ra = kind === 'none' ? null : resolveTeam(a);
  const rb = pair ? resolveTeam(b) : null;
  if (kind !== 'none' && !ra) {
    return { status: 400, body: { error: 'unknown_team', message: 'Could not find that club.' } };
  }
  if (pair && !rb) {
    return { status: 400, body: { error: 'unknown_team', message: 'Could not find one of those clubs.' } };
  }

  const comp = compOf(body && body.comp);
  const h = bundleFor(tpl, ra, rb, (body && (body.season || body.meeting)), comp);
  if (!h) return { status: 404, body: { error: 'no_meetings' } };

  const audioPath = audio !== 'none'
    ? path.join(R.OUT_DIR, 'audio', `${audio}.mp3`)
    : null;
  const audioArg = audioPath && fs.existsSync(audioPath) ? { path: audioPath } : null;

  return {
    opts: {
      template: tpl,
      stats: h,
      preset,
      bg,
      audio: audioArg,
      assets,
      credits: {
        question, watermark, handle,
        features: pair && Array.isArray(players) ? players : [],
      },
    },
    summary: { a: ra, b: rb || null, template, preset },
  };
}

/** Start a render; returns a job id to poll. */
app.post('/api/render', (req, res) => {
  const r = renderRequest(req.body);
  if (r.status) return res.status(r.status).json(r.body);

  const id = crypto.randomBytes(8).toString('hex');
  const job = { id, state: 'running', progress: 0, started: Date.now(), ...r.summary };
  jobs.set(id, job);

  R.render({ ...r.opts, onProgress: (p) => { job.progress = p; } })
    .then((out) => { Object.assign(job, { state: 'done', result: out }); })
    .catch((e) => { Object.assign(job, { state: 'error', error: e.message }); });

  res.json({ id });
});

/**
 * Render synchronously and stream the mp4 back in this response.
 *
 * This is the serverless path. There is no second request to poll: the whole
 * render happens inside the invocation and the file is piped straight out,
 * which is also why the 4.5 MB response cap does not bite (it exempts
 * streamed responses). The temp file is removed once the pipe closes.
 */
app.post('/api/render-stream', async (req, res) => {
  const r = renderRequest(req.body);
  if (r.status) return res.status(r.status).json(r.body);

  let out;
  try {
    out = await R.render(r.opts);
  } catch (e) {
    return res.status(500).json({ error: 'render_failed', message: e.message });
  }

  const name = path.basename(out.file);
  res.setHeader('content-type', 'video/mp4');
  res.setHeader('content-length', String(fs.statSync(out.file).size));
  res.setHeader('content-disposition', `attachment; filename="${name}"`);
  // let the browser show progress and the real render stats
  res.setHeader('x-render-frames', String(out.frames));
  res.setHeader('x-render-ms', String(out.ms));
  res.setHeader('x-render-size', String(out.sizeMB));

  const stream = fs.createReadStream(out.file);
  stream.on('error', () => { res.destroy(); });
  stream.pipe(res);

  // Unlink only once the read is done — deleting while the stream still has
  // the file open is fine on Linux but not something to rely on, and the
  // 'close' event alone does not fire reliably when the client disconnects.
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    fs.promises.unlink(out.file).catch(() => {});
  };
  res.on('finish', cleanup);
  res.on('close', () => { stream.destroy(); cleanup(); });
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
    const comp = compOf((req.body || {}).comp);
    const h = bundleFor(tpl, ra, rb, (req.body || {}).season || (req.body || {}).meeting, comp);
    if (!h) return res.status(400).json({ error: 'bad request' });
    const r = await R.render({ template: tpl, stats: h, preset, bg, credits: { question } });
    res.json(r);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// generate the bundled music bed on first boot so a fresh clone just works
(function ensureAudio() {
  const bed = path.join(R.OUT_DIR, 'audio', 'lofi.mp3');
  // a serverless cold start must not pay 1s of CPU synthesising the bed, and
  // the deployment filesystem is read-only, so it is generated at build time
  if (process.env.BON_SKIP_AUDIO_BOOT) return;
  if (fs.existsSync(bed)) return;
  try {
    console.log('[balls-of-neon] generating music bed…');
    require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'scripts', 'make_audio.js')], { stdio: 'inherit' });
  } catch (e) {
    console.warn('[balls-of-neon] could not generate the music bed:', e.message);
  }
})();

/**
 * Listen only when run directly (`node server.js`).
 *
 * A serverless host imports this module to get the Express app and never
 * wants it to bind a port, so the listen call is gated rather than top-level.
 */
function main() {
  app.listen(PORT, '0.0.0.0', () => {
    const meta = (() => { try { return stats.meta(); } catch { return null; } })();
    console.log(`[balls-of-neon] listening on 0.0.0.0:${PORT}`);
    console.log(`[balls-of-neon] ffmpeg: ${ffmpeg.version() || 'NOT FOUND'}`);
    if (!meta) {
      console.log('[balls-of-neon] data: NOT INGESTED — run npm run ingest');
      return;
    }
    const comps = (meta.competitions || []).filter((c) => c.matches > 0);
    const span = meta.seasons && meta.seasons.length === 2 ? `${meta.seasons[0]}..${meta.seasons[1]}` : '';
    console.log(`[balls-of-neon] data: ${meta.matchCount} matches, ${meta.teamCount} teams, ${meta.seasonCount} seasons${span ? ` (${span})` : ''}`);
    console.log(`[balls-of-neon] comps: ${comps.map((c) => `${c.id} ${c.matches}`).join(' · ')}`);
  });
}

if (require.main === module) main();

module.exports = { app, main };
