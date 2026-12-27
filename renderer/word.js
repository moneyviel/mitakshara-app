'use strict';
/* Word page: drafts and templates edited as real Word (.docx) documents inside Mitakshara.
   The editor runs in an isolated frame (mkfile://word) and only talks to this page by messages. */
const WORD_ORIGIN = 'mkfile://word';
const WFRAMES = new Set();
window.addEventListener('message', e => {
  if (e.origin !== WORD_ORIGIN || !e.data || e.data.mk !== 1) return;
  for (const h of [...WFRAMES]) { if (!h.el.isConnected) { WFRAMES.delete(h); continue; } if (h.el.contentWindow === e.source) h.on(e.data); }
});
function wordFrame(host, file, { title, onChange, onSaveRequest, onReady, view } = {}) {
  const f = document.createElement('iframe'); f.className = 'wordframe'; f.title = 'Word page';
  const src = `mkfile://raw/${file.fid}/${encodeURIComponent(file.filename || 'Draft.docx')}`;
  const author = (D.practice && D.practice.advocate) || (S.status.vault.profile && S.status.vault.profile.name) || '';
  f.src = `${WORD_ORIGIN}/edit?src=${encodeURIComponent(src)}&title=${encodeURIComponent(title || 'Draft')}&author=${encodeURIComponent(author)}${view ? '&mode=view' : ''}`;
  host.innerHTML = ''; host.appendChild(f);
  let n = 0; const waits = new Map(); const st = { ready: false, dirty: false };
  const h = { el: f, on: d => {
    if (d.type === 'ready') { st.ready = true; host.classList.add('ready'); onReady && onReady(); }
    else if (d.type === 'changed') { st.dirty = true; onChange && onChange(); }
    else if (d.type === 'saveRequest') onSaveRequest && onSaveRequest();
    else if (d.type === 'saved') { const w = waits.get(d.id); if (w) { waits.delete(d.id); d.error ? w.no(new Error(d.error)) : w.ok(d.bytes); } }
    else if (d.type === 'error') toast(d.message || 'The Word page could not open this file.');
  } };
  WFRAMES.add(h);
  return {
    el: f, state: st,
    bytes: () => new Promise((ok, no) => {
      if (!st.ready) return no(new Error('The Word page is still opening. Please wait a moment.'));
      const id = 's' + (++n); waits.set(id, { ok, no }); f.contentWindow.postMessage({ mk: 1, type: 'save', id }, WORD_ORIGIN);
      setTimeout(() => { if (waits.has(id)) { waits.delete(id); no(new Error('Saving took too long. Please try again.')); } }, 30000);
    }),
    destroy: () => { WFRAMES.delete(h); f.remove(); },
  };
}
/* values for a Word template: every {{field}} in the file gets a value ('____' when empty), plus _numbered lists */
function wordValues(fields, vals) {
  const out = {};
  for (const f of fields || []) {
    const base = f.endsWith('_numbered') ? f.slice(0, -9) : f; const v = vals[base];
    if (f.endsWith('_numbered')) { const lines = String(v || '').split('\n').map(x => x.trim()).filter(Boolean); out[f] = lines.length ? lines.map((x, i) => `${i + 1}. ${x}`).join('\n') : '____'; }
    else out[f] = v === undefined || String(v).trim() === '' ? '____' : String(v);
  }
  return out;
}
const WORD_HELP_FIELDS = [['client_name', 'Client name'], ['client_parent', "Father's / husband's name"], ['client_age', 'Client age'], ['client_address', 'Client address'], ['client_mobile', 'Client mobile'],
  ['case_title', 'Case title'], ['case_type', 'Case type'], ['court', 'Court'], ['court_place', 'Court place'], ['case_no', 'Case number'], ['case_year', 'Case year'], ['cnr', 'CNR'], ['opposite_party', 'Opposite party'],
  ['our_side', 'Our side (Applicant, Petitioner…)'], ['judge', 'Judge'], ['next_date', 'Next date'], ['adv_name', 'Advocate name'], ['adv_enrolment', 'Enrolment no.'], ['adv_address', 'Advocate address'], ['adv_phone', 'Advocate phone'], ['today', "Today's date"], ['place', 'Place']];
function fieldHelpHtml() {
  return `<details class="fhelp"><summary>Fields you can type in your Word file</summary><div class="small muted mt8">Type a field with double curly brackets, for example <b>{{client_name}}</b>. Mitakshara fills it from the client and case. Any other word in brackets, like <b>{{fee_amount}}</b>, becomes a box to fill when drafting.</div>
    <div class="fgrid mt8">${WORD_HELP_FIELDS.map(([k, l]) => `<button type="button" class="fchipbtn" data-copyf="${k}" title="Copy">{{${k}}}<span>${esc(l)}</span></button>`).join('')}</div></details>`;
}
function wireFieldHelp(root) { root.querySelectorAll('[data-copyf]').forEach(b => b.onclick = () => { navigator.clipboard.writeText(`{{${b.dataset.copyf}}}`).then(() => toast(`Copied {{${b.dataset.copyf}}}. Paste it in your Word file.`)).catch(() => toast(`Type {{${b.dataset.copyf}}} in your Word file.`)); }); }

/* ---- upload a Word file as a template ---- */
async function uploadWordTemplate() {
  let r; try { r = await call('wordPick'); } catch (e) { return toast(e.message); }
  if (!r) return;
  const known = new Set(Object.keys(autoValues()));
  const extra = [...new Set(r.fields.map(f => f.endsWith('_numbered') ? f.slice(0, -9) : f))].filter(k => !known.has(k));
  const auto = r.fields.filter(f => known.has(f.endsWith('_numbered') ? f.slice(0, -9) : f));
  const m = modal(`<h2>New Word template</h2><div class="small muted">Your file keeps its exact look: fonts, margins, colours, tables, headers and footers.</div>
    <div class="grid g2 mt14"><div><label>Template name *</label><input id="wt_name" value="${esc(r.name)}"></div><div><label>Category</label><input id="wt_cat" list="wt_cats" value="My templates"><datalist id="wt_cats">${[...new Set(allTemplates().map(t => t.cat))].map(c => `<option value="${esc(c)}">`).join('')}</datalist></div></div>
    <div class="wtfound mt14"><div><b>${auto.length}</b> field${auto.length === 1 ? '' : 's'} fill by themselves${auto.length ? `: <span class="small">${auto.map(esc).join(', ')}</span>` : ''}</div>
    <div><b>${extra.length}</b> field${extra.length === 1 ? '' : 's'} to type when drafting${extra.length ? `: <span class="small">${extra.map(esc).join(', ')}</span>` : ''}</div>
    ${!r.fields.length ? '<div class="small muted">No {{fields}} found. The template will be used as it is. You can add fields any time with Edit layout.</div>' : ''}</div>
    ${fieldHelpHtml()}<div class="err" id="wt_err"></div><div class="flex end mt14"><button class="btn ghost" id="wt_cancel">Cancel</button><button class="btn" id="wt_go">Save template</button></div>`);
  m.querySelector('.card').classList.add('mwide'); wireFieldHelp(m);
  let saved = false;
  const cleanup = () => { if (!saved) call('deleteFile', { fid: r.file.fid }).catch(() => {}); };
  m.querySelector('#wt_cancel').onclick = () => { cleanup(); m.close(); };
  m.addEventListener('click', e => { if (e.target === m || (e.target.hasAttribute && e.target.hasAttribute('data-x'))) cleanup(); });
  m.querySelector('#wt_go').onclick = async () => {
    const name = $('#wt_name').value.trim(); if (!name) return $('#wt_err').textContent = 'Please give the template a name.';
    D.templates.push({ id: 'my-' + uid(), kind: 'word', name, cat: $('#wt_cat').value.trim() || 'My templates', file: r.file, allFields: r.fields, fields: extra.map(k => [k, k.replace(/_/g, ' '), '']), created: new Date().toISOString() });
    saved = true; await saveD('templates'); m.close(); toast('Word template saved. Pick it to start a draft.'); redraw();
  };
}
/* ---- my template actions: edit layout, download, delete ---- */
function templateMenu(anchor, t) {
  popMenu(anchor, [
    ...(t.kind === 'word' ? [{ t: 'Edit layout (Word page)', go: () => { S.dv = { ...S.dv, mode: 'tpledit', tpl: t.id }; PAGES.Drafting(); } }, { t: 'Download as Word file', go: () => call('wordExport', { fid: t.file.fid, filename: t.name }).catch(e => toast(e.message)) }] : [{ t: 'Edit text', go: () => templateModal(t.body, t) }]),
    '-', { t: 'Delete template', go: () => {
      const m = modal(`<h2>Delete template?</h2><p>"${esc(t.name)}" will be removed. Drafts already made from it stay.</p><div class="flex end mt14"><button class="btn ghost" data-x>Keep</button><button class="btn red" id="tdel_go">Delete</button></div>`);
      m.querySelector('#tdel_go').onclick = async () => { D.templates = D.templates.filter(x => x.id !== t.id); await saveD('templates'); if (t.file) call('deleteFile', { fid: t.file.fid }).catch(() => {}); m.close(); toast('Template deleted.'); redraw(); };
    } },
  ]);
}
/* ---- full page: edit a Word template's layout ---- */
function templateWordEditor(V) {
  const t = D.templates.find(x => x.id === V.tpl); if (!t) { S.dv = { ...V, mode: 'list' }; return PAGES.Drafting(); }
  page(`<div class="top"><div><button class="backbtn" id="te_back">${svg('<path d="M15 6l-6 6 6 6"/>', 16)} Drafting</button><h1 class="mt8">${esc(t.name)} <span class="tag grey">Word template</span></h1><div class="muted">Change the layout, wording and {{fields}}. Drafts made from now on use this version.</div></div>
    <div class="flex wrap"><button class="btn ghost" id="te_dl">Download</button><button class="btn" id="te_save">Save template</button></div></div>
    <div class="card">${fieldHelpHtml()}</div><div class="wordhost card mt14" id="te_host"><div class="wordwait"><span class="spinner"></span><div>Opening the Word page…</div></div></div>`);
  wireFieldHelp(document);
  const wf = wordFrame($('#te_host'), t.file, { title: t.name, onSaveRequest: () => save() });
  const save = async quiet => { try { const b = await wf.bytes(); const r = await call('wordSave', { bytes: b, filename: t.name, old: t.file.fid }); t.file = r.file; t.allFields = await call('wordFields', { fid: r.file.fid });
      const known = new Set(Object.keys(autoValues())); const extra = [...new Set(t.allFields.map(f => f.endsWith('_numbered') ? f.slice(0, -9) : f))].filter(k => !known.has(k));
      t.fields = extra.map(k => (t.fields || []).find(x => x[0] === k) || [k, k.replace(/_/g, ' '), '']); await saveD('templates'); wf.state.dirty = false; if (!quiet) toast('Template saved.'); return true; } catch (e) { toast(e.message); return false; } };
  WORD_GUARD.set(() => wf.state.dirty, () => save(true));
  $('#te_save').onclick = () => save();
  $('#te_dl').onclick = async () => { if (wf.state.dirty && !(await save(true))) return; call('wordExport', { fid: t.file.fid, filename: t.name }).catch(e => toast(e.message)); };
  $('#te_back').onclick = async () => { if (wf.state.dirty) await save(true); WORD_GUARD.clear(); S.dv = { mode: 'list', tab: 'Templates', q: '', cat: '' }; PAGES.Drafting(); };
}
/* unsaved Word page: save before leaving the page (menu, search, alerts) */
const WORD_GUARD = { dirty: null, flush: null, set(d, f) { this.dirty = d; this.flush = f; }, clear() { this.dirty = this.flush = null; } };
(() => {
  const _sv = shellView;
  shellView = function (...a) {
    if (WORD_GUARD.dirty && WORD_GUARD.dirty() && document.querySelector('.wordframe')) {
      const f = WORD_GUARD.flush; WORD_GUARD.clear(); toast('Saving your Word page…');
      return Promise.resolve(f && f()).catch(() => {}).finally(() => _sv.apply(this, a));
    }
    WORD_GUARD.clear(); return _sv.apply(this, a);
  };
})();

/* ===================== the draft editor (Word page or plain text) ===================== */
function draftEditor(V) {
  if (V.mode === 'tpledit') return templateWordEditor(V);
  let draft = V.draft ? D.drafts.find(d => d.id === V.draft) : null;
  const tpl = allTemplates().find(t => t.id === (draft ? draft.tpl : V.tpl)) || { id: 'blank', name: 'Blank', fields: [], body: '' };
  const isWordTpl = tpl.kind === 'word' && tpl.file;
  const st = { client_id: draft ? draft.client_id : (V.client || ''), case_id: draft ? draft.case_id : (V.case || ''), fields: draft ? { ...(draft.fields || {}) } : {} };
  let view = draft ? (draft.kind === 'word' && draft.word ? 'word' : 'text') : 'word'; // new drafts open as a Word page
  if (isWordTpl) view = 'word';
  const clientsSorted = [...D.clients].sort((a, b) => a.name.localeCompare(b.name));
  page(`<div class="top"><div><button class="backbtn" id="de_back">${svg('<path d="M15 6l-6 6 6 6"/>', 16)} Drafting</button><h1 class="mt8">${esc(draft ? draft.title : tpl.name)}</h1><div class="muted">Choose the client and case; the draft fills itself. Edit everything on the right, just like in MS Word.</div></div>
    <div class="flex wrap"><button class="btn ghost" id="de_ask" title="Copy the text and open ChatGPT, Gemini, Claude or another AI assistant">Ask AI ▾</button><button class="btn ghost" id="de_ai">Improve wording (AI)</button><button class="btn ghost" id="de_prev">Preview</button><button class="btn ghost" id="de_word">Word file</button><button class="btn ghost" id="de_pdf">PDF</button><button class="btn ghost" id="de_keep">Keep in client's documents</button><button class="btn" id="de_save">Save draft</button></div></div>
   <div class="dedit ${S.dvSide === 'hide' ? 'wide' : ''}" id="de_grid"><div class="card de_side"><div class="flex between"><h2 class="nomb">Details</h2><button class="btn ghost sm" id="de_side" title="Hide details to give the page more room">Hide</button></div><label>Client</label><select id="de_client"><option value="">Select client</option>${clientsSorted.map(c => `<option value="${c.id}" ${c.id === st.client_id ? 'selected' : ''}>${esc(c.code + ' · ' + c.name)}</option>`).join('')}</select>
     <label>Case</label><select id="de_case"></select>
     ${(tpl.fields || []).map(([k, label, def]) => `<label>${esc(label)}</label>${/one per line/i.test(label) ? `<textarea data-fk="${esc(k)}" rows="4">${esc(st.fields[k] ?? def)}</textarea>` : `<input data-fk="${esc(k)}" value="${esc(st.fields[k] ?? def)}">`}`).join('')}
     <button class="btn ghost sm mt14" id="de_fill">Fill the draft again from these details</button><div class="small muted mt8">This replaces your edits on the right.</div></div>
    <div class="card de_main"><div class="flex between de_head"><button class="btn ghost sm hidden" id="de_showside">Show details</button><div class="seg" id="de_view">${isWordTpl ? '' : `<button data-view="word" class="${view === 'word' ? 'on' : ''}">Word page</button><button data-view="text" class="${view === 'text' ? 'on' : ''}">Plain text</button>`}</div><span class="small muted" id="de_status"></span></div>
     <div id="de_body"></div></div></div>`);
  const fillCases = () => { $('#de_case').innerHTML = '<option value="">No case</option>' + D.cases.filter(k => k.client_id === $('#de_client').value).map(k => `<option value="${k.id}" ${k.id === st.case_id ? 'selected' : ''}>${esc(k.code + ' · ' + caseTitle(k))}</option>`).join(''); };
  const vals = () => { const v = autoValues(clientById($('#de_client').value), caseById($('#de_case').value)); const fv = {}; $$('[data-fk]').forEach(i => fv[i.dataset.fk] = fillTemplate(i.value, v).trim()); return { ...v, ...fv }; };
  const filledText = () => fillTemplate(tpl.body || '', vals()).replace(/\n{3,}/g, '\n\n');
  const title = () => `${tpl.name}${clientById($('#de_client').value) ? ' - ' + clientById($('#de_client').value).name : ''}`;
  const fname = () => title().replace(/[\\/:*?"<>|]/g, '_');
  const status = t => { const s = $('#de_status'); if (s) s.textContent = t || ''; };
  let text = draft ? (draft.text || '') : ''; let wf = null; let wordFile = draft && draft.word ? draft.word : null; let touched = !!draft;
  const fieldsNow = () => { const f = {}; $$('[data-fk]').forEach(i => f[i.dataset.fk] = i.value); return f; };
  const id = () => draft ? draft.id : (V.newId || (V.newId = uid()));
  // make the Word file for this draft from the template and details
  const buildWord = async () => {
    const r = isWordTpl ? await call('wordFill', { fid: tpl.file.fid, values: wordValues(tpl.allFields, vals()), filename: fname() })
      : await call('makeDocx', { blocks: draftBlocks(view === 'text' && $('#de_text') ? $('#de_text').value : (text || filledText())), filename: fname(), mode: 'store' });
    return r.file;
  };
  const persist = async (silent, extra = {}) => {
    const now = new Date().toISOString();
    const o = { id: id(), tpl: tpl.id, tname: tpl.name, title: title(), client_id: $('#de_client').value, case_id: $('#de_case').value, fields: fieldsNow(), text: $('#de_text') ? $('#de_text').value : text, kind: view === 'word' ? 'word' : 'text', word: wordFile, created: draft ? draft.created : now, updated: now, ...extra };
    const i = D.drafts.findIndex(d => d.id === o.id); if (i >= 0) D.drafts[i] = o; else D.drafts.push(o);
    await saveD('drafts'); draft = o; S.dv.draft = o.id; if (!silent) toast('Draft saved.'); return o;
  };
  let saving = null;
  const saveWord = async silent => {
    if (!wf) return persist(silent);
    if (saving) return saving;
    saving = (async () => { try { status('Saving…'); const b = await wf.bytes(); const r = await call('wordSave', { bytes: b, filename: fname(), old: wordFile && wordFile.fid }); wordFile = r.file; wf.state.dirty = false; const o = await persist(silent); status('Saved ' + new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })); return o; }
      catch (e) { status(''); toast(e.message); throw e; } finally { saving = null; } })();
    return saving;
  };
  const save = silent => view === 'word' ? saveWord(silent) : persist(silent);
  let autoT = null;
  const showWord = async () => {
    const host = $('#de_body'); host.className = 'wordhost'; host.innerHTML = '<div class="wordwait"><span class="spinner"></span><div>Opening the Word page…</div></div>';
    try { if (!wordFile) { wordFile = await buildWord(); await persist(true); } } catch (e) { host.innerHTML = `<div class="warnbox">${esc(e.message)}</div>`; return; }
    wf = wordFrame(host, wordFile, { title: title(), onSaveRequest: () => saveWord(),
      onChange: () => { touched = true; status('Changes not saved yet'); clearTimeout(autoT); autoT = setTimeout(() => { if (wf && wf.state.dirty && wf.el.isConnected) saveWord(true).catch(() => {}); }, 5000); } });
    WORD_GUARD.set(() => wf && wf.state.dirty, () => saveWord(true));
  };
  const showText = () => {
    WORD_GUARD.clear(); if (wf) { wf.destroy(); wf = null; }
    const host = $('#de_body'); host.className = '';
    host.innerHTML = `<div class="small muted mb8">Plain text: lines starting with "# " print centred and bold.${wordFile ? ' This text is separate from the Word page.' : ''}</div><textarea id="de_text" rows="32" class="mono-ish">${esc(text || filledText())}</textarea>`;
    $('#de_text').oninput = () => { text = $('#de_text').value; touched = true; };
  };
  const render = () => view === 'word' ? showWord() : showText();
  fillCases();
  const refill = async ask => {
    const go = async () => {
      if (view === 'word') { const old = wordFile; wordFile = null; text = filledText(); if (old) call('deleteFile', { fid: old.fid }).catch(() => {}); if (wf) { wf.destroy(); wf = null; } await showWord(); }
      else { text = filledText(); $('#de_text').value = text; }
      touched = false;
    };
    if (!ask || !touched) return go();
    const m = modal(`<h2>Fill the draft again?</h2><p>The draft will be made again from the template with these details. Your own edits in the draft will be replaced.</p><div class="flex end mt14"><button class="btn ghost" data-x>Keep my edits</button><button class="btn" id="rf_go">Fill again</button></div>`);
    m.querySelector('#rf_go').onclick = () => { m.close(); go(); };
  };
  $('#de_client').onchange = () => { fillCases(); refill(true); }; $('#de_case').onchange = () => refill(true);
  $('#de_fill').onclick = () => refill(true);
  const sideBtn = () => { const hide = S.dvSide === 'hide'; $('#de_grid').classList.toggle('wide', hide); $('#de_showside').classList.toggle('hidden', !hide); };
  $('#de_side').onclick = () => { S.dvSide = 'hide'; sideBtn(); }; $('#de_showside').onclick = () => { S.dvSide = ''; sideBtn(); }; sideBtn();
  $$('[data-view]').forEach(b => b.onclick = async () => {
    const to = b.dataset.view; if (to === view) return;
    if (to === 'word') {
      const goWord = async () => { if ($('#de_text')) text = $('#de_text').value; if (wordFile) { const m = modal(`<h2>Open the Word page</h2><p>This draft already has a Word page. Use it as it is, or make it again from the plain text?</p><div class="flex end mt14"><button class="btn ghost" id="wv_keep">Use the Word page</button><button class="btn" id="wv_new">Make it again from the text</button></div>`);
          m.querySelector('#wv_keep').onclick = () => { m.close(); view = 'word'; mark(); render(); };
          m.querySelector('#wv_new').onclick = async () => { m.close(); const old = wordFile; wordFile = null; call('deleteFile', { fid: old.fid }).catch(() => {}); view = 'word'; mark(); render(); }; return; }
        view = 'word'; mark(); render(); };
      return goWord();
    }
    if (wf && wf.state.dirty) await saveWord(true).catch(() => {});
    try { text = wordFile ? await call('wordText', { fid: wordFile.fid }) : (text || filledText()); } catch { text = text || filledText(); }
    view = 'text'; mark(); render();
  });
  const mark = () => $$('[data-view]').forEach(x => x.classList.toggle('on', x.dataset.view === view));
  render();
  $('#de_back').onclick = async () => { clearTimeout(autoT); if (wf && wf.state.dirty) { try { await saveWord(true); } catch { return; } } else if (view === 'text' && touched) await persist(true); WORD_GUARD.clear(); S.dv = { mode: 'list', tab: draft ? 'My drafts' : 'Templates', q: '', cat: '' }; PAGES.Drafting(); };
  $('#de_save').onclick = () => save().catch(() => {});
  const pdfOf = async mode => { if (view === 'word') { await saveWord(true); return call('wordPdf', { fid: wordFile.fid, filename: fname(), mode }); } await persist(true); return call('makePdf', { html: draftHtml($('#de_text').value, title()), filename: fname(), mode }); };
  $('#de_prev').onclick = async () => { const d = busy($('#de_prev'), 'Preparing…'); try { const r = await pdfOf('preview'); openViewer([{ ...r.preview, title: title() }]); } catch (e) { toast(e.message); } d(); };
  $('#de_pdf').onclick = async () => { const d = busy($('#de_pdf'), 'Making PDF…'); try { const r = await pdfOf('save'); if (r.saved) toast('PDF saved.'); } catch (e) { toast(e.message); } d(); };
  $('#de_word').onclick = async () => { try { if (view === 'word') { await saveWord(true); const r = await call('wordExport', { fid: wordFile.fid, filename: fname() }); if (r.saved) toast('Word file saved.'); } else { await persist(true); const r = await call('makeDocx', { blocks: draftBlocks($('#de_text').value), filename: fname(), mode: 'save' }); if (r.saved) toast('Word file saved.'); } } catch (e) { toast(e.message); } };
  $('#de_keep').onclick = () => {
    const cid = $('#de_client').value; if (!cid) return toast('Choose the client first.');
    const m = modal(`<h2>Keep in client's documents</h2><div class="grid g2"><div><label>Format</label><select id="dk_fmt"><option>PDF</option><option>Word</option></select></div><div><label>Group</label><select id="dk_grp">${opts(L('doc_groups'), docGroupFor(tpl.cat === 'Notices & letters' ? 'Notices & Letters' : 'Court Filings'))}</select></div></div>
      <label class="check mt14"><input type="checkbox" id="dk_sign"> Sign it after saving (PDF only)</label><div class="flex end mt14"><button class="btn" id="dk_go">Save</button></div>`);
    m.querySelector('#dk_go').onclick = async () => { const d = busy(m.querySelector('#dk_go'), 'Saving…'); try { const pdf = $('#dk_fmt').value === 'PDF';
      let r; if (pdf) r = await pdfOf('store'); else if (view === 'word') { await saveWord(true); r = await call('wordCopy', { fid: wordFile.fid, filename: fname() }); } else { await persist(true); r = await call('makeDocx', { blocks: draftBlocks($('#de_text').value), filename: fname(), mode: 'store' }); }
      const doc = { id: uid(), client_id: cid, case_id: $('#de_case').value || null, group: $('#dk_grp').value, name: tpl.name, date: todayISO(), status: 'Received', note: 'Drafted in Mitakshara', files: [r.file], created: new Date().toISOString() };
      D.documents.push(doc); await saveD('documents'); const sign = pdf && $('#dk_sign').checked; m.close(); toast('Saved in documents.');
      if (sign) window.signFile({ ...r.file, title: doc.name, docId: doc.id }, f2 => openViewer([f2])); } catch (e) { toast(e.message); d(); } };
  };
  $('#de_ask').onclick = e => aiAskMenu(e.currentTarget, async () => view === 'word' ? (await saveWord(true), await call('wordText', { fid: wordFile.fid })) : $('#de_text').value);
  $('#de_ai').onclick = async () => { const b = $('#de_ai'); const done = busy(b, 'Improving...'); try {
      const src = view === 'word' ? (await saveWord(true), await call('wordText', { fid: wordFile.fid })) : $('#de_text').value;
      const r = await call('aiRun', { task: 'polish', text: src });
      const m = modal(`<h2>Improved wording</h2><div class="small muted">Check every fact before using.${view === 'word' ? ' Copy the parts you like and paste them in the Word page; its formatting stays as it is.' : ' Nothing changes until you press Use this.'}</div><textarea id="ai_pol" rows="18">${esc(r.text)}</textarea><div class="flex end mt14"><button class="btn ghost" data-x>Close</button>${view === 'word' ? '<button class="btn" id="ai_copy">Copy all</button>' : '<button class="btn" id="ai_use">Use this</button>'}</div>`);
      m.querySelector('.card').classList.add('mwide');
      if (view === 'word') m.querySelector('#ai_copy').onclick = () => navigator.clipboard.writeText($('#ai_pol').value).then(() => toast('Copied. Paste it in the Word page.'));
      else m.querySelector('#ai_use').onclick = () => { $('#de_text').value = $('#ai_pol').value; text = $('#ai_pol').value; m.close(); };
    } catch (e) { toast(e.message); } done(); };
}
