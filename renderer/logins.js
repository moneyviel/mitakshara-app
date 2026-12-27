'use strict';
/* Team logins (v0.8): juniors and staff sign in with their own email and password.
   The advocate (owner) gives each login one of three access levels; the app engine enforces it.
   Also: the "What Mitakshara shares" card, and the count of which screen is opened (numbers only). */
/* Each thing a team login may do; the advocate ticks them. "Change" always brings "see" with it. */
const PERM_GROUPS = [
  ['Clients and cases', [['clients.view', 'See clients'], ['clients.edit', 'Add and change clients'], ['cases.view', 'See cases'], ['cases.edit', 'Add and change cases'], ['diary.view', 'See the diary and hearings'], ['diary.edit', 'Add and change hearings and diary events']]],
  ['Documents and drafting', [['docs.open', 'Open documents and save a copy'], ['docs.edit', 'Add and delete documents'], ['drafting', 'Drafting and templates (Word)'], ['library', 'Law Library']]],
  ['Money', [['accounts.view', 'See bills, payments and expenses'], ['accounts.edit', 'Make bills and record payments']]],
  ['Team and tools', [['team.view', 'See the team list (without pay and personal details)'], ['calculators', 'Court fee, stamp and limitation calculators'], ['ecourts', 'Fetch cases from eCourts (uses your credits; needs "Add and change cases")'], ['ai', 'AI helper (sends text to the AI service)'], ['phone', 'Phone view of the diary'], ['dsc', 'Sign PDFs with your digital signature (anything they sign is signed as you)'], ['backup', 'Make a backup copy of everything']]],
];
const PERM_LIST = PERM_GROUPS.flatMap(g => g[1]);
const PERM_NAME = Object.fromEntries(PERM_LIST);
const PRESET_TICKS = {
  full: PERM_LIST.map(p => p[0]).filter(p => !['dsc', 'backup'].includes(p)),
  practice: ['clients.view', 'clients.edit', 'cases.view', 'cases.edit', 'diary.view', 'diary.edit', 'docs.open', 'docs.edit', 'drafting', 'library', 'calculators', 'team.view', 'ecourts', 'phone'],
  diary: ['clients.view', 'cases.view', 'cases.edit', 'diary.view', 'diary.edit', 'docs.open', 'calculators', 'phone'],
};
const PRESET_NAMES = { full: 'Associate (all but signature and backup)', practice: 'Junior advocate (no money, no AI)', diary: 'Clerk or munshi (diary and cases)' };
const TAB_NEEDS = { Clients: 'clients.view', Cases: 'cases.view', Diary: 'diary.view', Team: 'team.view', Drafting: 'drafting', Calculators: 'calculators', 'Law Library': 'library', Accounts: 'accounts.view' };
const EDIT_NEEDS = { Clients: 'clients.edit', Cases: 'cases.edit', Diary: 'diary.edit', Accounts: 'accounts.edit' };
const whoNow = () => (S.status && S.status.vault && S.status.vault.who) || { kind: 'owner' };
const isMember = () => whoNow().kind === 'member';
const can = p => { const w = whoNow(); return w.kind !== 'member' || (w.perms || []).includes(p); };
const tabAllowed = t => !TAB_NEEDS[t] || can(TAB_NEEDS[t]);

/* a strong temporary password the owner can read out to a junior (they change it at first sign-in) */
function tempPassword() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ', a = 'abcdefghijkmnpqrstuvwxyz', d = '23456789', y = '@#$%&*+=?';
  const r = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;
  const pick = s => s[r(s.length)];
  const chars = [pick(A), pick(A), pick(a), pick(a), pick(a), pick(a), pick(d), pick(d), pick(d), pick(y), pick(a), pick(A)];
  for (let i = chars.length - 1; i > 0; i--) { const j = r(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join('');
}

// a save of several things at once (e.g. a case with its hearings and documents) saves only the parts this login may change;
// a single change it may not make still shows the reason. The app engine checks every save again.
(() => {
  const prev = saveD;
  saveD = async (...keys) => {
    if (!isMember() || keys.length < 2) return prev(...keys);
    if (!S._writable) { try { S._writable = await call('whatICanChange'); } catch { S._writable = []; } }
    return prev(...keys.filter(k => S._writable.includes(k)));
  };
})();

/* ---- menu: a team login sees only its screens; each opened screen is counted ---- */
(() => {
  const ALL = TABS.slice();
  const prev = shellView;
  shellView = function () {
    TABS.splice(0, TABS.length, ...ALL.filter(([t]) => tabAllowed(t)));
    if (!tabAllowed(S.tab)) S.tab = 'Today';
    const r = prev.apply(this, arguments);
    const w = whoNow();
    if (w.kind === 'member') { const n = $('.sidename'); if (n) n.textContent = w.name || ''; const me = $('#tb_me'); if (me) { me.title = w.name || ''; me.textContent = (w.name || '?').split(' ').map(x => x[0]).slice(0, 2).join('').toUpperCase(); } }
    if (S._counted !== S.tab) { S._counted = S.tab; call('usagePage', { tab: S.tab }).catch(() => {}); }
    return r;
  };
})();

(() => {
  const prev = shellView;
  shellView = function () {
    const r = prev.apply(this, arguments);
    if (!isMember() && !S._noticeAsked) { S._noticeAsked = true; call('loginsNotice').then(n => { if (!n) return;
      const md = modal(`<h2>Please check your team logins</h2><p>${n === 'restored' ? 'A backup was restored. The team logins came back as they were in that backup, including any you had removed or switched off since.' : 'The team logins on this computer were changed outside Mitakshara, so every team login has been switched off.'}</p><div class="flex end mt14"><button class="btn ghost" data-x>Later</button><button class="btn" id="ln_go">Open team logins</button></div>`);
      call('loginsNoticeSeen').catch(() => {}); md.querySelector('#ln_go').onclick = () => { md.close(); S.tab = 'Team'; shellView(); }; }).catch(() => {}); }
    return r;
  };
})();

/* if a screen asks for data before a new team login has chosen its own password, show the password page */
(() => { const prev = call; call = async (n, a) => { try { return await prev(n, a); } catch (e) { if (/own password first/.test(e.message) && !document.getElementById('fp_old')) setTimeout(() => start(), 0); throw e; } }; })();

/* ---- first sign-in of a team login: choose your own password ---- */
(() => {
  const prev = start;
  start = async function (msg) {
    S._counted = null; S._noticeAsked = false; S._writable = null; S._signins = (S._signins || 0) + 1;
    const st = await call('status');
    if (st.licence.valid && st.vault.unlocked && st.vault.who && st.vault.who.mustChange) { S.status = st; return firstPasswordView(); }
    return prev(msg);
  };
})();
function firstPasswordView() {
  const w = whoNow();
  root().innerHTML = `<div class="entry">${BRAND('Welcome, ' + esc((w.name || '').split(' ')[0] || 'to Mitakshara'), 'The advocate gave you a temporary password. Please choose your own now. Only you should know it.', ['Your login opens only what the advocate allowed', 'Mitakshara locks by itself when you step away'])}
   <div class="formside"><div class="formbox">
    <h1>Choose your password</h1>
    <div class="small muted">Mitakshara notes when you sign in and which screens are used, and shares these counts with Mitakshara support for the advocate's licence. It never shares client or case details.</div>
    <label for="fp_old">Temporary password from the advocate</label>${pwField('fp_old')}
    <label for="fp_new">Your new password</label>${pwField('fp_new')}<div class="checks" id="fp_chk"></div>
    <label for="fp_new2">Type it again</label>${pwField('fp_new2')}
    <button class="btn wide mt20" id="fp_go">Save and open Mitakshara</button><div class="err" id="fp_err"></div>
    <div class="center mt14"><a id="fp_lock">Sign out</a></div></div></div></div>`;
  wirePw(); pwChecks('fp_new', 'fp_chk'); $('#fp_old').focus();
  $('#fp_lock').onclick = async () => { await call('lock'); start('manual'); };
  $('#fp_go').onclick = async () => {
    $('#fp_err').textContent = '';
    if ($('#fp_new').value !== $('#fp_new2').value) { $('#fp_err').textContent = 'The two new passwords are not the same.'; return; }
    const done = busy($('#fp_go'), 'Saving...');
    try { await call('changePassword', { oldPassword: $('#fp_old').value, newPassword: $('#fp_new').value }); toast('Your password is saved.'); start(); }
    catch (e) { $('#fp_err').textContent = e.message; done(); }
  };
}

/* ---- the card every Settings page shows ---- */
const SHARE_CARD = `<div class="card" id="set_share"><h2>What Mitakshara shares</h2>
  <div class="small">When this computer is online, at most once every 6 hours, Mitakshara sends to its own licence server:</div>
  <ul class="small mt8"><li>for each of the last 7 days: minutes in use, times opened, which screens were used, and how many sign-ins</li>
  <li>how many clients, cases, hearings, drafts, templates, documents, bills, diary events, library items, team members and logins there are (numbers only)</li>
  <li>the advocate's name, chamber, mobile, email, city and state from Practice details</li>
  <li>the team list: name, role, active or not, whether they have a login and its access level, last sign-in and sign-ins in the last 7 days</li>
  <li>with it: the licence, this installation's number, the Mitakshara version, and Mac or Windows</li></ul>
  <div class="small mt8"><b>Never sent:</b> client names, case details, notes, documents, drafts, bills or money amounts. Your case data stays encrypted on this computer.</div>
  <div class="small muted mt8">This keeps your licence active and helps us support your chamber. To have this data removed, write to Mitakshara support. Support replies within 72 hours.</div>
  <div id="set_share_names"></div></div>`;

/* ---- Settings: a team login sees only its own account; the owner also manages team logins ---- */
(() => {
  const prev = PAGES.Settings;
  PAGES.Settings = async (...a) => {
    if (isMember()) return memberSettings();
    const r = await prev(...a);
    const host = $('#set_grid') || $('#page');
    if (host && !$('#set_share')) host.insertAdjacentHTML('beforeend', `<div class="card" id="set_logins"><h2>Team logins</h2><div class="small muted">Give juniors and staff their own sign-in on this computer, with only the screens they need.</div><div class="flex mt14"><button class="btn ghost sm" id="set_logins_go">Manage team logins</button></div></div>${SHARE_CARD}`);
    const b = $('#set_logins_go'); if (b) b.onclick = () => { S.tab = 'Team'; shellView(); };
    try { const u = await call('usageInfo'); const on = !(u && u.team && u.team.length && /^Team member \d+$/.test(u.team[0].name));
      const box = $('#set_share_names'); if (box) { box.innerHTML = `<div class="row mt14"><div><b>Share team names</b><div class="small muted">Off: only roles and counts are shared, as "Team member 1", "Team member 2"</div></div><select id="set_names" class="w-auto"><option value="1" ${on ? 'selected' : ''}>On</option><option value="0" ${on ? '' : 'selected'}>Off</option></select></div>`;
        $('#set_names').onchange = async e => { await call('usageShare', { names: e.target.value === '1' }); toast(e.target.value === '1' ? 'Team names will be shared.' : 'Only roles will be shared from now on.'); }; } } catch {}
    return r;
  };
})();
function memberSettings() {
  const w = whoNow(), mine = w.perms || [];
  page(`<div class="top"><div><h1>Settings</h1><div class="muted">Your own login on this computer.</div></div></div>
   <div class="grid g2"><div class="card"><h2>My login</h2>
    <div class="row"><span class="muted">Name</span><b>${esc(w.name || '')}</b></div>
    <div class="small mt8"><b>The advocate has allowed you to:</b></div><ul class="small">${PERM_LIST.filter(([k]) => mine.includes(k)).map(([, t]) => `<li>${esc(t)}</li>`).join('')}</ul>
    <div class="row mt14"><div><b>Password</b><div class="small muted">Only you should know it</div></div><button class="btn ghost sm" id="ms_pw">Change</button></div>
    <div class="small muted mt8">Forgot it? Ask the advocate to set a new temporary password for you.</div></div>${SHARE_CARD}</div>`);
  $('#ms_pw').onclick = () => {
    const m = modal(`<h2>Change my password</h2><label>Current password</label>${pwField('mp_old')}<label>New password</label>${pwField('mp_new')}<div class="checks" id="mp_chk"></div><label>Type it again</label>${pwField('mp_new2')}
      <div class="flex end mt14"><button class="btn ghost" data-x>Cancel</button><button class="btn" id="mp_go">Save</button></div><div class="err" id="mp_err"></div>`);
    wirePw(); pwChecks('mp_new', 'mp_chk');
    m.querySelector('#mp_go').onclick = async () => {
      if ($('#mp_new').value !== $('#mp_new2').value) { $('#mp_err').textContent = 'The two new passwords are not the same.'; return; }
      try { await call('changePassword', { oldPassword: $('#mp_old').value, newPassword: $('#mp_new').value }); m.close(); toast('Password changed.'); } catch (e) { $('#mp_err').textContent = e.message; }
    };
  };
}

/* a team login sees "View only" on a screen it may see but not change */
(() => {
  const prev = shellView;
  shellView = function () {
    const r = prev.apply(this, arguments);
    const need = EDIT_NEEDS[S.tab];
    if (isMember() && need && !can(need)) setTimeout(() => { const pg = $('#page'); if (pg && !$('#vo_note')) pg.insertAdjacentHTML('afterbegin', '<div class="warnbox mb14" id="vo_note"><b>View only.</b> The advocate has allowed you to see this, not to change it.</div>'); }, 250);
    return r;
  };
})();

/* ---- the tick-box screen: what this person may do ---- */
function permsBox(ticks) {
  const on = new Set(ticks);
  return `<div class="flex mt8 pbtns"><button type="button" class="btn ghost sm" data-ptick="all">Tick all</button><button type="button" class="btn ghost sm" data-ptick="none">Untick all</button>
    ${Object.entries(PRESET_NAMES).map(([k, t]) => `<button type="button" class="btn ghost sm" data-ppre="${k}">${esc(t)}</button>`).join('')}</div>
    <div class="grid g2 mt8">${PERM_GROUPS.map(([g, list]) => `<div class="card pcard"><b class="small">${esc(g)}</b>${list.map(([k, t]) => `<label class="flex small mt8 plabel"><input type="checkbox" data-perm="${k}" ${on.has(k) ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('')}</div>`).join('')}</div>
    <div class="small muted mt8" data-pcount></div>`;
}
function wirePerms(m) {
  const boxes = () => [...m.querySelectorAll('[data-perm]')];
  const count = () => { const n = boxes().filter(b => b.checked).length; m.querySelector('[data-pcount]').textContent = `${n} of ${boxes().length} ticked.`; };
  const set = (k, v) => { const b = m.querySelector(`[data-perm="${k}"]`); if (b) b.checked = v; };
  boxes().forEach(b => b.onchange = () => { const k = b.dataset.perm;
    if (b.checked && k === 'ecourts') { set('cases.edit', true); set('cases.view', true); }
    if (!b.checked && (k === 'cases.edit' || k === 'cases.view')) set('ecourts', false);
    if (b.checked && k === 'dsc' && !b.dataset.ok) { b.checked = false;
      const c = modal(`<h2>Let them sign with your digital signature?</h2><p>A PDF signed from this login carries <b>your</b> signature and has the same legal weight as if you signed it. Give this only to someone you fully trust.</p><label>Type SIGN to allow</label><input id="ds_t"><div class="flex end mt14"><button class="btn ghost" data-x>Cancel</button><button class="btn red" id="ds_go">Allow</button></div>`);
      c.querySelector('#ds_go').onclick = () => { if (c.querySelector('#ds_t').value.trim() !== 'SIGN') return toast('Type SIGN in capital letters.'); b.dataset.ok = '1'; b.checked = true; c.close(); count(); }; return; }
    if (b.checked && k.endsWith('.edit')) set(k.replace('.edit', '.view'), true);
    if (b.checked && k === 'docs.edit') set('docs.open', true);
    if (!b.checked && k.endsWith('.view')) set(k.replace('.view', '.edit'), false);
    if (!b.checked && k === 'docs.open') set('docs.edit', false);
    count(); });
  // "Tick all" leaves the digital signature for its own tick, which needs typed confirmation
  m.querySelectorAll('[data-ptick]').forEach(b => b.onclick = () => { boxes().forEach(x => { x.checked = b.dataset.ptick === 'all' && (x.dataset.perm !== 'dsc' || !!x.dataset.ok || x.checked); }); count(); });
  m.querySelectorAll('[data-ppre]').forEach(b => b.onclick = () => { const on = PRESET_TICKS[b.dataset.ppre]; boxes().forEach(x => { x.checked = on.includes(x.dataset.perm); }); count(); });
  boxes().forEach(x => { if (x.dataset.perm === 'dsc' && x.checked) x.dataset.ok = '1'; });
  count();
  return () => boxes().filter(b => b.checked).map(b => b.dataset.perm);
}

/* ---- Team page: the advocate gives logins, ticks what each may do, deactivates, and sees each person's full record ---- */
(() => {
  const prev = PAGES.Team;
  PAGES.Team = async (...a) => {
    const r = await prev(...a);
    if (isMember()) { $$('#tm_add,[data-tmedit],[data-tmoff],[data-tmact],[data-tmdel],[data-tmrec]').forEach(x => x.remove()); return r; }
    let members = []; try { members = await call('membersList'); } catch { return r; }
    const name = t => (t.first_name ? `${t.first_name} ${t.last_name || ''}`.trim() : (t.name || ''));
    $$('[data-tmrec]').forEach(b => b.onclick = () => fullRecord(b.dataset.tmrec, members));
    const people = (D.team || []).filter(t => t.id !== 'me' && !t.deleted);
    const total = PERM_LIST.length;
    const rows = people.map(t => {
      const m = members.find(x => x.id === t.id && !x.removed);
      const state = t.active === false ? '<span class="tag grey">Deactivated</span>' : !m ? '<span class="small muted">No login</span>' : m.disabled ? '<span class="tag grey">Login off</span>' : m.mustChange ? '<span class="tag">Waiting for first sign-in</span>' : '<span class="tag ok">Active</span>';
      const acts = t.active === false
        ? `<button class="btn ghost sm" data-lact="${esc(t.id)}">Activate again</button>`
        : !m ? `<button class="btn ghost sm" data-lgive="${esc(t.id)}">Give login</button><button class="btn ghost sm red-text" data-ldeact="${esc(t.id)}">Deactivate</button>`
        : `<button class="btn ghost sm" data-lperm="${esc(t.id)}">Change access</button><button class="btn ghost sm" data-lreset="${esc(t.id)}">New password</button><button class="btn ghost sm" data-loff="${esc(t.id)}">${m.disabled ? 'Login on' : 'Login off'}</button><button class="btn ghost sm red-text" data-ldeact="${esc(t.id)}">Deactivate</button><button class="btn ghost sm red-text" data-ldel="${esc(t.id)}">Remove login</button>`;
      return `<tr class="${t.active === false ? 'muted' : ''}"><td><b>${esc(name(t))}</b><div class="small muted">${esc(t.role || '')}</div></td><td>${m ? esc(m.email) : '-'}</td><td>${m ? `<b>${m.perms.length}</b> of ${total}<div class="small muted">${esc(m.perms.slice(0, 3).map(p => PERM_NAME[p]).join(', '))}${m.perms.length > 3 ? '…' : ''}</div>` : '-'}</td><td>${state}</td><td>${m && m.lastUnlock ? ftime(m.lastUnlock) : '-'}</td><td><div class="flex pbtns">${acts}<button class="btn ghost sm" data-lrec="${esc(t.id)}">Full record</button></div></td></tr>`;
    }).join('');
    const act = people.filter(t => t.active !== false).length, past = (D.team || []).filter(t => t.id !== 'me' && (t.deleted || t.active === false)).length;
    $('#page').insertAdjacentHTML('beforeend', `<div class="card mt14" id="tm_logins"><h2>Logins and what each person may do</h2>
      <div class="minis mt8"><div class="mini"><span>Active team</span><b>${act}</b><i>working now</i></div><div class="mini"><span>With a login</span><b>${members.filter(x => !x.removed && !x.disabled).length}</b><i>can sign in</i></div><div class="mini"><span>Past team</span><b>${past}</b><i>choose "Past team" above</i></div><div class="mini"><span>Things you can tick</span><b>${total}</b><i>for each person</i></div></div>
      <div class="small muted">Give someone a login, then tick exactly what they may see and do. "Deactivate" stops their work and their login at once; they move to Past team with every detail kept.</div>
      <div class="small mt8"><b>Give logins only to people you trust with the chamber's data.</b> The ticks decide what Mitakshara shows and allows; they are not a separate lock. Someone who copied this computer's data files while they had a login could still open that copy.</div>
      ${people.length ? `<div class="tblwrap mt14"><table class="tbl"><thead><tr><th>Team member</th><th>Login email</th><th>May do</th><th>Status</th><th>Last sign-in</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : '<div class="small muted mt14">Add a team member above first, then give them a login here.</div>'}</div>`);
    const again = () => PAGES.Team();
    const byId = id => people.find(t => t.id === id), loginOf = id => members.find(x => x.id === id && !x.removed);
    $$('[data-lgive]').forEach(b => b.onclick = () => giveLogin(byId(b.dataset.lgive), name, again));
    $$('[data-lperm]').forEach(b => b.onclick = () => changeAccess(byId(b.dataset.lperm), loginOf(b.dataset.lperm), name, again));
    $$('[data-lrec]').forEach(b => b.onclick = () => fullRecord(b.dataset.lrec, members));
    $$('[data-lreset]').forEach(b => b.onclick = () => newPasswordFor(loginOf(b.dataset.lreset), again));
    $$('[data-loff]').forEach(b => b.onclick = async () => { const m = loginOf(b.dataset.loff); try { await call('memberUpdate', { id: m.id, disabled: !m.disabled }); toast(m.disabled ? 'Login switched on.' : 'Login switched off. They cannot sign in now.'); again(); } catch (e) { toast(e.message); } });
    $$('[data-ldeact]').forEach(b => b.onclick = () => { const t = byId(b.dataset.ldeact);
      const md = modal(`<h2>Deactivate ${esc(name(t))}?</h2><p>They stop at once: their login is switched off and they move to <b>Past team</b>. Every detail, case, hearing and sign-in is kept. You can activate them again later.</p><div class="flex end mt14"><button class="btn ghost" data-x>Cancel</button><button class="btn red" id="da_go">Deactivate</button></div>`);
      md.querySelector('#da_go').onclick = async () => { md.close(); await setInactive(t.id, true); setTimeout(again, 400); }; });
    $$('[data-lact]').forEach(b => b.onclick = async () => { await setInactive(b.dataset.lact, false); toast('Active again. Their login stays off until you switch it on.'); setTimeout(again, 400); });
    $$('[data-ldel]').forEach(b => b.onclick = () => { const m = loginOf(b.dataset.ldel);
      const md = modal(`<h2>Remove the login of ${esc(m.name || m.email)}?</h2><p>They will not be able to sign in. They stay in the team, and their sign-in history is kept in their full record.</p><div class="flex end mt14"><button class="btn ghost" data-x>Cancel</button><button class="btn red" id="ld_go">Remove login</button></div>`);
      md.querySelector('#ld_go').onclick = async () => { try { await call('memberRemove', { id: m.id }); md.close(); toast('Login removed.'); again(); } catch (e) { toast(e.message); } }; });
    return r;
  };
})();
function showTemp(title, who, email, pw) {
  modal(`<h2>${esc(title)}</h2><p>Tell <b>${esc(who)}</b> these details in person. They will be asked to choose their own password at first sign-in.</p>
    <div class="idbox"><div class="row"><span class="muted">Email</span><b>${esc(email)}</b></div><div class="row"><span class="muted">Temporary password</span><b class="mono">${esc(pw)}</b></div></div>
    <div class="small muted mt8">Mitakshara does not show this password again. Do not send it by WhatsApp or email.</div><div class="flex end mt14"><button class="btn" data-x>Done</button></div>`);
}
function giveLogin(t, name, again) {
  const pw = tempPassword();
  const m = modal(`<h2>Give ${esc(name(t))} a login</h2>
    <label for="gl_email">Their email (they sign in with it)</label><input id="gl_email" type="email" value="${esc(t.email || '')}" autocomplete="off">
    <label>What they may see and do</label>${permsBox(PRESET_TICKS.practice)}
    <div class="flex end mt14"><button class="btn ghost" data-x>Cancel</button><button class="btn" id="gl_go">Make login</button></div><div class="err" id="gl_err"></div>`);
  const ticks = wirePerms(m);
  m.querySelector('#gl_go').onclick = async () => {
    const email = m.querySelector('#gl_email').value.trim();
    if (!ticks().length) { m.querySelector('#gl_err').textContent = 'Tick at least one thing this person may do.'; return; }
    try { await call('memberAdd', { id: t.id, email, name: name(t), perms: ticks(), password: pw }); m.close(); again(); showTemp('Login made', name(t), email.toLowerCase(), pw); }
    catch (e) { m.querySelector('#gl_err').textContent = e.message; }
  };
}
function changeAccess(t, mem, name, again) {
  const m = modal(`<h2>What ${esc(name(t))} may see and do</h2>${permsBox(mem.perms)}<div class="small muted mt8">Changes apply the next time they sign in.</div>
    <div class="flex end mt14"><button class="btn ghost" data-x>Cancel</button><button class="btn" id="ca_go">Save</button></div><div class="err" id="ca_err"></div>`);
  const ticks = wirePerms(m);
  m.querySelector('#ca_go').onclick = async () => {
    if (!ticks().length) { m.querySelector('#ca_err').textContent = 'Tick at least one, or use "Login off" instead.'; return; }
    try { await call('memberUpdate', { id: mem.id, perms: ticks() }); m.close(); toast('Saved. It applies at their next sign-in.'); again(); } catch (e) { m.querySelector('#ca_err').textContent = e.message; }
  };
}
function newPasswordFor(mem, again) {
  const md = modal(`<h2>New password for ${esc(mem.name || mem.email)}?</h2><p>Their old password stops working. They choose their own again at next sign-in.</p><div class="flex end mt14"><button class="btn ghost" data-x>Cancel</button><button class="btn" id="np_go">Make new password</button></div>`);
  md.querySelector('#np_go').onclick = async () => { const pw = tempPassword(); try { await call('memberReset', { id: mem.id, password: pw }); md.close(); again(); showTemp('New password made', mem.name || mem.email, mem.email, pw); } catch (e) { toast(e.message); } };
}

/* ---- one person's full record: details, status, login, access, work and activity (the advocate only) ---- */
async function fullRecord(id, members) {
  const t = (D.team || []).find(x => x.id === id); if (!t) return;
  const nm = t.first_name ? `${t.first_name} ${t.last_name || ''}`.trim() : (t.name || '');
  const logins = (members || []).filter(x => x.id === id), login = logins.find(x => !x.removed) || logins[0];
  let activity = []; try { activity = ((await call('getData', { key: 'activity' })) || []).filter(a => a.id === id).reverse(); } catch {}
  const A = t.addr || {}, addr = [A.line1, A.line2, A.city || A.district, A.state, A.pin].filter(Boolean).join(', ');
  const row = (k, v) => (v ? `<div class="row"><span class="muted">${esc(k)}</span><b>${esc(v)}</b></div>` : '');
  const t0 = todayISO(), caseTitle = cid => { const c = (D.cases || []).find(x => x.id === cid); return c ? (c.title || c.code || '') : ''; };
  const attended = (D.hearings || []).filter(h => h.done && (h.attended || []).includes(id)).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const coming = (D.hearings || []).filter(h => !h.done && h.date >= t0 && (h.assigned || []).includes(id)).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const led = (D.cases || []).filter(c => c.lead === id);
  const signins = login ? (login.signins || []).slice().reverse() : [];
  const status = t.deleted ? `Removed${t.removed_on ? ' on ' + fd(t.removed_on) : ''}` : t.active === false ? `Deactivated${t.inactive_since ? ' on ' + fd(t.inactive_since) : ''}` : 'Active';
  const m = modal(`<h2>${esc(nm)}</h2><div class="muted">${esc(t.role || '')} · ${esc(status)}</div>
    <div class="minis mt14"><div class="mini"><span>Hearings attended</span><b>${attended.length}</b><i>${attended[0] ? 'last ' + fd(attended[0].date) : 'none yet'}</i></div><div class="mini"><span>Cases led</span><b>${led.length}</b><i>${led.filter(c => c.status !== 'Completed').length} running</i></div><div class="mini"><span>Coming hearings</span><b>${coming.length}</b><i>assigned</i></div><div class="mini"><span>Sign-ins</span><b>${signins.length}</b><i>${login && login.lastUnlock ? 'last ' + ftime(login.lastUnlock) : 'never'}</i></div></div>
    <div class="grid g2"><div class="card"><h3>Details</h3>${row('Mobile', t.mobile)}${row('Second mobile', t.mobile2)}${row('Email', t.email)}${row('Gender', t.gender)}${row('Date of birth', t.dob ? fd(t.dob) : '')}${row('Father or mother', t.parent_name)}${row('Enrolment no.', t.enrolment)}${row('PAN', t.pan)}${row('Aadhaar (last 4)', t.aadhaar_last4)}${row('Address', addr)}${row('Emergency contact', [t.emergency_name, t.emergency_mobile].filter(Boolean).join(', '))}${row('Pay', t.pay)}${row('Joined', t.joined ? fd(t.joined) : '')}${row('Duties', (t.duties || []).join(', '))}${row('Note', t.note)}</div>
    <div class="card"><h3>Login</h3>${login ? `${row('Email', login.email)}${row('Status', login.removed ? `Removed${login.removedAt ? ' on ' + fd(login.removedAt) : ''}` : login.disabled ? 'Switched off' : 'On')}${row('Made on', login.created ? fd(login.created) : '')}<div class="small mt8"><b>Allowed to:</b></div><ul class="small">${(login.perms || []).map(p => `<li>${esc(PERM_NAME[p] || p)}</li>`).join('') || '<li>nothing</li>'}</ul>` : '<div class="small muted">Never had a login.</div>'}
      ${signins.length ? `<div class="small mt8"><b>Sign-ins</b> (newest first)</div><div class="small muted scrollbox">${signins.slice(0, 200).map(x => esc(ftime(x))).join('<br>')}</div>` : ''}</div></div>
    <div class="grid g2"><div class="card"><h3>Work</h3>${led.length ? `<div class="small"><b>Cases led</b></div><ul class="small">${led.slice(0, 30).map(c => `<li>${esc(c.title || c.code || '')} <span class="muted">${esc(c.status || '')}</span></li>`).join('')}</ul>` : ''}
      ${attended.length ? `<div class="small"><b>Hearings attended</b></div><ul class="small">${attended.slice(0, 30).map(h => `<li>${fd(h.date)}: ${esc(caseTitle(h.case_id))}${h.purpose ? ' (' + esc(h.purpose) + ')' : ''}</li>`).join('')}</ul>` : ''}
      ${coming.length ? `<div class="small"><b>Coming hearings</b></div><ul class="small">${coming.slice(0, 30).map(h => `<li>${fd(h.date)}: ${esc(caseTitle(h.case_id))}</li>`).join('')}</ul>` : ''}${!led.length && !attended.length && !coming.length ? '<div class="small muted">No cases or hearings yet.</div>' : ''}</div>
    <div class="card"><h3>What they did in Mitakshara</h3>${activity.length ? `<div class="small scrollbox tall">${activity.slice(0, 300).map(a => `${esc(ftime(a.at))}: ${esc(a.kind === 'change' ? 'Changed ' + (KEY_NAMES[a.what] || a.what) : a.what)}${a.n > 1 ? ` (${a.n} times)` : ''}`).join('<br>')}</div>` : '<div class="small muted">Nothing recorded yet. Changes made with their own login show here.</div>'}</div></div>
    <div class="flex end mt14">${t.deleted || t.active === false ? '<button class="btn ghost sm red-text" id="fr_erase">Erase personal details</button>' : ''}<button class="btn" data-x>Close</button></div>`);
  const er = m.querySelector('#fr_erase');
  if (er) er.onclick = () => {
    const c = modal(`<h2>Erase ${esc(nm)}'s personal details?</h2><p>Mobile, email, date of birth, PAN, Aadhaar, address, emergency contact, pay and note are deleted for good, and so are their login email and sign-in times. The name stays in past cases and hearings. Use this when a former team member asks for their details to be removed.</p><p class="small muted">Old backup files made before today still hold these details. ID copies you attached for them are documents: delete those separately.</p><label>Type ERASE to confirm</label><input id="er_t"><div class="flex end mt14"><button class="btn ghost" data-x>Cancel</button><button class="btn red" id="er_go">Erase</button></div>`);
    c.querySelector('#er_go').onclick = async () => { if (c.querySelector('#er_t').value.trim() !== 'ERASE') return toast('Type ERASE in capital letters.');
      Object.assign(t, { mobile: '', mobile2: '', email: '', dob: '', pan: '', aadhaar_last4: '', addr: {}, parent_name: '', emergency_name: '', emergency_mobile: '', pay: '', note: '', erased_on: todayISO() });
      await saveD('team'); try { await call('memberPurge', { id }); } catch {} c.close(); m.close(); toast('Personal details erased.'); PAGES.Team(); };
  };
}
const KEY_NAMES = { clients: 'clients', cases: 'cases', hearings: 'hearings', events: 'diary events', documents: 'documents', counters: 'case numbers', drafts: 'drafts', templates: 'templates', library: 'library', law_items: 'law updates', law_settings: 'law library settings', invoices: 'bills', payments: 'payments', expenses: 'expenses', client_money: 'client money', fixed_fees: 'fixed fees', stamp_rates: 'stamp rates' };

/* ---- help topics ---- */
if (typeof HELP !== 'undefined' && Array.isArray(HELP)) HELP.push(
  { p: 'Team', t: 'Give a junior or clerk their own login', k: 'login junior staff clerk munshi password access team user', steps: [{ go: () => { S.tab = 'Team'; shellView(); }, s: '#tm_logins', x: 'Add the person to the team first. Then, under "Logins and what each person may do", press Give login, tick what they may see and do (or Tick all), and tell them the temporary password in person.' }] },
  { p: 'Settings', t: 'What Mitakshara shares, and what it never shares', k: 'privacy data share usage counts server', steps: [{ go: () => { S.tab = 'Settings'; shellView(); }, s: '#set_share', x: 'Only numbers and screen names are sent once a day. Client names, case details and documents never leave this computer.' }] });
