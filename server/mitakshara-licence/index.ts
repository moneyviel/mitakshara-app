// Mitakshara licence server: activation, periodic check, releasing a computer, and the seller's admin actions.
// Talks to the private `mitakshara` schema directly; nothing is exposed through the public API.
// Every successful reply carries a certificate signed with our Ed25519 key, which the app verifies offline.
import postgres from "npm:postgres@3.4.5";
import { Buffer } from "node:buffer";
import { createPrivateKey, sign, scryptSync, randomBytes, timingSafeEqual } from "node:crypto";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { max: 2, prepare: false });
const H = { "Content-Type": "application/json", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const reply = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: H });
let keyPem: string | null = null;

// Compulsory updates: copies older than min_version must update (it travels inside the signed certificate)
const newerV = (a: string, b: string) => { const x = a.split(".").map(Number), y = b.split(".").map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) > (y[i] || 0)) return true; if ((x[i] || 0) < (y[i] || 0)) return false; } return false; };
let minCache: { v: string; at: number } | null = null;
async function minVersion() {
  if (minCache && Date.now() - minCache.at < 60e3) return minCache.v;
  const v = String((await sql`select v from mitakshara.lic_config where k = 'min_version'`)[0]?.v || "0.0.0");
  minCache = { v: /^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(v) ? v : "0.0.0", at: Date.now() }; return minCache.v;
}
async function certify(info: Record<string, unknown>, inst: string, hw: string) {
  if (!keyPem) keyPem = (await sql`select v from mitakshara.lic_config where k = 'signing_key'`)[0].v;
  const now = Date.now();
  const cert = { v: 1, app: "Mitakshara", lic: info.licence_id, email: info.email, plan: info.plan, hint: info.hint,
    inst, hw, iat: new Date(now).toISOString(), exp: new Date(now + 60 * 864e5).toISOString(), min: await minVersion() };
  const payload = JSON.stringify(cert);
  const sig = sign(null, new TextEncoder().encode(payload), createPrivateKey(keyPem!)).toString("base64");
  return { ok: true, payload, sig };
}
const s = (x: unknown, n = 200) => String(x ?? "").slice(0, n);
const hashPw = (pw: string, salt: Buffer) => scryptSync(pw, salt, 32, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });

// What the app may send once a day: counts and page visits only, never names of clients, case details or documents.
const PAGES = ["Today", "Clients", "Cases", "Diary", "Team", "Drafting", "Calculators", "Law Library", "Accounts", "Settings", "Help"];
const COUNT_KEYS = ["clients", "cases", "cases_open", "hearings_next30", "hearings_done30", "documents", "drafts", "templates", "invoices", "events", "library", "team_active", "team_logins"];
const LEVELS = ["owner", "full", "practice", "diary", ""];
const int = (v: unknown, max: number) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : 0; };
const str = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const okEmail = (v: unknown) => { const e = str(v, 200).toLowerCase(); return /^[^@\s<>"'&]+@[^@\s<>"'&]+\.[^@\s<>"'&]+$/.test(e) ? e : ""; };
const phone = (v: unknown) => str(v, 24).replace(/[^0-9+ -]/g, "").trim().slice(0, 20);
const iso = (v: unknown) => { const t = Date.parse(String(v ?? "")); return Number.isFinite(t) && t < Date.now() + 864e5 ? new Date(t).toISOString() : ""; };
const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : {});
function pick(v: unknown, keys: string[], max: number) { const o = obj(v), out: Record<string, number> = {}; for (const k of keys) if (o[k] !== undefined) out[k] = int(o[k], max); return out; }
function cleanReport(b: Record<string, unknown>) {
  // only real dates from 15 days ago to tomorrow, by the date in India (a computer with a wrong clock cannot add future days)
  const ist = (n: number) => new Date(Date.now() + 5.5 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
  const lo = ist(-15), hi = ist(1);
  const realDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + "T00:00:00Z")) && new Date(Date.parse(v + "T00:00:00Z")).toISOString().slice(0, 10) === v;
  const days = (Array.isArray(b.days) ? b.days : []).slice(0, 14).map(obj).filter((d) => realDay(String(d.day)) && String(d.day) >= lo && String(d.day) <= hi)
    .map((d) => ({ day: String(d.day), minutes: int(d.minutes, 1440), sessions: int(d.sessions, 500), pages: pick(d.pages, PAGES, 100000), signins: pick(d.signins, ["owner", "members"], 1000) }));
  const p = obj(b.profile);
  const profile = { name: str(p.name, 80), firm: str(p.firm, 120), phone: phone(p.phone), email: okEmail(p.email), city: str(p.city, 60), state: str(p.state, 60) };
  const team = (Array.isArray(b.team) ? b.team : []).slice(0, 100).map(obj).map((t) => ({ name: str(t.name, 80), role: str(t.role, 40), active: t.active !== false, login: t.login === true,
    level: LEVELS.includes(String(t.level)) ? String(t.level) : "", last_signin: iso(t.last_signin), signins_7d: int(t.signins_7d, 1000) })).filter((t) => t.name);
  return { days, profile, team, counts: pick(b.counts, COUNT_KEYS, 10_000_000) };
}

// Pulse (the founder's private dashboard) may also use the admin actions, with its own long key in the header
// x-pulse-key (function secret PULSE_MITAKSHARA_KEY, the same value as Pulse's Worker secret). It may not change the admin password.
function pulseOk(given: string | null) {
  const want = (Deno.env.get("PULSE_MITAKSHARA_KEY") || "").trim();
  if (want.length < 40 || !given) return false;
  const a = Buffer.from(given.trim()), b2 = Buffer.from(want);
  return a.length === b2.length && timingSafeEqual(a, b2);
}
async function admin(b: Record<string, unknown>, ip: string, pulseKey: string | null = null) {
  if (pulseKey !== null) {
    // the key is long and random, so it cannot be guessed; a right key is never slowed by other people's wrong tries
    if (!pulseOk(pulseKey)) { await sql`insert into mitakshara.lic_attempts(who, ok) values (${"pulse:" + ip}, false)`; return reply({ ok: false, error: "Pulse key not accepted." }, 401); }
    if (b.action === "admin_password") return reply({ ok: false, error: "Not allowed from Pulse." }, 403);
    return await adminDo(b);
  }
  const fails = (await sql`select count(*)::int n from mitakshara.lic_attempts where who = ${"admin:" + ip} and ok is false and at > now() - interval '1 hour'`)[0].n;
  if (fails >= 8) return reply({ ok: false, error: "Too many wrong passwords. Try again in an hour." }, 429);
  // a cap over all password tries too, so changing the address a request claims to come from does not give more tries
  const all = (await sql`select count(*)::int n from mitakshara.lic_attempts where who like 'admin:%' and ok is false and at > now() - interval '1 hour'`)[0].n;
  if (all >= 40) return reply({ ok: false, error: "Too many wrong passwords. Try again in an hour." }, 429);
  const stored = (await sql`select v from mitakshara.lic_config where k = 'admin_hash'`)[0]?.v as string;
  const [salt, h] = (stored || ":").split(":");
  const got = hashPw(s(b.admin_pw, 200), Buffer.from(salt, "hex"));
  const want = Buffer.from(h, "hex");
  if (!stored || want.length !== got.length || !timingSafeEqual(got, want)) { await sql`insert into mitakshara.lic_attempts(who, ok) values (${"admin:" + ip}, false)`; return reply({ ok: false, error: "Wrong admin password." }, 401); }
  return await adminDo(b);
}
async function adminDo(b: Record<string, unknown>) {
  const id = s(b.id, 40);
  if (b.action !== "admin_list" && b.action !== "admin_issue" && b.action !== "admin_password" && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) return reply({ ok: false, error: "Licence not found." }, 400);
  switch (b.action) {
    case "admin_list": {
      const rows = await sql`select l.id, l.email, l.plan, l.status, l.moves_used, l.note, l.key_hint, l.created_at, l.full_name, l.phone, l.chamber, l.city, l.state,
        (select json_build_object('profile', r.profile, 'team', r.team, 'counts', r.counts, 'at', r.updated_at) from mitakshara.reported r where r.licence_id = l.id) as reported,
        coalesce((select json_agg(json_build_object('installation_id', a.installation_id, 'platform', a.platform, 'app_version', a.app_version, 'active', a.active, 'activated_at', a.activated_at, 'last_seen', a.last_seen, 'ended_reason', a.ended_reason) order by a.activated_at desc) from mitakshara.activations a where a.licence_id = l.id), '[]') as activations
        from mitakshara.licences l order by l.created_at desc limit 1000`;
      const usage = await sql`select licence_id, installation_id, day::text as day, platform, app_version, minutes, sessions, pages, signins from mitakshara.usage_days where day > (now() at time zone 'Asia/Kolkata')::date - 90 order by day desc limit 20000`;
      return reply({ ok: true, licences: rows, usage });
    }
    case "admin_issue": {
      const email = s(b.email, 200).trim().toLowerCase();
      if (!/^[^@\s<>"'&]+@[^@\s<>"'&]+\.[^@\s<>"'&]+$/.test(email)) return reply({ ok: false, error: "Enter a valid email." });
      const key = (await sql`select mitakshara.lic_issue(${email}, ${s(b.plan, 40) || "standard"}, ${s(b.note, 300) || null}) as k`)[0].k;
      // the key is made: details that fail to save must not hide it (they can be added later with "Edit details")
      try { await sql`update mitakshara.licences set full_name = ${str(b.full_name, 80) || null}, phone = ${phone(b.phone) || null}, chamber = ${str(b.chamber, 120) || null}, city = ${str(b.city, 60) || null}, state = ${str(b.state, 60) || null} where key_hash = mitakshara.key_hash(mitakshara.norm(${key}))`; } catch (e) { console.error("details not saved", String(e)); }
      let mailed = false, mailError = "";
      const rk = Deno.env.get("RESEND_API_KEY"), from = Deno.env.get("MAIL_FROM");
      if (b.send_email && rk && from) {
        const html = `<p>Thank you for choosing Mitakshara.</p><p>Your licence key (keep it private, it works on one computer):</p><p style="font:bold 18px monospace;background:#f4efe4;padding:12px">${key}</p><p>Sign-in email: <b>${email}</b></p><p>Download Mitakshara, open it, and enter this email and key. If you reinstall on the same computer later, the same key works again.</p>`;
        const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: "Bearer " + rk, "content-type": "application/json" }, body: JSON.stringify({ from, to: [email], subject: "Your Mitakshara licence key", html }) });
        mailed = r.ok; if (!r.ok) mailError = "Email could not be sent (" + r.status + "). Send the key yourself.";
      } else if (b.send_email) mailError = "Email sending is not set up yet. Send the key yourself.";
      return reply({ ok: true, key, email, mailed, mailError });
    }
    case "admin_status": { const st = b.status === "revoked" ? "revoked" : "active"; await sql`update mitakshara.licences set status = ${st} where id = ${id}::uuid`; if (st === "revoked") await sql`update mitakshara.activations set active = false, ended_at = now(), ended_reason = 'revoked by seller' where licence_id = ${id}::uuid and active`; return reply({ ok: true }); }
    case "admin_profile": {
      const r = await sql`update mitakshara.licences set full_name = ${str(b.full_name, 80) || null}, phone = ${phone(b.phone) || null}, chamber = ${str(b.chamber, 120) || null}, city = ${str(b.city, 60) || null}, state = ${str(b.state, 60) || null}, note = ${str(b.note, 300) || null} where id = ${id}::uuid`;
      return reply(r.count ? { ok: true } : { ok: false, error: "Licence not found." });
    }
    case "admin_reset_moves": await sql`update mitakshara.licences set moves_used = 0 where id = ${id}::uuid`; return reply({ ok: true });
    case "admin_release": await sql`update mitakshara.activations set active = false, ended_at = now(), ended_reason = 'released by seller' where licence_id = ${id}::uuid and active`; return reply({ ok: true });
    case "admin_password": {
      const np = s(b.new_pw, 200); if (np.length < 12) return reply({ ok: false, error: "Use at least 12 characters." });
      const salt = randomBytes(16); const v = salt.toString("hex") + ":" + hashPw(np, salt).toString("hex");
      await sql`update mitakshara.lic_config set v = ${v} where k = 'admin_hash'`; return reply({ ok: true });
    }
  }
  return reply({ ok: false, error: "Unknown action" }, 400);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: H });
  if (req.method !== "POST") return reply({ ok: false, error: "Not allowed" }, 405);
  if (Number(req.headers.get("content-length") || 0) > 65536) return reply({ ok: false, error: "Too large" }, 413);
  let b: Record<string, unknown>;
  try { const t = await req.text(); if (t.length > 65536) return reply({ ok: false, error: "Too large" }, 413); b = JSON.parse(t); if (!b || typeof b !== "object" || Array.isArray(b)) throw 0; } catch { return reply({ ok: false, error: "Bad request" }, 400); }
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
  try {
    if (String(b.action || "").startsWith("admin_")) return await admin(b, ip, req.headers.get("x-pulse-key"));
    const inst = s(b.installation_id, 64), hw = s(b.hw_hash, 128), ver = s(b.app_version, 32), plat = s(b.platform, 32);
    if (!/^MTI-[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/.test(inst) || !/^[a-f0-9]{64}$/.test(hw)) return reply({ ok: false, error: "This installation is not valid." }, 400);
    if (b.action === "activate") {
      const mv = await minVersion();
      if (!/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(ver) || newerV(mv, ver)) return reply({ ok: false, code: "UPDATE_REQUIRED", error: "This copy of Mitakshara is out of date. Please download the latest version from the link you were sent, install it, and activate again." });
      const r = (await sql`select mitakshara.lic_activate(${s(b.key, 120)}, ${s(b.email, 200)}, ${inst}, ${hw}, ${plat}, ${ver}, ${ip}) as r`)[0].r;
      return reply(r.ok ? await certify(r, inst, hw) : r);
    }
    if (b.action === "refresh") {
      // versions before 0.8.5 do not understand the minimum inside the certificate: once they are too old they get no new one
      const mv = await minVersion();
      if (newerV(mv, ver) && newerV("0.8.5", ver)) return reply({ ok: false, code: "UPDATE_REQUIRED", error: "Please update Mitakshara to the latest version." });
      const r = (await sql`select mitakshara.lic_refresh(${s(b.licence_id, 40)}::uuid, ${inst}, ${hw}, ${ver}) as r`)[0].r;
      return reply(r.ok ? await certify(r, inst, hw) : r);
    }
    if (b.action === "report") {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(s(b.licence_id, 40))) return reply({ ok: false, error: "Licence not found." }, 400);
      // one report every few minutes is plenty; more often is answered without writing anything
      const last = (await sql`select max(received_at) as t from mitakshara.usage_days where licence_id = ${s(b.licence_id, 40)}::uuid and installation_id = ${inst}`)[0]?.t;
      if (last && Date.now() - new Date(last).getTime() < 3 * 60e3) return reply({ ok: true, days: 0, later: true });
      const c = cleanReport(b);
      const r = (await sql`select mitakshara.lic_report(${s(b.licence_id, 40)}::uuid, ${inst}, ${hw}, ${ver}, ${plat}, ${sql.json(c.days)}, ${sql.json(c.profile)}, ${sql.json(c.team)}, ${sql.json(c.counts)}) as r`)[0].r;
      return reply(r);
    }
    if (b.action === "release") {
      const r = (await sql`select mitakshara.lic_release(${s(b.licence_id, 40)}::uuid, ${inst}, ${hw}) as r`)[0].r;
      return reply(r);
    }
    return reply({ ok: false, error: "Unknown action" }, 400);
  } catch (e) {
    console.error("licence error", String(e));
    return reply({ ok: false, error: "The licence server had a problem. Please try again." }, 500);
  }
});

