'use strict';
/*
 * Mitakshara encrypted vault.
 * - All client/case data lives in one AES-256-GCM encrypted file (data.enc).
 * - A random 256-bit master key encrypts the data. The master key itself is
 *   stored only in wrapped (encrypted) form: once under a key derived from the
 *   user's password, once under a key derived from the 24-word Recovery Kit.
 * - Keys are derived with scrypt (memory-hard), so guessing passwords is slow.
 * - The master key never leaves this (main) process; the screen only gets data.
 * - Team logins (v0.8): a junior or staff member can have their own email and password.
 *   The same master key is wrapped once more under their password. What each login may
 *   open (its "level") is enforced in the main process, not only on the screen.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const WORDS = require('./words');

const SCRYPT = { N: 1 << 17, r: 8, p: 1, maxmem: 512 * 1024 * 1024 };
const VERSION = 1;

function kdf(secret, salt) {
  return crypto.scryptSync(Buffer.from(secret.normalize('NFKC'), 'utf8'), salt, 32, SCRYPT);
}
function seal(key, plain, aad) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  if (aad) c.setAAD(Buffer.from(aad));
  const ct = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]);
}
function open(key, blob, aad) {
  const iv = blob.subarray(0, 12), tag = blob.subarray(12, 28), ct = blob.subarray(28);
  const d = crypto.createDecipheriv('aes-256-gcm', key, iv);
  if (aad) d.setAAD(Buffer.from(aad));
  d.setAuthTag(tag);
  return Buffer.concat([d.update(ct), d.final()]);
}

/* 24 words = 256 bits of randomness + 8-bit checksum (BIP-39 scheme) */
function newRecoveryPhrase() {
  const ent = crypto.randomBytes(32);
  const cs = crypto.createHash('sha256').update(ent).digest()[0];
  let bits = [...ent].map(b => b.toString(2).padStart(8, '0')).join('') + cs.toString(2).padStart(8, '0');
  const out = [];
  for (let i = 0; i < 24; i++) out.push(WORDS[parseInt(bits.slice(i * 11, i * 11 + 11), 2)]);
  return out;
}
function normalizePhrase(p) {
  const words = String(p).toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);
  if (words.length !== 24) throw new Error('The Recovery Kit has 24 words. Please enter all 24.');
  for (const w of words) if (!WORDS.includes(w)) throw new Error(`"${w}" is not a Recovery Kit word. Please check the spelling.`);
  const bits = words.map(w => WORDS.indexOf(w).toString(2).padStart(11, '0')).join('');
  const ent = Buffer.from(bits.slice(0, 256).match(/.{8}/g).map(b => parseInt(b, 2)));
  const cs = parseInt(bits.slice(256), 2);
  if (crypto.createHash('sha256').update(ent).digest()[0] !== cs) throw new Error('These words do not form a valid Recovery Kit. Please check the order and spelling.');
  return words.join(' ');
}
/* A signature over each login's settings, made with a key that only the open workspace has. */
function membersSig(mk, members) {
  const k = crypto.createHmac('sha256', mk).update('mitakshara-members-v1').digest();
  const body = JSON.stringify((members || []).map(x => [x.id, x.email, x.level, !!x.disabled, !!x.mustChange, x.salt, x.wrapped]));
  return crypto.createHmac('sha256', k).update(body).digest();
}
/* What a team login may open. 'full': everything except the owner's own settings. 'practice': no Accounts.
   'diary': Today, Clients, Cases, Diary and Calculators only. */
const LEVELS = ['full', 'practice', 'diary'];
const OWNER_WRITE = ['practice', 'research_sources', 'ai_sites', 'law_sources', 'team', 'lists'];
// the advocate's keys and signing set-up: never given to a team login, whatever its level
const SECRET = ['ai_settings', 'dsc_demo', 'dsc_settings', 'backup_settings'];
// a team member's own personal and pay details, hidden from other logins
const TEAM_PRIVATE = ['pay', 'pan', 'aadhaar_last4', 'dob', 'parent_name', 'emergency_name', 'emergency_mobile', 'note', 'addr', 'mobile2'];
const ACCOUNTS = ['invoices', 'payments', 'expenses', 'client_money', 'fixed_fees'];
const WRITING = ['drafts', 'templates', 'library', 'law_items'];
/* For the main process: may this login read / change one data key? */
function mayRead(who, key) { if (!who || who.kind === 'owner') return true; if (SECRET.includes(key)) return false; if (who.level === 'full') return true; if (ACCOUNTS.includes(key)) return false; if (who.level === 'diary' && WRITING.includes(key)) return false; return true; }
function mayWrite(who, key) { if (!who || who.kind === 'owner') return true; if (OWNER_WRITE.includes(key)) return false; return mayRead(who, key); }
function passwordProblems(pw) {
  const p = [];
  if (!pw || pw.length < 10) p.push('at least 10 characters');
  if (!/[A-Z]/.test(pw)) p.push('a capital letter');
  if (!/[a-z]/.test(pw)) p.push('a small letter');
  if (!/[0-9]/.test(pw)) p.push('a number');
  if (!/[^A-Za-z0-9]/.test(pw)) p.push('a symbol');
  return p;
}

class Vault {
  constructor(dir) {
    this.dir = dir;
    this.metaPath = path.join(dir, 'vault.json');
    this.dataPath = path.join(dir, 'data.enc');
    this.mk = null;      // master key, only while unlocked
    this.data = null;    // decrypted data, only while unlocked
    this.who = null;     // { kind: 'owner' } or { kind: 'member', id, email, name, level, mustChange } while unlocked
    fs.mkdirSync(dir, { recursive: true });
  }
  exists() { return fs.existsSync(this.metaPath) && fs.existsSync(this.dataPath); }
  meta() { return JSON.parse(fs.readFileSync(this.metaPath, 'utf8')); }
  writeMeta(m) { const t = this.metaPath + '.tmp'; fs.writeFileSync(t, JSON.stringify(m, null, 1), { mode: 0o600 }); fs.renameSync(t, this.metaPath); }
  isUnlocked() { return !!this.mk; }
  profile() { if (!this.exists()) return null; const m = this.meta(); return { email: m.email, name: m.name, created: m.created }; }

  create({ name, email, password }) {
    if (this.exists()) throw new Error('This computer already has a Mitakshara account.');
    const probs = passwordProblems(password);
    if (probs.length) throw new Error('Password needs ' + probs.join(', ') + '.');
    email = String(email).trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Please enter a valid email address.');
    const mk = crypto.randomBytes(32);
    const phrase = newRecoveryPhrase();
    const pwSalt = crypto.randomBytes(16), rcSalt = crypto.randomBytes(16);
    const meta = {
      v: VERSION, app: 'Mitakshara', name: String(name).trim(), email, created: new Date().toISOString(),
      kdf: { alg: 'scrypt', N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p },
      pw: { salt: pwSalt.toString('base64'), wrapped: seal(kdf(password, pwSalt), mk, 'pw:' + email).toString('base64') },
      rc: { salt: rcSalt.toString('base64'), wrapped: seal(kdf(phrase.join(' '), rcSalt), mk, 'rc').toString('base64') },
      fails: 0, lockUntil: 0, autoLockMin: 10,
    };
    this.mk = mk; this.who = { kind: 'owner' };
    this.data = { schema: 1, created: meta.created, clients: [], cases: [], settings: {} };
    this.writeMeta(meta);
    this.save();
    return phrase;
  }

  unlock(email, password) {
    const m = this.meta();
    const now = Date.now();
    email = String(email).trim().toLowerCase();
    // each login has its own wrong-password count, so a junior's typing mistakes never lock the advocate out;
    // a ceiling over all logins together stops guessing across many emails
    const key = email === m.email ? 'owner' : 'm:' + crypto.createHash('sha256').update(email).digest('hex').slice(0, 16);
    m.failsBy = m.failsBy || {}; const f = m.failsBy[key] || { n: 0, until: 0 };
    const until = Math.max(f.until || 0, key === 'owner' ? (m.lockUntil || 0) : 0, m.allUntil || 0);
    if (until && now < until) {
      const s = Math.ceil((until - now) / 1000);
      throw new Error(`Too many wrong attempts. Please wait ${s > 60 ? Math.ceil(s / 60) + ' minutes' : s + ' seconds'}.`);
    }
    let who = { kind: 'owner' };
    try {
      if (email === m.email) this.mk = open(kdf(password, Buffer.from(m.pw.salt, 'base64')), Buffer.from(m.pw.wrapped, 'base64'), 'pw:' + m.email);
      else {
        const x = (m.members || []).find(t => t.email === email && !t.disabled);
        if (!x) { kdf(password, crypto.randomBytes(16)); throw new Error('x'); } // same time taken as a real login, so emails cannot be found out
        const mk = open(kdf(password, Buffer.from(x.salt, 'base64')), Buffer.from(x.wrapped, 'base64'), 'mpw:' + x.email);
        // the list of logins is signed with the workspace key: a level or switch changed by hand in this file is refused
        if (!m.membersSig || !crypto.timingSafeEqual(Buffer.from(m.membersSig, 'base64'), membersSig(mk, m.members))) { mk.fill(0); throw new Error('TAMPERED'); }
        this.mk = mk;
        x.lastUnlock = new Date().toISOString(); x.signins = [...(x.signins || []), x.lastUnlock].slice(-40);
        who = { kind: 'member', id: x.id, email: x.email, name: x.name, level: x.level, mustChange: !!x.mustChange };
      }
    } catch (e) {
      if (e && e.message === 'TAMPERED') throw new Error('The team logins on this computer were changed outside Mitakshara. Please ask the advocate to sign in once.');
      f.n = (f.n || 0) + 1;
      if (f.n >= 5) f.until = now + Math.min(60 * 60 * 1000, 30 * 1000 * Math.pow(2, f.n - 5));
      m.failsBy[key] = f; m.fails = (m.fails || 0) + 1;
      if (m.fails >= 25) { m.allUntil = now + 15 * 60 * 1000; m.fails = 15; }
      this.writeMeta(m);
      const left = Math.max(0, 5 - f.n);
      throw new Error('Email or password is not correct.' + (left && left < 3 ? ` ${left} attempt${left === 1 ? '' : 's'} left before a wait.` : ''));
    }
    this.data = JSON.parse(open(this.mk, fs.readFileSync(this.dataPath), 'data').toString('utf8'));
    if (m.failsBy) delete m.failsBy[key];
    m.fails = 0; m.lockUntil = 0; m.allUntil = 0;
    // the advocate signing in checks the list of logins: if anyone changed it by hand, every team login is switched off
    if (who.kind === 'owner' && (m.members || []).length && (!m.membersSig || !crypto.timingSafeEqual(Buffer.from(m.membersSig, 'base64'), membersSig(this.mk, m.members)))) {
      m.members.forEach(x => { x.disabled = true; }); m.loginsNotice = 'changed'; m.membersSig = membersSig(this.mk, m.members).toString('base64');
    }
    if (who.kind === 'owner') { m.lastUnlock = new Date().toISOString(); m.ownerSignins = [...(m.ownerSignins || []), m.lastUnlock].slice(-40); }
    this.writeMeta(m);
    this.who = who;
    return true;
  }

  /* ---- team logins: only the owner may add, change or remove them ---- */
  isOwner() { return !!this.mk && this.who && this.who.kind === 'owner'; }
  needOwner() { if (!this.isOwner()) throw new Error('Only the advocate who owns this Mitakshara can do this.'); }
  members() { const m = this.meta(); return (m.members || []).map(x => ({ id: x.id, email: x.email, name: x.name, level: x.level, disabled: !!x.disabled, mustChange: !!x.mustChange, created: x.created, lastUnlock: x.lastUnlock || '', signins: (x.signins || []).slice() })); }
  ownerSignins() { try { return (this.meta().ownerSignins || []).slice(); } catch { return []; } }
  signMembers(m) { m.membersSig = membersSig(this.mk, m.members || []).toString('base64'); }
  loginsNotice() { try { return this.meta().loginsNotice || ''; } catch { return ''; } }
  clearLoginsNotice() { this.needOwner(); const m = this.meta(); delete m.loginsNotice; this.writeMeta(m); }
  /* the advocate removed or paused a team member: their login stops too */
  syncMembers(team) {
    if (!this.isOwner()) return;
    const m = this.meta(); let changed = false;
    for (const x of m.members || []) { const t = (team || []).find(y => y.id === x.id); if (!x.disabled && (!t || t.deleted || t.active === false)) { x.disabled = true; changed = true; } }
    if (changed) { this.signMembers(m); this.writeMeta(m); }
    return changed;
  }
  addMember({ id, email, name, level, password }) {
    this.needOwner();
    if (!(this.data.team || []).some(t => t.id === id && !t.deleted)) throw new Error('Choose a team member from the Team list.');
    const m = this.meta(); m.members = m.members || [];
    email = String(email || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Please enter a valid email address for this login.');
    if (email === m.email || m.members.some(x => x.email === email)) throw new Error('This email is already used for a login on this computer.');
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(String(id)) || id === 'me') throw new Error('Choose a team member.');
    if (m.members.some(x => x.id === id)) throw new Error('This team member already has a login.');
    if (!LEVELS.includes(level)) throw new Error('Choose what this login may open.');
    const probs = passwordProblems(password); if (probs.length) throw new Error('Password needs ' + probs.join(', ') + '.');
    const salt = crypto.randomBytes(16);
    m.members.push({ id, email, name: String(name || '').trim().slice(0, 80), level, salt: salt.toString('base64'), wrapped: seal(kdf(password, salt), this.mk, 'mpw:' + email).toString('base64'), created: new Date().toISOString(), mustChange: true, disabled: false, signins: [] });
    this.signMembers(m); this.writeMeta(m);
  }
  updateMember(id, { level, disabled, name }) {
    this.needOwner();
    const m = this.meta(); const x = (m.members || []).find(t => t.id === id); if (!x) throw new Error('This login was not found.');
    if (level !== undefined) { if (!LEVELS.includes(level)) throw new Error('Choose what this login may open.'); x.level = level; }
    if (disabled !== undefined) x.disabled = !!disabled;
    if (name !== undefined) x.name = String(name || '').trim().slice(0, 80);
    this.signMembers(m); this.writeMeta(m);
  }
  resetMember(id, password) {
    this.needOwner();
    const m = this.meta(); const x = (m.members || []).find(t => t.id === id); if (!x) throw new Error('This login was not found.');
    const probs = passwordProblems(password); if (probs.length) throw new Error('Password needs ' + probs.join(', ') + '.');
    const salt = crypto.randomBytes(16);
    x.salt = salt.toString('base64'); x.wrapped = seal(kdf(password, salt), this.mk, 'mpw:' + x.email).toString('base64'); x.mustChange = true;
    this.signMembers(m); this.writeMeta(m);
  }
  removeMember(id) {
    this.needOwner();
    const m = this.meta(); const before = (m.members || []).length; m.members = (m.members || []).filter(t => t.id !== id);
    if (m.members.length === before) throw new Error('This login was not found.');
    this.signMembers(m); this.writeMeta(m);
  }
  /* a team member changes their own password (the first sign-in asks for it) */
  changeMemberPassword(oldPw, newPw) {
    if (!this.mk || !this.who || this.who.kind !== 'member') throw new Error('Locked');
    const m = this.meta(); const x = (m.members || []).find(t => t.id === this.who.id); if (!x) throw new Error('This login was removed.');
    try { open(kdf(oldPw, Buffer.from(x.salt, 'base64')), Buffer.from(x.wrapped, 'base64'), 'mpw:' + x.email); }
    catch { throw new Error('Current password is not correct.'); }
    const probs = passwordProblems(newPw); if (probs.length) throw new Error('New password needs ' + probs.join(', ') + '.');
    if (oldPw === newPw) throw new Error('Please choose a new password, different from the one you were given.');
    const salt = crypto.randomBytes(16);
    x.salt = salt.toString('base64'); x.wrapped = seal(kdf(newPw, salt), this.mk, 'mpw:' + x.email).toString('base64'); x.mustChange = false;
    this.signMembers(m); this.writeMeta(m); this.who.mustChange = false;
  }

  recover(phrase, newPassword) {
    const m = this.meta();
    const norm = normalizePhrase(phrase);
    const probs = passwordProblems(newPassword);
    if (probs.length) throw new Error('New password needs ' + probs.join(', ') + '.');
    let mk;
    try { mk = open(kdf(norm, Buffer.from(m.rc.salt, 'base64')), Buffer.from(m.rc.wrapped, 'base64'), 'rc'); }
    catch { throw new Error('This Recovery Kit does not belong to this account.'); }
    const pwSalt = crypto.randomBytes(16);
    m.pw = { salt: pwSalt.toString('base64'), wrapped: seal(kdf(newPassword, pwSalt), mk, 'pw:' + m.email).toString('base64') };
    m.fails = 0; m.lockUntil = 0;
    this.writeMeta(m);
    this.mk = mk;
    this.data = JSON.parse(open(mk, fs.readFileSync(this.dataPath), 'data').toString('utf8'));
    this.who = { kind: 'owner' };
    return true;
  }

  changePassword(oldPw, newPw) {
    if (!this.mk) throw new Error('Locked');
    if (this.who && this.who.kind === 'member') return this.changeMemberPassword(oldPw, newPw);
    const m = this.meta();
    try { open(kdf(oldPw, Buffer.from(m.pw.salt, 'base64')), Buffer.from(m.pw.wrapped, 'base64'), 'pw:' + m.email); }
    catch { throw new Error('Current password is not correct.'); }
    const probs = passwordProblems(newPw);
    if (probs.length) throw new Error('New password needs ' + probs.join(', ') + '.');
    const salt = crypto.randomBytes(16);
    m.pw = { salt: salt.toString('base64'), wrapped: seal(kdf(newPw, salt), this.mk, 'pw:' + m.email).toString('base64') };
    this.writeMeta(m);
  }

  newRecoveryKit(password) {
    if (!this.mk) throw new Error('Locked');
    this.needOwner();
    const m = this.meta();
    try { open(kdf(password, Buffer.from(m.pw.salt, 'base64')), Buffer.from(m.pw.wrapped, 'base64'), 'pw:' + m.email); }
    catch { throw new Error('Password is not correct.'); }
    const phrase = newRecoveryPhrase();
    const salt = crypto.randomBytes(16);
    m.rc = { salt: salt.toString('base64'), wrapped: seal(kdf(phrase.join(' '), salt), this.mk, 'rc').toString('base64') };
    this.writeMeta(m);
    return phrase;
  }

  setAutoLock(min) { this.needOwner(); const m = this.meta(); m.autoLockMin = Math.max(1, Math.min(120, Number(min) || 10)); this.writeMeta(m); }

  save() {
    if (!this.mk) throw new Error('Locked');
    const blob = seal(this.mk, Buffer.from(JSON.stringify(this.data), 'utf8'), 'data');
    // keep up to 5 previous encrypted copies in case of a crash or mistake
    if (fs.existsSync(this.dataPath)) {
      const bdir = path.join(this.dir, 'versions'); fs.mkdirSync(bdir, { recursive: true });
      const list = fs.readdirSync(bdir).filter(f => f.endsWith('.enc')).sort();
      const last = list[list.length - 1];
      if (!last || Date.now() - fs.statSync(path.join(bdir, last)).mtimeMs > 10 * 60 * 1000) {
        fs.copyFileSync(this.dataPath, path.join(bdir, Date.now() + '.enc'));
        list.slice(0, Math.max(0, list.length - 4)).forEach(f => fs.unlinkSync(path.join(bdir, f)));
      }
    }
    const t = this.dataPath + '.tmp';
    fs.writeFileSync(t, blob, { mode: 0o600 });
    fs.renameSync(t, this.dataPath);
  }

  encryptBlob(buf, aad) { if (!this.mk) throw new Error('Locked'); return seal(this.mk, buf, aad); }
  decryptBlob(blob, aad) { if (!this.mk) throw new Error('Locked'); return open(this.mk, blob, aad); }

  lock() { if (this.mk) this.mk.fill(0); this.mk = null; this.data = null; this.who = null; }
}

/* What a team login is given for one key: tokens and colleagues' personal details taken out. */
function forMember(who, key, value) {
  if (!who || who.kind === 'owner' || value == null) return value;
  if (key === 'team' && Array.isArray(value)) return value.map(t => { const o = { ...t }; for (const k of TEAM_PRIVATE) delete o[k]; return o; });
  if (key === 'research_sources' && Array.isArray(value)) return value.map(s => ({ ...s, token: '', has_token: !!s.token }));
  return value;
}
module.exports = { Vault, normalizePhrase, newRecoveryPhrase, passwordProblems, mayRead, mayWrite, forMember, LEVELS };
