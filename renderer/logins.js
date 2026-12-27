'use strict';
/* Team logins (v0.8): juniors and staff sign in with their own email and password.
   The advocate (owner) gives each login one of three access levels; the app engine enforces it.
   Also: the "What Mitakshara shares" card, and the count of which screen is opened (numbers only). */
const LEVEL_INFO = {
  full: { t: 'Full access', x: 'Every screen, including Accounts and the AI helper. Not your own settings: password, Recovery Kit, licence, backups, digital signature, team, lists and research keys.', tabs: null },
  practice: { t: 'Practice (no accounts)', x: 'Clients, cases, diary, team list, drafting, law library and calculators. No Accounts screen and no AI helper. Fees written on a case and bill PDFs kept in client documents can still be seen.', hide: ['Accounts'] },
  diary: { t: 'Diary and cases', x: 'Today, clients, cases, diary and calculators only. Good for a clerk or munshi. Fees written on a case can still be seen.', only: ['Today', 'Clients', 'Cases', 'Diary', 'Calculators', 'Settings'] },
};
const whoNow = () => (S.status && S.status.vault && S.status.vault.who) || { kind: 'owner' };
const isMember = () => whoNow().kind === 'member';
const tabAllowed = t => { const w = whoNow(); if (w.kind !== 'member') return true; const L = LEVEL_INFO[w.level] || LEVEL_INFO.diary; if (L.only) return L.only.includes(t); return !(L.hide || []).includes(t); };

/* a strong temporary password the owner can read out to a junior (they change it at first sign-in) */
function tempPassword() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ', a = 'abcdefghijkmnpqrstuvwxyz', d = '23456789', y = '@#$%&*+=?';
  const r = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;
  const pick = s => s[r(s.length)];
  const chars = [pick(A), pick(A), pick(a), pick(a), pick(a), pick(a), pick(d), pick(d), pick(d), pick(y), pick(a), pick(A)];
  for (let i = chars.length - 1; i > 0; i--) { const j = r(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join('');
}

(() => {
  const prev = saveD;
  saveD = async (...keys) => prev(...(isMember() && keys.length > 1 ? keys.filter(k => k !== 'team' && k !== 'lists') : keys));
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
    S._counted = null; S._noticeAsked = false;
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
  const w = whoNow(), L = LEVEL_INFO[w.level] || LEVEL_INFO.diary;
  page(`<div class="top"><div><h1>Settings</h1><div class="muted">Your own login on this computer.</div></div></div>
   <div class="grid g2"><div class="card"><h2>My login</h2>
    <div class="row"><span class="muted">Name</span><b>${esc(w.name || '')}</b></div>
    <div class="row"><span class="muted">Access</span><span class="tag">${esc(L.t)}</span></div>
    <div class="small muted mt8">${esc(L.x)}</div>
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

/* ---- Team page: the owner gives, changes and removes logins ---- */
(() => {
  const prev = PAGES.Team;
  PAGES.Team = async (...a) => {
    const r = await prev(...a);
    if (isMember()) { $$('#tm_add,[data-tmedit],[data-tmoff],[data-tmact],[data-tmdel]').forEach(x => x.remove()); return r; }
    let members = []; try { members = await call('membersList'); } catch { return r; }
    const people = (D.team || []).filter(t => !t.deleted && t.id !== 'me');
    // a login whose person was removed from the team stays listed, so it can always be removed
    for (const x of members) if (!people.some(t => t.id === x.id)) people.push({ id: x.id, name: x.name || x.email, role: 'Removed from the team', active: false, orphan: true });
    const name = t => (t.first_name ? `${t.first_name} ${t.last_name || ''}`.trim() : (t.name || ''));
    const rows = people.map(t => {
      const m = members.find(x => x.id === t.id);
      const state = !m ? '<span class="small muted">No login</span>' : m.disabled ? '<span class="tag grey">Switched off</span>' : m.mustChange ? '<span class="tag">Waiting for first sign-in</span>' : '<span class="tag ok">Active</span>';
      const acts = !m ? (t.orphan ? '' : `<button class="btn ghost sm" data-lgive="${esc(t.id)}">Give login</button>`)
        : `<select class="w-auto" data-llevel="${esc(t.id)}">${Object.entries(LEVEL_INFO).map(([k, v]) => `<option value="${k}" ${m.level === k ? 'selected' : ''}>${esc(v.t)}</option>`).join('')}</select>
           <button class="btn ghost sm" data-lreset="${esc(t.id)}">New password</button><button class="btn ghost sm" data-loff="${esc(t.id)}">${m.disabled ? 'Switch on' : 'Switch off'}</button><button class="btn ghost sm red-text" data-ldel="${esc(t.id)}">Remove login</button>`;
      return `<tr><td><b>${esc(name(t))}</b>${t.active === false ? ' <span class="tag grey">Inactive</span>' : ''}<div class="small muted">${esc(t.role || '')}</div></td><td>${m ? esc(m.email) : '-'}</td><td>${state}</td><td>${m && m.lastUnlock ? ftime(m.lastUnlock) : '-'}</td><td><div class="flex">${acts}</div></td></tr>`;
    }).join('');
    $('#page').insertAdjacentHTML('beforeend', `<div class="card mt14" id="tm_logins"><h2>Logins for your team</h2>
      <div class="small muted">Each person signs in on this computer with their own email and password. They see only what their access allows. You keep full control and can switch a login off at any time. Removing or pausing someone in the team also switches their login off.</div>
      <div class="small mt8"><b>Give logins only to people you trust with the chamber's data.</b> Access levels decide what Mitakshara shows; they are not a separate lock. Someone who copied this computer's data files while they had a login could still open that copy.</div>
      <div class="grid g3 mt8">${Object.values(LEVEL_INFO).map(v => `<div class="mini"><span>${esc(v.t)}</span><i>${esc(v.x)}</i></div>`).join('')}</div>
      ${people.length ? `<div class="tblwrap mt14"><table class="tbl"><thead><tr><th>Team member</th><th>Login email</th><th>Login</th><th>Last sign-in</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : '<div class="small muted mt14">Add a team member above first, then give them a login here.</div>'}</div>`);
    const again = () => PAGES.Team();
    $$('[data-lgive]').forEach(b => b.onclick = () => giveLogin(people.find(t => t.id === b.dataset.lgive), name, again));
    $$('[data-llevel]').forEach(s => s.onchange = async () => { try { await call('memberUpdate', { id: s.dataset.llevel, level: s.value }); toast('Access changed. It applies at their next sign-in.'); } catch (e) { toast(e.message); } });
    $$('[data-lreset]').forEach(b => b.onclick = () => newPasswordFor(members.find(x => x.id === b.dataset.lreset), again));
    $$('[data-loff]').forEach(b => b.onclick = async () => { const m = members.find(x => x.id === b.dataset.loff); try { await call('memberUpdate', { id: m.id, disabled: !m.disabled }); toast(m.disabled ? 'Login switched on.' : 'Login switched off. They cannot sign in now.'); again(); } catch (e) { toast(e.message); } });
    $$('[data-ldel]').forEach(b => b.onclick = () => { const m = members.find(x => x.id === b.dataset.ldel);
      const md = modal(`<h2>Remove the login of ${esc(m.name || m.email)}?</h2><p>They will not be able to sign in. Their name stays in the team and in past records.</p><div class="flex end mt14"><button class="btn ghost" data-x>Cancel</button><button class="btn red" id="ld_go">Remove login</button></div>`);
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
    <label for="gl_level">What they may open</label><select id="gl_level">${Object.entries(LEVEL_INFO).map(([k, v]) => `<option value="${k}" ${k === 'practice' ? 'selected' : ''}>${esc(v.t)}</option>`).join('')}</select><div class="small muted" id="gl_x"></div>
    <div class="flex end mt14"><button class="btn ghost" data-x>Cancel</button><button class="btn" id="gl_go">Make login</button></div><div class="err" id="gl_err"></div>`);
  const x = () => { m.querySelector('#gl_x').textContent = LEVEL_INFO[m.querySelector('#gl_level').value].x; }; m.querySelector('#gl_level').onchange = x; x();
  m.querySelector('#gl_go').onclick = async () => {
    const email = m.querySelector('#gl_email').value.trim();
    try { await call('memberAdd', { id: t.id, email, name: name(t), level: m.querySelector('#gl_level').value, password: pw }); m.close(); again(); showTemp('Login made', name(t), email.toLowerCase(), pw); }
    catch (e) { m.querySelector('#gl_err').textContent = e.message; }
  };
}
function newPasswordFor(mem, again) {
  const md = modal(`<h2>New password for ${esc(mem.name || mem.email)}?</h2><p>Their old password stops working. They choose their own again at next sign-in.</p><div class="flex end mt14"><button class="btn ghost" data-x>Cancel</button><button class="btn" id="np_go">Make new password</button></div>`);
  md.querySelector('#np_go').onclick = async () => { const pw = tempPassword(); try { await call('memberReset', { id: mem.id, password: pw }); md.close(); again(); showTemp('New password made', mem.name || mem.email, mem.email, pw); } catch (e) { toast(e.message); } };
}

/* ---- help topics ---- */
if (typeof HELP !== 'undefined' && Array.isArray(HELP)) HELP.push(
  { p: 'Team', t: 'Give a junior or clerk their own login', k: 'login junior staff clerk munshi password access team user', steps: [{ go: () => { S.tab = 'Team'; shellView(); }, s: '#tm_logins', x: 'Add the person to the team first. Then, under "Logins for your team", press Give login, choose what they may open, and tell them the temporary password in person.' }] },
  { p: 'Settings', t: 'What Mitakshara shares, and what it never shares', k: 'privacy data share usage counts server', steps: [{ go: () => { S.tab = 'Settings'; shellView(); }, s: '#set_share', x: 'Only numbers and screen names are sent once a day. Client names, case details and documents never leave this computer.' }] });
