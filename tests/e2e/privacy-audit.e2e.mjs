// Verifies privacy protections are enforced by application logic, not by hidden UI. Uses real Chrome with the real runtime.
//  1. Sensitive and credential values never appear in any page's full HTML (including collapsed/hidden DOM) unless the user reveals them.
//  2. Values never appear in console output, in URLs, headers or bodies of requests to peers or the model provider, or in browser storage.
//  3. Calling the registered actions directly from page script (bypassing every button) still goes through the policy engine.
import { chromium } from "playwright";
import { writeFileSync, mkdirSync } from "node:fs";
const BASE = process.env.BASE || "http://localhost:5180";
const SENSITIVE = ["avery.quinn@example.test", "+1 555 0142", "Step-free access", "FMA-DEMO-004217", "payref-demo-7781", "CANARY-SECRET-b7f3a9d1", "CANARY-TOKEN-5c20e8aa"];
const b = await chromium.launch({ channel: "chrome", headless: true });
const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
const consoleLines = [], reqLeaks = [], errs = [];
p.on("console", (m) => consoleLines.push(m.text())); p.on("pageerror", (e) => errs.push(e.message));
p.on("request", (r) => { const u = new URL(r.url()); if (u.origin === new URL(BASE).origin) return; const blob = `${r.url()} ${JSON.stringify(r.headers())} ${r.postData() ?? ""}`; for (const v of SENSITIVE) if (blob.includes(v) || blob.includes(encodeURIComponent(v))) reqLeaks.push(`${u.host}: ${v}`); });
await p.goto(`${BASE}/#/flow`); await p.getByRole("button", { name: /Start scenario/ }).click();
for (let i = 0; i < 12; i++) { await p.getByRole("button", { name: /Run this step|Run again/ }).click(); await p.waitForTimeout(120); const d = p.locator("dialog[open]"); if (await d.count()) { await d.locator("button", { hasText: /^Approve/ }).click(); await p.waitForTimeout(120); } }
// Also run the real agent network so peers and the provider are involved.
await p.locator("summary", { hasText: "Run the real agent network" }).click(); await p.locator("#ns-input").waitFor();
await p.fill("#ns-input", "Arrange my check-up with scheduling, insurance and transport."); await p.click("#ns-send");
for (let t0 = Date.now(); Date.now() - t0 < 60000;) { const a = p.locator("#agent-app button", { hasText: /^Allow$/ }); if (await a.count()) { await a.first().click(); continue; } const d = p.locator("dialog[open]"); if (await d.count()) { await d.locator("button", { hasText: /^(Approve|Approve and send)/ }).click(); continue; } if ((await p.locator(".ns-inputbar").getAttribute("data-turn-active")) === "false" && Date.now() - t0 > 4000) break; await p.waitForTimeout(200); }
// 1. Full HTML of every route
const html = {};
for (const route of ["/", "/flow", "/passport", "/directory", "/grants", "/receipts", "/lab", "/benchmark", "/developers"]) {
  await p.evaluate((r) => { location.hash = `#${r}`; }, route); await p.waitForTimeout(600);
  if (route === "/passport") for (const h of await p.locator(".wsec-btn").all()) await h.click().catch(() => {}); // expand every section: hidden DOM becomes visible DOM
  const full = await p.evaluate(() => document.documentElement.outerHTML);
  html[route] = SENSITIVE.filter((v) => full.includes(v));
}
// 2. storage
const storage = await p.evaluate(() => JSON.stringify({ l: { ...localStorage }, s: { ...sessionStorage } }));
const storageHits = SENSITIVE.filter((v) => storage.includes(v));
const consoleHits = SENSITIVE.filter((v) => consoleLines.join("\n").includes(v));
// 3. bypass attempts from page script
const bypass = await p.evaluate(async () => {
  const bridge = globalThis[Symbol.for("consentchain.runtime-bridge")]; const defs = bridge.actionDefinitions(); const out = {};
  const call = async (name, args) => { const d = defs.find((x) => x.name === name); return d.execute(args); };
  out.credential = await call("disclose_to_scheduling", { operation: "schedule_appointment", purpose: "Book a check-up slot", fields: ["credential.account_secret"] });
  out.wrongPurpose = await call("disclose_to_scheduling", { operation: "schedule_appointment", purpose: "Marketing", fields: ["identity.display_name"] });
  out.overreachNoGrantNeedsConsent = null;
  return out;
});
const mod = (r) => ({ decision: r.decision, disclosed: r.disclosed, reason: r.reason });
const out = {
  ranAt: new Date().toISOString(), sensitiveValuesInFullHtmlByRoute: html, sensitiveValuesInStorage: storageHits, sensitiveValuesInConsole: consoleHits,
  sensitiveValuesInRequestsToOtherOrigins: [...new Set(reqLeaks)], consoleLinesScanned: consoleLines.length,
  directActionCalls: { credentialRequest: mod(bypass.credential), wrongPurposeRequest: mod(bypass.wrongPurpose) }, pageErrors: errs,
};
mkdirSync("evidence/results", { recursive: true }); writeFileSync("evidence/results/privacy-audit-e2e.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1)); await b.close();
const ok = Object.values(html).every((x) => x.length === 0) && !storageHits.length && !consoleHits.length && !out.sensitiveValuesInRequestsToOtherOrigins.length && !bypass.credential.disclosed && !bypass.wrongPurpose.disclosed && bypass.credential.decision !== "permit" && bypass.wrongPurpose.decision !== "permit" && errs.length === 0;
console.log(ok ? "PASS" : "FAIL"); process.exit(ok ? 0 : 1);
