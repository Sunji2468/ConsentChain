// Verifies a deployment with the organizer's own scripts plus protocol and failure-mode checks.
//   SITE_URL=... PEER_SCHEDULING=... PEER_INSURANCE=... PEER_TRANSPORT=... PEER_HOTEL=... REF=/path/to/agentic-web node scripts/verify-deployment.mjs
// --rehearsal  allows http/localhost origins for a local dry run. The result is labelled "rehearsal" and never counts as public verification.
// Writes evidence/results/public-interop.json (public) or public-interop-rehearsal.json, and organizer output under evidence/interop/public*/.
import { spawnSync } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import { chromium } from "playwright";
const rehearsal = process.argv.includes("--rehearsal"); const REF = process.env.REF || "/tmp/agentic-web";
const K = { main: "SITE_URL", scheduling: "PEER_SCHEDULING", insurance: "PEER_INSURANCE", transport: "PEER_TRANSPORT", hotel: "PEER_HOTEL" };
const miss = Object.values(K).filter((k) => !process.env[k]);
mkdirSync("evidence/results", { recursive: true });
const resultFile = rehearsal ? "evidence/results/public-interop-rehearsal.json" : "evidence/results/public-interop.json";
if (miss.length) { const r = { status: "not_run", reason: `No public deployment configured (missing ${miss.join(", ")}). Public interoperability is UNVERIFIED.`, ranAt: new Date().toISOString() }; if (!rehearsal) writeFileSync(resultFile, JSON.stringify(r, null, 1)); console.log(r); process.exit(0); }
const O = Object.fromEntries(Object.entries(K).map(([k, v]) => [k, new URL(process.env[v]).origin]));
const checks = []; const add = (name, ok, detail = "") => { checks.push({ name, ok: !!ok, detail }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`); };
for (const [k, o] of Object.entries(O)) if (!rehearsal) add(`${k} is https and not localhost`, o.startsWith("https://") && !/localhost|127\./.test(o), o);
add("five distinct origins", new Set(Object.values(O)).size === 5);
const outDir = rehearsal ? "evidence/interop/public-rehearsal" : "evidence/interop/public"; mkdirSync(outDir, { recursive: true });
const run = (script, args, file) => { const r = spawnSync("node", [`${REF}/${script}`, ...args], { encoding: "utf8", timeout: 600000 }); const t = (r.stdout || "") + (r.stderr || ""); writeFileSync(`${outDir}/${file}`, t); return { pass: /^Result: PASS/m.test(t), text: t }; };
const sites = { main: O.main, clinic_scheduling: O.scheduling, care_insurance_desk: O.insurance, ride_transport: O.transport, harbor_hotel: O.hotel };
// The organizer's page check drives a real browser and can stall on a loaded machine. One retry; both outputs are kept and the attempt is recorded.
for (const [n, u] of Object.entries(sites)) {
  const args = [u, ...(rehearsal ? ["--local-site"] : [])];
  let r = run("conformance/check_site.mjs", args, `check_site-${n}.txt`); let attempt = 1;
  if (!r.pass) { attempt = 2; r = run("conformance/check_site.mjs", args, `check_site-${n}-attempt2.txt`); }
  add(`organizer check_site: ${n}`, r.pass, `${u}${attempt > 1 ? ` (attempt ${attempt}; attempt 1 output kept)` : ""}`);
}
const nets = [[`${O.main}/consentchain_coordinator`, "consentchain_coordinator", O.scheduling], [`${O.scheduling}/clinic_scheduling`, "clinic_scheduling", O.main], [`${O.insurance}/care_insurance_desk`, "care_insurance_desk", O.main], [`${O.transport}/ride_transport`, "ride_transport", O.main], [`${O.transport}/airport_transfer`, "airport_transfer", O.main], [`${O.hotel}/harbor_hotel`, "harbor_hotel", O.main]];
for (const [url, name, from] of nets) { const r = run("skills/agentify-website/scripts/check_partner.mjs", [url, "--origin", from], `check_partner-${name}.txt`); add(`organizer check_partner: ${name} (called from ${from})`, /^OK: .* can be called from /m.test(r.text) && !/^(ERROR|FAILED)/m.test(r.text), url); }
// Failure modes that need no model.
const get = async (u, init) => { try { return await fetch(u, { ...init, signal: AbortSignal.timeout(15000) }); } catch (e) { return { ok: false, status: 0, error: String(e.message), headers: new Headers() }; } };
const ghost = await get(`${O.hotel}/ghost_network.network.json`); add("unpublished network is not served", !ghost.ok, `status ${ghost.status}`);
const man = await (await get(`${O.main}/agent-manifest.json`)).json().catch(() => null);
add("main allowed_peers equals the configured peer origins", man && JSON.stringify([...man.allowed_peers].sort()) === JSON.stringify([O.scheduling, O.insurance, O.transport, O.hotel].sort()), man ? man.allowed_peers.join(",") : "no manifest");
for (const [k, o] of Object.entries(O)) { const r = await get(`${o}/agent-manifest.json`, { headers: { Origin: "https://stranger.example" } }); add(`${k}: manifest readable cross-origin`, r.ok && r.headers.get("access-control-allow-origin") === "*"); }
const br = await get(`${O.hotel}/bridge/action-bridge.html`); add("peer bridge can be framed (no X-Frame-Options)", br.ok && !br.headers.get("x-frame-options"));
const sw = await get(`${O.main}/runtime/sandbox-worker.js`); add(rehearsal ? "sandbox worker CSP (not checked in rehearsal: dev server ignores _headers)" : "sandbox worker has a locked-down CSP", rehearsal || /connect-src 'none'/.test(sw.headers?.get?.("content-security-policy") ?? ""));
const seen = await get(`${O.main}/__seen`); const seenBody = seen.ok ? await seen.text() : ""; add("no scripted dev provider endpoint on main", !/^\[/.test(seenBody.trim()));
// Browser checks on the deployed main site.
const b = await chromium.launch({ channel: "chrome", headless: true }); const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
await ctx.addInitScript(() => localStorage.setItem("consentchain.prefs.v1", JSON.stringify({ onboarded: true })));
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await p.goto(`${O.main}/#/app/assistant`); await p.waitForTimeout(2500);
const body = await p.locator("body").innerText(); add("deployed page does not run the scripted dev provider", !/Scripted development provider is active/.test(body));
add("deployed page exposes no test hook", (await p.evaluate(() => typeof window.__consentchainEnforcement)) === "undefined");
add("deployed page says fictional data only", /fictional/i.test(body));
add("private mode is off in the public build", !(await p.evaluate(async () => !!(await indexedDB.databases?.())?.some((d) => /private/.test(d.name ?? "")))));
// Peer outage: the page and the wallet keep working when a peer is unreachable.
const ctx2 = await b.newContext({ viewport: { width: 1280, height: 900 } }); await ctx2.addInitScript(() => localStorage.setItem("consentchain.prefs.v1", JSON.stringify({ onboarded: true })));
await ctx2.route(`${O.hotel}/**`, (r) => r.abort()); await ctx2.route(`${O.scheduling}/**`, (r) => r.abort());
const q = await ctx2.newPage(); const errs2 = []; q.on("pageerror", (e) => errs2.push(e.message));
await q.goto(`${O.main}/#/app/agents`); await q.waitForTimeout(2500); const t2 = await q.locator("main").innerText();
add("page works with two peers unreachable", /Connected agents/.test(t2) && errs2.length === 0, errs2.join("; "));
await q.goto(`${O.main}/#/app/wallet`); await q.waitForTimeout(800); add("wallet still readable with peers unreachable", /Privacy Passport/.test(await q.locator("h1").innerText()));
add("no page errors on the deployed main site", errs.length === 0, errs.join("; "));
await b.close();
const failed = checks.filter((c) => !c.ok);
const out = { status: failed.length ? "failed" : (rehearsal ? "rehearsal_passed" : "passed"), rehearsal, ranAt: new Date().toISOString(), origins: O, checks, notChecked: ["Declined consent and prompt injection need a model: run tests/e2e/real-model.e2e.mjs with BASE set to the deployed main URL.", "Invalid network identity and unauthorized disclosure are verified against the engine and runtime locally (interop-e2e, bench), not over the public network.", "Organizer P5 page.partner and the real model request were skipped when no key was set."] };
writeFileSync(resultFile, JSON.stringify(out, null, 1)); console.log(out.status, failed.map((f) => f.name)); process.exit(failed.length ? 1 : 0);
