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

async function certify(info: Record<string, unknown>, inst: string, hw: string) {
  if (!keyPem) keyPem = (await sql`select v from mitakshara.lic_config where k = 'signing_key'`)[0].v;
  const now = Date.now();
  const cert = { v: 1, app: "Mitakshara", lic: info.licence_id, email: info.email, plan: info.plan, hint: info.hint,
    inst, hw, iat: new Date(now).toISOString(), exp: new Date(now + 60 * 864e5).toISOString() };
  const payload = JSON.stringify(cert);
  const sig = sign(null, new TextEncoder().encode(payload), createPrivateKey(keyPem!)).toString("base64");
  return { ok: true, payload, sig };
}
const s = (x: unknown, n = 200) => String(x ?? "").slice(0, n);
const hashPw = (pw: string, salt: Buffer) => scryptSync(pw, salt, 32, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });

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
      const rows = await sql`select l.id, l.email, l.plan, l.status, l.moves_used, l.note, l.key_hint, l.created_at,
        coalesce((select json_agg(json_build_object('installation_id', a.installation_id, 'platform', a.platform, 'app_version', a.app_version, 'active', a.active, 'activated_at', a.activated_at, 'last_seen', a.last_seen, 'ended_reason', a.ended_reason) order by a.activated_at desc) from mitakshara.activations a where a.licence_id = l.id), '[]') as activations
        from mitakshara.licences l order by l.created_at desc limit 1000`;
      return reply({ ok: true, licences: rows });
    }
    case "admin_issue": {
      const email = s(b.email, 200).trim().toLowerCase();
      if (!/^[^@\s<>"'&]+@[^@\s<>"'&]+\.[^@\s<>"'&]+$/.test(email)) return reply({ ok: false, error: "Enter a valid email." });
      const key = (await sql`select mitakshara.lic_issue(${email}, ${s(b.plan, 40) || "standard"}, ${s(b.note, 300) || null}) as k`)[0].k;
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
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return reply({ ok: false, error: "Bad request" }, 400); }
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
  try {
    if (String(b.action || "").startsWith("admin_")) return await admin(b, ip, req.headers.get("x-pulse-key"));
    const inst = s(b.installation_id, 64), hw = s(b.hw_hash, 128), ver = s(b.app_version, 32), plat = s(b.platform, 32);
    if (!/^MTI-[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/.test(inst) || !/^[a-f0-9]{64}$/.test(hw)) return reply({ ok: false, error: "This installation is not valid." }, 400);
    if (b.action === "activate") {
      const r = (await sql`select mitakshara.lic_activate(${s(b.key, 120)}, ${s(b.email, 200)}, ${inst}, ${hw}, ${plat}, ${ver}, ${ip}) as r`)[0].r;
      return reply(r.ok ? await certify(r, inst, hw) : r);
    }
    if (b.action === "refresh") {
      const r = (await sql`select mitakshara.lic_refresh(${s(b.licence_id, 40)}::uuid, ${inst}, ${hw}, ${ver}) as r`)[0].r;
      return reply(r.ok ? await certify(r, inst, hw) : r);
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

