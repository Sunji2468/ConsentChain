// Builds deployable folders: deploy/main and deploy/<peer>, each a static site for its own HTTPS origin.
//   SITE_URL=https://consentchain.example PEER_SCHEDULING=https://a.example PEER_INSURANCE=https://b.example \
//   PEER_TRANSPORT=https://c.example PEER_HOTEL=https://d.example REF=/path/to/agentic-web  node scripts/build-deploy.mjs
// Refuses localhost, plain http, and origins that are not distinct. Never includes the scripted dev provider or private mode.
import { execSync } from "node:child_process";
import { cpSync, rmSync, mkdirSync, writeFileSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
const need = ["SITE_URL", "PEER_SCHEDULING", "PEER_INSURANCE", "PEER_TRANSPORT", "PEER_HOTEL"];
const miss = need.filter((k) => !process.env[k]); if (miss.length) { console.error(`Missing: ${miss.join(", ")}. See docs/DEPLOYMENT.md.`); process.exit(2); }
const origins = Object.fromEntries(need.map((k) => [k, new URL(process.env[k]).origin]));
for (const [k, v] of Object.entries(origins)) { if (!v.startsWith("https://") || /localhost|127\.0\.0\.1/.test(v)) { console.error(`${k}=${v} must be a public https origin.`); process.exit(2); } }
if (new Set(Object.values(origins)).size !== need.length) { console.error("The five origins must all differ: a permission for one agent must not carry over to another origin."); process.exit(2); }
const env = { ...process.env, ...Object.fromEntries(need.filter((k) => k !== "SITE_URL").map((k) => [k, origins[k]])), VITE_DEV_PROVIDER: "", VITE_ENABLE_PRIVATE_MODE: "" };
for (const k of need.filter((x) => x !== "SITE_URL")) env[`VITE_${k}`] = origins[k];
const sh = (c) => execSync(c, { stdio: "inherit", env });
sh("node scripts/gen-peers.mjs"); sh("node scripts/gen-coordinator.mjs"); sh("scripts/build-networks.sh");
sh("npm run build -w @consentchain/web");
const OUT = "deploy"; rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT);
cpSync("apps/web/dist", `${OUT}/main`, { recursive: true });
const peers = { clinic_scheduling: "PEER_SCHEDULING", care_insurance_desk: "PEER_INSURANCE", ride_transport: "PEER_TRANSPORT", harbor_hotel: "PEER_HOTEL" };
const CORS = ["/agent-manifest.json", "/links.json", "/*.network.json", "/*.hocon", "/agent-mcp.json", "/.well-known/*", "/schemas/*", "/bridge/*"];
const headersFile = (extra = "") => CORS.map((p) => `${p}\n  Access-Control-Allow-Origin: *`).join("\n") + `\n/agent-manifest.json\n  Cache-Control: no-store\n/runtime/sandbox-worker.js\n  Content-Security-Policy: default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'\n${extra}`;
const vercel = () => ({ headers: [...CORS.map((s) => ({ source: s.replace("/*.", "/(.*)."), headers: [{ key: "Access-Control-Allow-Origin", value: "*" }] })), { source: "/runtime/sandbox-worker.js", headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'" }] }] });
for (const [dir] of Object.entries(peers)) cpSync(`peers/${dir}`, `${OUT}/${dir}`, { recursive: true, dereference: true });
for (const d of ["main", ...Object.keys(peers)]) {
  if (d !== "main") writeFileSync(`${OUT}/${d}/_headers`, headersFile());
  else { const h = readFileSync("apps/web/public/_headers", "utf8"); writeFileSync(`${OUT}/main/_headers`, h); }
  writeFileSync(`${OUT}/${d}/vercel.json`, JSON.stringify(vercel(), null, 2));
}
// Hard checks on the output.
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const bad = [];
// Config files must not point at localhost or the scripted provider. The JS bundle keeps unused development defaults as dead code, so
// for it we check the opposite: the real peer origins are compiled in. docs/ and evidence/ hold historical records and are skipped.
for (const f of walk(OUT)) { if (/\/(evidence|runtime)\//.test(f) || !/\.(json|html|hocon|txt)$/.test(f) || /\/schemas\//.test(f)) continue; const t = readFileSync(f, "utf8");
  if (/consentchain-scripted-dev|localhost:8790/.test(t)) bad.push(`${f}: scripted dev provider reference`);
  if (/:\/\/(localhost|127\.0\.0\.1)/.test(t) && !/index\.html$/.test(f)) bad.push(`${f}: localhost URL`); }
const bundle = walk(`${OUT}/main/assets`).filter((f) => f.endsWith(".js")).map((f) => readFileSync(f, "utf8")).join("\n");
for (const k of need.filter((x) => x !== "SITE_URL")) if (!bundle.includes(origins[k])) bad.push(`bundle lacks ${k} origin ${origins[k]}`);
for (const s of ["consentchain-scripted-dev", "dev-local-not-a-secret", "__consentchainEnforcement"]) if (bundle.includes(s)) bad.push(`bundle contains development-only code: ${s}`);
const m = JSON.parse(readFileSync(`${OUT}/main/agent-manifest.json`, "utf8"));
for (const o of m.allowed_peers) if (!Object.values(origins).includes(o)) bad.push(`allowed_peers contains ${o}`);
if (bad.length) { console.error("Deploy output check FAILED:\n" + bad.join("\n")); process.exit(1); }
console.log(`deploy/ ready: main -> ${origins.SITE_URL}; ${Object.entries(peers).map(([d, k]) => `${d} -> ${origins[k]}`).join("; ")}`);
