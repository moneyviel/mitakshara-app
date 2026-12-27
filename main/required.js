'use strict';
/* Compulsory updates. Our servers can say "every copy older than version X must update first".
   That instruction is signed with our release key together with the time it was set, so nobody can fake it
   by editing files, and a newer instruction (even a lower one, to correct a mistake) replaces an older one.
   It also travels inside the signed licence certificate, so it works even when the computer is offline.
   A copy is kept in two places, so deleting one file does not remove it. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const RELEASE_PUBLIC_KEY = 'MCowBQYDK2VwAyEANYHs0NNTcsYMtN1ceSYzmFk34ktBATtB8XKMrBbQrcc=';
const VER = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;
const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) > (y[i] || 0)) return true; if ((x[i] || 0) < (y[i] || 0)) return false; } return false; };
const checkSig = (min, seq, sig) => { try { return VER.test(String(min)) && Number.isSafeInteger(seq) && seq > 0 && !!sig && crypto.verify(null, Buffer.from(`mitakshara-min|${min}|${seq}`), crypto.createPublicKey({ key: Buffer.from(RELEASE_PUBLIC_KEY, 'base64'), format: 'der', type: 'spki' }), Buffer.from(String(sig), 'base64')); } catch { return false; } };
const places = dir => [path.join(dir, 'required.json'), path.join(dir, '..', '.mk-state')];
const readOne = f => { try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); return checkSig(j.min, j.seq, j.sig) ? j : null; } catch { return null; } };
module.exports = {
  newer, checkSig,
  /* the most recent signed instruction seen ({min, seq}) or null */
  read(dir) { let best = null; for (const f of places(dir)) { const j = readOne(f); if (j && (!best || j.seq > best.seq)) best = j; } return best; },
  save(dir, min, seq, sig) {
    if (!checkSig(min, seq, sig)) return false; const cur = this.read(dir);
    const rec = cur && cur.seq >= seq ? cur : { min, seq, sig };
    for (const f of places(dir)) { try { fs.mkdirSync(path.dirname(f), { recursive: true }); const t = f + '.tmp'; fs.writeFileSync(t, JSON.stringify(rec), { mode: 0o600 }); fs.renameSync(t, f); } catch {} }
    return true;
  },
  /* the version this copy must update to, or null. The more recent of the certificate and the saved instruction wins. */
  needed(dir, version, certMin, certIat) {
    const saved = this.read(dir), certAt = Date.parse(certIat || '') || 0;
    let need = null;
    if (saved && saved.seq >= certAt) need = saved.min; else if (certMin && VER.test(String(certMin))) need = String(certMin);
    return need && newer(need, version) ? need : null;
  },
};
