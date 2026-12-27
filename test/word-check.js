'use strict';
// CI check: the in-app Word editor opens a .docx inside the app, shows its text, and saves it back as .docx.
// Run: electron test/word-check.js
const { app, BrowserWindow, protocol, session } = require('electron');
const path = require('path');
const zlib = require('zlib');
const viewproto = require('../main/viewproto');
const { docx } = require('../main/docsout');
protocol.registerSchemesAsPrivileged([viewproto.PRIVILEGES]);
if (!process.env.MK_TEST_NO_SANDBOX) app.enableSandbox(); // local Linux test boxes run as root
app.on('window-all-closed', () => {});
const FID = '11111111-2222-3333-4444-555555555555';
const fail = msg => { console.log('WORD CHECK FAILED: ' + msg); app.exit(1); };
setTimeout(() => fail('timed out'), 120000);
function unzipEntry(buf, name) { // tiny reader for the test
  let i = buf.length - 22; while (i > 0 && buf.readUInt32LE(i) !== 0x06054b50) i--;
  let p = buf.readUInt32LE(i + 16); const n = buf.readUInt16LE(i + 10);
  for (let k = 0; k < n; k++) { const m = buf.readUInt16LE(p + 10), cs = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const nm = buf.slice(p + 46, p + 46 + nl).toString(); if (nm === name) { const ln = buf.readUInt16LE(off + 26), le = buf.readUInt16LE(off + 28); const d = buf.slice(off + 30 + ln + le, off + 30 + ln + le + cs); return (m === 8 ? zlib.inflateRawSync(d) : d).toString('utf8'); }
    p += 46 + nl + el + cl; }
  return null;
}
app.whenReady().then(async () => {
  const blocked = [];
  session.defaultSession.webRequest.onBeforeRequest((d, cb) => { const bad = !/^(file|devtools|data|blob|mkfile):/.test(d.url); if (bad) blocked.push(d.url); cb({ cancel: bad }); });
  session.defaultSession.setPermissionRequestHandler((_w, _p, cb) => cb(false));
  const FILES = { [FID]: docx([{ text: 'IN THE COURT OF THE DISTRICT JUDGE', style: 'heading', align: 'center' }, { text: 'Mitakshara word check paragraph.', align: 'both' }, ...Array.from({ length: Number(process.env.WORD_PARAS || 0) }, (_, i) => ({ text: 'Para ' + (i + 1) + '. ' + 'The petitioner most respectfully submits as under. '.repeat(8), align: 'both' }))]) };
  protocol.handle('mkfile', viewproto.makeHandler({ isOpen: () => true, getBuffer: fid => FILES[fid] }));
  const win = new BrowserWindow({ width: 1200, height: 900, show: true, webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true } });
  const logs = []; win.webContents.on('console-message', (_e, _l, m) => logs.push(m));
  await win.loadFile(path.join(__dirname, 'word-check.html'));
  const src = `mkfile://raw/${FID}/${encodeURIComponent('Bail application.docx')}`;
  await win.webContents.executeJavaScript(`document.getElementById('f').src = ${JSON.stringify('mkfile://word/edit?src=' + encodeURIComponent(src) + '&title=Bail%20application')}; true`);
  const wait = async (fn, secs) => { for (let i = 0; i < secs * 2; i++) { await new Promise(r => setTimeout(r, 500)); const v = await fn(); if (v) return v; } return null; };
  const ready = await wait(() => win.webContents.executeJavaScript(`MSG.some(m => m.type === 'ready')`), 60);
  const frame = () => win.webContents.mainFrame.frames[0];
  const text = await wait(async () => { try { const t = await frame().executeJavaScript('document.body.innerText'); return t.includes('Mitakshara word check paragraph') ? t : null; } catch { return null; } }, 30);
  console.log('READY: ' + !!ready + '  TEXT SHOWN: ' + !!text);
  const errs = await win.webContents.executeJavaScript(`JSON.stringify(MSG.filter(m => m.type === 'error'))`);
  if (!ready || !text) { console.log('Messages: ' + errs); console.log('Blocked: ' + blocked.join(', ')); console.log('Console: ' + logs.slice(0, 30).join(' | ')); return fail('editor did not open the document'); }
  await win.webContents.executeJavaScript('askSave(); true');
  const saved = await wait(() => win.webContents.executeJavaScript(`(() => { const m = MSG.find(m => m.type === 'saved'); return m ? JSON.stringify({ len: m.len, head: m.head, error: m.error, origin: m.origin, bytes: m.bytes }) : null })()`), 30);
  if (!saved) return fail('no reply to save');
  const s = JSON.parse(saved); if (s.error) return fail('save error: ' + s.error);
  const out = Buffer.from(s.bytes); const xml = unzipEntry(out, 'word/document.xml') || '';
  console.log('SAVED: ' + s.len + ' bytes, starts ' + s.head + ', origin ' + s.origin + ', text kept: ' + xml.includes('Mitakshara word check paragraph'));
  if (s.head !== 'PK' || !xml.includes('Mitakshara word check paragraph')) return fail('saved file is not the same Word document');
  if (blocked.length) console.log('Blocked requests (fine, nothing leaves the computer): ' + blocked.join(', '));
  const csp = logs.filter(l => /Content Security Policy|Refused/i.test(l)); if (csp.length) console.log('CSP notes: ' + csp.slice(0, 5).join(' | '));
  if (process.env.WORD_PROBE) console.log('PROBE: ' + await frame().executeJavaScript(require('fs').readFileSync(process.env.WORD_PROBE, 'utf8')));
  if (process.env.WORD_SHOT) { const img = await win.webContents.capturePage(); require('fs').writeFileSync(process.env.WORD_SHOT, img.toPNG()); }
  console.log('WORD CHECK PASSED on ' + process.platform); app.exit(0);
});
