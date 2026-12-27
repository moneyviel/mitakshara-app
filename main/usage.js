'use strict';
/*
 * Usage counts sent once a day to Mitakshara's licence server, so the seller can support each chamber.
 * Only numbers and screen names are kept and sent: minutes in use, times opened, which screens were
 * visited, how many clients/cases/hearings exist, and the team list (name, role, whether they have a
 * login, last sign-in). Never client names, case details, documents, notes or money amounts.
 * The counts are kept in a small plain file next to the licence (no case data is in it).
 */
const fs = require('fs');
const path = require('path');

const PAGES = ['Today', 'Clients', 'Cases', 'Diary', 'Team', 'Drafting', 'Calculators', 'Law Library', 'Accounts', 'Settings', 'Help'];
const KEEP_DAYS = 30, SEND_DAYS = 7;
const pad = n => String(n).padStart(2, '0');
const dayOf = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const cut = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

/* What the counts look like for one chamber's data (pure, so it can be tested). */
function countsOf(data, members, today = dayOf()) {
  const d = data || {}, arr = k => (Array.isArray(d[k]) ? d[k] : []);
  const plus = n => { const t = new Date(today + 'T00:00:00'); t.setDate(t.getDate() + n); return dayOf(t); };
  const in30 = plus(30), ago30 = plus(-30);
  const hearings = arr('hearings'), cases = arr('cases').filter(c => !c.deleted), team = arr('team').filter(t => !t.deleted && t.id !== 'me');
  return {
    clients: arr('clients').filter(c => !c.deleted).length, cases: cases.length, cases_open: cases.filter(c => c.status !== 'Completed').length,
    hearings_next30: hearings.filter(h => !h.done && h.date >= today && h.date <= in30).length, hearings_done30: hearings.filter(h => h.done && h.date >= ago30 && h.date <= today).length,
    documents: arr('documents').length, drafts: arr('drafts').length, templates: arr('templates').length, invoices: arr('invoices').length,
    events: arr('events').length, library: arr('library').length, team_active: team.filter(t => t.active !== false).length,
    team_logins: (members || []).filter(m => !m.disabled).length,
  };
}
function teamOf(data, members, now = Date.now(), names = true) {
  const list = Array.isArray(data && data.team) ? data.team.filter(t => !t.deleted && t.id !== 'me') : [];
  const week = now - 7 * 864e5;
  return list.slice(0, 100).map((t, i) => {
    const m = (members || []).find(x => x.id === t.id);
    return { name: names ? cut(t.first_name ? `${t.first_name} ${t.last_name || ''}` : t.name, 80) : `Team member ${i + 1}`, role: cut(t.role, 40), active: t.active !== false,
      login: !!(m && !m.disabled), level: m ? m.level : '', last_signin: m ? m.lastUnlock || '' : '', signins_7d: m ? (m.signins || []).filter(s => Date.parse(s) >= week).length : 0 };
  }).filter(t => t.name);
}
function profileOf(data, owner) {
  const P = (data && data.practice) || {};
  return { name: cut(P.advocate || (owner && owner.name), 80), firm: cut(P.firm, 120), phone: cut(P.phone, 20).replace(/[^0-9+ -]/g, ''), email: cut(P.email || (owner && owner.email), 200), city: cut(P.city, 60), state: cut(P.state, 60) };
}

class Usage {
  constructor(dir) { this.file = path.join(dir, 'usage.json'); this.s = this.read(); }
  read() { try { const s = JSON.parse(fs.readFileSync(this.file, 'utf8')); return s && typeof s === 'object' && s.days ? s : { days: {} }; } catch { return { days: {} }; } }
  write() {
    const keep = dayOf(new Date(Date.now() - KEEP_DAYS * 864e5));
    for (const k of Object.keys(this.s.days)) if (k < keep) delete this.s.days[k];
    try { const t = this.file + '.tmp'; fs.writeFileSync(t, JSON.stringify(this.s), { mode: 0o600 }); fs.renameSync(t, this.file); } catch {}
  }
  today() { const k = dayOf(); return (this.s.days[k] = this.s.days[k] || { minutes: 0, sessions: 0, pages: {}, signins: { owner: 0, members: 0 } }); }
  signin(kind) { const t = this.today(); t.sessions++; t.signins[kind === 'member' ? 'members' : 'owner']++; this.write(); }
  page(tab) { if (!PAGES.includes(tab)) return; const t = this.today(); t.pages[tab] = Math.min(100000, (t.pages[tab] || 0) + 1); this.write(); }
  minute() { const t = this.today(); t.minutes = Math.min(1440, t.minutes + 1); this.write(); }
  /* keep the newest counts of the chamber while it is open, so a report can be sent later even when locked */
  snapshot(data, members, owner) { this.s.counts = countsOf(data, members); this.s.team = teamOf(data, members, Date.now(), this.shareNames()); this.s.profile = profileOf(data, owner); this.write(); }
  shareNames() { return this.s.shareNames !== false; }
  setShareNames(on) { this.s.shareNames = !!on; this.write(); }
  payload() {
    const since = dayOf(new Date(Date.now() - (SEND_DAYS - 1) * 864e5));
    const days = Object.entries(this.s.days).filter(([k]) => k >= since).map(([day, v]) => ({ day, ...v }));
    return { days, counts: this.s.counts || {}, team: this.s.team || [], profile: this.s.profile || {} };
  }
  due() { return this.s.sentAt ? Date.now() - Date.parse(this.s.sentAt) > 6 * 3600e3 : true; }
  sent() { this.s.sentAt = new Date().toISOString(); this.write(); }
}
module.exports = { Usage, countsOf, teamOf, profileOf, PAGES, dayOf };
