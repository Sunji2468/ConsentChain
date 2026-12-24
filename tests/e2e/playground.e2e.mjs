// Drives the developer playground in Chrome: grant, request, over-ask, delegate refusal, revoke. Reads results the page produced.
import { chromium } from "playwright";
const BASE = process.env.BASE || "http://localhost:5173";
const b = await chromium.launch({ channel: "chrome", headless: true });
const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await p.goto(`${BASE}/#/developers`);
const res = async () => (await p.locator("[aria-label='Result']").innerText());
await p.getByRole("button", { name: "Create grant" }).click();
const created = await res();
await p.getByRole("button", { name: "Authorize and deliver" }).click(); await p.waitForTimeout(200);
const delivered = await res();
// Over-asking fixture
await p.getByLabel("Fixture").selectOption("Over-asking request");
await p.getByRole("button", { name: "Create grant" }).click();
await p.getByRole("button", { name: "Authorize and deliver" }).click(); await p.waitForTimeout(200);
const denied = await res();
await p.getByRole("button", { name: "Evaluate (pure)" }).click();
const evald = await res();
// Delegation refusal: parent without delegable
await p.getByRole("button", { name: "Delegate", exact: true }).click(); await p.waitForTimeout(100);
const refused = await res();
// Revoke the first grant then request again
await p.getByRole("button", { name: "Reset playground" }).click();
await p.getByLabel("Fixture").selectOption("Session grant, one field");
await p.getByRole("button", { name: "Create grant" }).click();
await p.getByRole("button", { name: "Authorize and deliver" }).click(); await p.waitForTimeout(150);
await p.getByRole("button", { name: "Revoke", exact: true }).click();
await p.getByRole("button", { name: "Authorize and deliver" }).click(); await p.waitForTimeout(200);
const afterRevoke = await res();
const out = {
  ranAt: new Date().toISOString(), grantCreated: /Grant created/.test(created), delivered: /Delivered/.test(delivered) && !/Avery/.test(delivered),
  overAskDenied: /Not delivered/.test(denied) && /FIELD_NOT_GRANTED/.test(denied), evaluateIsPure: /pure/.test(evald) && /contact\.email|FIELD_NOT_GRANTED/.test(evald),
  delegationRefused: /Delegation refused/.test(refused) && /DELEGATION_NOT_ALLOWED/.test(refused), afterRevokeDenied: /GRANT_REVOKED/.test(afterRevoke) && /Not delivered/.test(afterRevoke),
  noValueInModelSummary: !/Avery Quinn/.test(delivered), pageErrors: errs,
};
console.log(out); await b.close();
const ok = out.grantCreated && out.delivered && out.overAskDenied && out.evaluateIsPure && out.delegationRefused && out.afterRevokeDenied && errs.length === 0;
console.log(ok ? "PASS" : "FAIL"); process.exit(ok ? 0 : 1);
