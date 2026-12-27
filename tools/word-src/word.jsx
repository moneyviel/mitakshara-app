// Mitakshara Word editor page (runs inside an isolated mkfile://word frame).
// Built with esbuild into renderer/word/. Talks to the app only through postMessage with its parent.
import { createRoot } from 'react-dom/client';
import { useEffect, useRef, useState } from 'react';
import { DocxEditor, useFonts } from '@docx-editor.dev/react';
import { packagedFonts } from '@docx-editor.dev/fonts';
import { setHarfBuzzWasmUrl } from '@docx-editor.dev/core/layout';
import '@docx-editor.dev/core/styles/editor.css';

setHarfBuzzWasmUrl(new URL('./harfbuzz.wasm', import.meta.url).href);
const qs = new URLSearchParams(location.search);
const SRC = qs.get('src') || '';
const MODE = qs.get('mode') === 'view' ? 'view' : 'edit';
const TITLE = qs.get('title') || 'Document';
const AUTHOR = qs.get('author') || '';
const PRINT = qs.get('print') === '1';
const post = msg => { if (window.parent !== window) window.parent.postMessage({ mk: 1, ...msg }, '*'); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
// Print view: walk every page (the editor draws only pages on screen), copy each one, then lay them out for printing.
async function makePrintView() {
  document.body.dataset.state = 'printing';
  try { await document.fonts.ready; } catch {}
  await sleep(400);
  let pages = []; for (let t = 0; t < 60 && !(pages = [...document.querySelectorAll('.docx-page')]).length; t++) await sleep(100);
  if (!pages.length) throw new Error('No pages found.');
  const box = document.createElement('div'); box.id = 'mk-print';
  let W = 0, H = 0;
  for (const pg of pages) {
    pg.scrollIntoView({ block: 'start' });
    for (let t = 0; t < 40; t++) { await frames(); if (pg.querySelector('.docx-page-content') && pg.querySelector('.docx-page-content').childElementCount) break; await sleep(50); }
    await sleep(60);
    const r0 = pg.getBoundingClientRect(); const r = { width: r0.width || pg.offsetWidth || 794, height: r0.height || pg.offsetHeight || 1123 }; W = Math.max(W, r.width); H = Math.max(H, r.height);
    const c = pg.cloneNode(true);
    const srcC = pg.querySelectorAll('canvas'), dstC = c.querySelectorAll('canvas');
    srcC.forEach((cv, i) => { try { const im = document.createElement('img'); im.src = cv.toDataURL(); im.style.cssText = cv.style.cssText; im.width = cv.width; im.height = cv.height; dstC[i].replaceWith(im); } catch {} });
    c.style.position = 'relative'; c.style.left = '0'; c.style.top = '0'; c.style.transform = 'none'; c.style.margin = '0'; c.style.boxShadow = 'none';
    c.style.width = r.width + 'px'; c.style.height = r.height + 'px'; c.style.breakAfter = 'page'; c.style.overflow = 'hidden';
    box.appendChild(c);
  }
  document.body.appendChild(box);
  const st = document.createElement('style');
  st.textContent = `@page{size:${W}px ${H}px;margin:0}html,body{background:#fff!important;height:auto!important;overflow:visible!important}#root{display:none!important}#mk-print .docx-page:last-child{break-after:auto!important}`;
  document.head.appendChild(st);
  document.body.dataset.pw = String(W); document.body.dataset.ph = String(H); document.body.dataset.pages = String(pages.length);
  await sleep(100);
  document.body.dataset.state = 'printed';
}

function App() {
  const ref = useRef(null);
  const [doc, setDoc] = useState(null);
  const [err, setErr] = useState('');
  const fonts = useFonts(packagedFonts());
  useEffect(() => {
    if (!/^mkfile:\/\/raw\//.test(SRC)) { setDoc('blank'); return; }
    fetch(SRC).then(r => { if (!r.ok) throw new Error('Could not open the file (' + r.status + ').'); return r.arrayBuffer(); })
      .then(b => setDoc(new Uint8Array(b))).catch(e => { setErr(e.message); post({ type: 'error', message: e.message }); });
  }, []);
  useEffect(() => {
    const on = async e => {
      if (e.source !== window.parent || !e.data || e.data.mk !== 1) return;
      if (e.data.type === 'save') {
        try { const b = await ref.current.save(); if (!b) throw new Error('The document is not ready yet.'); post({ type: 'saved', id: e.data.id, bytes: b }); }
        catch (x) { post({ type: 'saved', id: e.data.id, error: x.message || String(x) }); }
      }
    };
    window.addEventListener('message', on); return () => window.removeEventListener('message', on);
  }, []);
  if (err) return <div className="mk-err">{err}</div>;
  if (!doc) return <div className="mk-loading">Opening the document…</div>;
  return (
    <DocxEditor ref={ref} document={doc} fonts={fonts} mode={MODE} title={TITLE} author={AUTHOR}
      locale="en-IN" measurementUnit="cm" localFonts="detect"
      menu={{ reportIssue: false, onOpen: () => {}, fileName: TITLE }}
      onSave={() => post({ type: 'saveRequest' })} onOpen={() => {}}
      chrome={!PRINT} rulers={!PRINT} navigation={!PRINT} zoom={PRINT ? 1 : undefined}
      onReady={() => { post({ type: 'ready' }); document.body.dataset.state = 'ready'; if (PRINT) setTimeout(() => makePrintView().catch(e => { document.body.dataset.state = 'error'; document.body.dataset.error = e.message; }), 300); }}
      onChange={c => { if (!c.source) post({ type: 'changed', revision: c.revision }); }} />
  );
}
createRoot(document.getElementById('root')).render(<App />);
