'use strict';
/* Small helpers used on every page: Go to top, AI assistants (open in the browser), Settings order,
   and Help & tour: search "what do you want to do?", topics for the page you are on, and a guided walk-through. */

/* ---------------- Go to top ---------------- */
(() => {
  const b = document.createElement('button'); b.id = 'gotop'; b.className = 'gotop'; b.title = 'Go to top (Home key)'; b.setAttribute('aria-label', 'Go to top');
  b.innerHTML = svg('<path d="M12 19V5M6 11l6-6 6 6"/>', 20);
  document.body.appendChild(b);
  const sync = () => b.classList.toggle('show', !!document.querySelector('.shell') && window.scrollY > 320);
  window.addEventListener('scroll', sync, { passive: true }); setInterval(sync, 1000);
  b.onclick = () => window.scrollTo({ top: 0, behavior: 'smooth' });
})();

/* ---------------- AI assistants that open in the browser ---------------- */
const DEFAULT_AI_SITES = [
  { id: 'chatgpt', name: 'ChatGPT', url: 'https://chatgpt.com/', on: true },
  { id: 'claude', name: 'Claude', url: 'https://claude.ai/new', on: true },
  { id: 'gemini', name: 'Google Gemini', url: 'https://gemini.google.com/app', on: true },
  { id: 'copilot', name: 'Microsoft Copilot', url: 'https://copilot.microsoft.com/', on: true },
  { id: 'perplexity', name: 'Perplexity', url: 'https://www.perplexity.ai/', on: true },
  { id: 'metaai', name: 'Meta AI', url: 'https://www.meta.ai/', on: true },
  { id: 'grok', name: 'Grok', url: 'https://grok.com/', on: true },
  { id: 'deepseek', name: 'DeepSeek', url: 'https://chat.deepseek.com/', on: true },
];
async function aiSites() {
  if (!D.ai_sites) { const saved = await call('getData', { key: 'ai_sites' }); D.ai_sites = Array.isArray(saved) ? saved : DEFAULT_AI_SITES.map(x => ({ ...x })); }
  return D.ai_sites;
}
window.mk.onLocked(() => { D.ai_sites = null; });
/* copy the text, then open the chosen assistant in the browser; the lawyer pastes it there */
async function aiAskMenu(anchor, getText) {
  const list = (await aiSites()).filter(s => s.on);
  const items = list.map(s => ({ t: s.name, go: () => aiOpen(s, getText) }));
  items.push('-', { t: 'Add or change AI assistants…', go: () => { S.tab = 'Settings'; shellView(); setTimeout(() => $('#set_aisites')?.scrollIntoView({ behavior: 'smooth' }), 600); } });
  popMenu(anchor, items);
}
async function aiOpen(site, getText) {
  const go = async () => {
    let text = ''; try { text = getText ? await getText() : ''; } catch {}
    if (text) { try { await navigator.clipboard.writeText(text); } catch {} }
    call('openLink', { url: site.url }).catch(e => toast(e.message));
    toast(text ? `Text copied. In ${site.name}, press Ctrl+V to paste it.` : `Opening ${site.name}…`);
  };
  if (D.ai_warned) return go();
  const m = modal(`<h2>Open ${esc(site.name)}</h2><p>Mitakshara will copy the draft text and open ${esc(site.name)} in your browser. You paste it there yourself.</p>
    <div class="warnbox small">Client matters are confidential. Before pasting, remove names, mobile numbers and other details the AI does not need. Check every fact and citation the AI gives.</div>
    <div class="flex end mt14"><button class="btn ghost" data-x>Cancel</button><button class="btn" id="aio_go">Copy and open</button></div>`);
  m.querySelector('#aio_go').onclick = () => { D.ai_warned = true; m.close(); go(); };
}
function aiSitesCard() {
  const card = document.createElement('div'); card.className = 'card mt14'; card.id = 'set_aisites';
  const draw = async () => {
    const list = await aiSites();
    card.innerHTML = `<h2>AI assistants</h2><div class="muted small mb14">Shown in <b>Ask AI</b> in Drafting. Mitakshara copies your text and opens the assistant in your browser; nothing is sent by itself. Add any assistant you use.</div>
      <div class="aisites">${list.map((s, i) => `<div class="aisite ${s.on ? '' : 'off'}"><span class="aiic">${esc(s.name.slice(0, 1).toUpperCase())}</span><div class="grow"><b>${esc(s.name)}</b><div class="small muted">${esc(s.url)}</div></div>
        <label class="check"><input type="checkbox" data-aion="${i}" ${s.on ? 'checked' : ''}> Show</label><button class="btn ghost sm" data-aiopen="${i}">Open</button><button class="btn ghost sm" data-airm="${i}" title="Remove">Remove</button></div>`).join('')}</div>
      <div class="grid g3 mt14"><div><label>Name</label><input id="ais_name" placeholder="e.g. SCC Online AI"></div><div><label>Web address</label><input id="ais_url" placeholder="https://"></div><div><label>&nbsp;</label><button class="btn ghost wide" id="ais_add">Add assistant</button></div></div>
      <div class="flex end mt8"><button class="btn ghost sm" id="ais_reset">Restore the original list</button></div>`;
    const put = async () => { await call('setData', { key: 'ai_sites', value: D.ai_sites }); draw(); };
    card.querySelectorAll('[data-aion]').forEach(c => c.onchange = () => { D.ai_sites[+c.dataset.aion].on = c.checked; put(); });
    card.querySelectorAll('[data-airm]').forEach(b => b.onclick = () => { D.ai_sites.splice(+b.dataset.airm, 1); put(); toast('Removed.'); });
    card.querySelectorAll('[data-aiopen]').forEach(b => b.onclick = () => call('openLink', { url: D.ai_sites[+b.dataset.aiopen].url }).catch(e => toast(e.message)));
    card.querySelector('#ais_add').onclick = () => {
      const name = card.querySelector('#ais_name').value.trim(); let url = card.querySelector('#ais_url').value.trim();
      if (!name || !url) return toast('Type the name and the web address.');
      if (!/^https:\/\//i.test(url)) url = 'https://' + url.replace(/^\w+:\/\//, '');
      try { new URL(url); } catch { return toast('That web address does not look right.'); }
      if (D.ai_sites.some(x => x.name.toLowerCase() === name.toLowerCase())) return toast('Already in the list.');
      D.ai_sites.push({ id: 'my-' + uid(), name, url, on: true }); put(); toast('Added.');
    };
    card.querySelector('#ais_reset').onclick = () => { D.ai_sites = DEFAULT_AI_SITES.map(x => ({ ...x })); put(); toast('Original list restored.'); };
  };
  draw(); return card;
}
/* Settings: AI assistants and the dropdown lists go at the end */
(() => {
  const prev = PAGES.Settings;
  PAGES.Settings = async () => {
    await prev();
    const pg = $('#page'); if (!pg) return;
    pg.appendChild(aiSitesCard());
    const lists = $('#set_lists'), pin = $('#set_pin');
    if (lists) pg.appendChild(lists); if (pin) pg.appendChild(pin);
  };
})();

/* ---------------- Help & tour ---------------- */
const goTab = (tab, extra) => () => { S.tab = tab; if (extra) extra(); shellView(); };
const HELP = [
  // everywhere
  { p: '*', t: 'Find anything quickly', k: 'search find client case document bill ctrl k', steps: [{ s: '#tb_search', x: 'Click here or press Ctrl + K. Type a name, case number, CNR, bill number or document. Press Enter to open it.' }] },
  { p: '*', t: 'Add a client, case, bill or reminder from anywhere', k: 'new add create plus', steps: [{ s: '#tb_new', x: 'Click New. Choose what you want to add.' }] },
  { p: '*', t: 'See what needs attention', k: 'alerts bell overdue today hearing pending', steps: [{ s: '#tb_bell', x: 'The bell shows hearings today, outcomes not recorded, overdue bills and new law updates. Click a line to go there.' }] },
  { p: '*', t: 'Lock Mitakshara when you step away', k: 'lock password security leave', steps: [{ s: '#lockbtn', x: 'Click Lock or press Ctrl + L. Your password is needed to open it again. It also locks by itself after some minutes of no use.' }] },
  { p: '*', t: 'Make the left menu smaller', k: 'collapse menu sidebar space', steps: [{ s: '#side_toggle', x: 'Click to show only icons. Click again to show names.' }] },
  { p: '*', t: 'Full screen on or off', k: 'full screen fullscreen f11 window maximise size', steps: [{ s: '#tb_fs', x: 'This button at the top right switches full screen on and off. The F11 key does the same.' }, { go: goTab('Settings'), s: '#set_fs', x: 'Mitakshara opens in full screen. To open it in a normal window instead, untick this box.' }] },
  { p: '*', t: 'Install a new version', k: 'update new version upgrade', steps: [{ s: '#tb_upd', x: 'When a new version is ready, a gold Update button shows here (Mitakshara looks at every sign-in and every hour). One click: Mitakshara closes, installs quietly and opens again by itself, in about a minute. Your data stays as it is.' }, { go: goTab('Settings'), s: '#up_chk', x: 'You can also check yourself here, in Settings.' }] },
  // Today
  { p: 'Today', t: "See today's hearings and what is pending", k: 'today hearings pending work dashboard', steps: [{ go: goTab('Today'), s: '#page h1', x: 'Today shows your hearings, outcomes to record, bills due and new law updates. Click any line to open it.' }] },
  { p: 'Today', t: 'Plan tomorrow', k: 'tomorrow cause list next day plan', steps: [{ go: goTab('Diary'), s: '#dy_next', x: 'In Diary, move to the next day or week to see what is coming. Hearings show in colour by type.' }] },
  // Clients
  { p: 'Clients', t: 'Add a new client', k: 'client new add register', steps: [{ go: goTab('Clients', () => { S.cv = { mode: 'list' }; }), s: '#c_add', x: 'Click here to add a client. Type the PIN code and the city, district and state fill by themselves.' }] },
  { p: 'Clients', t: 'Find a client', k: 'search client name mobile', steps: [{ go: goTab('Clients', () => { S.cv = { mode: 'list' }; }), s: '#c_q', x: 'Type any part of the name, mobile number or client code. The list filters as you type.' }] },
  { p: 'Clients', t: 'See all documents of all clients', k: 'documents files papers scan', steps: [{ go: goTab('Clients', () => { S.cv = { mode: 'list' }; }), s: '#c_alldocs', x: 'Opens every document, with search and groups. Inside a client, use Add documents to drop files.' }] },
  // Cases
  { p: 'Cases', t: 'Start a new case from its CNR number', k: 'cnr ecourts fetch new case', steps: [{ go: goTab('Cases', () => { S.kv = { mode: 'list' }; }), s: '#k_add', x: 'Click New case.' }, { go: goTab('Cases', () => { S.kv = { mode: 'form' }; }), s: '#cnr_in', x: 'Type the 16-character CNR and press Fetch. Mitakshara asks before fetching and shows when it was last fetched. Then add your own details and save.' }] },
  { p: 'Cases', t: 'Update a case from eCourts', k: 'ecourts refresh update next date orders', steps: [{ go: goTab('Cases', () => { S.kv = { mode: 'list' }; }), s: '#k_tbl', x: 'Open the case. On the case page, press "Update from eCourts". You see what changed and choose what to take.' }] },
  { p: 'Cases', t: 'Find a case', k: 'search case number party court', steps: [{ go: goTab('Cases', () => { S.kv = { mode: 'list' }; }), s: '#k_q', x: 'Type a case number, party name, court or case code.' }] },
  { p: 'Cases', t: 'Record what happened at a hearing', k: 'outcome hearing result next date adjourned', steps: [{ go: goTab('Diary', () => { S.dy = { ...(S.dy || {}), view: 'nu' }; }), s: '[data-dview="nu"]', x: 'Hearings whose outcome is not written yet are listed here. Open one, write what happened and the next date.' }] },
  // Diary
  { p: 'Diary', t: 'Move between months and years', k: 'calendar month year next previous jump', steps: [{ go: goTab('Diary'), s: '#dy_prev', x: 'Previous and next. You can also press the Left and Right arrow keys, and T for today.' }, { s: '#dy_m', x: 'Pick any month and year here and jump straight there.' }] },
  { p: 'Diary', t: 'Change the view: month, week, year or agenda', k: 'view week month year agenda list', steps: [{ go: goTab('Diary'), s: '[data-dview]', x: 'Choose how you see your dates. Colours show hearings, deadlines, bills and holidays.' }] },
  { p: 'Diary', t: 'Add a reminder or event', k: 'reminder event add personal', steps: [{ go: goTab('Diary'), s: '#dy_ev', x: 'Add a reminder, meeting, holiday or deadline. It shows on the calendar.' }] },
  { p: 'Diary', t: 'See only one member or one court', k: 'filter member court junior', steps: [{ go: goTab('Diary'), s: '#dy_member', x: 'Show dates of one team member, or of one court.' }] },
  // Team
  { p: 'Team', t: 'Add a team member', k: 'junior staff clerk add member', steps: [{ go: goTab('Team'), s: '#tm_add', x: 'Add a junior, clerk or staff member. Type the PIN code and the address fills by itself. Only the last 4 digits of Aadhaar are kept.' }] },
  { p: 'Team', t: 'Deactivate a member who has left', k: 'inactive deactivate remove delete member left stop', steps: [{ go: goTab('Team'), s: '#tm_logins', x: 'Under "Logins and what each person may do", press Deactivate in their row. Their login stops at once, their coming hearings and cases come back to you, and every detail is kept. "Activate again" brings them back.' }] },
  { p: 'Team', t: 'See past team members and all their details', k: 'past former old left inactive removed history team', steps: [{ go: () => { S.tab = 'Team'; S.tf = { ...(S.tf || {}), show: 'Past team' }; shellView(); }, s: '#tm_show', x: 'Choose "Past team" here to list everyone who left or was removed. "All" shows everyone.' }, { s: '[data-tmrec]', x: 'Press Full record for any person: their details, login, every sign-in, cases led, hearings attended and what they did in Mitakshara.' }] },
  { p: 'Team', t: 'Choose exactly what each person may do', k: 'access permission tick rights allow junior clerk view only control', steps: [{ go: goTab('Team'), s: '#tm_logins', x: 'Give the person a login first. Then press Change access in their row.' }, { s: '[data-lperm]', x: 'Tick what they may see and change. Use Tick all, Untick all, or a ready set (associate, junior, clerk). Ticking "change" also ticks "see". It applies at their next sign-in.' }] },
  { p: 'Team', t: 'Erase a former member\'s personal details', k: 'erase delete personal data privacy dpdp former', steps: [{ go: () => { S.tab = 'Team'; S.tf = { ...(S.tf || {}), show: 'Past team' }; shellView(); }, s: '[data-tmrec]', x: 'Open their Full record, then press "Erase personal details" and type ERASE. Their name stays in past cases; mobile, PAN, address, pay and login details are deleted for good.' }] },
  // Drafting
  { p: 'Drafting', t: 'Make a draft from a template', k: 'draft template bail petition notice affidavit', steps: [{ go: goTab('Drafting', () => { S.dv = { mode: 'list', tab: 'Templates', q: '', cat: '' }; }), s: '#dt_q', x: 'Search for a template, for example bail or notice.' }, { s: '.tcard', x: 'Click a template. Choose the client and case: the draft fills itself.' }] },
  { p: 'Drafting', t: 'Edit a draft like in MS Word', k: 'word format margin font colour table edit page', steps: [{ go: goTab('Drafting', () => { S.dv = { mode: 'list', tab: 'Templates', q: '', cat: '' }; }), s: '.tcard', x: 'Open any template or draft. The draft opens as a Word page: change fonts, colours, margins (File > Page setup), tables, headers and footers. It saves by itself.' }] },
  { p: 'Drafting', t: 'Use my own Word file as a template', k: 'upload word docx template my format', steps: [{ go: goTab('Drafting', () => { S.dv = { mode: 'list', tab: 'Templates', q: '', cat: '' }; }), s: '#dt_up', x: 'Choose your .docx file. Type fields like {{client_name}} in your file and Mitakshara fills them from the client and case. It keeps your exact look.' }] },
  { p: 'Drafting', t: 'Save a draft as PDF or Word, or keep it with the client', k: 'pdf word save export print client documents', steps: [{ go: goTab('Drafting', () => { S.dv = { mode: 'list', tab: 'My drafts', q: '', cat: '' }; }), s: '[data-dtab="My drafts"]', x: 'Open a draft. At the top: Preview, Word file, PDF, and Keep in client\'s documents (with the option to sign it).' }] },
  { p: 'Drafting', t: 'Ask ChatGPT, Gemini, Claude or another AI', k: 'ai chatgpt gemini claude copilot ask improve', steps: [{ go: goTab('Drafting', () => { S.dv = { mode: 'list', tab: 'My drafts', q: '', cat: '' }; }), s: '[data-dtab="My drafts"]', x: 'Open a draft and press Ask AI. Mitakshara copies the text and opens the assistant; you paste it there. Change the list in Settings > AI assistants.' }] },
  // Law Library
  { p: 'Law Library', t: 'Check for new laws and notifications', k: 'law update gazette notification new act', steps: [{ go: goTab('Law Library', () => { S.lv.tab = 'Updates'; }), s: '#lu_check', x: 'Press Check now when online. New items from the gazettes and sites in Sources show here.' }] },
  { p: 'Law Library', t: 'Search judgments and bare Acts', k: 'research judgment indian kanoon search act', steps: [{ go: goTab('Law Library', () => { S.lv.tab = 'Research'; }), s: '#rs_q', x: 'Type what you are looking for and choose where to search.' }] },
  { p: 'Law Library', t: 'Add the eCourts key (case fetch by CNR)', k: 'ecourts key token api cnr', steps: [{ go: goTab('Law Library', () => { S.lv.tab = 'Sources'; }), s: '#rs_save', x: 'In Sources, paste your eCourtsIndia key in the eCourts box and press Save tokens.' }] },
  // Accounts
  { p: 'Accounts', t: 'Make a bill (GST or simple)', k: 'bill invoice gst fee raise', steps: [{ go: goTab('Accounts', () => { S.av = { tab: 'Overview' }; }), s: '#ac_new', x: 'Make a bill. Choose the client and case, add lines, and pick the design. GST is worked out for you.' }] },
  { p: 'Accounts', t: 'Record a payment received', k: 'payment receipt received paid tds', steps: [{ go: goTab('Accounts', () => { S.av = { tab: 'Invoices' }; }), s: '#af_tbl', x: 'Open the bill and press Record payment. Part payments and TDS are allowed.' }] },
  { p: 'Accounts', t: 'Bank, UPI and signature on bills', k: 'practice details bank upi signature', steps: [{ go: goTab('Accounts', () => { S.av = { tab: 'Overview' }; }), s: '#ac_profile', x: 'Add your bank, UPI, GSTIN and signature name once. They print on every bill.' }] },
  // Settings
  { p: 'Settings', t: 'Back up my data', k: 'backup restore copy safe', steps: [{ go: goTab('Settings'), s: '#bk_now', x: 'Back up now, or let it back up once a day. Keep a copy on a pen drive too.' }] },
  { p: 'Settings', t: 'Add my AI key (summaries and improve wording)', k: 'ai key api claude openai gemini', steps: [{ go: goTab('Settings'), s: '#sm_ai', x: 'Choose the AI service, paste your own key and tick the agreement. Documents are sent only when you press Run.' }] },
  { p: 'Settings', t: 'Change dropdown options', k: 'lists dropdown options case types courts', steps: [{ go: goTab('Settings'), s: '#set_lists', x: 'Add or remove options in any dropdown. Changes apply everywhere at once.' }] },
  { p: 'Settings', t: 'Add an AI assistant to the list', k: 'ai assistants chatgpt add', steps: [{ go: goTab('Settings'), s: '#set_aisites', x: 'Add any AI assistant with its web address, or hide the ones you do not use.' }] },
  { p: 'Settings', t: 'Change password or print the Recovery Kit', k: 'password recovery kit forgot', steps: [{ go: goTab('Settings'), s: '#set_pw', x: 'Change your password here. Keep the Recovery Kit paper safe: it is the only way back in if you forget the password.' }] },
];
function helpOpen() {
  document.querySelectorAll('.helpdrawer').forEach(x => x.remove());
  const d = document.createElement('div'); d.className = 'helpdrawer'; d.style.zIndex = ++topZ;
  const here = S.tab;
  d.innerHTML = `<div class="hd-head"><div><b>Help &amp; tour</b><div class="small">Ask what you want to do. Mitakshara shows you where.</div></div><button class="btn ghost sm" id="hd_x" title="Close (Esc)">Close</button></div>
    <div class="hd-search">${svg(IC.search, 16)}<input id="hd_q" placeholder="What do you want to do? e.g. add client, margins, backup" autocomplete="off"></div>
    <div class="hd-body" id="hd_body"></div>
    <div class="hd-foot"><button class="btn sm" id="hd_page">Quick tour of ${esc(here)}</button></div>`;
  document.body.appendChild(d);
  const score = (h, q) => { if (!q) return 0; const words = q.toLowerCase().split(/\s+/).filter(Boolean); const hay = (h.t + ' ' + h.k + ' ' + h.p).toLowerCase(); let s = 0; for (const w of words) { if (hay.includes(w)) s += 2; else if (w.length > 3 && hay.includes(w.slice(0, -1))) s += 1; else return -1; } return s; };
  const row = (h, i) => `<button class="hd-item" data-h="${HELP.indexOf(h)}"><span>${esc(h.t)}</span><small>${esc(h.p === '*' ? 'Anywhere' : h.p)}</small></button>`;
  const draw = () => {
    const q = $('#hd_q').value.trim();
    if (q) { const hits = HELP.map(h => [h, score(h, q)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1] || (a[0].p === here ? -1 : 1)).map(x => x[0]);
      $('#hd_body').innerHTML = hits.length ? hits.map(row).join('') : `<div class="hd-empty">Nothing found for "${esc(q)}". Try other words, like <b>bill</b>, <b>hearing</b>, <b>Word</b> or <b>backup</b>.</div>`; }
    else { const onPage = HELP.filter(h => h.p === here), any = HELP.filter(h => h.p === '*');
      $('#hd_body').innerHTML = `${onPage.length ? `<div class="hd-sec">On this page: ${esc(here)}</div>${onPage.map(row).join('')}` : ''}<div class="hd-sec">Anywhere</div>${any.map(row).join('')}<div class="hd-sec">Other pages</div>${HELP.filter(h => h.p !== here && h.p !== '*').map(row).join('')}`; }
    d.querySelectorAll('[data-h]').forEach(b => b.onclick = () => { const h = HELP[+b.dataset.h]; d.remove(); tourRun(h.steps, h.t); });
  };
  $('#hd_q').oninput = draw; draw(); setTimeout(() => $('#hd_q').focus(), 30);
  $('#hd_x').onclick = () => d.remove();
  $('#hd_page').onclick = () => { const list = HELP.filter(h => h.p === here); d.remove(); tourRun(list.flatMap(h => h.steps.map(s => ({ ...s, title: h.t }))), 'Quick tour of ' + here); };
  d.addEventListener('keydown', e => { if (e.key === 'Escape') d.remove(); });
}
/* Today: a "Start here" checklist in place of the old build stages; each step ticks itself when done */
(() => {
  const prev = PAGES.Today;
  PAGES.Today = async (...a) => {
    const r = await prev(...a);
    const box = $('#t_stages'); if (!box) return r;
    if (typeof isMember === 'function' && isMember()) { box.remove(); return r; }
    const team = (D.team || []).filter(t => t.id !== 'me' && !t.deleted).length, P = D.practice || {};
    const steps = [
      ['Add your practice details', 'Name, chamber, bank and UPI print on every bill and letter.', !!(P.advocate && (P.phone || P.upi)), 'Bank, UPI and signature on bills'],
      ['Keep your Recovery Kit safe', 'The 24 words are the only way back in if the password is forgotten. Print it once and keep the paper locked away.', false, 'Change password or print the Recovery Kit'],
      ['Add your first client', 'With their documents. Mitakshara gives each client a permanent code.', (D.clients || []).length > 0, 'Add a new client'],
      ['Start a case from its CNR', 'Mitakshara fills the court, parties and dates from eCourts.', (D.cases || []).length > 0, 'Start a new case from its CNR number'],
      ['Add your team and give logins', 'Juniors and clerks sign in with their own password and see only what you tick.', team > 0, 'Give a junior or clerk their own login'],
      ['Make your first bill', 'GST or simple, with a UPI QR code to pay.', (D.invoices || []).length > 0, 'Make a bill (GST or simple)'],
      ['Turn on automatic backup', 'A locked copy of everything, to a pen drive or another folder.', false, 'Back up my data'],
    ];
    const done = steps.filter(x => x[2]).length;
    box.innerHTML = `<div class="flex between"><h2>Start here</h2><span class="small muted">${done} of ${steps.length} done</span></div>
      ${steps.map(([t, x, ok, help], i) => `<div class="stage ${ok ? 'done' : ''}"><div class="n">${ok ? '&#10003;' : i + 1}</div><div class="grow"><b>${esc(t)}</b><div class="small muted">${esc(x)}</div></div><button class="btn ghost sm" data-sh="${esc(help)}">Show me</button></div>`).join('')}
      <div class="small muted mt8">Anything else: press <b>Help &amp; tour</b> at the bottom left and type what you want to do.</div>`;
    box.querySelectorAll('[data-sh]').forEach(b => b.onclick = () => { const h = HELP.find(x => x.t === b.dataset.sh); if (h) tourRun(h.steps, h.t); });
    return r;
  };
})();
/* guided walk-through: dims the page, lights up one thing, says what to do */
async function tourRun(steps, title) {
  if (!steps || !steps.length) return toast('No tour for this page yet.');
  tourEnd();
  const ov = document.createElement('div'); ov.className = 'tour'; ov.style.zIndex = ++topZ + 10;
  ov.innerHTML = `<div class="tour-hole"></div><div class="tour-tip"><div class="tour-t"></div><div class="tour-x"></div><div class="flex between mt14"><span class="small tour-n"></span><div class="flex"><button class="btn ghost sm" id="tr_back">Back</button><button class="btn ghost sm" id="tr_end">End</button><button class="btn sm" id="tr_next">Next</button></div></div></div>`;
  document.body.appendChild(ov);
  let i = 0;
  const waitFor = async sel => { for (let k = 0; k < 30; k++) { const el = sel && [...document.querySelectorAll(sel)].find(e => e.offsetParent !== null || e.getClientRects().length); if (el) return el; await new Promise(r => setTimeout(r, 100)); } return null; };
  const show = async () => {
    const st = steps[i]; if (st.go) { try { await st.go(); } catch {} }
    const el = await waitFor(st.s);
    ov.querySelector('.tour-t').textContent = st.title || title; ov.querySelector('.tour-x').textContent = st.x + (el || !st.s ? '' : ' (This part is not on the screen right now.)');
    ov.querySelector('.tour-n').textContent = `${i + 1} of ${steps.length}`;
    ov.querySelector('#tr_back').disabled = i === 0; ov.querySelector('#tr_next').textContent = i === steps.length - 1 ? 'Done' : 'Next';
    const hole = ov.querySelector('.tour-hole'), tip = ov.querySelector('.tour-tip');
    if (el) {
      el.scrollIntoView({ block: 'center', behavior: 'instant' }); await new Promise(r => setTimeout(r, 60));
      const r = el.getBoundingClientRect(); const pad = 6;
      Object.assign(hole.style, { display: 'block', left: (r.left - pad) + 'px', top: (r.top - pad) + 'px', width: (r.width + pad * 2) + 'px', height: (r.height + pad * 2) + 'px' });
      tip.classList.remove('center');
      const below = r.bottom + 14 + 180 < innerHeight; const tw = Math.min(360, innerWidth - 24);
      tip.style.left = Math.max(12, Math.min(innerWidth - tw - 12, r.left)) + 'px'; tip.style.top = (below ? r.bottom + 14 : Math.max(12, r.top - 14 - tip.offsetHeight)) + 'px';
    } else { hole.style.display = 'none'; tip.classList.add('center'); tip.style.left = ''; tip.style.top = ''; }
  };
  ov.querySelector('#tr_next').onclick = () => { if (i < steps.length - 1) { i++; show(); } else tourEnd(); };
  ov.querySelector('#tr_back').onclick = () => { if (i > 0) { i--; show(); } };
  ov.querySelector('#tr_end').onclick = tourEnd;
  ov.addEventListener('click', e => { if (e.target === ov) tourEnd(); });
  document.addEventListener('keydown', tourKeys);
  show();
}
function tourKeys(e) { if (!document.querySelector('.tour')) return document.removeEventListener('keydown', tourKeys); if (e.key === 'Escape') tourEnd(); else if (e.key === 'ArrowRight' || e.key === 'Enter') document.querySelector('#tr_next')?.click(); else if (e.key === 'ArrowLeft') document.querySelector('#tr_back')?.click(); }
function tourEnd() { document.querySelectorAll('.tour').forEach(x => x.remove()); document.removeEventListener('keydown', tourKeys); }
window.helpOpen = helpOpen;

/* Help button in the left menu (every page), plus F1 */
(() => {
  const prev = shellView;
  const add = () => {
    const foot = document.querySelector('.sidefoot');
    if (foot && !foot.querySelector('#helpbtn')) {
      const b = document.createElement('button'); b.className = 'side-help'; b.id = 'helpbtn'; b.title = 'Help & tour (F1)';
      b.innerHTML = `${svg('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.2a2.6 2.6 0 0 1 5 .9c0 1.7-2.5 2.2-2.5 3.9"/><path d="M12 17.2h.01"/>', 16)}<span class="lbl">Help &amp; tour</span>`;
      b.onclick = helpOpen; foot.insertBefore(b, foot.firstChild);
    }
  };
  shellView = function (...a) { const r = prev.apply(this, a); add(); Promise.resolve(r).then(add, add); return r; };
  document.addEventListener('keydown', e => { if (e.key === 'F1' && document.querySelector('.shell')) { e.preventDefault(); helpOpen(); } else if (e.key === 'Home' && document.querySelector('.shell') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '') && !document.activeElement?.isContentEditable) window.scrollTo({ top: 0, behavior: 'smooth' }); });
})();
