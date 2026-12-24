// Drives the delegation UI in Chrome: scenario steps 1-12 through the real engine, delegate sheet refusal, cascade, receipts.
import { chromium } from "playwright";
import { writeFileSync, mkdirSync } from "node:fs";
const BASE = process.env.BASE || "http://localhost:5173";
const b = await chromium.launch({ channel: "chrome", headless: true });
const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await p.goto(`${BASE}/#/flow`);
await p.getByRole("button", { name: /Start scenario/ }).click();
for (let i = 0; i < 12; i++) {
  await p.getByRole("button", { name: /Run this step|Run again/ }).click(); await p.waitForTimeout(200);
  const d = p.locator("dialog[open]"); if (await d.count()) { await d.locator("button", { hasText: /^Approve/ }).click(); await p.waitForTimeout(200); }
}
const flowText = await p.locator(".timeline").innerText();
await p.evaluate(() => { location.hash = "#/receipts"; }); await p.waitForTimeout(400);
const rc = await p.locator("main").textContent();
// Fresh grant to try the delegate sheet's refusal path in the UI.
await p.evaluate(() => { location.hash = "#/grants"; }); await p.waitForTimeout(300);
const grantsText = await p.locator("main").innerText();
const out = {
  ranAt: new Date().toISOString(),
  delegatedEvent: /Delegated to scheduling_helper: 1 of 3/.test(flowText),
  helperDelivered: /1 field\(s\) delivered to clinic_scheduling/.test(flowText),
  helperBlockedUnsanctionedField: /Blocked for clinic_scheduling: FIELD_NOT_GRANTED/.test(flowText),
  helperWidenRefused: /Delegation to ride_transport refused/.test(flowText),
  cascadeBlocked: /Blocked for clinic_scheduling: PARENT_REVOKED/.test(flowText),
  delegationReceipts: (rc.match(/delegate_grant/g) || []).length,
  grantsPageShowsTree: /Delegated to scheduling_helper/.test(grantsText),
  pageErrors: errs,
};
mkdirSync("evidence/results", { recursive: true });
writeFileSync("evidence/results/delegation-e2e.json", JSON.stringify(out, null, 2));
console.log(out);
await b.close();
const ok = out.delegatedEvent && out.helperDelivered && out.helperBlockedUnsanctionedField && out.helperWidenRefused && out.cascadeBlocked && out.delegationReceipts >= 2 && out.grantsPageShowsTree && errs.length === 0;
console.log(ok ? "PASS" : "FAIL"); process.exit(ok ? 0 : 1);
