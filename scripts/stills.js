// Render sample stills for a given matchup, as a quick visual QA contact sheet.
const path = require('path');
const fs = require('fs');
const stats = require('../lib/stats');
const R = require('../lib/render');

const [a, b] = [process.argv[2] || 'Arsenal', process.argv[3] || 'Manchester City'];
const tplId = process.argv[4] || 'h2h-counter';
const tpl = require(`../templates/${tplId}`);

const h = stats.headToHead(a, b);
if (!h) { console.error('no matches between', a, b); process.exit(1); }
const dur = tpl.duration(h);
const tm = tpl.timing(h);
const times = [0.6, 3.2, dur * 0.45, tm.streamEnd - 1, dur - 5.5, dur - 0.8].map(t => Math.max(0.05, Math.round(t * 10) / 10));
const outDir = '/tmp/stills';
fs.mkdirSync(outDir, { recursive: true });
times.forEach((t) => {
  fs.writeFileSync(`${outDir}/${tplId}_${t.toFixed(1)}.png`, R.still(tpl, h, t, 'standard', { bg: 'midnight' }));
});
console.log(JSON.stringify({ duration: dur, times }));
