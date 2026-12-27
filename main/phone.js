'use strict';
/* Phone view: a read-only page with the Diary, today's hearings and the case list, served on this
   computer's Wi-Fi address only while the lawyer turns it on. A long random code is needed; it stops after
   60 minutes or when Mitakshara locks. Nothing is sent to the internet. */
const http = require('http');
const os = require('os');
const crypto = require('crypto');
const LIMIT = 60 * 60 * 1000;
const lanIp = () => { const out = []; for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) if (a.family === 'IPv4' && !a.internal && !/^169\.254\./.test(a.address)) out.push(a.address);
  return out.find(x => /^192\.168\./.test(x)) || out.find(x => /^10\./.test(x)) || out.find(x => /^172\.(1[6-9]|2\d|3[01])\./.test(x)) || out[0] || ''; };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
module.exports = function (c) {
  let srv = null, token = '', until = 0, timer = null, url = '';
  const stop = () => { clearTimeout(timer); if (srv) { try { srv.close(); srv.closeAllConnections && srv.closeAllConnections(); } catch {} } srv = null; token = ''; until = 0; url = ''; };
  const page = () => {
    const d = c.vault().data || {}; const today = new Date(); const iso = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    const t0 = iso(today); const end = new Date(today); end.setDate(end.getDate() + 30); const t30 = iso(end);
    const cases = d.cases || [], clients = d.clients || [], team = d.team || []; const cs = id => cases.find(k => k.id === id) || {}; const cl = id => clients.find(k => k.id === id) || {};
    const who = ids => (ids || []).map(i => i === 'me' ? 'Me' : ((team.find(t => t.id === i) || {}).first || (team.find(t => t.id === i) || {}).name || '')).filter(Boolean).join(', ');
    const fdd = s => { const x = new Date(s + 'T00:00:00'); return x.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }); };
    const hs = (d.hearings || []).filter(h => !h.done && h.date >= t0 && h.date <= t30).sort((a, b) => a.date.localeCompare(b.date) || (a.item_no || '').localeCompare(b.item_no || ''));
    const pending = (d.hearings || []).filter(h => !h.done && h.date < t0).length;
    const evs = (d.events || []).filter(e => e.date >= t0 && e.date <= t30);
    const days = [...new Set([...hs.map(h => h.date), ...evs.map(e => e.date)])].sort();
    const court = k => [k.court_name || k.court_level, k.district].filter(Boolean).join(', ');
    const body = days.map(day => `<h2 class="${day === t0 ? 'today' : ''}">${day === t0 ? 'Today · ' : ''}${esc(fdd(day))}</h2>${hs.filter(h => h.date === day).map(h => { const k = cs(h.case_id); return `<div class="it"><b>${esc(k.title || cl(k.client_id).name || '')}</b><div>${esc(k.code || '')}${k.case_no ? ' · No. ' + esc(k.case_no) + (k.case_year ? '/' + esc(k.case_year) : '') : ''}</div><div class="m">${esc(court(k))}${h.item_no ? ' · Item ' + esc(h.item_no) : ''}${h.purpose ? ' · ' + esc(h.purpose) : ''}${who(h.assigned) ? ' · ' + esc(who(h.assigned)) : ''}</div></div>`; }).join('')}${evs.filter(e => e.date === day).map(e => `<div class="it ev"><b>${esc(e.title)}</b><div class="m">${esc(e.type)}${e.time ? ' · ' + esc(e.time) : ''}</div></div>`).join('')}`).join('') || '<p>No hearings in the next 30 days.</p>';
    const active = cases.filter(k => k.status !== 'Completed' && k.status !== 'Deleted').sort((a, b) => (a.code || '').localeCompare(b.code || ''));
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Mitakshara · Diary</title><style>body{margin:0;font:15px -apple-system,"Segoe UI",Roboto,sans-serif;background:#F7F5F0;color:#1F2933}header{background:#0F2A44;color:#fff;padding:14px 16px;position:sticky;top:0}header b{color:#E9DCC4}header small{display:block;color:#B9C7D6;margin-top:2px}main{padding:6px 12px 40px}h2{font-size:14px;color:#0F2A44;margin:18px 2px 6px;border-bottom:2px solid #E6E0D4;padding-bottom:4px}h2.today{color:#B08D57}.it{background:#fff;border:1px solid #E6E0D4;border-left:4px solid #0F2A44;border-radius:10px;padding:10px 12px;margin:8px 0}.it.ev{border-left-color:#B08D57}.m{color:#6B7684;font-size:13px;margin-top:3px}.warn{background:#FFF4E5;border:1px solid #F0C27B;border-radius:10px;padding:10px;margin:10px 0}details{margin-top:20px}summary{font-weight:600;color:#0F2A44}table{width:100%;border-collapse:collapse;font-size:13px}td{border-bottom:1px solid #eee;padding:6px 4px;vertical-align:top}</style></head><body><header><b>Mitakshara</b> · Diary<small>Read-only phone view · updated ${esc(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }))} · pull down to refresh</small></header><main>
      ${pending ? `<div class="warn">${pending} past hearing${pending === 1 ? '' : 's'} still need the outcome recorded (on the computer).</div>` : ''}${body}
      <details><summary>Active cases (${active.length})</summary><table>${active.map(k => `<tr><td><b>${esc(k.code || '')}</b><br>${esc(k.title || '')}</td><td>${esc(court(k))}</td></tr>`).join('')}</table></details></main></body></html>`;
  };
  return {
    async phoneStatus() { c.needOpen(); return srv ? { on: true, url, until } : { on: false }; },
    async phoneStop() { stop(); return true; },
    async phoneStart() {
      c.needOpen(); stop();
      const ip = lanIp(); if (!ip) throw new Error('This computer is not on a Wi-Fi or network. Connect to Wi-Fi first.');
      token = crypto.randomBytes(18).toString('base64url'); until = Date.now() + LIMIT; let hits = 0;
      srv = http.createServer((req, res) => {
        const ok = req.method === 'GET' && req.url === '/m/' + token;
        if (!c.vault().isUnlocked() || Date.now() > until) { stop(); res.writeHead(410).end(); return; }
        if (!ok || ++hits > 2000) { res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found'); return; }
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'", 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer' });
        res.end(page());
      });
      await new Promise((ok, no) => { srv.once('error', no); srv.listen(0, ip, ok); });
      url = `http://${ip}:${srv.address().port}/m/${token}`;
      timer = setTimeout(stop, LIMIT);
      return { on: true, url, until };
    },
    phoneStopNow: stop,
  };
};
