// Cross-browser smoke: Chromium, Firefox and WebKit run (1) the 12-step engine scenario and (2) the real runtime with the scripted dev provider
// (peer calls, bridge iframe, sandbox worker, consent cards). Needs the peers and dev provider running, and BASE with the dev provider.
// This shows the app works in those engines. It does not replace a run on real Safari, real Firefox releases or mobile devices.
import { chromium, firefox, webkit } from "playwright";
import { writeFileSync, mkdirSync } from "node:fs";
const BASE = process.env.BASE || "http://localhost:5180";
const out = { ranAt: new Date().toISOString(), base: BASE, browsers: {} };
for (const [name, type] of [["chromium", chromium], ["firefox", firefox], ["webkit", webkit]]) {
  const r = { version: null, flowScenario: false, runtimeTrip: false, agentsPageShowsDeliveries: false, pageErrors: [], notes: [] };
  let b;
  try {
    b = await type.launch({ headless: true }); r.version = b.version();
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.addInitScript(() => localStorage.setItem("consentchain.prefs.v1", JSON.stringify({ onboarded: true })));
    const p = await ctx.newPage(); p.on("pageerror", (e) => r.pageErrors.push(e.message));
    await p.goto(`${BASE}/#/flow`); await p.getByRole("button", { name: /Start scenario/ }).click();
    for (let i = 0; i < 12; i++) { await p.getByRole("button", { name: /Run this step|Run again/ }).click(); await p.waitForTimeout(150); const d = p.locator("dialog[open]"); if (await d.count()) { await d.locator("button", { hasText: /^Approve/ }).click(); await p.waitForTimeout(150); } }
    const tl = await p.locator(".timeline").innerText();
    r.flowScenario = /Delegated to scheduling_helper/.test(tl) && /delivered to clinic_scheduling/.test(tl) && /Blocked for clinic_scheduling/.test(tl);
    await p.goto(`${BASE}/#/app/assistant`); await p.locator("#ns-input").waitFor();
    await p.getByRole("button", { name: "Plan my trip" }).click();
    for (let t0 = Date.now(); Date.now() - t0 < 90000;) {
      const allow = p.locator("#agent-app button", { hasText: /^Allow$/ }); if (await allow.count()) { await allow.first().click(); await p.waitForTimeout(200); continue; }
      const card = p.locator(".rcard").first(); if (await card.count()) { const s = card.getByRole("button", { name: /^Share/ }); if (await s.count()) await s.click(); else await card.getByRole("button", { name: /Send now/ }).click(); await p.waitForTimeout(300); continue; }
      if ((await p.locator(".ns-inputbar").getAttribute("data-turn-active")) === "false" && Date.now() - t0 > 5000) break; await p.waitForTimeout(200);
    }
    await p.goto(`${BASE}/#/app/agents`); await p.waitForTimeout(800); const t = (await p.locator("main").innerText()).replace(/\s+/g, " ");
    r.agentsPageShowsDeliveries = /Harbor hotel desk.*Has received display name, travel dates, travelers and room preference/.test(t) && /Airport transfer desk.*Has received approximate pickup area, travel dates and travelers/.test(t);
    r.runtimeTrip = r.agentsPageShowsDeliveries;
  } catch (e) { r.notes.push(String(e.message).split("\n")[0]); }
  finally { if (b) await b.close(); }
  r.passed = r.flowScenario && r.runtimeTrip && r.pageErrors.length === 0;
  out.browsers[name] = r; console.log(name, r.version, r.passed ? "PASS" : "FAIL", r.notes.join("; "), r.pageErrors.slice(0, 2).join("; "));
}
mkdirSync("evidence/results", { recursive: true }); writeFileSync("evidence/results/browsers-e2e.json", JSON.stringify(out, null, 1));
process.exit(Object.values(out.browsers).every((x) => x.passed) ? 0 : 1);
