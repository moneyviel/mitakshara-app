// Mitakshara updates and downloads.
// The app source and builds stay in a PRIVATE GitHub repository; this function reads the latest release
// with a read-only token (secret GITHUB_TOKEN) and hands out short-lived download links.
//   ?action=latest&platform=win32|darwin&arch=x64|arm64&inst=MTI-...  -> signed update info (licensed installations only)
//   ?action=download&platform=...&arch=...                             -> redirect to the installer (for the website)
// Compulsory updates: lic_config 'min_version' (set with mitakshara.set_min_version) is sent signed as min, minseq, minsig
// ("mitakshara-min|<min>|<minseq>"). It never asks for more than the version that is actually published for that computer.
import postgres from "npm:postgres@3.4.5";
import { createPrivateKey, sign } from "node:crypto";

const REPO = "moneyviel/mitakshara-app";
const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { max: 2, prepare: false });
const H = { "Content-Type": "application/json", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" };
const reply = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: H });
const newerV = (a: string, b: string) => { const x = a.split(".").map(Number), y = b.split(".").map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) > (y[i] || 0)) return true; if ((x[i] || 0) < (y[i] || 0)) return false; } return false; };
const gh = (url: string, token: string, extra: Record<string, string> = {}, redirect: RequestRedirect = "follow") =>
  fetch(url, { redirect, headers: { authorization: "Bearer " + token, "user-agent": "mitakshara-update", "x-github-api-version": "2022-11-28", ...extra } });

async function latest(platform: string, arch: string) {
  const token = Deno.env.get("GITHUB_TOKEN");
  if (!token) return { ok: false, code: "NOT_CONFIGURED", error: "The update server is not set up yet." };
  const rel = await gh(`https://api.github.com/repos/${REPO}/releases/latest`, token, { accept: "application/vnd.github+json" });
  if (rel.status === 404) return { ok: false, code: "NO_RELEASE", error: "No release has been published yet." };
  if (!rel.ok) return { ok: false, code: "GITHUB", error: "The update server could not read the release (" + rel.status + ")." };
  const r = await rel.json();
  const man = (r.assets || []).find((a: { name: string }) => a.name === `latest-${platform}-${arch}.json`);
  if (!man) return { ok: false, code: "NO_BUILD", error: "No build for this computer type in the latest release." };
  const m = await (await gh(man.url, token, { accept: "application/octet-stream" })).json();
  const file = (r.assets || []).find((a: { name: string }) => a.name === m.file);
  if (!file) return { ok: false, code: "NO_BUILD", error: "The installer is missing from the release." };
  const loc = (await gh(file.url, token, { accept: "application/octet-stream" }, "manual")).headers.get("location");
  if (!loc) return { ok: false, code: "GITHUB", error: "Could not get the download link." };
  return { ok: true, version: String(m.version), notes: String(m.notes || r.body || "").slice(0, 4000), file: String(m.file), sha256: String(m.sha256), size: Number(m.size), url: loc };
}

Deno.serve(async (req) => {
  const u = new URL(req.url); const q = (k: string) => (u.searchParams.get(k) || "").slice(0, 64);
  const platform = q("platform"), arch = q("arch") || "x64";
  if (!["win32", "darwin"].includes(platform) || !["x64", "arm64"].includes(arch)) return reply({ ok: false, error: "Unknown computer type." }, 400);
  try {
    if (q("action") === "download") {
      const L = await latest(platform, arch);
      return L.ok ? new Response(null, { status: 302, headers: { location: (L as { url: string }).url, "cache-control": "no-store" } }) : reply(L, 503);
    }
    if (q("action") === "latest") {
      const inst = q("inst");
      if (!/^MTI-[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/.test(inst)) return reply({ ok: false, error: "This installation is not valid." }, 400);
      const act = await sql`select 1 from mitakshara.activations a join mitakshara.licences l on l.id = a.licence_id where a.installation_id = ${inst} and a.active and l.status = 'active' limit 1`;
      if (!act.length) return reply({ ok: false, code: "NOT_LICENSED", error: "Updates are for activated installations." }, 403);
      const L = await latest(platform, arch);
      if (!L.ok) return reply(L);
      const cfg = await sql`select k, v from mitakshara.lic_config where k in ('release_key', 'min_version', 'min_seq')`;
      const k = cfg.find((x) => x.k === "release_key")!.v;
      let min = String(cfg.find((x) => x.k === "min_version")?.v || "0.0.0"); if (!/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(min)) min = "0.0.0";
      if (newerV(min, L.version)) min = L.version;
      const minseq = Number(cfg.find((x) => x.k === "min_seq")?.v || 1) || 1;
      const key = createPrivateKey(k);
      const msg = `mitakshara|${L.version}|${platform}|${arch}|${L.file}|${L.sha256}|${L.size}`;
      return reply({ ...L, sig: sign(null, new TextEncoder().encode(msg), key).toString("base64"),
        min, minseq, minsig: sign(null, new TextEncoder().encode(`mitakshara-min|${min}|${minseq}`), key).toString("base64") });
    }
    return reply({ ok: false, error: "Unknown action" }, 400);
  } catch (e) {
    console.error("update error", String(e));
    return reply({ ok: false, error: "The update server had a problem. Please try again later." }, 500);
  }
});
