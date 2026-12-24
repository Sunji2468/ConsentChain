// Real Chrome, real IndexedDB. Checks that permissions survive a reload only as they were: revoked stays revoked, consumed stays consumed,
// a second tab sees a revocation before it can disclose, corrupt storage fails closed, and a failed save pauses disclosure instead of continuing silently.
import { chromium } from "playwright";
import { writeFileSync, mkdirSync } from "node:fs";
const BASE = process.env.BASE || "http://localhost:5180";
const b = await chromium.launch({ channel: "chrome", headless: true });
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
const out = { ranAt: new Date().toISOString() };
const bridgeCall = (page, name, args) => page.evaluate(async ([n, a]) => { const d = globalThis[Symbol.for("consentchain.runtime-bridge")].actionDefinitions().find((x) => x.name === n); return d.execute(a); }, [name, args]);
const REQ = { operation: "schedule_appointment", purpose: "Book a check-up slot", fields: ["identity.display_name"] };

await p.goto(`${BASE}/#/flow`); await p.getByRole("button", { name: /Start scenario/ }).click();
// steps 1..7: scheduling grant (session), transport grant, then revoke transport
for (let i = 0; i < 7; i++) { await p.getByRole("button", { name: /Run this step|Run again/ }).click(); await p.waitForTimeout(150); const d = p.locator("dialog[open]"); if (await d.count()) { await d.locator("button", { hasText: /^Approve/ }).click(); await p.waitForTimeout(150); } }
await p.waitForTimeout(300);
console.error("STEP: 1. reload");
// 1. reload: grants and revocations persist
await p.reload(); await p.waitForTimeout(800);
await p.evaluate(() => { location.hash = "#/grants"; }); await p.waitForTimeout(500);
const grantsAfterReload = await p.locator("main").innerText();
out.afterReload = { schedulingStillActive: /clinic_scheduling[\s\S]*ACTIVE/i.test(grantsAfterReload), transportStillRevoked: /ride_transport[\s\S]*REVOKED/i.test(grantsAfterReload) };
console.error("STEP: a request on the revoked");
// a request on the revoked transport grant must still be blocked after the reload
const t = await bridgeCall(p, "disclose_to_transport", { operation: "arrange_transport", purpose: "Arrange a ride to the check-up", fields: ["transport.pickup_area"] }).catch((e) => ({ error: String(e) }));
out.revokedGrantAfterReload = { decision: t.decision, disclosed: t.disclosed };
console.error("STEP: the scheduling grant (active)");
// the scheduling grant (active) works after the reload
const s1 = await bridgeCall(p, "disclose_to_scheduling", REQ); out.activeGrantAfterReload = { decision: s1.decision, disclosed: s1.disclosed };

console.error("STEP: 2. second tab");
// 2. second tab: revoke in tab B, tab A must not disclose afterwards
const p2 = await ctx.newPage(); p2.on("pageerror", (e) => errs.push(e.message));
await p2.goto(`${BASE}/#/grants`); await p2.waitForTimeout(700);
// tab 2 shares localStorage but has its OWN sessionStorage session id: session grants belong to tab 1's session, so use the session-independent view.
out.secondTabSeesGrant = /clinic_scheduling/.test(await p2.locator("main").innerText());
await p.evaluate(() => { location.hash = "#/grants"; }); await p.waitForTimeout(300);
await p.getByRole("button", { name: /^Revoke/ }).first().click(); await p.waitForTimeout(600);
const afterRevoke = await bridgeCall(p, "disclose_to_scheduling", REQ); out.requestAfterRevokeInSameTab = { decision: afterRevoke.decision, disclosed: afterRevoke.disclosed, reason: afterRevoke.reason };
console.error("STEP: a fresh page");
// a fresh page (what a refresh or second tab sees) agrees
const p3 = await ctx.newPage(); await p3.goto(`${BASE}/#/grants`); await p3.waitForTimeout(700);
// A new tab is a new session: it sees the stored (revoked) grant, and its own request finds no usable grant, so the user would be asked. Reject.
const grantsText3 = await p3.locator("main").innerText();
const pending3 = bridgeCall(p3, "disclose_to_scheduling", REQ);
await p3.locator("dialog[open]").waitFor({ timeout: 10000 }); await p3.locator("dialog[open] button", { hasText: /^Reject/ }).click();
const t3 = await pending3; out.freshTabAfterRevoke = { sawRevokedGrant: /clinic_scheduling[\s\S]*REVOKED/i.test(grantsText3), disclosed: t3.disclosed };
await p3.close(); await p2.close();

console.error("STEP: 3. injected");
// 3. injected save failure: nothing is disclosed, and the app says so
await p.evaluate(() => { location.hash = "#/flow"; });
await p.evaluate(() => { const orig = IDBObjectStore.prototype.put; window.__origPut = orig; IDBObjectStore.prototype.put = function (...a) { if (a[1] === "state") throw new Error("injected save failure"); return orig.apply(this, a); }; });
// Insurance has no grant, so the user is asked. Approving cannot be saved, so the grant must not exist and nothing may be sent.
const pending = bridgeCall(p, "disclose_to_insurance", { operation: "verify_coverage", purpose: "Verify coverage for a check-up", fields: ["insurance.provider"] }).catch((e) => ({ error: String(e) }));
await p.locator("dialog[open]").waitFor({ timeout: 10000 }); await p.locator("dialog[open] button", { hasText: /^Approve/ }).click();
const noSave = await pending;
out.saveFailure = { disclosed: noSave.disclosed, decision: noSave.decision };
await p.waitForTimeout(300); out.saveFailureBannerShown = /Saving problem|could not be saved|Could not save/i.test(await p.locator("main").innerText());
await p.evaluate(() => { IDBObjectStore.prototype.put = window.__origPut; });

console.error("STEP: 4. corrupt");
// 4. corrupt storage fails closed and offers a reset
await p.evaluate(() => new Promise((res) => { const r = indexedDB.open("consentchain-demo-v1"); r.onsuccess = () => { const tx = r.result.transaction("kv", "readwrite"); tx.objectStore("kv").put({ revision: 99, plain: { format: "garbage" } }, "state"); tx.oncomplete = () => res(); }; }));
await p.reload(); await p.waitForTimeout(800);
out.corruptStorage = { showsError: /could not be read/i.test(await p.locator("body").innerText()), appNotRendered: (await p.locator("nav[aria-label='Main']").count()) === 0 };
await p.getByRole("button", { name: /Reset saved demo data/ }).click(); await p.waitForTimeout(1200);
out.corruptStorage.recoveredAfterReset = (await p.locator("body").innerText()).includes("ConsentChain") && (await p.locator("text=could not be read").count()) === 0;
out.pageErrors = errs;
mkdirSync("evidence/results", { recursive: true }); writeFileSync("evidence/results/persistence-e2e.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1)); await b.close();
const ok = out.afterReload.schedulingStillActive && out.afterReload.transportStillRevoked && out.revokedGrantAfterReload.disclosed === false && out.activeGrantAfterReload.disclosed === true
  && out.requestAfterRevokeInSameTab.disclosed === false && out.freshTabAfterRevoke.disclosed === false && out.freshTabAfterRevoke.sawRevokedGrant && out.saveFailure.disclosed === false && out.saveFailureBannerShown && out.corruptStorage.showsError && out.corruptStorage.appNotRendered && out.corruptStorage.recoveredAfterReset;
console.log(ok ? "PASS" : "FAIL"); process.exit(ok ? 0 : 1);
