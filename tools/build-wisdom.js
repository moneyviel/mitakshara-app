'use strict';
/* Builds renderer/wisdom-data.js (the lock-screen library) from the checked TSV files in tools/wisdom/.
   Each line: kind<TAB>text<TAB>person<TAB>source   (kinds: q w m f c d; for d the source is the date MM-DD) */
const fs = require('fs'); const path = require('path');
const dir = path.join(__dirname, 'wisdom'); const out = [], seen = new Set(); let bad = 0;
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.tsv')).sort()) {
  for (const line of fs.readFileSync(path.join(dir, f), 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue; const p = line.split('\t').map(s => s.trim());
    const [k, t, by, src] = p;
    if (p.length !== 4 || !'qwmfcd'.includes(k) || k.length !== 1 || !t || !by || t.length > 300 || (k === 'd' && !/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(src))) { bad++; console.log('skipped ' + f + ': ' + line.slice(0, 90)); continue; }
    const key = t.toLowerCase().replace(/[^a-z0-9]/g, ''); if (seen.has(key)) continue; seen.add(key);
    const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    out.push(k === 'd' ? { k, d: src, t, by, src: +src.slice(3) + ' ' + MON[+src.slice(0, 2) - 1] } : { k, t, by, src });
  }
}
const head = '\'use strict\';\n/* Lock-screen library, made by tools/build-wisdom.js from tools/wisdom/*.tsv. Do not edit by hand. */\n';
fs.writeFileSync(path.join(__dirname, '..', 'renderer', 'wisdom-data.js'), head + 'var WISDOM_MORE = ' + JSON.stringify(out).replace(/\},\{/g, '},\n{') + ';\n');
const by = {}; out.forEach(w => by[w.k] = (by[w.k] || 0) + 1); console.log(out.length + ' items', JSON.stringify(by), bad + ' bad lines');
