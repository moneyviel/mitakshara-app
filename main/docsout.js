'use strict';
/* Making files: PDF from HTML (invoices, letters, templates), Word .docx, and CSV reports. */
const path = require('path');
const fs = require('fs');
const zlib = require('zlib');
const { BrowserWindow, dialog, shell, app } = require('electron');
const wordfill = require('./wordfill');

async function htmlToPdf(html, opts = {}) {
  const pw = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, javascript: false } });
  try {
    await pw.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    return await pw.webContents.printToPDF({ pageSize: opts.pageSize || 'A4', printBackground: true, margins: { marginType: 'none' } });
  } finally { pw.destroy(); }
}

/* --- minimal ZIP writer (for .docx) --- */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zip(files) {
  const parts = [], central = []; let off = 0;
  for (const [name, data0] of Object.entries(files)) {
    const data = Buffer.isBuffer(data0) ? data0 : Buffer.from(data0, 'utf8'); const comp = zlib.deflateRawSync(data); const nb = Buffer.from(name);
    const crc = crc32(data);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0, 6); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(0, 10);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nb.length, 26); lh.writeUInt16LE(0, 28);
    parts.push(lh, nb, comp);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0, 8); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(0, 12);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nb.length, 28); ch.writeUInt32LE(off, 42);
    central.push(ch, nb); off += 30 + nb.length + comp.length;
  }
  const cd = Buffer.concat(central); const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); const n = Object.keys(files).length;
  end.writeUInt16LE(n, 8); end.writeUInt16LE(n, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, end]);
}
const x = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
/* blocks: [{ text, style: 'title'|'heading'|'normal', align: 'left'|'center'|'right'|'both', bold }] */
function docx(blocks) {
  const para = b => {
    const jc = b.align && b.align !== 'left' ? `<w:jc w:val="${b.align}"/>` : '';
    const size = b.style === 'title' ? 32 : b.style === 'heading' ? 26 : 24; const bold = b.bold || b.style === 'title' || b.style === 'heading';
    const runs = String(b.text ?? '').split('\n').map((ln, i) => `${i ? '<w:r><w:br/></w:r>' : ''}<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Mangal"/>${bold ? '<w:b/>' : ''}<w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr><w:t xml:space="preserve">${x(ln)}</w:t></w:r>`).join('');
    return `<w:p><w:pPr><w:spacing w:after="120" w:line="360" w:lineRule="auto"/>${jc}</w:pPr>${runs}</w:p>`;
  };
  const body = blocks.map(para).join('');
  return zip({
    '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/document.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1260" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`,
  });
}

const wordName = n => { const b = String(n || 'Document').replace(/[\\/:*?"<>|]/g, '_').slice(0, 140); return /\.docx$/i.test(b) ? b : b + '.docx'; };
/* Word to PDF: open the document in the in-app editor's print view in a hidden window, then print it. */
async function wordToPdf(fid, filename) {
  const w = new BrowserWindow({ show: false, width: 1000, height: 1300, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } });
  try {
    const src = `mkfile://raw/${fid}/${encodeURIComponent(wordName(filename))}`;
    await w.loadURL('mkfile://word/edit?mode=view&print=1&src=' + encodeURIComponent(src));
    let st = '';
    for (let i = 0; i < 240; i++) { await new Promise(r => setTimeout(r, 250)); st = await w.webContents.executeJavaScript('document.body.dataset.state || ""').catch(() => ''); if (st === 'printed' || st === 'error') break; }
    if (st !== 'printed') throw new Error(st === 'error' ? 'The document could not be prepared for PDF.' : 'Making the PDF took too long. Please try again.');
    const [pw, ph] = await w.webContents.executeJavaScript('[+document.body.dataset.pw, +document.body.dataset.ph]');
    const W = pw > 100 ? pw : 794, H = ph > 100 ? ph : 1123;
    return await w.webContents.printToPDF({ pageSize: { width: W / 96, height: H / 96 }, margins: { marginType: 'none' }, printBackground: true, preferCSSPageSize: true });
  } finally { w.destroy(); }
}
module.exports = function (ctx) {
  const safeName = n => String(n || 'file').replace(/[\\/:*?"<>|]/g, '_').slice(0, 150);
  async function deliver(buf, filename, mode, ext, filterName) {
    const out = {};
    if (mode === 'store' || mode === 'both') out.file = ctx.storeBuffer(buf, safeName(filename));
    if (mode === 'save' || mode === 'both') {
      const r = ctx.testOut() ? { filePath: path.join(ctx.testOut(), safeName(filename)) } : await dialog.showSaveDialog(ctx.win(), { title: 'Save', defaultPath: path.join(app.getPath('documents'), safeName(filename)), filters: [{ name: filterName, extensions: [ext] }] });
      if (!r.canceled && r.filePath) { fs.writeFileSync(r.filePath, buf); out.saved = r.filePath; if (!ctx.testOut()) shell.openPath(r.filePath); }
    }
    if (mode === 'preview') out.preview = ctx.tempPut(buf, safeName(filename));
    return out;
  }
  return {
    async makePdf({ html, filename, mode }) { ctx.needOpen(); if (typeof html !== 'string' || html.length > 5e6) throw new Error('Bad document'); return deliver(await htmlToPdf(html), filename.endsWith('.pdf') ? filename : filename + '.pdf', mode, 'pdf', 'PDF'); },
    async makeDocx({ blocks, filename, mode }) { ctx.needOpen(); if (!Array.isArray(blocks)) throw new Error('Bad document'); return deliver(docx(blocks), filename.endsWith('.docx') ? filename : filename + '.docx', mode, 'docx', 'Word document'); },
    /* ---- Word (.docx) drafts and templates, edited inside the app ---- */
    async wordBlank({ filename }) { ctx.needOpen(); return { file: ctx.storeBuffer(docx([{ text: '' }]), wordName(filename)) }; },
    async wordSave({ bytes, filename, old }) {
      ctx.needOpen(); const buf = Buffer.from(bytes || []); if (!buf.length || buf.length > 100 * 1024 * 1024) throw new Error('The document could not be saved.');
      if (!wordfill.isDocx(wordfill.unzip(buf))) throw new Error('The editor did not give back a Word document.');
      const file = ctx.storeBuffer(buf, wordName(filename)); if (old && old !== file.fid) ctx.deleteStored(old); return { file };
    },
    async wordPick() {
      ctx.needOpen();
      const r = ctx.testFiles().length ? { filePaths: ctx.testFiles().filter(f => /\.docx$/i.test(f)).slice(0, 1) } : await dialog.showOpenDialog(ctx.win(), { title: 'Choose a Word file', properties: ['openFile'], filters: [{ name: 'Word document', extensions: ['docx'] }] });
      if (r.canceled || !r.filePaths || !r.filePaths[0]) return null;
      const p = r.filePaths[0]; if (!/\.docx$/i.test(p)) throw new Error('Please choose a .docx Word file. Old .doc files: open in Word and Save As .docx first.');
      const buf = fs.readFileSync(p); if (buf.length > 100 * 1024 * 1024) throw new Error('This Word file is larger than 100 MB.');
      const fields = wordfill.fieldsOf(buf);
      return { file: ctx.storeBuffer(buf, wordName(path.basename(p))), fields, name: path.basename(p).replace(/\.docx$/i, '') };
    },
    async wordFields({ fid }) { ctx.needOpen(); return wordfill.fieldsOf(ctx.readStored(fid)); },
    async wordText({ fid }) { ctx.needOpen(); return wordfill.plainText(ctx.readStored(fid)); },
    async wordFill({ fid, values, filename }) {
      ctx.needOpen(); const v = {}; for (const [k, x] of Object.entries(values || {})) if (/^[A-Za-z0-9_]{1,60}$/.test(k)) v[k] = String(x ?? '').slice(0, 20000);
      return { file: ctx.storeBuffer(wordfill.fill(ctx.readStored(fid), v, zip), wordName(filename)) };
    },
    async wordCopy({ fid, filename }) { ctx.needOpen(); return { file: ctx.storeBuffer(ctx.readStored(fid), wordName(filename)) }; },
    async wordExport({ fid, filename }) { ctx.needOpen(); return deliver(ctx.readStored(fid), wordName(filename), 'save', 'docx', 'Word document'); },
    async wordPdf({ fid, filename, mode }) {
      ctx.needOpen(); if (!/^[0-9a-f-]{36}$/.test(fid || '')) throw new Error('Bad file id');
      const pdf = await wordToPdf(fid, filename);
      return deliver(pdf, String(filename || 'Document').replace(/\.docx$/i, '') + '.pdf', mode || 'preview', 'pdf', 'PDF');
    },
    async saveText({ text, filename }) { ctx.needOpen(); return deliver(Buffer.from('﻿' + String(text), 'utf8'), filename, 'save', path.extname(filename).slice(1) || 'csv', 'File'); },
  };
};
module.exports.htmlToPdf = htmlToPdf;
module.exports.docx = docx;
module.exports.zip = zip;
