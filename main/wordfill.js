'use strict';
/* Word (.docx) helpers with no outside libraries: read the zip, find {{fields}} and fill them in.
   Word often splits a typed {{field}} across several pieces of text; this joins them back. */
const zlib = require('zlib');

const MAX_ENTRIES = 5000, MAX_TOTAL = 300 * 1024 * 1024;
function unzip(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 22 || buf.readUInt32LE(0) !== 0x04034b50) throw new Error('This is not a Word (.docx) file.');
  let e = buf.length - 22; const stop = Math.max(0, buf.length - 66000);
  while (e >= stop && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < stop) throw new Error('This Word file looks damaged.');
  const n = buf.readUInt16LE(e + 10); let p = buf.readUInt32LE(e + 16); if (n > MAX_ENTRIES) throw new Error('This Word file has too many parts.');
  const out = []; let total = 0;
  for (let k = 0; k < n; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('This Word file looks damaged.');
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), usize = buf.readUInt32LE(p + 24), nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nl).toString('utf8');
    const ln = buf.readUInt16LE(off + 26), le = buf.readUInt16LE(off + 28); const raw = buf.slice(off + 30 + ln + le, off + 30 + ln + le + csize);
    total += usize; if (total > MAX_TOTAL || (csize && usize / csize > 200)) throw new Error('This Word file is too large to open.');
    let data; if (method === 0) data = Buffer.from(raw); else if (method === 8) data = zlib.inflateRawSync(raw); else throw new Error('This Word file uses a packing method Mitakshara cannot read.');
    out.push([name, data]); p += 46 + nl + el + cl;
  }
  return out;
}
const isDocx = entries => entries.some(([n]) => n === 'word/document.xml') && entries.some(([n]) => n === '[Content_Types].xml');
const PARTS = /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/;
const FIELD = /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g;
const xesc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
const xun = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
// text pieces <w:t>..</w:t> of one XML part, with where each sits
function pieces(xml) {
  const re = /<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:t(?:\s[^>]*)?\/>/g; const out = []; let m;
  while ((m = re.exec(xml))) out.push({ start: m.index, end: m.index + m[0].length, text: xun(m[1] || '') });
  return out;
}
function fieldsInXml(xml) { const all = pieces(xml).map(p => p.text).join(''); return [...all.matchAll(FIELD)].map(m => m[1]); }
function fieldsOf(buf) {
  const en = unzip(buf); if (!isDocx(en)) throw new Error('This is not a Word (.docx) file.');
  const set = new Set(); for (const [n, d] of en) if (PARTS.test(n)) fieldsInXml(d.toString('utf8')).forEach(f => set.add(f));
  return [...set];
}
function fillXml(xml, values) {
  const ps = pieces(xml); if (!ps.length) return xml;
  const offs = []; let all = ''; ps.forEach(p => { offs.push(all.length); all += p.text; });
  const at = pos => { let i = 0; while (i + 1 < ps.length && offs[i + 1] <= pos) i++; return i; };
  const newText = ps.map(p => p.text); const touched = new Set();
  const hits = [...all.matchAll(FIELD)].filter(m => Object.prototype.hasOwnProperty.call(values, m[1]));
  for (const m of hits.reverse()) {
    const a = m.index, b = m.index + m[0].length; const i = at(a), j = at(b - 1);
    if (xml.slice(ps[i].end, ps[j].start).includes('</w:p>')) continue; // never join across paragraphs
    const left = newText[i].slice(0, a - offs[i]); const right = newText[j].slice(b - offs[j]);
    const val = String(values[m[1]] ?? '');
    for (let k = i + 1; k <= j; k++) { newText[k] = ''; touched.add(k); }
    if (i === j) newText[i] = left + val + right; else { newText[i] = left + val; newText[j] = right; }
    touched.add(i);
  }
  let out = '', last = 0;
  ps.forEach((p, k) => {
    out += xml.slice(last, p.start);
    if (!touched.has(k)) out += xml.slice(p.start, p.end);
    else out += newText[k].split('\n').map(x => `<w:t xml:space="preserve">${xesc(x)}</w:t>`).join('<w:br/>');
    last = p.end;
  });
  return out + xml.slice(last);
}
function fill(buf, values, zip) {
  const en = unzip(buf); if (!isDocx(en)) throw new Error('This is not a Word (.docx) file.');
  const files = {}; for (const [n, d] of en) files[n] = PARTS.test(n) ? Buffer.from(fillXml(d.toString('utf8'), values), 'utf8') : d;
  return zip(files);
}
function plainText(buf) {
  const en = unzip(buf); const d = en.find(([n]) => n === 'word/document.xml'); if (!d) return '';
  return d[1].toString('utf8').split('</w:p>').map(p => pieces(p).map(x => x.text).join('')).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
module.exports = { unzip, isDocx, fieldsOf, fill, fillXml, plainText };
