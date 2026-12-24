// Spec 3.1 check: the runtime must show destination and arguments before an irreversible action. Disclosure actions are classified "irreversible",
// so every disclosure the policy will allow is confirmed by the visitor, and declining stops it before the handler runs.
import { chromium } from "playwright";
import { writeFileSync, mkdirSync } from "node:fs";
const BASE = process.env.BASE || "http://localhost:5180";
const b = await chromium.launch({ channel: "chrome", headless: true });
const p = await b.newPage({ viewport: { width: 1280, height: 1000 } });
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await p.goto(`${BASE}/#/flow`); await p.locator("summary", { hasText: "Run the real agent network" }).click(); await p.locator("#ns-input").waitFor();
const dialogs = [];
async function turn(text, onDialog) {
  await p.fill("#ns-input", text); await p.click("#ns-send"); const t0 = Date.now();
  while (Date.now() - t0 < 60000) {
    const a = p.locator("#agent-app button", { hasText: /^Allow$/ }); if (await a.count()) { await a.first().click(); await p.waitForTimeout(250); continue; }
    const d = p.locator("dialog[open]"); if (await d.count()) { const t = (await d.innerText()).replace(/\s+/g, " "); dialogs.push(t); await onDialog(d, t); await p.waitForTimeout(250); continue; }
    if ((await p.locator(".ns-inputbar").getAttribute("data-turn-active")) === "false" && Date.now() - t0 > 4000) break;
    await p.waitForTimeout(200);
  }
}
// Turn 1: no grants yet. The consent review appears; choose "This session" so grants persist.
await turn("Arrange my check-up with scheduling, insurance and transport.", async (d) => { await d.getByText("This session").click(); await d.locator("button", { hasText: /^Approve/ }).click(); });
const turn1 = dialogs.length;
// Turn 2: grants exist. Each disclosure must be confirmed. Decline the first, approve the rest.
let n = 0;
await turn("Arrange my check-up with scheduling, insurance and transport.", async (d, t) => { n++; await (n === 1 ? d.locator("button", { hasText: /^Don't send/ }) : d.locator("button", { hasText: /^Approve/ })).click(); });
const turn2 = dialogs.slice(turn1);
await p.evaluate(() => { location.hash = "#/receipts"; }); await p.waitForTimeout(400);
const receipts = await p.locator("main").textContent();
const flow = await (async () => { await p.evaluate(() => { location.hash = "#/flow"; }); await p.waitForTimeout(400); return p.locator(".timeline").innerText(); })();
const out = {
  ranAt: new Date().toISOString(),
  turn1ConsentReviews: dialogs.slice(0, turn1).filter((x) => /Consent review/i.test(x)).length,
  turn2Confirmations: turn2.filter((x) => /Confirm disclosure/i.test(x)).length,
  confirmationShowsDestinationAndFields: turn2.every((x) => /Send these fields to/.test(x) && /Destination/.test(x) && /Operation/.test(x)),
  declinedDisclosureRecorded: /You declined to send/.test(flow),
  deliveredReceipts: (receipts.match(/"disclosed": true/g) || []).length,
  pageErrors: errs, dialogs: turn2.map((x) => x.slice(0, 200)),
};
mkdirSync("evidence/results", { recursive: true }); writeFileSync("evidence/results/confirm-e2e.json", JSON.stringify(out, null, 1));
console.log(out); await b.close();
const ok = out.turn1ConsentReviews === 3 && out.turn2Confirmations === 3 && out.confirmationShowsDestinationAndFields && out.declinedDisclosureRecorded && errs.length === 0;
console.log(ok ? "PASS" : "FAIL"); process.exit(ok ? 0 : 1);
