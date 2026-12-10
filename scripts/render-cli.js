'use strict';
/**
 * CLI renderer — same engine as the web app, no server needed.
 *
 *   node scripts/render-cli.js "Arsenal" "Man City" \
 *     --preset standard --bg midnight --audio lofi --out my-video.mp4
 */

const path = require('path');
const fs = require('fs');
const stats = require('../lib/stats');
const R = require('../lib/render');
const images = require('../lib/images');
const { shortDisplay, fromNickname } = require('../lib/clubs');

function arg(flag, dflt) {
  const i = process.argv.indexOf(flag);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : dflt;
}

function resolve(input) {
  const list = stats.teams();
  const q = String(input).toLowerCase();
  const hit =
    list.find((t) => t.name.toLowerCase() === q) ||
    list.find((t) => shortDisplay(t.name).toLowerCase() === q) ||
    (fromNickname(q) && list.find((t) => t.name === fromNickname(q))) ||
    list.find((t) => t.name.toLowerCase().includes(q));
  return hit ? hit.name : null;
}

(async () => {
  const TEMPLATES = {
    'h2h-counter': require('../templates/h2h-counter'),
    'club-journey': require('../templates/club-journey'),
    'alltime-race': require('../templates/alltime-race'),
    'record-breakers': require('../templates/record-breakers'),
    'match-deep-dive': require('../templates/match-deep-dive'),
    'season-recap': require('../templates/season-recap'),
    'last-to-stay': require('../templates/last-to-stay'),
    'most-beaten': require('../templates/most-beaten'),
    'goal-race': require('../templates/goal-race'),
    'country-maze': require('../templates/country-maze'),
  };
  const templateId = arg('--template', 'h2h-counter');
  // --comp picks the league; every league-wide reader below is scoped to it
  const comp = arg('--comp', 'pl');
  const template = TEMPLATES[templateId];
  if (!template) {
    console.error(`Unknown template "${templateId}". Try: ${Object.keys(TEMPLATES).join(', ')}`);
    process.exit(1);
  }
  const kind = (template.META && template.META.input) || 'pair';
  const single = kind === 'single';
  const none = kind === 'none';

  const rawA = none ? null : process.argv[2];
  const rawB = kind === 'pair' ? process.argv[3] : null;
  const a = none ? null : resolve(rawA);
  const b = kind === 'pair' ? resolve(rawB) : null;
  if (!none && (!a || (kind === 'pair' && !b))) {
    console.error(`Could not resolve: ${!a ? rawA : rawB}`);
    process.exit(1);
  }

  // none -> the whole league; one club -> the journey; two -> head-to-head
  const meetingIdx = parseInt(arg('--meeting', '0'), 10) || 0;
  const seasonArg = arg('--season', null);
  const buildSeason = () => {
    const list = stats.seasonList(comp);
    const s0 = list.find((x) => x.season === seasonArg) || list[0];
    if (!s0) return null;
    const recap = stats.seasonRecap(s0.season, comp);
    if (recap) recap.movers = stats.seasonMovers(s0.season, comp);
    return recap;
  };
  const metricArg = arg('--metric', 'seasons');
  const h = none ? (template.META.dataset === 'elimination' ? stats.elimination(metricArg, comp)
      : template.META.dataset === 'countries' ? stats.countryStandings({ min: 100 })
      : template.META.dataset === 'season' ? buildSeason()
      : template.META.dataset === 'records' ? stats.records(comp) : stats.allTimeTable(comp))
    : single ? (template.META.dataset === 'beaten'
      ? stats.beaten(a, { comp: (arg('--scope', 'pl') === 'all' ? null : comp) })
      : stats.clubJourney(a, comp))
    : template.META.dataset === 'meeting' ? stats.matchDeepDive(a, b, meetingIdx, [comp])
    : stats.headToHead(a, b, { comps: [comp] });
  if (!h) {
    console.error(single
      ? `No seasons for ${a} in ${comp} in the available data.`
      : `No meetings between ${a} and ${b} in the available data.`);
    process.exit(1);
  }
  const preset = arg('--preset', 'standard');
  // no default here: leaving it unset lets lib/render pick the competition's
  // own background. Defaulting to 'midnight' silently overrode the theme, so a
  // La Liga video came out indigo.
  // dither strength in 8-bit levels; 0 turns the grain off (byte-identical
  // regressions, or a fast draft)
  const ditherArg = arg('--dither', null);
  const dither = ditherArg == null ? undefined : Number(ditherArg);
  const bg = arg('--bg', null);
  const audioName = arg('--audio', 'lofi');
  // No generic default: a template that ships its own hook (the country maze
  // asks "who has won the most?") must not be handed "DID YOU GUESS IT?"
  const question = arg('--question', null);
  // sign-off handle; setting it replaces the last 1.5s with an end card
  const handle = arg('--handle', null);
  const out = arg('--out', null);

  // Optional uploads, same pipeline as the web app:
  //   --crest-a logo.png   --crest-b logo.png
  //   --player-a face.jpg  --name-a "Bukayo Saka" --num-a 7
  const assets = {};
  const players = [];
  const picked = [];

  const crestA = arg('--crest-a', null);
  const crestB = arg('--crest-b', null);
  const playerA = arg('--player-a', null);
  const playerB = arg('--player-b', null);

  // A crest can also say which club it belongs to, which is what lets a video
  // with more than two clubs (last to stay has 46) badge the right ones.
  const crestAClub = arg('--crest-a-club', null);
  const crestBClub = arg('--crest-b-club', null);

  if (crestA) {
    const r = await images.saveCrest(fs.readFileSync(crestA), path.basename(crestA));
    assets.crestA = r.url; picked.push(`crestA ${crestA}`);
    if (crestAClub) { assets[`crest ${crestAClub}`] = r.url; picked.push(`crestA for ${crestAClub}`); }
  }
  if (crestB) {
    const r = await images.saveCrest(fs.readFileSync(crestB), path.basename(crestB));
    assets.crestB = r.url; picked.push(`crestB ${crestB}`);
    if (crestBClub) { assets[`crest ${crestBClub}`] = r.url; picked.push(`crestB for ${crestBClub}`); }
  }
  if (playerA) {
    const r = await images.savePlayer(fs.readFileSync(playerA), path.basename(playerA));
    assets.squadA = r.cutUrl || r.url; assets.headA = r.headUrl;
    players.push({ side: 'a', name: arg('--name-a', 'PLAYER'), number: arg('--num-a', '') });
    picked.push(`playerA ${playerA}${r.cutout.applied ? ' (background removed)' : ''}`);
  }
  if (playerB) {
    const r = await images.savePlayer(fs.readFileSync(playerB), path.basename(playerB));
    assets.squadB = r.cutUrl || r.url; assets.headB = r.headUrl;
    players.push({ side: 'b', name: arg('--name-b', 'PLAYER'), number: arg('--num-b', '') });
    picked.push(`playerB ${playerB}${r.cutout.applied ? ' (background removed)' : ''}`);
  }
  if (picked.length) console.log('[cli] uploads:', picked.join(', '));

  const bed = audioName !== 'none' ? path.join(__dirname, '..', 'media', 'audio', `${audioName}.mp3`) : null;
  if (bed && !fs.existsSync(bed)) {
    console.log('[cli] music bed missing — generating it');
    require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'make_audio.js')], { stdio: 'inherit' });
  }

  // describe whatever was actually built — a journey has no wins column and a
  // league-wide template has no clubs at all
  const desc = h.totalMatches != null
    ? `${h.totalMatches} matches, ${h.aWins}/${h.draws}/${h.bWins}`
    : h.seasons ? `${h.team} · ${h.seasons.length} ${comp} seasons · ${h.titles} titles`
    : h.field ? `${h.field.length} clubs · ${h.label || ''}`.trim()
    : h.matchCount != null ? `${h.matchCount} matches`
    : `${comp}`;
  console.log(`[cli] ${templateId} — ${desc}`);
  let last = -1;
  const res = await R.render({
    template,
    stats: h,
    preset,
    bg,
    audio: bed && fs.existsSync(bed) ? { path: bed } : null,
    assets,
    credits: { question, handle, features: players },
    dither,
    onProgress: (p) => {
      const pct = Math.round(p * 100);
      if (pct !== last && pct % 10 === 0) {
        process.stdout.write(`\r[cli] ${pct}%`);
        last = pct;
      }
    },
  });

  let finalPath = res.file;
  if (out) {
    finalPath = path.resolve(out);
    fs.copyFileSync(res.file, finalPath);
    fs.unlinkSync(res.file);
  }
  console.log(`\n[cli] done in ${(res.ms / 1000).toFixed(1)}s — ${res.frames} frames, ${res.sizeMB} MB`);
  console.log(`[cli] ${finalPath}`);
})();
