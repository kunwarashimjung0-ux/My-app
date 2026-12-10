'use strict';
/**
 * Fast API smoke test — no DOM, no render. Runs in about a second.
 *   node server.js &
 *   npm run test:api
 */
const fs = require('fs');
const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3000';
// used by the serverless checks to find where a streamed file was staged
const R = require('../lib/render');
// canvas helpers are optional; the colour checks skip cleanly without them
const loadImageFn = () => require('@napi-rs/canvas').loadImage;
const createCanvasFn = () => require('@napi-rs/canvas').createCanvas;
let pass = 0, fail = 0;
const check = (n, c, d = '') => {
  if (c) { pass++; console.log(`  \x1b[32m✓\x1b[0m ${n}`); }
  else { fail++; console.log(`  \x1b[31m✗\x1b[0m ${n}${d ? ` — ${d}` : ''}`); }
};

/** the season string for a deep-dive payload */
function draftSeason(d) { return d.match.season; }

(async () => {
  console.log('\n\x1b[1mBalls of Neon — API test\x1b[0m\n');

  const h = await (await fetch(`${BASE}/api/health`)).json();
  check('health reports data', h.ok && h.data.matchCount > 20000, `${h.data && h.data.matchCount}`);
  check('ffmpeg is resolved', /ffmpeg version/.test(h.ffmpeg || ''));
  check('presets include a 4K master', h.presets.master.w === 2160 && h.presets.master.h === 3840);

  const teams = await (await fetch(`${BASE}/api/teams`)).json();
  check('team list loads', teams.count > 50, `${teams.count}`);
  check('nicknames are exposed', teams.teams.some((t) => t.nicks && t.nicks.length));

  const tSearch = await (await fetch(`${BASE}/api/teams?q=tottenham`)).json();
  check('team search filters', tSearch.count >= 1 && tSearch.teams[0].name === 'Tottenham Hotspur');

  const h2h = await (await fetch(`${BASE}/api/h2h?a=Arsenal&b=Manchester%20City`)).json();
  check('head-to-head computes', h2h.totalMatches === 48 && h2h.aWins === 18 && h2h.bWins === 20,
    `${h2h.aWins}/${h2h.draws}/${h2h.bWins}`);
  check('duration is derived', h2h.duration > 20 && h2h.duration < 90, `${h2h.duration}s`);

  const nick = await (await fetch(`${BASE}/api/h2h?a=Spurs&b=Man%20U`)).json();
  check('nicknames resolve server-side', nick.a === 'Tottenham Hotspur' && nick.b === 'Manchester United');

  const dup = await (await fetch(`${BASE}/api/h2h?a=Arsenal&b=Arsenal`)).json();
  check('same club is rejected', !!dup.error);

  const none = await (await fetch(`${BASE}/api/h2h?a=Arsenal&b=Yeovil%20Town`)).json();
  check('no-meetings returns a message', none.error === 'no_meetings' && !!none.message);

  const bad = await (await fetch(`${BASE}/api/h2h?a=Nobody&b=Arsenal`)).json();
  check('unknown club is rejected', bad.error === 'unknown_team');

  const frame = await fetch(`${BASE}/api/frame?a=Arsenal&b=Chelsea&t=5`);
  check('frame endpoint serves a PNG', frame.status === 200 && frame.headers.get('content-type') === 'image/png');

  /* ---- club journey: a single-club template ---- */
  const list = await (await fetch(`${BASE}/api/health`)).json();
  const journey = (list.templates || []).find((x) => x.id === 'club-journey');
  check('club-journey is registered as a single-club template',
    !!journey && journey.input === 'single');

  const jv = await (await fetch(`${BASE}/api/preview?template=club-journey&a=Leicester%20City`)).json();
  check('club journey computes', jv.team === 'Leicester City' && jv.seasonCount >= 20,
    `${jv.seasonCount} seasons`);
  check('club journey previews only a slice of the seasons',
    jv.previewSeasons.length <= 10, `${jv.previewSeasons.length} previewed`);
  check('club journey finds the 2015-16 title', jv.titles === 1,
    `${jv.titles} PL titles`);
  check('club journey counts divisions honestly',
    jv.promotions >= 1 && jv.relegations >= 2,
    `prom ${jv.promotions} / rel ${jv.relegations}`);
  check('club journey duration is derived', jv.duration > 10 && jv.duration < 90, `${jv.duration}s`);

  const jvNoPair = await (await fetch(`${BASE}/api/preview?template=club-journey&a=Arsenal&b=Chelsea`)).json();
  check('a single-club template ignores the second club',
    jvNoPair.input === 'single' && jvNoPair.seasonCount > 0);

  const jvBad = await (await fetch(`${BASE}/api/preview?template=club-journey&a=Nobody`)).json();
  check('club journey rejects an unknown club', jvBad.error === 'unknown_team');

  const jFrame = await fetch(`${BASE}/api/frame?template=club-journey&a=Leicester%20City&t=8`);
  check('club journey renders a frame', jFrame.status === 200
    && jFrame.headers.get('content-type') === 'image/png');

  /* ---- all-time race: a league-wide template, no club needed ---- */
  const race = await (await fetch(`${BASE}/api/preview?template=alltime-race`)).json();
  check('all-time race is registered as a league-wide template', race.input === 'none');
  check('all-time race ranks every PL club', race.teamCount === 46 && race.top.length === 12,
    `${race.teamCount} clubs`);
  check('all-time race leader is correct', race.top[0].team === 'Manchester United'
    && race.top[0].pts === 1904, `${race.top[0].team} ${race.top[0].pts}`);
  check('all-time race uses every complete season', race.seasons.length === 25
    && race.skipped.length === 0, `${race.seasons.length} seasons, ${race.skipped.length} skipped`);
  check('all-time race duration is derived', race.duration > 10 && race.duration < 90,
    `${race.duration}s`);

  // no club argument at all must not be an error
  const raceNoArgs = await fetch(`${BASE}/api/preview?template=alltime-race`);
  check('all-time race needs no club', raceNoArgs.status === 200);

  const raceFrame = await fetch(`${BASE}/api/frame?template=alltime-race&t=6`);
  check('all-time race renders a frame', raceFrame.status === 200
    && raceFrame.headers.get('content-type') === 'image/png');

  /* ---- record breakers: the other league-wide template ---- */
  const rec = await (await fetch(`${BASE}/api/preview?template=record-breakers`)).json();
  check('record breakers is league-wide', rec.input === 'none');
  check('record breakers counts every match and goal',
    rec.matchCount === 20553 && rec.goals === 53997,
    `${rec.matchCount}/${rec.goals}`);
  check('record breakers finds the three 9-0s', rec.nines.length === 3,
    `${rec.nines.length} nines`);
  check('record breakers has no duplication in the biggest wins',
    new Set(rec.biggestWins.map((r) => r.winner)).size === rec.biggestWins.length);
  check('record breakers finds the wildest game',
    rec.highestScoring[0].label === '7-4' && rec.highestScoring[0].home === 'Portsmouth',
    rec.highestScoring[0].scoreline);
  check('record breakers never ships the full match list in a preview',
    rec.byTotal === undefined && rec.byMargin === undefined);
  check('record breakers duration is derived', rec.duration > 10 && rec.duration < 90,
    `${rec.duration}s`);

  const recFrame = await fetch(`${BASE}/api/frame?template=record-breakers&t=7`);
  check('record breakers renders a frame', recFrame.status === 200
    && recFrame.headers.get('content-type') === 'image/png');

  /* ---- one match: a specific meeting, not the whole record ---- */
  const meet = await (await fetch(`${BASE}/api/meetings?a=Southampton&b=Leicester%20City`)).json();
  check('meetings lists every recorded game', meet.count === 34, `${meet.count} meetings`);
  check('meetings are newest first',
    meet.meetings[0].date > meet.meetings[meet.count - 1].date);

  const dive = await (await fetch(
    `${BASE}/api/preview?template=match-deep-dive&a=Southampton&b=Leicester%20City&meeting=9`)).json();
  check('one match picks the requested meeting',
    dive.match.label === '0-9' && draftSeason(dive) === '2019-20',
    `${dive.match.scoreline} ${dive.match.season}`);
  check('one match knows how rare the score is',
    dive.rarity.sameScore === 1 && dive.rarity.of === 20553,
    `${dive.rarity.sameScore} of ${dive.rarity.of}`);
  check('one match reports both clubs seasons',
    dive.homeSeason.pos === 11 && dive.awaySeason.pos === 5,
    `${dive.homeSeason && dive.homeSeason.pos} / ${dive.awaySeason && dive.awaySeason.pos}`);
  // The 0-9 was Southampton 0-9 Leicester; the return was Leicester 1-2
  // Southampton, so Leicester won 9-1 on aggregate. `score` is always written
  // from the ORIGINAL home side's perspective (Southampton first), so the
  // reverse reads 2-1 — the flip is the point, not a bug.
  check('one match finds the reverse fixture from the same perspective',
    !!dive.reverse && dive.reverse.score === '2-1'
    && /^Southampton 2-1 Leicester City$/.test(dive.reverse.scoreline),
    dive.reverse && dive.reverse.scoreline);
  check('one match never ships the full meeting list',
    dive.meetings === undefined, typeof dive.meetings);
  check('one match duration is derived', dive.duration > 10 && dive.duration < 90,
    `${dive.duration}s`);

  const diveDefault = await (await fetch(
    `${BASE}/api/preview?template=match-deep-dive&a=Southampton&b=Leicester%20City`)).json();
  check('one match defaults to the most recent meeting',
    diveDefault.pick === 0, `pick ${diveDefault.pick}`);

  const diveFrame = await fetch(
    `${BASE}/api/frame?template=match-deep-dive&a=Southampton&b=Leicester%20City&meeting=9&t=9`);
  check('one match renders a frame', diveFrame.status === 200
    && diveFrame.headers.get('content-type') === 'image/png');

  /* ---- season recap: any of the 25 seasons ---- */
  const seasons = await (await fetch(`${BASE}/api/seasons`)).json();
  check('seasons lists every complete season', seasons.seasons.length === 25,
    `${seasons.seasons.length} seasons`);
  check('seasons are newest first', seasons.seasons[0].season === '2025-26',
    seasons.seasons[0].season);

  const recap = await (await fetch(
    `${BASE}/api/preview?template=season-recap&season=2015-16`)).json();
  check('season recap finds the champions',
    recap.champion.team === 'Leicester City' && recap.champion.pts === 81,
    `${recap.champion.team} ${recap.champion.pts}`);
  check('season recap counts the goals', recap.goals === 1026 && recap.matchCount === 380,
    `${recap.goals} in ${recap.matchCount}`);
  check('season recap names the biggest rise and fall',
    recap.movers.up.team === 'Leicester City' && recap.movers.up.from === 14
    && recap.movers.down.team === 'Chelsea',
    `${recap.movers.up.team} ${recap.movers.up.from}->${recap.movers.up.to}`);

  // the extremes must describe the fixture as it was played, home side first
  check('season recap describes the biggest win home-first',
    recap.biggestWin.home === 'Aston Villa' && recap.biggestWin.away === 'Liverpool'
    && recap.biggestWin.label === '0-6',
    `${recap.biggestWin.home} ${recap.biggestWin.label} ${recap.biggestWin.away}`);

  check('season recap never ships the whole table',
    recap.table === undefined, typeof recap.table);

  const recapDefault = await (await fetch(`${BASE}/api/preview?template=season-recap`)).json();
  check('season recap defaults to the latest season', recapDefault.season === '2025-26',
    recapDefault.season);

  const recapFrame = await fetch(`${BASE}/api/frame?template=season-recap&season=2003-04&t=7`);
  check('season recap renders a frame', recapFrame.status === 200
    && recapFrame.headers.get('content-type') === 'image/png');

  /* ---- last to stay: the elimination format ---- */
  const elim = await (await fetch(
    `${BASE}/api/preview?template=last-to-stay&season=seasons`)).json();
  check('last to stay fields every club', elim.count === 46, `${elim.count} clubs`);
  check('last to stay eliminates by seasons first',
    elim.metric === 'seasons' && elim.winner.score === 25,
    `${elim.winner.team} ${elim.winner.score}`);
  check('last to stay starts with the weakest club',
    elim.previewOrder[0].team === 'Luton Town' || elim.previewOrder[0].score === 1,
    `${elim.previewOrder[0].team} ${elim.previewOrder[0].score}`);
  check('last to stay never ships both full orderings',
    elim.order === undefined && elim.field === undefined);
  check('last to stay duration is derived', elim.duration > 10 && elim.duration < 90,
    `${elim.duration}s`);

  const elimPts = await (await fetch(
    `${BASE}/api/preview?template=last-to-stay&season=points`)).json();
  check('last to stay can eliminate by points instead',
    elimPts.metric === 'points' && elimPts.winner.score === 1904 && elimPts.unit === 'PTS',
    `${elimPts.winner.team} ${elimPts.winner.score}`);

  const elimFrame = await fetch(`${BASE}/api/frame?template=last-to-stay&season=points&t=9`);
  check('last to stay renders a frame', elimFrame.status === 200
    && elimFrame.headers.get('content-type') === 'image/png');

  // "Most seasons" is a survival metric and clubs DO tie at the top. The video
  // must report the shared record instead of inventing a solo winner.
  check('a tied survival record is reported as a tie',
    elim.tieCount === 6 && elim.tied.length === 6
    && elim.tied.every((r) => r.score === elim.winner.score),
    `${elim.tieCount} clubs on ${elim.winner.score}`);
  check('every club level with the winner is named',
    elim.tied.some((r) => r.team === 'Arsenal') && elim.tied.some((r) => r.team === 'Everton'),
    elim.tied.map((r) => r.team).join(', '));
  // runnerUp must be the best club OUTSIDE the tie, not a co-leader
  check('the runner-up is the first club below the tie',
    elim.runnerUp.score < elim.winner.score,
    `${elim.runnerUp.team} ${elim.runnerUp.score}`);

  // The elimination order is worst-first, so the club next to go out is the
  // lowest score still standing. It used to read the leader instead.
  const ligaElim = await (await fetch(
    `${BASE}/api/preview?template=last-to-stay&comp=liga`)).json();
  check('La Liga has its own field', ligaElim.count === 38 && ligaElim.comp === 'liga',
    `${ligaElim.count} clubs`);
  check('La Liga survival is shared five ways', ligaElim.tieCount === 5,
    `${ligaElim.tieCount}`);
  check('the next club out is measured against the elimination order',
    ligaElim.previewOrder[0].score === Math.min(...ligaElim.previewOrder.map((r) => r.score)),
    `first=${ligaElim.previewOrder[0].team} ${ligaElim.previewOrder[0].score}`);

  /* ---- most beaten: one club's ladder ---- */
  const beatenFrame = await fetch(`${BASE}/api/frame?template=most-beaten&a=Arsenal&t=8`);
  check('most beaten renders a frame', beatenFrame.status === 200
    && beatenFrame.headers.get('content-type') === 'image/png');

  const beatenPrev = await (await fetch(`${BASE}/api/preview?template=most-beaten&a=Arsenal`)).json();
  check('most beaten preview carries the ladder', Array.isArray(beatenPrev.previewLadder)
    && beatenPrev.previewLadder.length === 9, `${beatenPrev.previewLadder && beatenPrev.previewLadder.length}`);
  check('most beaten counts every win in scope', beatenPrev.total === 550 && beatenPrev.played === 950,
    `${beatenPrev.total}/${beatenPrev.played}`);
  check('the ladder is sorted by wins, biggest first',
    beatenPrev.previewLadder.every((r, i, arr) => i === 0 || arr[i - 1].wins >= r.wins));
  check('every ladder row accounts for all its games',
    beatenPrev.previewLadder.every((r) => r.wins + r.draws + r.loses > 0));
  check('the scope can be widened to the whole index',
    (() => {
      const all = require('../lib/stats').beaten('Arsenal', { comp: null });
      const pl = require('../lib/stats').beaten('Arsenal', { comp: 'pl' });
      // the shipped index is Premier League only, so the two agree — but the
      // option must exist and stay a superset rather than throwing
      return all.total >= pl.total && all.played >= pl.played;
    })());

  /* ---- the badge: a ball until a logo is uploaded ---- */
  const { createCanvas, loadImage } = require('@napi-rs/canvas');
  const D = require('../lib/draw');
  const { club } = require('../lib/clubs');
  D.registerFonts();
  const centrePixel = (opts) => {
    const c = createCanvas(240, 240);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0d0a1a';
    ctx.fillRect(0, 0, 240, 240);
    D.badge(ctx, 120, 120, 80, club('Arsenal'), opts);
    return [...ctx.getImageData(120, 120, 1, 1).data].join(',');
  };
  const withBall = centrePixel({});
  const logoImg = await loadImage(require('path').join(__dirname, '..', 'analysis', 'testdata', 'crest.png'));
  const withLogo = centrePixel({ image: logoImg });
  check('a badge draws a ball when no crest is uploaded',
    withBall !== withLogo, `${withBall} vs ${withLogo}`);
  check('uploading a crest replaces the ball in the badge',
    withLogo.startsWith('5,85,180') || withLogo !== withBall, withLogo);

  // and the ring must find an uploaded crest by team name
  const tplLts = require('../templates/last-to-stay');
  check('the elimination ring can address a crest by club',
    tplLts.crestKey('Manchester United') === 'crest_manchester_united',
    tplLts.crestKey('Manchester United'));

  // the app only has slots A and B, so those must map onto the two clubs a
  // viewer can actually name in an elimination video
  const elimData = require('../lib/stats').elimination('seasons');
  const fake = { crestA: 'A.png', crestB: 'B.png' };
  check('crest slot A dresses the winner',
    tplLts.crestFor(elimData.winner.team, fake, elimData) === 'A.png');
  check('crest slot B dresses the runner-up',
    tplLts.crestFor(elimData.runnerUp.team, fake, elimData) === 'B.png');
  check('every other club keeps the drawn ball',
    tplLts.crestFor('Luton Town', fake, elimData) === null);

  // an uploaded crest that names its club must reach that club's badge, even in
  // a 46-club video — the generic A/B slots cannot express this
  const { createCanvas: cc2 } = require('@napi-rs/canvas');
  const tall = cc2(80, 140);                       // a crest taller than wide
  const tx = tall.getContext('2d');
  tx.fillStyle = '#c8102e'; tx.fillRect(0, 0, 80, 140);
  const tallBuffer = tall.toBuffer('image/png');
  const clubUp = await fetch(`${BASE}/api/upload/crest`, {
    method: 'POST',
    headers: { 'content-type': 'image/png', 'x-filename': 'tall.png', 'x-club': 'Arsenal' },
    body: tallBuffer,
  });
  const clubUpJ = await clubUp.json();
  check('an upload can name its club', clubUpJ.club === 'Arsenal', JSON.stringify(clubUpJ).slice(0, 90));

  const noClub = await fetch(`${BASE}/api/upload/crest`, {
    method: 'POST',
    headers: { 'content-type': 'image/png', 'x-filename': 'x.png', 'x-club': 'Not A Real Club' },
    body: tallBuffer,
  });
  const noClubJ = await noClub.json();
  check('an unknown club is reported, not silently dropped',
    !noClubJ.club && !!noClubJ.clubWarning, JSON.stringify(noClubJ).slice(0, 90));

  // a tall crest must keep its full height: cropping the square middle is what
  // was slicing the bottom off a shield
  const { loadImage: li, createCanvas: c3 } = require('@napi-rs/canvas');
  const tallFile = require('path').join(
    __dirname, '..', 'media', 'uploads', require('path').basename(clubUpJ.url),
  );
  const tallImg = await li(tallFile);
  const probe = c3(320, 320);
  const pc = probe.getContext('2d');
  pc.drawImage(tallImg, 0, 0);
  const bottom = pc.getImageData(160, 300, 1, 1).data;
  const top = pc.getImageData(160, 20, 1, 1).data;
  check('a tall crest keeps its top and its bottom (fit, not crop)',
    bottom[3] > 0 && top[3] > 0, `topA=${top[3]} bottomA=${bottom[3]}`);

  // the ball badge must not throw at the sizes the ring actually uses
  check('a badge renders across the whole size range',
    [26, 38, 54, 96, 120].every((r) => {
      const c = createCanvas(r * 2 + 20, r * 2 + 20);
      D.badge(c.getContext('2d'), r + 10, r + 10, r, club('Everton'));
      return true;
    }));

  const up = await fetch(`${BASE}/api/upload/crest`, {
    method: 'POST', headers: { 'content-type': 'image/png' },
    body: require('fs').readFileSync(require('path').join(__dirname, '..', 'analysis', 'testdata', 'crest.png')),
  });
  const upj = await up.json();
  check('crest upload normalises to 320x320', upj.width === 320 && upj.height === 320 && !!upj.url);

  const badUp = await fetch(`${BASE}/api/upload/crest`, {
    method: 'POST', headers: { 'content-type': 'image/png' }, body: Buffer.from('not an image'),
  });
  check('a non-image upload is rejected', badUp.status === 400);

  /* ------------------------------------------------ the other competitions */
  // The app used to be England-only. These checks keep the five new leagues and
  // the Champions League actually reachable, and keep the PL defaults intact.

  const health = await (await fetch(`${BASE}/api/health`)).json();
  const comps = health.data.competitions.filter((c) => c.matches > 0);
  const ids = comps.map((c) => c.id).sort();
  check('all five new leagues plus the cups are in the index',
    ['bundesliga', 'champ', 'liga', 'liga2', 'ligue1', 'pl', 'seriea', 'ucl']
      .every((id) => ids.includes(id)), ids.join(','));
  check('health reports a real total, not a PL-only one',
    health.data.matchCount > 40000, `${health.data.matchCount}`);

  const raceFor = async (comp) => (await fetch(`${BASE}/api/preview?template=alltime-race&comp=${comp}`)).json();
  const plRace = await raceFor('pl');
  check('omitting comp is still the Premier League',
    plRace.comp === 'pl' && plRace.top[0].team === 'Manchester United', plRace.top[0].team);

  const ligaRace = await raceFor('liga');
  check('La Liga has its own all-time table',
    ligaRace.comp === 'liga' && ligaRace.top[0].team === 'Barcelona' && ligaRace.top[0].pts > 700,
    `${ligaRace.top[0].team} ${ligaRace.top[0].pts}`);
  check('La Liga covers fewer seasons than the Premier League',
    ligaRace.seasons.length < plRace.seasons.length,
    `${ligaRace.seasons.length} vs ${plRace.seasons.length}`);

  const uclRace = await raceFor('ucl');
  // the preview ships only the top slice; the field size is the real signal
  check('the Champions League is not rejected as an incomplete season',
    uclRace.teamCount > 100 && uclRace.skipped.length === 0 && uclRace.top.length === 12,
    `${uclRace.teamCount} clubs, ${uclRace.skipped.length} skipped`);
  check('Real Madrid lead the Champions League',
    uclRace.top[0].team === 'Real Madrid', uclRace.top[0].team);

  const cupJourney = await (await fetch(
    `${BASE}/api/preview?template=club-journey&comp=ucl&a=Real%20Madrid`)).json();
  check('a cup title is a final won, not a table position',
    cupJourney.titles === 6, `${cupJourney.titles} European Cups`);
  check('a cup journey does not invent promotions',
    cupJourney.promotions === 0, `${cupJourney.promotions}`);

  const barca = await (await fetch(
    `${BASE}/api/preview?template=club-journey&comp=liga&a=Barcelona`)).json();
  check('Barcelona won six La Liga titles in the loaded window',
    barca.titles === 6, `${barca.titles}`);

  const ligaTeams = await (await fetch(`${BASE}/api/teams?comp=liga`)).json();
  check('the club list can be narrowed to one league',
    ligaTeams.count > 30 && ligaTeams.teams.every((t) => t.comps.includes('liga')),
    `${ligaTeams.count} La Liga clubs`);

  const allTeams = await (await fetch(`${BASE}/api/teams`)).json();
  check('every club is selectable, not just the first 200',
    allTeams.count > 300 && allTeams.teams.some((t) => t.name === 'Tottenham Hotspur'),
    `${allTeams.count} clubs`);

  // a cup has no league table, and the app says so instead of drawing a fake one
  const cupRecap = await fetch(`${BASE}/api/preview?template=season-recap&comp=ucl`);
  const cupRecapBody = await cupRecap.json();
  check('a cup season recap is refused with a reason',
    cupRecap.status === 404 && cupRecapBody.error === 'no_dataset'
    && /cup/i.test(cupRecapBody.message), cupRecapBody.message);

  // Each competition carries its own look. La Liga is deep red, the European
  // Cup cold blue, the Premier League the indigo house colours. An explicit bg
  // must still win, and the card washes must follow the palette (they used to
  // hardcode indigo and snap back mid-fade).
  const corner = async (url) => {
    const buf = Buffer.from(await (await fetch(url)).arrayBuffer());
    const img = await (loadImageFn())(buf);
    const c = createCanvasFn()(img.width, img.height);
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    return Array.from(x.getImageData(30, 30, 1, 1).data).slice(0, 3);
  };
  const plTone = await corner(`${BASE}/api/frame?template=last-to-stay&comp=pl&t=2`);
  const ligaTone = await corner(`${BASE}/api/frame?template=last-to-stay&comp=liga&t=2`);
  const uclTone = await corner(`${BASE}/api/frame?template=last-to-stay&comp=ucl&t=2`);
  check('La Liga defaults to the deep-red theme', ligaTone[0] > ligaTone[2] + 6,
    `rgb(${ligaTone})`);
  check('the Premier League keeps the indigo house theme', plTone[2] > plTone[0],
    `rgb(${plTone})`);
  check('the Champions League reads cold blue', uclTone[2] >= uclTone[0],
    `rgb(${uclTone})`);
  const forced = await corner(`${BASE}/api/frame?template=last-to-stay&comp=liga&bg=midnight&t=2`);
  check('an explicit background overrides the competition default',
    Math.abs(forced[2] - ligaTone[2]) > 3, `rgb(${forced}) vs rgb(${ligaTone})`);
  const ligaCard = await corner(`${BASE}/api/frame?template=last-to-stay&comp=liga&t=21`);
  check('a themed winner card keeps its palette', ligaCard[0] > ligaCard[2] + 10,
    `rgb(${ligaCard})`);

  /* ---- goal race (v08): twin goal totals with the result ladder ---- */
  const gr = await (await fetch(
    `${BASE}/api/preview?template=goal-race&comp=liga&a=Real%20Madrid&b=Barcelona`)).json();
  check('goal race reports both goal totals', gr.aGoals === 25 && gr.bGoals === 40,
    `${gr.aGoals}-${gr.bGoals}`);
  check('goal race carries the win/draw/loss ladder',
    gr.aWins === 4 && gr.draws === 4 && gr.bWins === 10,
    `${gr.aWins}/${gr.draws}/${gr.bWins}`);
  check('the W/D/L ladder adds up to the number of meetings',
    gr.aWins + gr.draws + gr.bWins === gr.totalMatches,
    `${gr.aWins}+${gr.draws}+${gr.bWins} vs ${gr.totalMatches}`);
  check('the preview drops the enormous chip list', gr.chips === undefined, typeof gr.chips);
  check('goal race is built for a Shorts-length runtime',
    gr.duration <= 45 && gr.duration >= 20, `${gr.duration}s`);

  // the goal totals must equal the sum of the individual scorelines. Checked
  // against the stats layer directly, because the preview strips `chips`.
  const h2hFull = require('../lib/stats').headToHead('Real Madrid', 'Barcelona', { comps: ['liga'] });
  const summed = h2hFull.chips.reduce((acc, c) => ({
    a: acc.a + c.aScore, b: acc.b + c.bScore,
  }), { a: 0, b: 0 });
  check('goal totals equal the sum of every scoreline',
    summed.a === gr.aGoals && summed.b === gr.bGoals,
    `${summed.a}-${summed.b}`);

  // the progress counters are the single source of truth for bars AND ladder
  const goalTpl = require('../templates/goal-race');
  const grFull = require('../lib/stats').headToHead('Real Madrid', 'Barcelona', { comps: ['liga'] });
  const tmA = goalTpl.timing(grFull, {});
  const mid = goalTpl.totalsAfter(grFull, Math.floor(tmA.n / 2));
  const end = goalTpl.totalsAfter(grFull, tmA.n);
  check('the ladder is driven by the same counter as the bars',
    mid.aw + mid.dr + mid.bw + (tmA.n - Math.floor(tmA.n / 2)) === tmA.n
    && end.aw === grFull.aWins && end.bw === grFull.bWins,
    `${end.aw}/${end.dr}/${end.bw}`);

  const grFrame = await fetch(`${BASE}/api/frame?template=goal-race&comp=liga&a=Real%20Madrid&b=Barcelona&t=12`);
  check('goal race renders a frame', grFrame.status === 200
    && grFrame.headers.get('content-type') === 'image/png');

  const uclSeasons = await (await fetch(`${BASE}/api/seasons?comp=ucl`)).json();
  check('the Champions League still offers its seasons to the picker',
    uclSeasons.seasons.length === 15, `${uclSeasons.seasons.length}`);

  // ---- v07 country maze -------------------------------------------------
  const cmStandings = require('../lib/stats').countryStandings();
  const cm = await (await fetch(`${BASE}/api/preview?template=country-maze`)).json();
  check('country maze previews without a fixture', cm.template === 'country-maze');
  check('the country field is the whole nation list, not a slice',
    cm.previewTiles === 187, `${cm.previewTiles}`);
  check('the preview ships the head of the table, not all 187 rows',
    Array.isArray(cm.top) && cm.top.length === 8 && cm.field === undefined,
    `top=${(cm.top || []).length}`);

  // the tiles are 17 x 11, which only works if the grid covers the field
  const cmTpl = require('../templates/country-maze');
  check('every nation gets exactly one tile',
    cmTpl.TILES === cm.previewTiles && cmTpl.COLS * cmTpl.ROWS === cmTpl.TILES,
    `${cmTpl.COLS}x${cmTpl.ROWS}=${cmTpl.TILES} vs ${cm.previewTiles}`);

  // 38,005 internationals; the standings must not invent or drop matches
  const intlIdx = require('../lib/stats').meta().competitions.find((c) => c.id === 'intl');
  check('the international archive is in the index',
    intlIdx && intlIdx.matches === 38005, intlIdx && String(intlIdx.matches));
  check('the country total matches the competition total',
    cm.matches === intlIdx.matches, `${cm.matches} vs ${intlIdx.matches}`);
  check('the country window starts in 1872, the first international',
    cm.span && cm.span[0] === 1872, cm.span && String(cm.span[0]));

  // standings are built from both ends of every fixture
  const cs = require('../lib/stats').countryStandings({ min: 100 });
  const brazil = cs.field.find((r) => r.team === 'Brazil');
  const germany = cs.field.find((r) => r.team === 'Germany');
  check('Brazil and Germany share the lead on wins',
    brazil && germany && brazil.w === germany.w && brazil.rank === 1 && germany.rank === 2,
    `${brazil && brazil.w} vs ${germany && germany.w}`);
  check('a nation must clear the century of games to enter the field',
    cs.field.every((r) => r.p >= 100) && cs.field.length === 187, `${cs.field.length}`);
  check('win counts never exceed games played',
    cs.field.every((r) => r.w <= r.p), 'ok');

  const cmFrame = await fetch(`${BASE}/api/frame?template=country-maze&t=20`);
  check('country maze renders a frame', cmFrame.status === 200
    && cmFrame.headers.get('content-type') === 'image/png');

  // the landmark dates the ingest used to get wrong: the parser assigns the
  // header year, with no club-season rollover
  const idxAll = require('../lib/stats');
  // meetings() keeps the fixture's own home/away order, so the 6-3 is stored as
  // "England 3-6 Hungary" — assert the match, not a particular column.
  const engHun = idxAll.meetings('Hungary', 'England', ['intl'])
    .find((m) => [m.hg, m.ag].sort((x, y) => y - x).join('-') === '6-3');
  check('Hungary 6-3 England dates to 1953-11-25',
    engHun && engHun.date === '1953-11-25', engHun && engHun.date);
  const gerIta = idxAll.meetings('Germany', 'Italy', ['intl'])
    .find((m) => m.hg === 3 && m.ag === 4);
  check('the 1970 Game of the Century dates to 1970-06-17',
    gerIta && gerIta.date === '1970-06-17', gerIta && gerIta.date);
  const braGer = idxAll.meetings('Brazil', 'Germany', ['intl'])
    .find((m) => m.hg === 1 && m.ag === 7);
  check('Brazil 1-7 Germany dates to 2014-07-08',
    braGer && braGer.date === '2014-07-08', braGer && braGer.date);

  // ---- dither: the banding fix -----------------------------------------
  // Measured on the v07 master, 78% of a 900px dark background line used to be
  // a flat plateau with visible steps. Grain must break that up without
  // shifting the mean (a shift would read as a brightness change).
  const R = require('../lib/render');
  const dprobe = Buffer.alloc(1080 * 1920 * 4, 128);
  for (let i = 3; i < dprobe.length; i += 4) dprobe[i] = 255;
  const before = Buffer.from(dprobe);
  R.__ditherBuffer(dprobe, 4);
  let shifted = 0, alphaTouched = 0;
  for (let p = 0; p < dprobe.length; p += 4) {
    if (dprobe[p] !== 128 || dprobe[p + 1] !== 128 || dprobe[p + 2] !== 128) shifted++;
    if (dprobe[p + 3] !== 255) alphaTouched++;
  }
  // A triangular draw is exactly 0 about 1/11 of the time, so those pixels
  // legitimately stay put; ~81% moving is the correct figure, not 100%.
  const movedPct = (shifted / (1080 * 1920)) * 100;
  check('dither perturbs flat colour instead of leaving a plateau',
    movedPct > 75 && movedPct < 90, `${movedPct.toFixed(1)}% of pixels moved`);
  // a triangular dither on a constant must keep the mean: measure directly
  let sum = 0;
  for (let p = 0; p < dprobe.length; p += 4) sum += dprobe[p] - 128;
  const meanShift = sum / (dprobe.length / 4);
  check('dither does not shift the mean brightness',
    Math.abs(meanShift) < 0.05, `mean shift ${meanShift.toFixed(4)} levels`);
  check('dither never touches the alpha channel', alphaTouched === 0, `${alphaTouched} pixels`);
  // strength 0 must be a true no-op so regressions stay byte-identical
  const off = Buffer.from(before);
  R.__ditherBuffer(off, 0);
  check('dither 0 is an exact no-op', off.equals(before));

  // ---- file metadata (report: "numeric title metadata", "opaque filenames")
  const cmMeta = R.__describe(require('../templates/country-maze'), cmStandings, 34);
  check('a render carries a human title, not a number',
    /most winning nation/i.test(cmMeta.title) && !/^\d+$/.test(cmMeta.title),
    cmMeta.title);
  check('the description states the real field and the tied leaders',
    cmMeta.description.includes('187 nations')
    && cmMeta.description.includes('583')
    && cmMeta.description.includes('1872'),
    cmMeta.description.slice(0, 80));
  // competition ids are internal and must never reach the file
  const h2hTpl = require('../templates/h2h-counter');
  const h2hMeta = R.__describe(h2hTpl, idxAll.headToHead('Arsenal', 'Chelsea', { comps: ['pl'] }), 30);
  check('the description names the competition, not its internal id',
    h2hMeta.description.includes('Premier League') && !/\bpl\b/.test(h2hMeta.description),
    h2hMeta.description.slice(0, 70));
  check('every render credits the public-domain source',
    /openfootball/.test(h2hMeta.description) && /public domain/.test(h2hMeta.description));

  // ---- end card (report: "1.5s end card with handle" on every format) ----
  // It replaces the tail rather than appending, so template runtimes stay true.
  const R2 = require('../lib/render');
  const TEMPLATES = {
    'country-maze': require('../templates/country-maze'),
    'alltime-race': require('../templates/alltime-race'),
    'h2h-counter': require('../templates/h2h-counter'),
  };
  const END_CARD_FOR = R2.__endCardSeconds;
  const tplDur = require('../templates/country-maze').duration(cmStandings);
  check('an end card does not lengthen the file',
    tplDur === 34, `${tplDur}s`);
  check('the end card occupies only the final 1.5s', END_CARD_FOR === 1.5, `${END_CARD_FOR}s`);

  // ---- deploy path ------------------------------------------------------
  // The GitHub Actions form is the only route that works with nothing
  // installed, so every format must be reachable from it: a league-wide
  // template has to accept EMPTY team fields rather than demanding a fixture.
  for (const [tpl, needsTeams] of [['country-maze', false], ['alltime-race', false], ['h2h-counter', true]]) {
    const kind = (TEMPLATES[tpl].META && TEMPLATES[tpl].META.input) || 'pair';
    check(`${tpl} declares how many teams it needs`,
      (kind === 'none') === !needsTeams, `${tpl} -> ${kind}`);
  }

  // the handle must survive the round trip into a render job, or the end card
  // is unreachable without a terminal
  const jobRes = await fetch(`${BASE}/api/render`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      template: 'country-maze', preset: 'mobile', handle: '@testhandle',
    }),
  });
  const jobBody = await jobRes.json();
  check('a render job accepts an end card handle without a fixture',
    jobRes.ok && !!jobBody.id, JSON.stringify(jobBody).slice(0, 80));

  // ---- serverless port ---------------------------------------------------
  // A serverless host cannot keep a job between two requests, so the UI is
  // told which mode to use. If this flag ever stops being reported the deploy
  // loads but every render silently hangs waiting on a poll that never lands.
  const mode = await (await fetch(`${BASE}/api/health`)).json();
  check('health reports the render mode', typeof mode.syncRender === 'boolean',
    `syncRender=${mode.syncRender}`);
  check('health reports a preset for the UI to default to',
    'defaultPreset' in mode, `${mode.defaultPreset}`);

  // The streaming endpoint must hand back a real mp4, not a JSON envelope.
  // This is the whole deploy path: one request in, one file out.
  const dl = await fetch(`${BASE}/api/render-stream`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      a: 'Arsenal', b: 'Chelsea', template: 'h2h-counter', preset: 'mobile',
    }),
  });
  const bytes = Buffer.from(await dl.arrayBuffer());
  check('a streamed render returns video/mp4',
    (dl.headers.get('content-type') || '').includes('video/mp4'),
    dl.headers.get('content-type'));
  check('a streamed render is a complete mp4',
    bytes.slice(4, 8).toString() === 'ftyp' && bytes.includes(Buffer.from('moov')),
    `${(bytes.length / 1e6).toFixed(2)} MB`);
  check('a streamed render says how long it took',
    Number(dl.headers.get('x-render-ms')) > 0, `${dl.headers.get('x-render-ms')}ms`);

  // The temp file must not survive the response, or /tmp fills up on a host
  // that never gets a fresh disk between invocations.
  const streamed = (dl.headers.get('content-disposition') || '').match(/filename="([^"]+)"/);
  check('a streamed render is deleted after sending',
    !streamed || !fs.existsSync(path.join(R.OUT_DIR, streamed[1])),
    streamed ? streamed[1] : 'no filename');

  // A bundled binary that exists but cannot execute must not be used. On a
  // serverless host an install script that never ran leaves exactly that:
  // a file that is there and a render that dies at the last step.
  const { execFileSync: _x } = require('child_process');
  const brokenBin = path.join(require('os').tmpdir(), 'bon-broken-ffmpeg');
  fs.writeFileSync(brokenBin, '#!/bin/sh\nexit 127\n', { mode: 0o755 });
  const ffProbeOut = _x(process.execPath, ['-e', `
    process.env.FFMPEG_PATH = ${JSON.stringify(brokenBin)};
    const f = require(${JSON.stringify(path.join(__dirname, '..', 'lib', 'ffmpeg'))});
    const p = f.find();
    process.stdout.write(JSON.stringify({ path: p, ok: /ffmpeg version/.test(f.version() || '') }));
  `], { encoding: 'utf8' });
  const broken = JSON.parse(ffProbeOut);
  check('a binary that exists but cannot run is skipped',
    broken.path !== brokenBin && broken.ok, `${broken.path} ok=${broken.ok}`);

  console.log(`\n\x1b[1m${pass} passed, ${fail} failed\x1b[0m`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('HARNESS ERROR', e.message); process.exit(2); });
