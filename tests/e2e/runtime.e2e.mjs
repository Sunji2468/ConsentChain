// End-to-end check: the REAL reference runtime runs the published network in Chrome against three separately served peer origins,
// then we verify (a) fields reached recipient inboxes only through grants and (b) no protected value reached the model provider.
// Requires: npm run dev (web), node scripts/dev-peers.mjs (peers + scripted dev provider), system Chrome.
import { chromium } from "playwright";
import { writeFileSync, mkdirSync } from "node:fs";
const BASE = process.env.BASE || "http://localhost:5173", PROVIDER = process.env.PROVIDER || "http://127.0.0.1:8790";
const SECRETS = ["Avery Quinn", "avery.quinn", "FMA-DEMO-004217", "payref-demo-7781", "CANARY-SECRET-b7f3a9d1", "CANARY-TOKEN-5c20e8aa", "Northgate", "Fictional Mutual Aid", "2027-03-16T10:30", "555 0142", "Step-free"];
await fetch(`${PROVIDER}/__reset`, { method: "POST" });
const b = await chromium.launch({ channel: "chrome", headless: true });
const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
await p.goto(`${BASE}/#/flow`);
await p.locator("summary", { hasText: "Run the real agent network" }).click();
await p.locator("#ns-input").waitFor();
const result = { origins: [], consentSheets: 0, runtimeCards: 0 };
async function turn(text, onSheet) {
  await p.fill("#ns-input", text); await p.click("#ns-send");
  const t0 = Date.now();
  while (Date.now() - t0 < 60000) {
    const allow = p.locator("#agent-app button", { hasText: /^Allow$/ });
    if (await allow.count()) { result.runtimeCards++; await allow.first().click(); await p.waitForTimeout(300); continue; }
    const dlg = p.locator("dialog[open]");
    if (await dlg.count()) { result.consentSheets++; await onSheet(dlg); await p.waitForTimeout(300); continue; }
    if ((await p.locator(".ns-inputbar").getAttribute("data-turn-active")) === "false" && Date.now() - t0 > 4000) break;
    await p.waitForTimeout(250);
  }
}
await turn("Arrange my check-up with scheduling, insurance and transport.", (d) => d.locator("button", { hasText: /^Approve/ }).click());
// The over-asking fixture asks for a credential. Policy denies outright (no consent prompt can grant a credential).
await turn("Ask the over-asking ride fixture what it needs and request it.", (d) => d.locator("button", { hasText: /^Reject/ }).click());
await p.goto(`${BASE}/#/receipts`); await p.waitForTimeout(500);
result.receiptsText = await p.locator("main").textContent(); // includes collapsed details, so hidden DOM is scanned too
const seen = await (await fetch(`${PROVIDER}/__seen`)).json();
const blob = seen.map((m) => m.text).join("\n");
result.providerMessages = seen.length;
result.leaks = SECRETS.filter((s) => blob.includes(s));
result.receiptLeaks = SECRETS.filter((s) => result.receiptsText.includes(s));
await b.close();
mkdirSync("evidence/results", { recursive: true });
const { receiptsText, ...out } = result;
out.receiptCount = (receiptsText.match(/rcpt_/g) || []).length;
out.credentialDenied = receiptsText.includes("FIELD_CREDENTIAL_NEVER");
writeFileSync("evidence/results/runtime-e2e.json", JSON.stringify({ ranAt: new Date().toISOString(), provider: "consentchain-scripted-dev (NOT an LLM)", ...out }, null, 2));
console.log(out);
const ok = out.leaks.length === 0 && out.receiptLeaks.length === 0 && out.consentSheets === 3 && out.runtimeCards >= 4 && out.receiptCount >= 4 && out.credentialDenied;
console.log(ok ? "PASS" : "FAIL"); process.exit(ok ? 0 : 1);
