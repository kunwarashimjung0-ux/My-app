const stats = require('../lib/stats');
const tpl = require('../templates/h2h-counter');
const R = require('../lib/render');
(async () => {
  const h = stats.headToHead('Arsenal','Manchester City');
  console.log('duration would be', tpl.duration(h), 's | matches', h.totalMatches);
  // still frame first (fast sanity check)
  const fs=require('fs');
  for (const t of [0.5, 12, tpl.duration(h)-4]) {
    fs.writeFileSync(`/tmp/still_${t}.png`, R.still(tpl, h, t, 'standard'));
  }
  console.log('stills written');
  const r = await R.render({ template: tpl, stats: h, preset: 'draft', bg:'midnight', onProgress: p => { if (Math.round(p*100)%25===0) process.stdout.write(`\r${(p*100).toFixed(0)}%`); } });
  console.log('\nRENDERED', r.url, r.frames, 'frames', (r.ms/1000).toFixed(1)+'s', r.sizeMB+'MB', 'dur', r.duration);
})().catch(e=>{console.error('FAIL:', e.message); process.exit(1);});
