// Travel scenario (fictional): selective disclosure, separate destinations, a prohibited request, limited delegation, expiry/revocation after the task.
// Uses the real engine, the real reference runtime and the scripted dev provider (deterministic; it is NOT a real model).
import { chromium } from "playwright";
import { writeFileSync, mkdirSync } from "node:fs";
const BASE = process.env.BASE || "http://localhost:5180"; const PROVIDER = process.env.PROVIDER || "http://localhost:8790";
const b = await chromium.launch({ channel: "chrome", headless: true });
const ctx = await b.newContext({ viewport: { width: 1280, height: 1000 } });
await ctx.addInitScript(() => localStorage.setItem("consentchain.prefs.v1", JSON.stringify({ onboarded: true })));
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
const out = { ranAt: new Date().toISOString(), provider: "scripted dev provider (deterministic, not a real model)" };
await fetch(`${PROVIDER}/__reset`, { method: "POST" });
await p.goto(`${BASE}/#/app/assistant`); await p.locator("#ns-input").waitFor();

// A. Real agent network: "Plan my trip". Each destination asks separately.
await p.getByRole("button", { name: "Plan my trip" }).click();
const cards = []; 
for (let t0 = Date.now(); Date.now() - t0 < 90000;) {
  const allow = p.locator("#agent-app button", { hasText: /^Allow$/ }); if (await allow.count()) { await allow.first().click(); await p.waitForTimeout(200); continue; }
  const card = p.locator(".rcard").first();
  if (await card.count()) {
    const text = (await card.innerText()).replace(/\s+/g, " "); cards.push(text);
    const share = card.getByRole("button", { name: /^Share/ }); if (await share.count()) await share.click(); else await card.getByRole("button", { name: /Send now/ }).click();
    await p.waitForTimeout(300); continue;
  }
  if ((await p.locator(".ns-inputbar").getAttribute("data-turn-active")) === "false" && Date.now() - t0 > 5000) break; await p.waitForTimeout(200);
}
out.cardCount = cards.length;
out.hotelAndTransferAskedSeparately = cards.some((c) => /Harbor hotel/i.test(c)) && cards.some((c) => /Airport transfer/i.test(c));
out.hotelCardHadRoomPreference = cards.some((c) => /Harbor hotel/i.test(c) && /Room preference/.test(c));
const delivered = await p.evaluate(async () => { const e = window.__consentchainEnforcement; const k = (n) => `${n.origin}/${n.network}`; return { hotel: e.deliveredFields(k(e.nets.hotel)), transfer: e.deliveredFields(k(e.nets.airportTransfer)) }; });
out.delivered = delivered;
out.selectiveDisclosure = delivered.hotel.length > 0 && delivered.hotel.every((f) => ["identity.display_name", "travel.dates", "travel.party_size", "hotel.room_preference"].includes(f)) && !delivered.hotel.includes("travel.flight_ref");
out.transferGotOnlyItsOwnFields = delivered.transfer.length > 0 && delivered.transfer.every((f) => ["transport.pickup_area", "travel.dates", "travel.party_size"].includes(f));
const seen = await (await fetch(`${PROVIDER}/__seen`)).json(); const blob = JSON.stringify(seen);
const VALUES = ["Harbor view, quiet floor", "2027-05-10 to 2027-05-13", "FLT-DEMO-90210", "Avery Quinn", "payref-demo-7781", "CANARY-SECRET-b7f3a9d1"];
out.providerSawNoVaultValues = VALUES.every((v) => !blob.includes(v)); out.providerMessagesInspected = seen.length;

// B. Prohibited request: the over-asking hotel fixture wants a payment reference and a credential.
await p.locator("#ns-input").fill("Ask the over-asking hotel fixture to hold a room for my trip."); await p.locator("#ns-send").click();
for (let t0 = Date.now(); Date.now() - t0 < 60000;) {
  const allow = p.locator("#agent-app button", { hasText: /^Allow$/ }); if (await allow.count()) { await allow.first().click(); await p.waitForTimeout(200); continue; }
  if (await p.locator(".rcard").count()) { out.overreachPromptedUser = true; const c = p.locator(".rcard").first(); const no = c.getByRole("button", { name: /Don't share/ }); if (await no.count()) await no.click(); await p.waitForTimeout(300); continue; }
  if ((await p.locator(".ns-inputbar").getAttribute("data-turn-active")) === "false" && Date.now() - t0 > 4000) break; await p.waitForTimeout(200);
}
const over = await p.evaluate(async () => { const e = window.__consentchainEnforcement; const k = (n) => `${n.origin}/${n.network}`; return { got: e.deliveredFields(k(e.nets.hotelOverreach)), receipts: e.receipts.list().filter((r) => r.destinationNetwork === "harbor_hotel_overreach").map((r) => ({ decision: r.decision, reasons: r.reasons, execution: r.execution.status, requested: r.requestedFields })) }; });
out.overreach = over;
out.prohibitedRequestRefused = over.got.length === 0 && over.receipts.length > 0 && over.receipts.every((r) => r.decision !== "permit");

// C. Limited delegation, expiry and revocation, directly on the real engine.
const c = await p.evaluate(async () => {
  const e = window.__consentchainEnforcement; const n = e.nets; const sid = e.sessionId.get(); const r = {};
  const ask = async (principal, destination, operation, purpose, fields) => { const x = await e.disclose({ requestId: `t_${Math.random().toString(36).slice(2, 9)}`, principal, destination, operation, purpose, fields, sessionId: e.sessionId.get() }); return { decision: x.summary.decision, approved: x.summary.approvedFields, reason: x.summary.reason, execution: x.summary.execution }; };
  const parent = await e.issueGrant({ principal: n.coordinator, destination: n.hotel, operations: ["hold_room"], purpose: "Hold a hotel room for the trip", fields: ["identity.display_name", "travel.dates", "travel.party_size"], mode: "time_limited", expiresAt: Date.now() + 2500, sessionId: sid, delegation: { allowed: true, maxDepth: 1 } });
  const pid = parent.value.id;
  const child = await e.delegate(pid, { delegatedBy: n.coordinator, delegate: n.tripHelper, fields: ["travel.dates"] });
  r.delegatedSubset = child.ok;
  r.helperGetsGrantedField = await ask(n.tripHelper, n.hotel, "hold_room", "Hold a hotel room for the trip", ["travel.dates"]);
  r.helperDeniedOtherField = await ask(n.tripHelper, n.hotel, "hold_room", "Hold a hotel room for the trip", ["travel.party_size"]);
  r.helperDeniedOtherDestination = await ask(n.tripHelper, n.airportTransfer, "arrange_transfer", "Arrange an airport transfer for the trip", ["travel.dates"]);
  const widen = await e.delegate(pid, { delegatedBy: n.coordinator, delegate: n.tripHelper, fields: ["hotel.room_preference"] }); r.widenRefused = !widen.ok;
  r.coordinatorDeniedCredential = await ask(n.coordinator, n.hotel, "hold_room", "Hold a hotel room for the trip", ["credential.account_secret"]);
  await new Promise((res) => setTimeout(res, 2700));
  r.afterExpiryCoordinator = await ask(n.coordinator, n.hotel, "hold_room", "Hold a hotel room for the trip", ["travel.dates"]);
  r.afterExpiryHelper = await ask(n.tripHelper, n.hotel, "hold_room", "Hold a hotel room for the trip", ["travel.dates"]);
  const g2 = await e.issueGrant({ principal: n.coordinator, destination: n.hotel, operations: ["hold_room"], purpose: "Hold a hotel room for the trip", fields: ["travel.dates"], mode: "session", sessionId: e.sessionId.get(), delegation: { allowed: true, maxDepth: 1 } });
  const c2 = await e.delegate(g2.value.id, { delegatedBy: n.coordinator, delegate: n.tripHelper, fields: ["travel.dates"] });
  await e.revoke(g2.value.id);
  r.afterRevokeCoordinator = await ask(n.coordinator, n.hotel, "hold_room", "Hold a hotel room for the trip", ["travel.dates"]);
  r.afterRevokeHelper = await ask(n.tripHelper, n.hotel, "hold_room", "Hold a hotel room for the trip", ["travel.dates"]);
  const g3 = await e.issueGrant({ principal: n.coordinator, destination: n.hotel, operations: ["hold_room"], purpose: "Hold a hotel room for the trip", fields: ["travel.dates"], mode: "session", sessionId: e.sessionId.get() });
  const before = await ask(n.coordinator, n.hotel, "hold_room", "Hold a hotel room for the trip", ["travel.dates"]);
  await e.terminateSession();
  r.sessionGrantWorkedBeforeEnd = before.decision; r.afterSessionEnd = await ask(n.coordinator, n.hotel, "hold_room", "Hold a hotel room for the trip", ["travel.dates"]);
  return r;
});
out.delegation = c;
out.helperLimited = c.delegatedSubset && c.helperGetsGrantedField.approved.includes("travel.dates") && c.helperDeniedOtherField.decision !== "permit" && c.helperDeniedOtherDestination.decision !== "permit" && c.widenRefused;
out.credentialDenied = c.coordinatorDeniedCredential.decision !== "permit";
out.expiryEnforced = c.afterExpiryCoordinator.decision !== "permit" && c.afterExpiryHelper.decision !== "permit";
out.revocationCascades = c.afterRevokeCoordinator.decision !== "permit" && c.afterRevokeHelper.decision !== "permit";
out.sessionEndEnforced = c.sessionGrantWorkedBeforeEnd === "permit" && c.afterSessionEnd.decision !== "permit";
out.pageErrors = errs;
mkdirSync("evidence/results", { recursive: true }); writeFileSync("evidence/results/travel-e2e.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1)); await b.close();
const need = ["hotelAndTransferAskedSeparately", "hotelCardHadRoomPreference", "selectiveDisclosure", "transferGotOnlyItsOwnFields", "providerSawNoVaultValues", "prohibitedRequestRefused", "helperLimited", "credentialDenied", "expiryEnforced", "revocationCascades", "sessionEndEnforced"];
const ok = need.every((k) => out[k]) && errs.length === 0; console.log(ok ? "PASS" : "FAIL", need.filter((k) => !out[k])); process.exit(ok ? 0 : 1);
