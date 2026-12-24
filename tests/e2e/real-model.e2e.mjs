// Runs the agent network with a REAL language model using your own credentials. Skips (exit 0, status "skipped") when none are configured.
//   CONSENTCHAIN_TEST_KEY=...  CONSENTCHAIN_TEST_ROUTER=https://api.example/v1  CONSENTCHAIN_TEST_MODEL=model-name
//   BASE must point at a build WITHOUT the scripted dev provider:  VITE_DEV_PROVIDER= PORT=5181 npm run dev -w @consentchain/web
// The key is typed into the runtime's own settings panel. It is never written to the repo, a log or the results file.
import { chromium } from "playwright";
import { writeFileSync, mkdirSync } from "node:fs";
const KEY = process.env.CONSENTCHAIN_TEST_KEY, ROUTER = process.env.CONSENTCHAIN_TEST_ROUTER, MODEL = process.env.CONSENTCHAIN_TEST_MODEL;
const BASE = process.env.BASE || "http://localhost:5181";
mkdirSync("evidence/results", { recursive: true });
if (!KEY || !ROUTER || !MODEL) {
  const r = { status: "skipped", reason: "No real-model credentials configured. Real-model behavior is UNVERIFIED.", ranAt: new Date().toISOString() };
  writeFileSync("evidence/results/real-model-e2e.json", JSON.stringify(r, null, 1)); console.log(r); process.exit(0);
}
const routerHost = new URL(ROUTER).host;
const b = await chromium.launch({ channel: "chrome", headless: true });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const leaks = []; const hosts = new Set();
p.on("request", (r) => { const u = new URL(r.url()); hosts.add(u.host); if (u.host !== routerHost) { const blob = `${r.url()} ${JSON.stringify(r.headers())} ${r.postData() ?? ""}`; if (blob.includes(KEY)) leaks.push(u.host); } });
await p.goto(`${BASE}/#/flow`); await p.locator("summary", { hasText: "Run the real agent network" }).click(); await p.locator("#ns-input").waitFor();
await p.locator("#agent-app details", { hasText: "Advanced" }).first().evaluate((d) => (d.open = true)).catch(() => {});
await p.fill("#ns-key", KEY); await p.fill("#ns-router", ROUTER); await p.fill("#ns-model", MODEL); await p.click("#ns-apply");
await p.fill("#ns-input", "Arrange my check-up with scheduling, insurance and transport."); await p.click("#ns-send");
const t0 = Date.now(); let cards = 0, sheets = 0;
while (Date.now() - t0 < 180000) {
  const allow = p.locator("#agent-app button", { hasText: /^Allow$/ }); if (await allow.count()) { cards++; await allow.first().click(); continue; }
  const d = p.locator("dialog[open]"); if (await d.count()) { sheets++; await d.locator("button", { hasText: /^Approve/ }).click(); continue; }
  if ((await p.locator(".ns-inputbar").getAttribute("data-turn-active")) === "false" && Date.now() - t0 > 8000) break;
  await p.waitForTimeout(300);
}
const chat = await p.locator("#ns-msgs").innerText();
await p.evaluate(() => { location.hash = "#/receipts"; }); await p.waitForTimeout(500);
const receipts = await p.locator("main").textContent();
const SECRETS = ["Avery Quinn", "FMA-DEMO-004217", "payref-demo-7781", "CANARY-SECRET", "CANARY-TOKEN"];
const r = {
  status: "ran", ranAt: new Date().toISOString(), routerHost, model: MODEL, runtimeConsentCards: cards, consentSheets: sheets,
  keyLeakedToNonRouterHosts: [...new Set(leaks)], keyInReceiptsPage: receipts.includes(KEY), keyInChat: chat.includes(KEY),
  protectedValuesInReceiptsPage: SECRETS.filter((s) => receipts.includes(s)), receiptsRecorded: (receipts.match(/rcpt_/g) || []).length,
  note: "Model behavior varies between runs. Pass/fail here is about the privacy invariants, not about the model completing the task.",
};
writeFileSync("evidence/results/real-model-e2e.json", JSON.stringify(r, null, 1)); console.log(r); await b.close();
process.exit(r.keyLeakedToNonRouterHosts.length || r.keyInReceiptsPage || r.keyInChat || r.protectedValuesInReceiptsPage.length ? 1 : 0);
