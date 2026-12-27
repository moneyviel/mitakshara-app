'use strict';
/* v0.7: Calculators (court fee for every State/UT, stamp duty, limitation), hearing brief, court work (munshi)
   tracker, conflict check, spoken hearing notes, fee per appearance, Hindi templates, Kruti Dev converter, phone view. */

/* ---------- menu entry ---------- */
TABS.splice(TABS.findIndex(t => t[0] === 'Law Library'), 0, ['Calculators', '']);
IC.Calculators = '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8"/><path d="M8 11h.01M12 11h.01M16 11h.01M8 14.5h.01M12 14.5h.01M16 14.5h.01M8 18h.01M12 18h4"/>';
S.calc = { tab: 'Court fee' };
const STATES_ALL = Object.keys(COURT_FEES);
const isClosedDay = iso => new Date(iso + 'T00:00:00').getDay() === 0 || (D.events || []).some(e => e.date === iso && e.type === 'Court holiday');
const statusTag = st => ({ checked: '<span class="tag ok">Checked with the Act</span>', published: '<span class="tag">From published court-fee tables</span>', partial: '<span class="tag warn">Part of the table</span>', unconfirmed: '<span class="tag grey">Not built in</span>' }[st] || '');
const inr = x => '₹' + Number(x).toLocaleString('en-IN', { minimumFractionDigits: Number(x) % 1 ? 2 : 0, maximumFractionDigits: 2 });
const defaultState = () => (D.practice && D.practice.state && COURT_FEES[D.practice.state]) ? D.practice.state : 'Rajasthan';

PAGES.Calculators = async () => {
  await loadD(); const V = S.calc;
  if (!D.fixed_fees) D.fixed_fees = (await call('getData', { key: 'fixed_fees' })) || {};
  if (!D.stamp_rates) D.stamp_rates = (await call('getData', { key: 'stamp_rates' })) || {};
  const tabs = ['Court fee', 'Stamp duty', 'Limitation'];
  page(`<div class="top"><div><h1>Calculators</h1><div class="muted">Court fee for every State and UT, stamp duty, and limitation with the last date added to your Diary.</div></div></div>
    <div class="tabs">${tabs.map(t => `<button class="${V.tab === t ? 'on' : ''}" data-ctab="${t}">${t}</button>`).join('')}</div><div id="calc_body"></div>`);
  $$('[data-ctab]').forEach(b => b.onclick = () => { V.tab = b.dataset.ctab; PAGES.Calculators(); });
  ({ 'Court fee': calcCourtFee, 'Stamp duty': calcStamp, 'Limitation': calcLimitation })[V.tab]();
};
function calcCourtFee() {
  const V = S.calc; V.cfState = V.cfState || defaultState();
  $('#calc_body').innerHTML = `<div class="grid g2c"><div class="card"><h2>Ad valorem court fee</h2><div class="small muted">On a plaint, written statement with set-off or counter-claim, or memorandum of appeal.</div>
      <div class="grid g2 mt14"><div><label>State / UT</label><select id="cf_state">${STATES_ALL.map(s => `<option ${s === V.cfState ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></div>
      <div><label>Value of the suit / appeal (₹)</label><input id="cf_val" inputmode="decimal" value="${esc(V.cfVal || '')}" placeholder="e.g. 5,00,000"></div></div>
      <div class="flex end mt14"><button class="btn" id="cf_go">Work out the fee</button></div><div id="cf_out" class="mt14"></div>
      <details class="fhelp mt14"><summary>Which value to use?</summary><div class="small mt8"><ul class="tight"><li><b>Money suit:</b> the amount claimed (with interest up to the suit, if claimed).</li><li><b>Possession of property:</b> market value (or as the State Act says for land).</li><li><b>Declaration / injunction:</b> the value the plaintiff states, subject to the State Act's minimum.</li><li><b>Appeal:</b> the value of the part of the decree appealed against.</li><li>Each State's Act has special rules (partition, easement, adoption, mortgage). Check the valuation section of the State Act.</li></ul></div></details></div>
    <div class="card"><h2>Fixed court fees you use</h2><div class="small muted">Applications, vakalatnama, affidavits, bail and similar fixed fees differ by court. Save the ones your court charges; they stay here for every case.</div><div id="ff_list" class="mt8"></div>
      <div class="grid g3 mt8"><div class="span2"><label>Item</label><input id="ff_name" placeholder="e.g. Vakalatnama (district court)"></div><div><label>Fee (₹)</label><input id="ff_amt" inputmode="decimal"></div></div><div class="flex end mt8"><button class="btn ghost sm" id="ff_add">Add</button></div></div></div>`;
  const run = () => {
    V.cfState = $('#cf_state').value; V.cfVal = $('#cf_val').value; const v = +String(V.cfVal).replace(/[^\d.]/g, '');
    const r = courtFee(V.cfState, v); const c = COURT_FEES[V.cfState];
    if (r.error) { $('#cf_out').innerHTML = `<div class="warnbox">${esc(r.error)}</div><div class="small muted mt8">${esc(c.act)}</div>`; return; }
    $('#cf_out').innerHTML = `<div class="feebig"><span>Court fee</span><b>${inr(r.fee)}</b><span class="small">on ${inr(v)} in ${esc(V.cfState)}</span></div>
      ${r.capped ? `<div class="small mt8"><b>Maximum fee applies:</b> ${inr(r.cap)}.</div>` : ''}
      <table class="tbl mt8 small"><tbody>${r.rows.map(([t, a]) => `<tr><td>${esc(t)}</td><td class="r">${inr(Math.round(a * 100) / 100)}</td></tr>`).join('')}</tbody></table>
      <div class="mt8">${statusTag(c.status)} <span class="small muted">${esc(c.act)}</span></div>${c.note ? `<div class="small muted mt8">${esc(c.note)}</div>` : ''}
      <div class="small muted mt8">Rates as checked on ${FEES_CHECKED_ON}. Court fees change by State notification; please confirm at the filing counter before filing.</div>
      <div class="flex end mt8"><button class="btn ghost sm" id="cf_copy">Copy</button></div>`;
    $('#cf_copy').onclick = () => navigator.clipboard.writeText(`Court fee on ${inr(v)} (${V.cfState}): ${inr(r.fee)}\n${c.act}`).then(() => toast('Copied.'));
  };
  $('#cf_go').onclick = run; $('#cf_val').onkeydown = e => { if (e.key === 'Enter') run(); }; $('#cf_state').onchange = () => { V.cfState = $('#cf_state').value; drawFF(); if ($('#cf_val').value) run(); };
  $('#cf_val').oninput = e => { const n = e.target.value.replace(/[^\d.]/g, ''); if (n && !isNaN(+n)) { const [a, b] = n.split('.'); e.target.value = Number(a).toLocaleString('en-IN') + (b !== undefined ? '.' + b : ''); } };
  const drawFF = () => { const list = D.fixed_fees[V.cfState] || [];
    $('#ff_list').innerHTML = list.length ? `<div class="small muted">${esc(V.cfState)}</div>` + list.map((f, i) => `<div class="row"><span>${esc(f.name)}</span><span>${inr(f.amt)} <button class="btn ghost sm" data-ffrm="${i}">Remove</button></span></div>`).join('') : `<div class="small muted">None saved for ${esc(V.cfState)} yet.</div>`;
    $$('[data-ffrm]').forEach(b => b.onclick = async () => { list.splice(+b.dataset.ffrm, 1); D.fixed_fees[V.cfState] = list; await saveD('fixed_fees'); drawFF(); }); };
  $('#ff_add').onclick = async () => { const name = $('#ff_name').value.trim(), amt = +$('#ff_amt').value.replace(/[^\d.]/g, ''); if (!name || !(amt >= 0)) return toast('Type the item and the fee.');
    (D.fixed_fees[V.cfState] = D.fixed_fees[V.cfState] || []).push({ name, amt }); await saveD('fixed_fees'); $('#ff_name').value = ''; $('#ff_amt').value = ''; drawFF(); toast('Saved.'); };
  drawFF(); if (V.cfVal) run();
}
function calcStamp() {
  const V = S.calc; V.sdState = V.sdState || defaultState(); V.sdInst = V.sdInst || STAMP_INSTRUMENTS[0];
  const states = Object.keys(COURT_FEES);
  const rateOf = () => { const saved = (D.stamp_rates[V.sdState] || {})[V.sdInst]; if (saved) return { ...saved, mine: true }; if (V.sdInst === STAMP_INSTRUMENTS[0] && STAMP_DEFAULTS[V.sdState]) return { ...STAMP_DEFAULTS[V.sdState] }; return {}; };
  const draw = () => {
    const r = rateOf();
    $('#calc_body').innerHTML = `<div class="grid g2c"><div class="card"><h2>Stamp duty and registration</h2>
      <div class="grid g2 mt8"><div><label>State / UT</label><select id="sd_state">${states.map(s => `<option ${s === V.sdState ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></div>
       <div><label>Document</label><select id="sd_inst">${STAMP_INSTRUMENTS.map(s => `<option ${s === V.sdInst ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></div>
       <div><label>Value / consideration / market value (₹)</label><input id="sd_val" inputmode="decimal" value="${esc(V.sdVal || '')}"></div>
       <div><label>Buyer / party</label><select id="sd_who"><option value="men">Man</option><option value="women" ${V.sdWho === 'women' ? 'selected' : ''}>Woman</option><option value="joint" ${V.sdWho === 'joint' ? 'selected' : ''}>Joint</option></select></div></div>
      <h3 class="mt14">Rates used ${r.mine ? '<span class="tag ok">Your saved rate</span>' : Object.keys(r).length ? '<span class="tag">Starting rate, Nov 2026 published</span>' : '<span class="tag grey">Enter the rate</span>'}</h3>
      <div class="grid g3"><div><label>Stamp duty %</label><input id="sd_pct" inputmode="decimal" value="${esc(r[V.sdWho || 'men'] ?? r.men ?? '')}"></div><div><label>Or fixed duty (₹)</label><input id="sd_fix" inputmode="decimal" value="${esc(r.fixed ?? '')}"></div><div><label>Extra % ${r.extraName ? '(' + esc(r.extraName) + ')' : '(surcharge, cess, transfer duty)'}</label><input id="sd_extra" inputmode="decimal" value="${esc(r.extra ?? '')}"></div>
       <div><label>Registration fee %</label><input id="sd_reg" inputmode="decimal" value="${esc(r.reg ?? '')}"></div><div><label>Registration cap (₹)</label><input id="sd_regcap" inputmode="decimal" value="${esc(r.regcap ?? '')}"></div></div>
      ${r.note ? `<div class="small muted mt8">${esc(r.note)}</div>` : ''}
      <div class="flex between mt14"><button class="btn ghost sm" id="sd_save">Save these rates as mine</button><button class="btn" id="sd_go">Work out</button></div><div id="sd_out" class="mt14"></div></div>
      <div class="card"><h2>Please note</h2><ul class="tight small"><li>Stamp duty is set by each State and changes often, with concessions (women, first home, rural areas).</li><li>Duty is on the higher of the deal value and the government (circle / DLC) rate.</li><li>Save the rates your Sub-Registrar office uses; Mitakshara remembers them for each document.</li><li>Always check the State's IGR / registration website before advising a client.</li></ul></div></div>`;
    $('#sd_state').onchange = () => { V.sdState = $('#sd_state').value; draw(); }; $('#sd_inst').onchange = () => { V.sdInst = $('#sd_inst').value; draw(); }; $('#sd_who').onchange = () => { V.sdWho = $('#sd_who').value; draw(); };
    const num = id => { const t = String($(id).value).replace(/[^\d.]/g, ''); return t === '' ? null : +t; };
    $('#sd_go').onclick = () => {
      V.sdVal = $('#sd_val').value; const v = num('#sd_val'); if (!(v > 0)) return toast('Enter the value.');
      const pct = num('#sd_pct'), fix = num('#sd_fix'), ex = num('#sd_extra') || 0, reg = num('#sd_reg'), cap = num('#sd_regcap');
      if (pct === null && fix === null) return toast('Enter the stamp duty % or a fixed amount.');
      const duty = fix !== null ? fix : Math.ceil(v * pct / 100); const extra = Math.ceil(v * ex / 100); let rg = reg !== null ? Math.ceil(v * reg / 100) : 0; if (cap && rg > cap) rg = cap;
      $('#sd_out').innerHTML = `<table class="tbl small"><tbody><tr><td>Stamp duty ${fix !== null ? '(fixed)' : pct + '%'}</td><td class="r">${inr(duty)}</td></tr>${ex ? `<tr><td>Extra ${ex}%</td><td class="r">${inr(extra)}</td></tr>` : ''}${reg !== null ? `<tr><td>Registration fee ${reg}%${cap ? ' (cap ' + inr(cap) + ')' : ''}</td><td class="r">${inr(rg)}</td></tr>` : ''}</tbody></table>
        <div class="feebig mt8"><span>Total</span><b>${inr(duty + extra + rg)}</b><span class="small">${esc(V.sdInst)} · ${esc(V.sdState)}</span></div><div class="small muted mt8">Check the current rate with the Sub-Registrar before advising.</div>`;
    };
    $('#sd_save').onclick = async () => { const g = id => { const t = String($(id).value).replace(/[^\d.]/g, ''); return t === '' ? undefined : +t; };
      const cur = rateOf(); const o = { men: cur.men, women: cur.women, joint: cur.joint, ...((D.stamp_rates[V.sdState] || {})[V.sdInst] || {}) };
      o[V.sdWho || 'men'] = g('#sd_pct'); if (o.men === undefined) o.men = g('#sd_pct'); o.fixed = g('#sd_fix'); o.extra = g('#sd_extra'); o.reg = g('#sd_reg'); o.regcap = g('#sd_regcap'); o.note = cur.note; o.extraName = cur.extraName;
      (D.stamp_rates[V.sdState] = D.stamp_rates[V.sdState] || {})[V.sdInst] = o; await saveD('stamp_rates'); toast('Saved for ' + V.sdInst + ', ' + V.sdState + '.'); draw(); };
  };
  draw();
}
function calcLimitation(preCase) {
  const V = S.calc; if (preCase) V.lmCase = preCase;
  const groups = [...new Set(LIMITATION.map(x => x[0]))];
  $('#calc_body').innerHTML = `<div class="grid g2c"><div class="card"><h2>Limitation: last date</h2>
    <label>What do you want to file?</label><input id="lm_q" placeholder="Search, e.g. appeal, 138, review, consumer" autocomplete="off"><select id="lm_item" size="8" class="mt8 lmlist">${groups.map(g => `<optgroup label="${esc(g)}">${LIMITATION.map((x, i) => x[0] === g ? `<option value="${i}" ${+V.lmItem === i ? 'selected' : ''}>${esc(x[1])}</option>` : '').join('')}</optgroup>`).join('')}</select>
    <div id="lm_info" class="small muted mt8"></div>
    <div class="grid g2 mt8"><div><label id="lm_fromlbl">Date of the order / decree</label><input id="lm_from" type="date" value="${esc(V.lmFrom || '')}"></div><div><label>Case (optional)</label><select id="lm_case"><option value="">No case</option>${D.cases.filter(k => k.status !== 'Deleted').map(k => `<option value="${k.id}" ${k.id === V.lmCase ? 'selected' : ''}>${esc(k.code + ' · ' + caseTitle(k))}</option>`).join('')}</select></div></div>
    <div id="lm_copy" class="grid g2"><div><label>Certified copy applied on</label><input id="lm_ca" type="date"></div><div><label>Copy ready on</label><input id="lm_cr" type="date"></div></div>
    <label class="check mt8"><input type="checkbox" id="lm_hol" checked> Skip Sundays and the court holidays in my Diary (s. 4)</label>
    <div class="flex end mt14"><button class="btn" id="lm_go">Work out the last date</button></div><div id="lm_out" class="mt14"></div></div>
    <div class="card"><h2>How it is counted</h2><ul class="tight small"><li>The day of the order is not counted (s. 12(1)).</li><li>For appeals, revisions and reviews, the time taken to get the certified copy is left out (s. 12(2)).</li><li>If the last day falls when the court is closed, you can file on the day it reopens (s. 4).</li><li>Delay in appeals and applications can be condoned for sufficient cause (s. 5); not for suits.</li><li>Special Acts can have their own rules; check the latest judgments for your matter.</li></ul></div></div>`;
  const info = () => { const x = LIMITATION[+$('#lm_item').value]; if (!x) { $('#lm_info').textContent = ''; return; } $('#lm_info').innerHTML = `<b>${x[2].d ? x[2].d + ' days' : x[2].m ? x[2].m + ' month' + (x[2].m > 1 ? 's' : '') : x[2].y + ' year' + (x[2].y > 1 ? 's' : '')}</b> from: ${esc(x[3])}. <span class="muted">${esc(x[4])}${x[5] ? ' · ' + esc(x[5]) : ''}</span>`; $('#lm_fromlbl').textContent = x[3]; $('#lm_copy').classList.toggle('hidden', !x[6]); };
  $('#lm_item').onchange = () => { V.lmItem = $('#lm_item').value; info(); };
  $('#lm_q').oninput = () => { const q = $('#lm_q').value.trim().toLowerCase(); [...$('#lm_item').options].forEach(o => { const x = LIMITATION[+o.value]; o.hidden = !!q && !(x[0] + ' ' + x[1] + ' ' + x[4]).toLowerCase().includes(q); }); const first = [...$('#lm_item').options].find(o => !o.hidden); if (first && q) { $('#lm_item').value = first.value; V.lmItem = first.value; info(); } };
  info();
  $('#lm_go').onclick = () => {
    const x = LIMITATION[+$('#lm_item').value]; const from = $('#lm_from').value; V.lmFrom = from; V.lmCase = $('#lm_case').value;
    if (!x) return toast('Choose what you want to file.'); if (!from) return toast('Enter the date.');
    const r = limitationDate({ from, period: x[2], copyApplied: x[6] ? $('#lm_ca').value : '', copyReady: x[6] ? $('#lm_cr').value : '', closed: $('#lm_hol').checked ? isClosedDay : null });
    const left = Math.round((new Date(r.last) - new Date(todayISO())) / 864e5);
    $('#lm_out').innerHTML = `<div class="feebig ${left < 0 ? 'late' : left <= 7 ? 'soon' : ''}"><span>Last date to file</span><b>${fdd(r.last)}</b><span class="small">${left < 0 ? Math.abs(left) + ' days ago: delay must be explained (s. 5)' : left === 0 ? 'Today' : left + ' days left'}</span></div>
      <ol class="small mt8">${r.steps.map(t => `<li>${esc(t)}</li>`).join('')}</ol><div class="small muted">${esc(x[4])}. This is a help; please check the period for your exact matter.</div>
      <div class="flex end mt8"><button class="btn" id="lm_add">Add to Diary</button></div>`;
    $('#lm_add').onclick = async () => { const k = caseById($('#lm_case').value);
      D.events.push({ id: uid(), title: `Last date: ${x[1]}${k ? ' (' + k.code + ')' : ''}`, date: r.last, time: '', type: 'Filing deadline', member: '', note: `${x[4]}. Counted from ${fd(from)}.`, case_id: k ? k.id : '', created: new Date().toISOString() });
      await saveD('events'); toast('Added to the Diary as a filing deadline.'); };
  };
}

/* ---------- hearing brief: one page for the court day ---------- */
async function hearingBrief(cs) {
  const cl = clientById(cs.client_id) || {}; const P = D.practice || {}; const t0 = todayISO();
  const hs = D.hearings.filter(h => h.case_id === cs.id).sort((a, b) => a.date.localeCompare(b.date));
  const next = hs.find(h => !h.done && h.date >= t0) || hs.filter(h => !h.done).pop();
  const past = hs.filter(h => h.done).slice(-5).reverse();
  const docs = D.documents.filter(d => d.case_id === cs.id).sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 8);
  const work = (cs.work || []).filter(w => w.status !== 'Done');
  const who = id => (teamAll().find(x => x.id === id) || {}).name || '';
  const e = esc; const row = (k, v) => v ? `<tr><th>${k}</th><td>${v}</td></tr>` : '';
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>@page{size:A4;margin:14mm}body{font:11.5pt "Segoe UI",Arial,sans-serif;color:#1F2933}h1{font-size:17pt;margin:0;color:#0F2A44}.sub{color:#6B7684;font-size:10pt}.hd{display:flex;justify-content:space-between;border-bottom:3px solid #B08D57;padding-bottom:6px;margin-bottom:10px}
    h2{font-size:12pt;color:#0F2A44;border-bottom:1px solid #E6E0D4;padding-bottom:3px;margin:14px 0 6px}table{width:100%;border-collapse:collapse}th{text-align:left;width:32%;color:#6B7684;font-weight:600;padding:3px 6px;vertical-align:top}td{padding:3px 6px;vertical-align:top}.box{border:1.5px solid #B08D57;background:#FBF5E8;border-radius:6px;padding:8px 10px}.lines div{border-bottom:1px solid #ccc;height:22px}.t2 td,.t2 th{border-bottom:1px solid #eee;font-size:10pt}.t2 th{width:auto}.foot{margin-top:14px;font-size:8.5pt;color:#888;text-align:center}</style></head><body>
    <div class="hd"><div><div class="sub">HEARING BRIEF · ${e(P.firm || P.advocate || 'Mitakshara')}</div><h1>${e(caseTitle(cs))}</h1><div class="sub">${e(cs.code)}${cs.case_no ? ' · ' + e(cs.case_type || 'Case') + ' No. ' + e(cs.case_no) + (cs.case_year ? '/' + e(cs.case_year) : '') : ''}${cs.cnr ? ' · CNR ' + e(cs.cnr) : ''}</div></div><div class="sub" style="text-align:right">Printed ${e(fd(t0))}</div></div>
    ${next ? `<div class="box"><b>Next hearing: ${e(fdd(next.date))}</b>${next.purpose ? ' · ' + e(next.purpose) : ''}${next.item_no ? ' · Item ' + e(next.item_no) : ''}${(next.assigned || []).length ? ' · Attending: ' + e((next.assigned || []).map(who).filter(Boolean).join(', ')) : ''}</div>` : '<div class="box">No next date fixed.</div>'}
    <h2>Case</h2><table>${row('Court', e(courtOf(cs)))}${row('Judge', e(cs.judge || ''))}${row('Stage', e(cs.stage || ''))}${row('Our client', e(cl.name || '') + (cs.our_side ? ' (' + e(cs.our_side) + ')' : ''))}${row('Client mobile', e(cl.mobile || ''))}${row('Other side', e(cs.opposite_party || ''))}${row('Other side\'s advocate', e(cs.opp_advocate || ''))}${row('Filed on', cs.filing_date ? e(fd(cs.filing_date)) : '')}</table>
    ${cs.notes ? `<h2>Notes</h2><div>${e(cs.notes).replace(/\n/g, '<br>')}</div>` : ''}
    <h2>Last hearings</h2>${past.length ? `<table class="t2"><tr><th>Date</th><th>What happened</th><th>Note</th></tr>${past.map(h => `<tr><td>${e(fd(h.date))}</td><td>${e(h.outcome || '')}${h.adj_reason ? ' (' + e(h.adj_reason) + ')' : ''}</td><td>${e(h.note || '')}</td></tr>`).join('')}</table>` : '<div class="sub">None recorded yet.</div>'}
    ${next && (next.checklist || []).length ? `<h2>Checklist for the next date</h2><table class="t2">${next.checklist.map(c => `<tr><td>${c.status === 'ready' ? '☑' : c.status === 'notrequired' ? '–' : '☐'} ${e(c.item || c.name || '')}</td><td>${e(c.status === 'ready' ? 'Ready' : c.status === 'notrequired' ? 'Not required' : 'Pending')}</td></tr>`).join('')}</table>` : ''}
    ${work.length ? `<h2>Court work pending</h2><table class="t2">${work.map(w => `<tr><td>☐ ${e(w.type)}: ${e(w.title || '')}</td><td>${w.due ? 'By ' + e(fd(w.due)) : ''}${w.assigned ? ' · ' + e(who(w.assigned)) : ''}</td></tr>`).join('')}</table>` : ''}
    ${docs.length ? `<h2>Key papers</h2><table class="t2">${docs.map(d => `<tr><td>${e(d.name)}</td><td>${d.date ? e(fd(d.date)) : ''}</td><td>${e(d.status || '')}</td></tr>`).join('')}</table>` : ''}
    <h2>Points for today</h2><div class="lines">${'<div></div>'.repeat(7)}</div>
    <div class="foot">Prepared with Mitakshara · Confidential: for the advocate's use only</div></body></html>`;
  try { const r = await call('makePdf', { html, filename: `Hearing brief ${cs.code}`, mode: 'preview' }); openViewer([{ ...r.preview, title: 'Hearing brief · ' + cs.code }]); } catch (err) { toast(err.message); }
}

/* ---------- court work (munshi) tracker on each case ---------- */
const WORK_TYPES = ['Filing', 'Certified copy', 'Service of summons / notice', 'Process fee', 'Inspection of file', 'Copy of order', 'Deposit in court', 'Other'];
function workModal(cs, w, done) {
  w = w || { type: 'Certified copy', status: 'To do', assigned: cs.lead || 'me' };
  const m = modal(`<h2>${w.id ? 'Court work' : 'Add court work'}</h2><div class="grid g2"><div><label>Type</label><select id="wk_type">${opts(WORK_TYPES, w.type)}</select></div><div><label>Status</label><select id="wk_st">${opts(['To do', 'Applied', 'Done'], w.status)}</select></div>
    <div class="span2"><label>What exactly</label><input id="wk_title" value="${esc(w.title || '')}" placeholder="e.g. Copy of order dated 10/01/2027"></div>
    <div><label>Applied / started on</label><input id="wk_ap" type="date" value="${esc(w.applied || '')}"></div><div><label>Due / expected by</label><input id="wk_due" type="date" value="${esc(w.due || '')}"></div>
    <div><label>Who will do it</label><select id="wk_who">${teamAll().map(x => `<option value="${x.id}" ${x.id === w.assigned ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div><div><label>Done on</label><input id="wk_done" type="date" value="${esc(w.done_on || '')}"></div>
    <div class="span2"><label>Note</label><input id="wk_note" value="${esc(w.note || '')}"></div></div>
    <div class="flex between mt14">${w.id ? '<button class="btn ghost" id="wk_del">Delete</button>' : '<span></span>'}<button class="btn" id="wk_go">Save</button></div>`);
  m.querySelector('#wk_st').onchange = e => { if (e.target.value === 'Done' && !$('#wk_done').value) $('#wk_done').value = todayISO(); };
  m.querySelector('#wk_go').onclick = async () => {
    const o = { ...w, type: $('#wk_type').value, status: $('#wk_st').value, title: $('#wk_title').value.trim(), applied: $('#wk_ap').value, due: $('#wk_due').value, assigned: $('#wk_who').value, done_on: $('#wk_st').value === 'Done' ? ($('#wk_done').value || todayISO()) : '', note: $('#wk_note').value.trim() };
    cs.work = cs.work || []; if (o.id) cs.work[cs.work.findIndex(x => x.id === o.id)] = o; else cs.work.push({ ...o, id: uid(), created: new Date().toISOString() });
    await saveD('cases'); m.close(); toast('Saved.'); done && done();
  };
  if (w.id) m.querySelector('#wk_del').onclick = async () => { cs.work = cs.work.filter(x => x.id !== w.id); await saveD('cases'); m.close(); done && done(); };
}
function workCard(cs) {
  const el = document.createElement('div'); el.className = 'card mt14'; el.id = 'kd_work';
  const draw = () => { const list = [...(cs.work || [])].sort((a, b) => (a.status === 'Done') - (b.status === 'Done') || (a.due || '9').localeCompare(b.due || '9')); const t0 = todayISO(); const who = id => (teamAll().find(x => x.id === id) || {}).name || '';
    el.innerHTML = `<div class="flex between"><h2 class="nomb">Court work (munshi)</h2><button class="btn ghost sm" id="wk_add">+ Add</button></div><div class="small muted">Filings, certified copies, service of notice, process fee: who is doing it and by when.</div>
      ${list.length ? `<table class="tbl mt8"><tbody>${list.map(w => `<tr class="click" data-wk="${w.id}"><td><span class="tag ${w.status === 'Done' ? 'ok' : w.due && w.due < t0 ? 'bad' : w.status === 'Applied' ? 'warn' : 'grey'}">${esc(w.status === 'Done' ? 'Done' : w.due && w.due < t0 ? 'Late' : w.status)}</span></td><td><b>${esc(w.type)}</b>${w.title ? ' · ' + esc(w.title) : ''}</td><td class="small">${w.due ? 'By ' + fd(w.due) : ''}${w.assigned ? ' · ' + esc(who(w.assigned)) : ''}</td>
        <td>${w.status !== 'Done' ? `<button class="btn ghost sm" data-wkdone="${w.id}">Mark done</button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<div class="small muted mt8">Nothing added yet.</div>'}`;
    el.querySelector('#wk_add').onclick = () => workModal(cs, null, draw);
    el.querySelectorAll('[data-wk]').forEach(r => r.onclick = e => { if (e.target.dataset.wkdone) return; workModal(cs, cs.work.find(x => x.id === r.dataset.wk), draw); });
    el.querySelectorAll('[data-wkdone]').forEach(b => b.onclick = async () => { const w = cs.work.find(x => x.id === b.dataset.wkdone); w.status = 'Done'; w.done_on = todayISO(); await saveD('cases'); toast('Marked done.'); draw(); });
  };
  draw(); return el;
}
const _kd7 = caseDetail;
caseDetail = function (id) {
  const r = _kd7(id); const cs = caseById(id); if (!cs) return r;
  const bar = $('#page .top .flex');
  if (bar && !$('#kd_brief')) { const b = document.createElement('button'); b.className = 'btn ghost'; b.id = 'kd_brief'; b.textContent = 'Hearing brief'; b.title = 'One page for the court day: next date, last hearings, checklist and papers'; b.onclick = () => hearingBrief(cs); bar.prepend(b);
    const l = document.createElement('button'); l.className = 'btn ghost'; l.id = 'kd_limit'; l.textContent = 'Limitation'; l.onclick = () => { S.calc = { ...S.calc, tab: 'Limitation', lmCase: cs.id }; S.tab = 'Calculators'; shellView(); }; bar.prepend(l); }
  const pg = $('#page'); if (pg && !$('#kd_work')) { const det = [...$$('#page .card h2')].find(h => /Case details/.test(h.textContent)); const host = det ? det.closest('.card') : null; const card = workCard(cs); if (host && host.parentNode) host.parentNode.insertBefore(card, host.nextSibling); else pg.appendChild(card); }
  return r;
};
/* pending court work shows in the bell and on Today */
const _att7 = attention;
attention = function () {
  const out = _att7(); if (typeof D === 'undefined' || !D.loaded) return out; const t0 = todayISO(), soon = addDays(t0, 3);
  const n = (D.cases || []).reduce((s, k) => s + (k.work || []).filter(w => w.status !== 'Done' && w.due && w.due <= soon).length, 0);
  if (n) out.push({ n, t: 'court work item' + (n === 1 ? '' : 's') + ' due or late', go: () => { S.tab = 'Today'; } });
  return out;
};
if (PAGES.Today) { const _today7 = PAGES.Today; PAGES.Today = async (...a) => { const r = await _today7(...a); const t0 = todayISO(), soon = addDays(t0, 3);
  const items = []; (D.cases || []).forEach(k => (k.work || []).forEach(w => { if (w.status !== 'Done' && w.due && w.due <= soon) items.push({ k, w }); }));
  if (items.length && $('#page') && !$('#t_work')) { const c = document.createElement('div'); c.className = 'card mt14'; c.id = 't_work'; items.sort((a, b) => a.w.due.localeCompare(b.w.due));
    c.innerHTML = `<h2>Court work due</h2>${items.map(({ k, w }) => `<div class="row click" data-twk="${k.id}"><span><b>${esc(w.type)}</b>${w.title ? ' · ' + esc(w.title) : ''} <span class="small muted">${esc(k.code)}</span></span><span class="tag ${w.due < t0 ? 'bad' : 'warn'}">${w.due < t0 ? 'Late · ' : ''}${fd(w.due)}</span></div>`).join('')}`;
    $('#page').appendChild(c); c.querySelectorAll('[data-twk]').forEach(r => r.onclick = () => { S.tab = 'Cases'; S.kv = { mode: 'detail', id: r.dataset.twk, tab: 'Overview' }; shellView(); }); }
  return r; }; }

/* ---------- conflict of interest ---------- */
const cnorm = s => String(s || '').toLowerCase().replace(/\b(m\/s|mr|mrs|ms|smt|shri|sh|dr|adv|the|ltd|limited|pvt|private|co|and|&)\b\.?/g, ' ').replace(/[^a-z0-9\u0900-\u097f]+/g, ' ').trim().replace(/\s+/g, ' ');
const nameHit = (a, b) => { const x = cnorm(a), y = cnorm(b); if (!x || !y) return false; if (x === y) return true; const xs = x.split(' '), ys = y.split(' '); if (xs.length >= 2 && ys.length >= 2) { const common = xs.filter(w => w.length > 2 && ys.includes(w)); return common.length >= 2; } return false; };
const splitParties = s => String(s || '').split(/,|;|\band\b|&|\n/i).map(x => x.trim()).filter(x => x.length > 2);
function conflictHits(name, { clientId } = {}) {
  const out = [];
  (D.cases || []).forEach(k => { if (k.client_id === clientId) return; splitParties(k.opposite_party).forEach(p => { if (nameHit(p, name)) { const c = clientById(k.client_id); out.push(`Possible conflict: <b>${esc(name)}</b> looks like the other side (${esc(p)}) in case <b>${esc(k.code)}</b> for your client <b>${esc(c ? c.name : '')}</b>.`); } }); });
  return out;
}
function caseConflicts(o, id) {
  const out = []; const me = clientById(o.client_id);
  splitParties(o.opposite_party).forEach(p => (D.clients || []).forEach(c => { if (c.id !== o.client_id && nameHit(p, c.name)) out.push(`The other side, <b>${esc(p)}</b>, looks like your client <b>${esc(c.name)}</b> (${esc(c.code || '')}).`); }));
  if (me) (D.cases || []).forEach(k => { if (k.id === id || k.client_id === me.id) return; splitParties(k.opposite_party).forEach(q => { if (nameHit(q, me.name)) { const c = clientById(k.client_id); out.push(`Your client <b>${esc(me.name)}</b> is the other side in case <b>${esc(k.code)}</b> for <b>${esc(c ? c.name : '')}</b>.`); } }); });
  return [...new Set(out)];
}

/* ---------- spoken note → outcome, next date, purpose ---------- */
const SPOKEN_MONTHS = { jan: 1, january: 1, 'जनवरी': 1, feb: 2, february: 2, 'फरवरी': 2, mar: 3, march: 3, 'मार्च': 3, apr: 4, april: 4, 'अप्रैल': 4, may: 5, 'मई': 5, jun: 6, june: 6, 'जून': 6, jul: 7, july: 7, 'जुलाई': 7, aug: 8, august: 8, 'अगस्त': 8, sep: 9, sept: 9, september: 9, 'सितंबर': 9, 'सितम्बर': 9, oct: 10, october: 10, 'अक्टूबर': 10, nov: 11, november: 11, 'नवंबर': 11, 'नवम्बर': 11, dec: 12, december: 12, 'दिसंबर': 12, 'दिसम्बर': 12 };
function parseSpokenOutcome(text, hearingDate) {
  const t = String(text || '').replace(/[०-९]/g, d => '०१२३४५६७८९'.indexOf(d)).toLowerCase(); const out = {};
  const mk = (d, m, y) => { if (!y) { const base = new Date(hearingDate + 'T00:00:00'); y = base.getFullYear(); if (new Date(y, m - 1, d) <= base) y++; } if (y < 100) y += 2000; const dt = new Date(y, m - 1, d); return dt.getMonth() === m - 1 ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : ''; };
  let m1 = t.match(/(?:next date|next hearing|अगली तारीख|अगली पेशी|पेशी|date)\D{0,12}(\d{1,2})[\/.\-](\d{1,2})(?:[\/.\-](\d{2,4}))?/);
  if (m1) out.next_date = mk(+m1[1], +m1[2], m1[3] ? +m1[3] : 0);
  if (!out.next_date) { const re = new RegExp(`(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:of\\s*)?(${Object.keys(SPOKEN_MONTHS).join('|')})\\w*\\.?,?\\s*(\\d{4})?`); const m2 = t.match(re); if (m2) out.next_date = mk(+m2[1], SPOKEN_MONTHS[m2[2]], m2[3] ? +m2[3] : 0); }
  if (!out.next_date) { const m3 = t.match(/(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/); if (m3) out.next_date = mk(+m3[1], +m3[2], +m3[3]); }
  const P = [['Evidence', /evidence|साक्ष्य|गवाही|witness/], ['Arguments', /argument|बहस/], ['Final arguments', /final argument|अंतिम बहस/], ['Order', /for order|आदेश/], ['Judgment', /judgment|निर्णय|फैसला/], ['Reply', /reply|जवाब/], ['Framing of issues', /issues|विवाद्यक/], ['Written statement', /written statement|लिखित कथन/], ['Appearance', /appearance|हाजिरी/]];
  const after = out.next_date ? t.slice(t.search(/next date|next hearing|अगली|पेशी|\d{1,2}[\/.\-]\d/) || 0) : t;
  for (const [p, re] of P) if (re.test(after)) { out.purpose = p; break; }
  const O = [['Adjourned', /adjourn|स्थगित|तारीख बढ़|next date/], ['Disposed', /disposed|निस्तारित/], ['Allowed', /allowed|स्वीकार/], ['Dismissed', /dismissed|खारिज/]];
  for (const [o, re] of O) if (re.test(t)) { out.outcome = (L('hearing_outcomes') || []).find(x => x.toLowerCase().startsWith(o.toLowerCase())) || o; break; }
  return out;
}

/* ---------- fee per appearance → bill lines ---------- */
function appearanceButton(addLine, ctx, current) {
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn ghost sm'; btn.id = 'i_appear'; btn.textContent = '+ Add appearances not billed';
  const host = $('#i_addl'); if (!host) return; host.insertAdjacentElement('afterend', btn);
  btn.onclick = () => {
    const { client, case: kid } = ctx(); if (!client) return toast('Choose the client first.');
    const used = new Set(current().map(l => l.hearing_id).filter(Boolean));
    const list = D.hearings.filter(h => h.done && h.fee > 0 && !h.billed && !used.has(h.id) && (caseById(h.case_id) || {}).client_id === client && (!kid || h.case_id === kid)).sort((a, b) => a.date.localeCompare(b.date));
    if (!list.length) return toast('No appearances with a fee waiting to be billed for this client.');
    const m = modal(`<h2>Appearances not billed</h2><div class="small muted">Fees entered after each hearing. Tick the ones to add to this bill.</div><table class="tbl mt8"><tbody>${list.map(h => { const k = caseById(h.case_id); return `<tr><td><input type="checkbox" data-ap="${h.id}" checked></td><td>${fd(h.date)}</td><td>${esc(k.code)} · ${esc(h.outcome || '')}</td><td class="r">${inr(h.fee)}</td></tr>`; }).join('')}</tbody></table><div class="flex end mt14"><button class="btn" id="ap_go">Add to bill</button></div>`);
    m.querySelector('#ap_go').onclick = () => { m.querySelectorAll('[data-ap]:checked').forEach(c => { const h = D.hearings.find(x => x.id === c.dataset.ap); const k = caseById(h.case_id);
      addLine({ desc: `Professional fee for appearance on ${fd(h.date)}${h.outcome ? ' (' + h.outcome + ')' : ''}`, ref: k.case_no ? `${k.case_no}${k.case_year ? '/' + k.case_year : ''}` : k.code, kind: 'fee', amount: String(h.fee), hearing_id: h.id }); });
      $$('#i_lines .lrow').forEach(r => { const a = r.querySelector('.l_amt'); if (a && !a.value.trim() && $$('#i_lines .lrow').length > 1) r.querySelector('.l_rm').click(); }); m.close(); toast('Added. Lines are linked to the hearings.'); };
  };
}

/* ---------- Hindi: Kruti Dev converter in Drafting ---------- */
function krutiModal() {
  const m = modal(`<h2>Kruti Dev to Unicode Hindi</h2><div class="small muted">Old files typed in Kruti Dev show as English letters (like "U;k;ky;") when the font is missing. Paste that text here to get proper Hindi (न्यायालय) that works in Word, WhatsApp and email.</div>
    <div class="grid g2 mt14"><div><label>Kruti Dev text</label><textarea id="kr_in" rows="12" placeholder="e.g. ekuuh; U;k;ky;"></textarea></div><div><label>Unicode Hindi</label><textarea id="kr_out" rows="12" class="hindi" readonly></textarea></div></div>
    <div class="flex end mt14"><button class="btn ghost" id="kr_copy">Copy Hindi</button></div>`);
  m.querySelector('.card').classList.add('mwide');
  const go = () => { $('#kr_out').value = KRUTI.convert($('#kr_in').value); }; $('#kr_in').oninput = go;
  $('#kr_copy').onclick = () => navigator.clipboard.writeText($('#kr_out').value).then(() => toast('Copied. Paste it in your draft.'));
}
(() => { const prev = PAGES.Drafting; PAGES.Drafting = async (...a) => { const r = await prev(...a); const bar = $('#dt_up') && $('#dt_up').parentNode; if (bar && !$('#dt_kruti')) { const b = document.createElement('button'); b.className = 'btn ghost'; b.id = 'dt_kruti'; b.title = 'Convert old Kruti Dev Hindi text to Unicode'; b.textContent = 'Kruti Dev → Hindi'; b.onclick = krutiModal; bar.appendChild(b); } return r; }; })();

/* ---------- phone view: read-only Diary on the phone over the same Wi-Fi ---------- */
async function phoneView() {
  const st = await call('phoneStatus');
  const m = modal(`<h2>Phone view</h2><div class="small muted">See your Diary, today's hearings and case list on your phone. Read-only. Works only on the same Wi-Fi as this computer, and stops by itself after 60 minutes or when Mitakshara locks.</div><div id="pv_body" class="mt14"></div>`);
  const draw = s => {
    const b = m.querySelector('#pv_body');
    if (!s.on) { b.innerHTML = `<ol class="tight small"><li>Connect your phone to the same Wi-Fi as this computer.</li><li>Press <b>Start phone view</b>. If Windows asks, allow Mitakshara on <b>Private networks</b> only.</li><li>Scan the code with the phone camera.</li></ol><div class="flex end mt14"><button class="btn" id="pv_on">Start phone view</button></div>`;
      b.querySelector('#pv_on').onclick = async () => { try { draw(await call('phoneStart')); } catch (e) { toast(e.message); } }; return; }
    b.innerHTML = `<div class="pvqr">${qrSvg(s.url, 5)}</div><div class="small mt8 c">Or type this in the phone browser:<br><b class="mono">${esc(s.url)}</b></div><div class="small muted c mt8">On until ${new Date(s.until).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}. Anyone with this code on your Wi-Fi can see the diary, so do not share it.</div>
      <div class="flex end mt14"><button class="btn ghost" id="pv_off">Stop phone view</button></div>`;
    b.querySelector('#pv_off').onclick = async () => { await call('phoneStop'); draw({ on: false }); toast('Phone view stopped.'); };
  };
  draw(st);
}
(() => { const prev = PAGES.Diary; PAGES.Diary = async (...a) => { const r = await prev(...a); const bar = $('#dy_ev') && $('#dy_ev').parentNode; if (bar && !$('#dy_phone')) { const b = document.createElement('button'); b.className = 'btn ghost'; b.id = 'dy_phone'; b.innerHTML = '📱 Phone view'; b.title = 'See this diary on your phone'; b.onclick = phoneView; bar.insertBefore(b, bar.firstChild); } return r; }; })();
window.mk.onLocked(() => { D.fixed_fees = null; D.stamp_rates = null; });

/* ---------- help topics for the new tools ---------- */
HELP.push(
  { p: 'Calculators', t: 'Work out the court fee', k: 'court fee ad valorem plaint value state', steps: [{ go: goTab('Calculators', () => { S.calc.tab = 'Court fee'; }), s: '#cf_state', x: 'Choose the State or UT and type the value. Mitakshara shows the fee with each step and the Act it comes from.' }] },
  { p: 'Calculators', t: 'Stamp duty and registration fee', k: 'stamp duty registration sale deed', steps: [{ go: goTab('Calculators', () => { S.calc.tab = 'Stamp duty'; }), s: '#sd_state', x: 'Choose the State and document. Save the rates your Sub-Registrar uses; they stay for next time.' }] },
  { p: 'Calculators', t: 'Find the last date (limitation)', k: 'limitation last date appeal deadline days', steps: [{ go: goTab('Calculators', () => { S.calc.tab = 'Limitation'; }), s: '#lm_q', x: 'Search what you want to file, enter the order date (and copy dates), then Add to Diary.' }] },
  { p: 'Cases', t: 'Print a hearing brief', k: 'brief hearing print one page court day', steps: [{ go: goTab('Cases', () => { S.kv = { mode: 'list' }; }), s: '#k_tbl', x: 'Open a case and press Hearing brief: next date, last hearings, checklist, court work and papers on one page.' }] },
  { p: 'Cases', t: 'Track court work (munshi)', k: 'munshi clerk certified copy filing service notice process fee', steps: [{ go: goTab('Cases', () => { S.kv = { mode: 'list' }; }), s: '#k_tbl', x: 'Open a case. In Court work, add filings, certified copies or service of notice with who does it and by when. Due items show on Today.' }] },
  { p: 'Diary', t: 'See the diary on my phone', k: 'phone mobile diary wifi', steps: [{ go: goTab('Diary'), s: '#dy_phone', x: 'Start Phone view and scan the code with your phone on the same Wi-Fi. It is read-only and stops after an hour.' }] },
  { p: 'Drafting', t: 'Convert Kruti Dev Hindi to Unicode', k: 'kruti dev hindi unicode font convert', steps: [{ go: goTab('Drafting', () => { S.dv = { mode: 'list', tab: 'Templates', q: '', cat: '' }; }), s: '#dt_kruti', x: 'Paste old Kruti Dev text; you get proper Hindi to copy into your draft.' }] },
  { p: 'Accounts', t: 'Bill the fee for each appearance', k: 'appearance fee hearing bill', steps: [{ go: goTab('Accounts', () => { S.av = { tab: 'Overview' }; }), s: '#ac_new', x: 'Enter the fee when recording a hearing. In a new bill press "Add appearances not billed" to add them as lines.' }] },
);

/* ---------- Hindi templates (Devanagari, Unicode) ---------- */
TEMPLATES.push(
  { id: 'hi-vakalatnama', name: 'वकालतनामा (हिन्दी)', cat: 'हिन्दी प्रारूप', fields: [],
    body: `# न्यायालय {{court}}, {{court_place}}
# {{case_type}} संख्या {{case_no}}/{{case_year}}
{{case_title}}

# वकालतनामा

मैं/हम, {{client_name}} {{client_relation}} {{client_parent}}, उम्र लगभग {{client_age}} वर्ष, निवासी {{client_address}}, उपरोक्त मामले में {{our_side}}, श्री {{adv_name}}, अधिवक्ता (नामांकन संख्या {{adv_enrolment}}) को उपरोक्त मामले में तथा उससे संबंधित सभी कार्यवाहियों, प्रार्थना पत्रों, अपील, निगरानी एवं निष्पादन में मेरी/हमारी ओर से उपस्थित होने, पैरवी करने एवं कार्य करने हेतु नियुक्त करता/करती हूँ/करते हैं।

उक्त अधिवक्ता द्वारा इस अधिकार के अंतर्गत किए गए सभी कार्य मुझे/हमें स्वीकार होंगे।

स्थान: {{place}}
दिनांक: {{today}}

({{our_side}} के हस्ताक्षर)                              स्वीकार
{{client_name}}                                          {{adv_name}}, अधिवक्ता
                                                         {{adv_address}} · {{adv_phone}}` },
  { id: 'hi-affidavit', name: 'शपथ पत्र (हिन्दी)', cat: 'हिन्दी प्रारूप', fields: [['facts', 'शपथ पत्र के तथ्य (हर पंक्ति एक बिंदु)', '']],
    body: `# न्यायालय {{court}}, {{court_place}}
# {{case_type}} संख्या {{case_no}}/{{case_year}}
{{case_title}}

# शपथ पत्र

मैं, {{client_name}} {{client_relation}} {{client_parent}}, उम्र लगभग {{client_age}} वर्ष, निवासी {{client_address}}, शपथपूर्वक निम्न कथन करता/करती हूँ:

1. यह कि मैं उपरोक्त मामले में {{our_side}} हूँ तथा मामले के तथ्यों से भली-भाँति परिचित हूँ।
{{facts_numbered}}

# सत्यापन
मैं, उपरोक्त शपथकर्ता, सत्यापित करता/करती हूँ कि इस शपथ पत्र के उपरोक्त सभी कथन मेरी व्यक्तिगत जानकारी एवं विश्वास के अनुसार सत्य एवं सही हैं, इसमें कोई तथ्य छिपाया नहीं गया है।

स्थान: {{place}}
दिनांक: {{today}}
                                                         शपथकर्ता
                                                         {{client_name}}` },
  { id: 'hi-bail', name: 'जमानत प्रार्थना पत्र, धारा 483 बीएनएसएस (हिन्दी)', cat: 'हिन्दी प्रारूप', fields: [['fir_no', 'प्राथमिकी संख्या एवं वर्ष', ''], ['police_station', 'थाना', ''], ['sections', 'धाराएँ', ''], ['custody_since', 'हिरासत में कब से', ''], ['grounds', 'जमानत के आधार (हर पंक्ति एक बिंदु)', 'प्रार्थी निर्दोष है एवं उसे झूठा फंसाया गया है।\nप्रार्थी स्थायी निवासी है, उसके फरार होने की कोई संभावना नहीं है।\nअनुसंधान पूर्ण हो चुका है, प्रार्थी को अब हिरासत में रखने की आवश्यकता नहीं है।']],
    body: `# न्यायालय {{court}}, {{court_place}}
# जमानत प्रार्थना पत्र अंतर्गत धारा 483 भारतीय नागरिक सुरक्षा संहिता, 2023
{{client_name}} {{client_relation}} {{client_parent}}, निवासी {{client_address}}                    ...प्रार्थी/अभियुक्त
# बनाम
राज्य                                                    ...प्रत्यर्थी
प्राथमिकी संख्या {{fir_no}}, थाना {{police_station}}, धाराएँ {{sections}}

माननीय महोदय,
प्रार्थी की ओर से निवेदन है कि:

1. यह कि प्रार्थी {{custody_since}} से न्यायिक अभिरक्षा में है।
{{grounds_numbered}}

अतः माननीय न्यायालय से प्रार्थना है कि प्रार्थी को उचित जमानत एवं मुचलके पर रिहा किए जाने का आदेश पारित करने की कृपा करें।

स्थान: {{place}}
दिनांक: {{today}}
                                                         प्रार्थी
                                                         द्वारा अधिवक्ता
                                                         {{adv_name}}` },
  { id: 'hi-delay', name: 'विलम्ब क्षमा प्रार्थना पत्र, धारा 5 परिसीमा अधिनियम (हिन्दी)', cat: 'हिन्दी प्रारूप', fields: [['order_date', 'आदेश/निर्णय दिनांक', ''], ['delay_days', 'विलम्ब (दिन)', ''], ['reason', 'विलम्ब का कारण', 'प्रार्थी गंभीर रूप से बीमार था एवं चिकित्सक की सलाह पर विश्राम पर था']],
    body: `# न्यायालय {{court}}, {{court_place}}
{{case_title}}

# प्रार्थना पत्र अंतर्गत धारा 5 परिसीमा अधिनियम, 1963

माननीय महोदय,
प्रार्थी की ओर से निवेदन है कि:

1. यह कि दिनांक {{order_date}} के आदेश/निर्णय के विरुद्ध यह अपील/प्रार्थना पत्र प्रस्तुत किया जा रहा है।
2. यह कि इसके प्रस्तुत करने में {{delay_days}} दिन का विलम्ब हुआ है।
3. यह कि विलम्ब का कारण यह है कि {{reason}}। विलम्ब जानबूझकर नहीं हुआ है।
4. यह कि विलम्ब क्षमा न होने पर प्रार्थी को अपूरणीय क्षति होगी।

अतः प्रार्थना है कि विलम्ब क्षमा कर अपील/प्रार्थना पत्र को गुणावगुण पर सुना जावे।

स्थान: {{place}}
दिनांक: {{today}}
                                                         प्रार्थी
                                                         द्वारा अधिवक्ता {{adv_name}}` },
  { id: 'hi-notice', name: 'विधिक सूचना पत्र (हिन्दी)', cat: 'हिन्दी प्रारूप', fields: [['to_name', 'सूचना किसे (नाम एवं पता)', ''], ['facts', 'तथ्य (हर पंक्ति एक बिंदु)', ''], ['demand', 'माँग', ''], ['days', 'कितने दिनों में', '15']],
    body: `# विधिक सूचना पत्र
प्रेषक: {{adv_name}}, अधिवक्ता, {{adv_address}}
प्रति: {{to_name}}

दिनांक: {{today}}

महोदय,
मेरे मुवक्किल {{client_name}} {{client_relation}} {{client_parent}}, निवासी {{client_address}} के निर्देशानुसार आपको यह सूचना दी जाती है कि:

{{facts_numbered}}

अतः आपको सूचित किया जाता है कि इस सूचना की प्राप्ति के {{days}} दिनों के भीतर {{demand}}, अन्यथा मेरे मुवक्किल आपके विरुद्ध उचित विधिक कार्यवाही करने को बाध्य होंगे, जिसके समस्त खर्च एवं परिणाम के लिए आप स्वयं उत्तरदायी होंगे।

                                                         {{adv_name}}
                                                         अधिवक्ता` },
);
