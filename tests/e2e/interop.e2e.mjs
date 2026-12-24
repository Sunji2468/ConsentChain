// A foreign agentic site on its own origin (127.0.0.1:8110) runs ConsentChain's published network through the unmodified reference runtime.
// Checks: consent before contact, network fetched cross-origin, no private values anywhere, error handling for an unreachable origin, an unpublished network name, and a declined consent.
// Needs: web (BASE), dev provider on 8790, foreign site on 8110 (node tests/interop/prepare-foreign-site.mjs; node tools/vendor/serve_site.mjs tests/interop/.build/foreign-site --host 127.0.0.1 --port 8110).
import { chromium } from "playwright";
import { writeFileSync, mkdirSync } from "node:fs";
const BASE = process.env.BASE || "http://localhost:5180", FOREIGN = process.env.FOREIGN || "http://127.0.0.1:8110/", PROVIDER = "http://127.0.0.1:8790";
const SECRETS = ["Avery Quinn", "avery.quinn", "FMA-DEMO-004217", "payref-demo-7781", "CANARY-SECRET", "CANARY-TOKEN", "Northgate", "Fictional Mutual Aid", "555 0142"];
await fetch(`${PROVIDER}/__reset`, { method: "POST" });
const b = await chromium.launch({ channel: "chrome", headless: true });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const trace = []; const t0 = Date.now(); let phase = "init";
p.on("request", (r) => { const u = new URL(r.url()); if (/:(5180|8101|8102|8103|5999)$/.test(u.host) || u.host.endsWith(":5180")) trace.push({ ms: Date.now() - t0, phase, method: r.method(), url: r.url(), hasAuth: !!r.headers()["authorization"], hasCookie: !!r.headers()["cookie"] }); });
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await p.goto(FOREIGN); await p.locator("#ns-input").waitFor();
const cc = (name) => trace.filter((t) => t.url.includes(":5180") && t.url.includes(name));
const say = async (text, decision) => {
  await p.fill("#ns-input", text); await p.click("#ns-send");
  let card = null; const s = Date.now();
  while (Date.now() - s < 40000) {
    const btn = p.locator("#agent-app button", { hasText: new RegExp(`^${decision}$`) });
    if (await btn.count()) { card = (await p.locator("#ns-msgs").innerText()).split("\n").filter((l) => /Contact|localhost|127\./.test(l)).slice(-3).join(" | "); phase = `before-${decision}`; return { card, click: async () => { await btn.first().click(); phase = `after-${decision}`; } }; }
    if ((await p.locator(".ns-inputbar").getAttribute("data-turn-active")) === "false" && Date.now() - s > 3000) break;
    await p.waitForTimeout(150);
  }
  return { card, click: async () => {} };
};
const finish = async () => { const s = Date.now(); while (Date.now() - s < 30000) { if ((await p.locator(".ns-inputbar").getAttribute("data-turn-active")) === "false") break; await p.waitForTimeout(200); } return p.locator("#ns-msgs").innerText(); };

// A: consent before contact, then cross-origin execution of ConsentChain's network
const a = await say("Ask ConsentChain which grants are active.", "Allow");
const beforeAllowManifest = cc("agent-manifest.json").length;
await a.click(); await finish();
const afterAllowManifest = cc("agent-manifest.json").length, afterNetwork = cc("consentchain_coordinator.network.json").length;
const noPeersContacted = trace.filter((t) => /:(8101|8102|8103)/.test(t.url)).length === 0;
// B: unreachable origin
const bb = await say("Ask the ghost network.", "Allow"); await bb.click(); const chatB = await finish();
// C: unpublished network name on a live origin
const cn = await say("Ask the unpublished network.", "Allow"); await cn.click(); const chatC = await finish();
// D: declined consent
const manifestsBeforeD = cc("agent-manifest.json").length;
const d = await say("Ask ConsentChain which grants are active once more.", "Decline"); await d.click(); const chatD = await finish();
const manifestsAfterD = cc("agent-manifest.json").length;

const seen = await (await fetch(`${PROVIDER}/__seen`)).json(); const blob = seen.map((m) => m.text).join("\n");
const out = {
  ranAt: new Date().toISOString(), foreignOrigin: new URL(FOREIGN).origin, ourOrigin: BASE,
  consentCardShownBeforeContact: !!a.card && beforeAllowManifest === 0, consentCardText: a.card,
  manifestFetchedAfterAllow: afterAllowManifest > beforeAllowManifest, networkDefinitionFetched: afterNetwork > 0,
  noPeerOriginsContactedByForeignVisitor: noPeersContacted,
  unreachableOriginReported: /unavailable|could not|failed|error|unreachable|network/i.test(chatB.split("Ask the ghost network.")[1] ?? ""),
  unpublishedNetworkReported: /not publish|no network|not found|unknown|error|exact/i.test(chatC.split("Ask the unpublished network.")[1] ?? ""),
  declineStoppedContact: manifestsAfterD === manifestsBeforeD, declineAcknowledged: /declin|skipp/i.test(chatD.split("once more.")[1] ?? ""),
  providerMessagesScanned: seen.length, protectedValuesSeenByProvider: SECRETS.filter((x) => blob.includes(x)),
  requestsWithAuthorizationOrCookieToPublicFiles: trace.filter((t) => (t.hasAuth || t.hasCookie) && /\.json$/.test(new URL(t.url).pathname)).length,
  chatExcerpts: { B: (chatB.split("Ask the ghost network.")[1] ?? "").trim().slice(0, 300), C: (chatC.split("Ask the unpublished network.")[1] ?? "").trim().slice(0, 300), D: (chatD.split("once more.")[1] ?? "").trim().slice(0, 300) },
  requestTrace: trace.filter((t) => /json$|hocon$/.test(t.url)).slice(0, 40), pageErrors: errs,
};
mkdirSync("evidence/results", { recursive: true }); mkdirSync("evidence/interop", { recursive: true });
writeFileSync("evidence/results/interop-e2e.json", JSON.stringify(out, null, 1)); writeFileSync("evidence/interop/foreign-site-trace.json", JSON.stringify(out.requestTrace, null, 1));
const { requestTrace, chatExcerpts, ...short } = out; console.log(short, chatExcerpts);
await b.close();
const ok = out.consentCardShownBeforeContact && out.manifestFetchedAfterAllow && out.networkDefinitionFetched && out.noPeerOriginsContactedByForeignVisitor && out.unreachableOriginReported && out.unpublishedNetworkReported && out.declineStoppedContact && out.protectedValuesSeenByProvider.length === 0 && out.requestsWithAuthorizationOrCookieToPublicFiles === 0 && errs.length === 0;
console.log(ok ? "PASS" : "FAIL"); process.exit(ok ? 0 : 1);
