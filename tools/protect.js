'use strict';
/* Build-time protection (runs only on the build server, just before packaging).
   Scrambles the app's own JavaScript so that it is very hard to read or reuse,
   and stamps every file with the ownership notice. The source in the private repository stays readable. */
const fs = require('fs'); const path = require('path');
if (!process.env.CI && !process.argv.includes('--here')) { console.error('protect.js changes files in place: it runs only on the build server (or with --here on a copy).'); process.exit(1); }
const Ob = require('javascript-obfuscator');
const ROOT = path.join(__dirname, '..');
const NOTICE = '/* Mitakshara by ZyroViel. (c) 2026 ZyroViel. All rights reserved. Licensed for one activated computer; copying, reverse engineering or redistribution is prohibited. */\n';
const SKIP = new Set(['words.js', 'wisdom-data.js']); // plain word list and public quotes/facts, nothing to protect
const files = [...fs.readdirSync(path.join(ROOT, 'main')).filter(f => f.endsWith('.js') && !SKIP.has(f)).map(f => ['main', f]),
  ...fs.readdirSync(path.join(ROOT, 'renderer')).filter(f => f.endsWith('.js') && !SKIP.has(f)).map(f => ['renderer', f])];
const common = { compact: true, simplify: true, identifierNamesGenerator: 'hexadecimal', renameGlobals: false, stringArray: true, stringArrayEncoding: ['base64'],
  stringArrayThreshold: 0.75, stringArrayRotate: true, stringArrayShuffle: true, splitStrings: false, numbersToExpressions: false, selfDefending: false,
  debugProtection: false, disableConsoleOutput: false, unicodeEscapeSequence: false, transformObjectKeys: false, ignoreImports: true, sourceMap: false };
let total = 0;
let n = 0;
for (const [dir, f] of files) {
  const p = path.join(ROOT, dir, f), src = fs.readFileSync(p, 'utf8');
  const opts = { ...common, identifiersPrefix: dir === 'renderer' ? '_m' + (n++).toString(36) : '', target: dir === 'main' ? 'node' : 'browser', controlFlowFlattening: dir === 'main', controlFlowFlatteningThreshold: 0.4, deadCodeInjection: dir === 'main', deadCodeInjectionThreshold: 0.15 };
  const out = Ob.obfuscate(src, opts).getObfuscatedCode();
  fs.writeFileSync(p, NOTICE + out); total++;
}
console.log('protected ' + total + ' files');
