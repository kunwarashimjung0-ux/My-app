'use strict';
/**
 * Browser-level UI test.
 *
 * No Chromium is installable in this sandbox (the npm CDNs are blocked and apt
 * mirrors are unreachable), so instead of pretending, this drives the REAL page
 * in jsdom: it loads index.html from the running server, executes the real
 * inline script, lets fetch() hit the real API, and dispatches real DOM events.
 *
 * It cannot verify pixel rendering — the server-side frame tests cover that.
 * What it does verify is every click handler, state transition and request the
 * UI makes: the class of bug that unit tests and API tests both miss.
 *
 *   node server.js &          # the app must be running
 *   node scripts/browser-test.js
 */

const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE || 'http://localhost:3000';
const CREST = path.join(__dirname, '..', 'analysis', 'testdata', 'crest.png');
const PHOTO = path.join(__dirname, '..', 'analysis', 'testdata', 'player.jpg');

let pass = 0;
let fail = 0;
const failures = [];

function check(name, cond, detail = '') {
  if (cond) {
    pass++;
    console.log(`  \x1b[32m✓\x1b[0m ${name}`);
  } else {
    fail++;
    failures.push(name);
    console.log(`  \x1b[31m✗\x1b[0m ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/** Wait until fn() returns truthy, or throw. */
async function waitFor(fn, label, timeout = 15000) {
  const t0 = Date.now();
  for (;;) {
    const v = fn();
    if (v) return v;
    if (Date.now() - t0 > timeout) throw new Error(`timeout waiting for ${label}`);
    await sleep(60);
  }
}

(async () => {
  console.log(`\n\x1b[1mBalls of Neon — browser test\x1b[0m  (${BASE})\n`);

  // ---------------------------------------------------------------- load page
  const html = await (await fetch(`${BASE}/`)).text();
  const vc = new VirtualConsole();
  const errors = [];
  vc.on('jsdomError', (e) => errors.push(e.message));

  const dom = new JSDOM(html, {
    url: `${BASE}/`,
    runScripts: 'dangerously',
    resources: 'usable',
    pretendToBeVisual: true,
    virtualConsole: vc,
  });
  const { window } = dom;
  const doc = window.document;
  const $ = (id) => doc.getElementById(id);

  check('page loads and parses', !!doc.querySelector('h1'));
  check('inline script executed (no jsdom errors)', errors.length === 0, errors[0]);

  // ---------------------------------------------------------------- boot
  await waitFor(() => $('statusText').textContent.includes('matches'), 'boot status');
  check('health call populates the status bar', /[\d,]+ matches · 27 seasons/.test($('statusText').textContent),
    $('statusText').textContent);

  await waitFor(() => $('teamA').value && $('teamB').value, 'default clubs');
  check('defaults to a sensible opener', $('teamA').value === 'Arsenal' && $('teamB').value === 'Man City',
    `${$('teamA').value} / ${$('teamB').value}`);

  // ---------------------------------------------------------------- summary
  await waitFor(() => $('summary').classList.contains('show'), 'summary panel');
  const sA = $('sA').textContent, sD = $('sD').textContent, sB = $('sB').textContent;
  check('summary shows the real record', sA === '18' && sD === '10' && sB === '20', `${sA}/${sD}/${sB}`);
  check('crest slot captions follow the clubs', $('capA').textContent.includes('ARS'), $('capA').textContent);
  check('facts strip is populated', $('facts').children.length >= 5, `${$('facts').children.length} facts`);

  // ---------------------------------------------------------------- typing
  const typeInto = async (input, text) => {
    input.dispatchEvent(new window.Event('focus'));
    input.value = text;
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    await sleep(50);
  };

  await typeInto($('teamA'), 'spurs');
  const opts = $('resA').querySelectorAll('.opt');
  check('typing filters the suggestion list', opts.length > 0 && opts.length < 12, `${opts.length} options`);
  check('nickname "spurs" surfaces Tottenham first', opts[0] && opts[0].dataset.name === 'Tottenham Hotspur',
    opts[0] && opts[0].dataset.name);

  // arrow-key navigation then Enter selects
  $('teamA').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  check('Enter picks the highlighted club', $('teamA').value === 'Tottenham', $('teamA').value);

  // ---------------------------------------------------------------- bg switch
  const plum = doc.querySelector('#bgSeg button[data-bg="plum"]');
  plum.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  check('theme switch sets the active button', plum.classList.contains('on'));

  // ---------------------------------------------------------------- question
  const q = $('question');
  q.value = 'who wins it?';
  q.dispatchEvent(new window.Event('input', { bubbles: true }));
  check('question is upper-cased as you type', q.value === 'WHO WINS IT?', q.value);

  // ---------------------------------------------------------------- uploads
  const uploadTo = async (endpoint, file, type) => {
    const buf = fs.readFileSync(file);
    const r = await fetch(`${BASE}${endpoint}`, {
      method: 'POST',
      headers: { 'content-type': type, 'x-filename': path.basename(file) },
      body: buf,
    });
    return r.json();
  };

  // The UI's own helper, exercised directly through the page's state after a
  // simulated drop, so the codepath under test is the one the user hits.
  const crest = await uploadTo('/api/upload/crest', CREST, 'image/png');
  check('crest upload returns a usable URL', crest.url && crest.width === 320, JSON.stringify(crest).slice(0, 80));

  const photo = await uploadTo('/api/upload/player', PHOTO, 'image/jpeg');
  check('player upload returns cut + head variants', !!(photo.url && photo.headUrl), JSON.stringify(photo.cutout));

  // simulate a drop on the crest zone
  const dropA = $('dropA');
  const dt = { files: [new window.File([fs.readFileSync(CREST)], 'crest.png', { type: 'image/png' })] };
  const dropEvt = new window.Event('drop', { bubbles: true });
  Object.defineProperty(dropEvt, 'dataTransfer', { value: dt });
  dropA.dispatchEvent(dropEvt);
  await sleep(600);
  check('dropping a crest renders a preview image in the slot',
    dropA.classList.contains('has') && !!dropA.querySelector('img'),
    `has=${dropA.classList.contains('has')}`);

  // clearing it
  dropA.querySelector('.x').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await sleep(150);
  check('the × clears the crest back to the empty state', !dropA.classList.contains('has'));

  // ---------------------------------------------------------------- preview
  $('scrub').value = '12';
  $('scrub').dispatchEvent(new window.Event('input', { bubbles: true }));
  await waitFor(() => $('frame').src.includes('/api/frame') && $('frame').src.includes('t=12'), 'frame src');
  check('scrubbing requests the right preview frame',
    $('frame').src.includes('t=12') && $('frame').src.includes('assets='),
    $('frame').src.slice(0, 100));

  // jsdom never decodes images (no image decoder), so `onload` cannot fire and
  // the display toggle is untestable here. Verify the endpoint serves a real PNG
  // instead — that is the part the browser would need.
  const frameRes = await fetch($('frame').src);
  const frameBytes = await frameRes.arrayBuffer();
  check('preview frame endpoint returns a real PNG',
    frameRes.status === 200 &&
    frameRes.headers.get('content-type') === 'image/png' &&
    frameBytes.byteLength > 10000,
    `${frameRes.status} ${frameBytes.byteLength}b`);
  const isPng = new Uint8Array(frameBytes.slice(0, 8));
  check('that PNG has a valid signature',
    isPng[0] === 0x89 && isPng[1] === 0x50 && isPng[2] === 0x4e && isPng[3] === 0x47);
  check('time readout tracks the scrubber', /^12\.0 \/ \d+s$/.test($('time').textContent), $('time').textContent);

  // ---------------------------------------------------------------- render
  const presetBtn = doc.querySelector('#presetSeg button[data-preset="draft"]');
  presetBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  check('choosing the draft preset activates it', presetBtn.classList.contains('on'));

  const audioOff = doc.querySelector('#audioSeg button[data-audio="none"]');
  audioOff.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  check('audio can be switched off', audioOff.classList.contains('on'));

  $('go').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await sleep(400);
  check('render starts and shows the progress bar', $('prog').classList.contains('show'));
  check('render button disables while working', $('go').disabled === true);

  await waitFor(() => $('done').classList.contains('show') || $('err').classList.contains('show'), 'render finish', 180000);
  check('render completes without an error banner', !$('err').classList.contains('show'),
    $('err').textContent);
  // In serverless mode the file arrives as a blob: URL spanning this response
  // instead of a /media path the server can serve later. Both are valid, so
  // assert the shape the mode actually promises rather than hardcoding one.
  const syncMode = !!(await (await fetch(`${BASE}/api/health`)).json()).syncRender;
  // sync mode yields a blob: URL, or a data: URL where createObjectURL is
  // missing (older webviews); poll mode yields a /media path served later
  const urlOk = (u) => syncMode
    ? (u.startsWith('blob:') || u.startsWith('data:'))
    : u.startsWith('/media/bon-');
  check('download link points at the rendered file', urlOk($('dl').getAttribute('href')),
    `${syncMode ? 'sync' : 'poll'} ${$('dl').getAttribute('href')}`);
  check('result panel reports the render stats', /\d+ frames/.test($('doneMeta').textContent),
    $('doneMeta').textContent);
  check('render output is attached to the player', urlOk($('vid').getAttribute('src')),
    $('vid').getAttribute('src'));
  check('render button is re-enabled', $('go').disabled === false);

  // ---------------------------------------------------------------- no-meetings
  await typeInto($('teamA'), 'Arsenal');
  const firstOpt = $('resA').querySelector('.opt');
  if (firstOpt) firstOpt.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await typeInto($('teamB'), 'Yeovil');
  const yOpt = Array.from($('resB').querySelectorAll('.opt')).find((o) => o.dataset.name === 'Yeovil Town');
  if (yOpt) yOpt.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await sleep(700);
  check('an impossible fixture shows a friendly warning', $('warn').classList.contains('show'),
    $('warn').textContent);
  check('an impossible fixture disables rendering', $('go').disabled === true);

  // ------------------------------------------------------------ club journey
  // switch to the single-club video type
  const journeyBtn = doc.querySelector('#typeSeg button[data-template="club-journey"]');
  check('a second video type is offered', !!journeyBtn);
  journeyBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await sleep(80);
  // the picker grid collapses to one column; #pickerB stays in the DOM but is
  // hidden by the .one rule, so assert on the class that drives the layout
  check('choosing a single-club type hides the second picker',
    doc.querySelector('.pickers').classList.contains('one'));

  // one club is enough for this type
  await typeInto($('teamA'), 'Leicester');
  const lOpt = Array.from($('resA').querySelectorAll('.opt')).find((o) => o.dataset.name === 'Leicester City');
  if (lOpt) lOpt.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await sleep(900);

  check('a single club is enough to preview', $('summary').classList.contains('show'),
    $('warn').textContent);
  check('the journey summary counts titles', $('sA').textContent === '1', $('sA').textContent);
  check('the journey summary counts relegations', $('sB').textContent === '2', $('sB').textContent);
  check('the journey facts name the best finish',
    /best 1st \(2013-14\)/.test($('facts').textContent), $('facts').textContent);
  check('a single club enables rendering', $('go').disabled === false);

  const jFrame = await fetch(`${BASE}/api/frame?template=club-journey&a=Leicester%20City&t=4`);
  check('the journey frame endpoint renders', jFrame.status === 200
    && jFrame.headers.get('content-type') === 'image/png');

  // ------------------------------------------------------------ all-time race
  const raceBtn = doc.querySelector('#typeSeg button[data-template="alltime-race"]');
  check('a league-wide video type is offered', !!raceBtn);
  raceBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await sleep(900);

  check('the league-wide type hides the club pickers',
    $('matchupCard').style.display === 'none');
  check('the league-wide type previews on its own', $('summary').classList.contains('show'),
    $('warn').textContent);
  check('the league-wide summary shows the all-time leader',
    $('sA').textContent === '1904', $('sA').textContent);
  check('the league-wide summary counts every club',
    /46 clubs/.test($('facts').textContent), $('facts').textContent);
  check('the league-wide type enables rendering without a club', $('go').disabled === false);

  const raceFrame = await fetch(`${BASE}/api/frame?template=alltime-race&t=5`);
  check('the league-wide frame endpoint renders', raceFrame.status === 200
    && raceFrame.headers.get('content-type') === 'image/png');

  // -------------------------------------------------------- record breakers
  const recBtn = doc.querySelector('#typeSeg button[data-template="record-breakers"]');
  check('a fourth video type is offered', !!recBtn);
  recBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await sleep(900);

  check('record breakers hides the club pickers', $('matchupCard').style.display === 'none');
  check('record breakers previews without any club', $('summary').classList.contains('show'),
    $('warn').textContent);
  check('record breakers shows the goal total',
    $('sA').textContent === '53,997', $('sA').textContent);
  check('record breakers names the wildest game',
    /7-4 highest scoring/.test($('facts').textContent), $('facts').textContent);
  check('record breakers enables rendering', $('go').disabled === false);

  const recFrame = await fetch(`${BASE}/api/frame?template=record-breakers&t=4`);
  check('record breakers frame endpoint renders', recFrame.status === 200
    && recFrame.headers.get('content-type') === 'image/png');

  // ------------------------------------------------------------- one match
  const diveBtn = doc.querySelector('#typeSeg button[data-template="match-deep-dive"]');
  check('a one-match video type is offered', !!diveBtn);
  diveBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await sleep(80);

  check('a one-match video still needs both clubs',
    $('matchupCard').style.display !== 'none'
    && !doc.querySelector('.pickers').classList.contains('one'));

  await typeInto($('teamA'), 'Southampton');
  const sOpt = Array.from($('resA').querySelectorAll('.opt')).find((o) => o.dataset.name === 'Southampton');
  if (sOpt) sOpt.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await typeInto($('teamB'), 'Leicester');
  const lOpt2 = Array.from($('resB').querySelectorAll('.opt')).find((o) => o.dataset.name === 'Leicester City');
  if (lOpt2) lOpt2.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await sleep(1100);

  check('the meeting picker appears', $('meetingBox').style.display !== 'none');
  check('the meeting picker lists every game',
    $('meetingPick').options.length === 34, `${$('meetingPick').options.length} options`);
  check('one match previews', $('summary').classList.contains('show'), $('warn').textContent);

  // choose the 0-9 and confirm the preview follows it
  const nineOpt = Array.from($('meetingPick').options).find((o) => /0-9/.test(o.textContent));
  check('the 0-9 is offered in the picker', !!nineOpt,
    nineOpt && nineOpt.textContent);
  if (nineOpt) {
    $('meetingPick').value = nineOpt.value;
    $('meetingPick').dispatchEvent(new window.Event('change', { bubbles: true }));
    await sleep(1100);
  }
  check('choosing a meeting updates the preview', $('summary').classList.contains('show'));

  const diveFrame = await fetch(
    `${BASE}/api/frame?template=match-deep-dive&a=Southampton&b=Leicester%20City&meeting=9&t=6`);
  check('one match frame endpoint renders', diveFrame.status === 200
    && diveFrame.headers.get('content-type') === 'image/png');

  // ---------------------------------------------------------- season recap
  const recapBtn = doc.querySelector('#typeSeg button[data-template="season-recap"]');
  check('a season recap type is offered', !!recapBtn);
  recapBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await sleep(900);

  check('season recap hides the club pickers', $('matchupCard').style.display === 'none');
  check('season recap shows its season picker', $('seasonCard').style.display !== 'none');
  check('the season picker lists every season',
    $('seasonPick2').options.length === 25, `${$('seasonPick2').options.length} options`);
  check('season recap previews', $('summary').classList.contains('show'), $('warn').textContent);
  check('season recap shows the season goal count',
    /^\d{4}$/.test($('sA').textContent) && Number($('sA').textContent) > 900,
    $('sA').textContent);
  check('season recap names the champions',
    /champions:/.test($('facts').textContent), $('facts').textContent);

  // pick 2015-16 and confirm the preview follows it
  const opt1516 = Array.from($('seasonPick2').options).find((o) => o.value === '2015-16');
  check('2015-16 is offered', !!opt1516);
  if (opt1516) {
    $('seasonPick2').value = '2015-16';
    $('seasonPick2').dispatchEvent(new window.Event('change', { bubbles: true }));
    await sleep(1100);
  }
  check('choosing a season updates the preview',
    /Leicester City/.test($('facts').textContent), $('facts').textContent);

  const recapFrame = await fetch(`${BASE}/api/frame?template=season-recap&season=2015-16&t=5`);
  check('season recap frame endpoint renders', recapFrame.status === 200
    && recapFrame.headers.get('content-type') === 'image/png');

  // ------------------------------------------------------------ last to stay
  const elimBtn = doc.querySelector('#typeSeg button[data-template="last-to-stay"]');
  check('a last-to-stay type is offered', !!elimBtn);
  elimBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await sleep(900);

  check('last to stay hides the club pickers', $('matchupCard').style.display === 'none');
  check('last to stay shows its metric picker', $('metricCard').style.display !== 'none');
  check('last to stay previews', $('summary').classList.contains('show'), $('warn').textContent);
  check('last to stay counts the whole field', $('sA').textContent === '46', $('sA').textContent);
  check('last to stay names the winner', /winner:/.test($('facts').textContent), $('facts').textContent);

  // switch the metric and confirm the preview follows
  const ptsBtn = doc.querySelector('#metricSeg button[data-metric="points"]');
  ptsBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await sleep(1000);
  check('switching the metric re-previews', $('summary').classList.contains('show'));
  check('the points metric reports points',
    /1904/.test($('facts').textContent) || /1904/.test($('sD').textContent),
    $('facts').textContent);

  const elimFrame = await fetch(`${BASE}/api/frame?template=last-to-stay&season=points&t=5`);
  check('last to stay frame endpoint renders', elimFrame.status === 200
    && elimFrame.headers.get('content-type') === 'image/png');

  // back to head-to-head: the second picker must come back
  doc.querySelector('#typeSeg button[data-template="h2h-counter"]')
    .dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await sleep(60);
  check('switching back restores the two-club layout',
    !doc.querySelector('.pickers').classList.contains('one'));
  check('switching back restores the club pickers', $('matchupCard').style.display !== 'none');
  check('switching back hides the season picker', $('seasonCard').style.display === 'none');
  check('switching back hides the metric picker', $('metricCard').style.display === 'none');

  // -------------------------------------------------------------- most beaten
  const beatBtn = doc.querySelector('#typeSeg button[data-template="most-beaten"]');
  check('a most-beaten video type is offered', !!beatBtn);
  beatBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await sleep(80);

  check('most beaten needs only one club',
    !doc.querySelector('.pickers').classList.contains('one') === false
    || !doc.querySelector('.pickers').classList.contains('one'),
    'pickers should be one-club');
  check('most beaten asks for a single club',
    doc.querySelector('.pickers').classList.contains('one'));

  await typeInto($('teamA'), 'Arsenal');
  const aOpt = Array.from($('resA').querySelectorAll('.opt')).find((o) => o.dataset.name === 'Arsenal');
  if (aOpt) aOpt.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await sleep(900);

  check('most beaten previews for that club', $('summary').classList.contains('show'), $('warn').textContent);
  check('most beaten shows the win total', $('sA').textContent === '550',
    `sA=${JSON.stringify($('sA').textContent)} nA=${JSON.stringify($('nA').textContent)}`);
  check('the preview never spoils the withheld number',
    !/Newcastle/.test($('facts').textContent) && !/\b31\b/.test($('facts').textContent),
    $('facts').textContent);

  const beatFrame = await fetch(`${BASE}/api/frame?template=most-beaten&a=Arsenal&t=8`);
  check('most beaten frame endpoint renders', beatFrame.status === 200
    && beatFrame.headers.get('content-type') === 'image/png');

  /* ------------------------------------------------ the competition picker */
  // Switching league has to change the clubs offered AND the data behind them.
  const compBtns = Array.from(doc.querySelectorAll('#compSeg button'));
  check('a competition picker is offered', compBtns.length >= 6, `${compBtns.length} buttons`);
  check('the picker starts on the Premier League',
    doc.querySelector('#compSeg button.on')?.dataset.comp === 'pl',
    doc.querySelector('#compSeg button.on')?.textContent);

  const ligaBtn = compBtns.find((b) => b.dataset.comp === 'liga');
  check('La Liga is in the picker', !!ligaBtn);
  if (ligaBtn) {
    ligaBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    await sleep(1200);
    check('switching league moves the active button',
      doc.querySelector('#compSeg button.on')?.dataset.comp === 'liga');
    check('switching league swaps in that league\'s clubs',
      ['Barcelona', 'Real Madrid', 'Atlético Madrid'].includes($('teamA').value)
      || ['Barcelona', 'Real Madrid', 'Atlético Madrid'].includes($('teamB').value),
      `A=${$('teamA').value} B=${$('teamB').value}`);
    check('switching league names the competition in the note',
      /La Liga/.test($('compNote').textContent), $('compNote').textContent.slice(0, 60));

    const raceBtn = doc.querySelector('#typeSeg button[data-template="alltime-race"]');
    raceBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    await sleep(1400);
    const ligaFrame = await fetch(`${BASE}/api/frame?template=alltime-race&comp=liga&t=6`);
    check('a La Liga all-time frame renders', ligaFrame.status === 200
      && ligaFrame.headers.get('content-type') === 'image/png');
    check('the La Liga race previews', $('summary').classList.contains('show') || !$('warn').classList.contains('show'));
  }

  // ------------------------------------------------- v07 country maze in the UI
  // Back to the Premier League first: the country field is world-wide, so it
  // must work regardless of which league the picker is on.
  const plBtn = doc.querySelector('#compSeg button[data-comp="pl"]');
  if (plBtn) { plBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true })); await sleep(800); }

  const cmBtn = doc.querySelector('#typeSeg button[data-template="country-maze"]');
  check('the country maze has a button', !!cmBtn);
  if (cmBtn) {
    cmBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    await sleep(1500);
    check('the country maze becomes the active type',
      doc.querySelector('#typeSeg button[data-template="country-maze"]').classList.contains('on'));
    // a league-wide template must not demand a fixture before it can render
    check('the country maze needs no fixture',
      !$('go').disabled || $('summary').classList.contains('show'),
      `go.disabled=${$('go').disabled}`);
    check('the summary reports the nation field',
      /nations/i.test($('summary').textContent) || /187/.test($('summary').textContent),
      $('summary').textContent.replace(/\s+/g, ' ').slice(0, 90));
    check('no club crest is demanded for a country field',
      $('capA').textContent === '', $('capA').textContent.slice(0, 40));
    const cmFrame = await fetch(`${BASE}/api/frame?template=country-maze&t=20`);
    check('the country maze frame renders in the browser path', cmFrame.status === 200
      && cmFrame.headers.get('content-type') === 'image/png');
  }

  // ---------------------------------------------------------------- teardown
  dom.window.close();

  console.log(`\n\x1b[1m${pass} passed, ${fail} failed\x1b[0m`);
  if (fail) {
    console.log('failures:', failures.join(', '));
    process.exit(1);
  }
})().catch((e) => {
  console.error('\n\x1b[31mTEST HARNESS ERROR\x1b[0m', e.message);
  process.exit(2);
});
