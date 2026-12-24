// Captures the consumer pages with real engine state (one request left pending, then approved) in light/dark at desktop and mobile widths.
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const BASE = process.env.BASE || "http://localhost:5180"; const OUT = process.env.OUT || "evidence/screenshots/consumer"; mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true });
for (const theme of ["light", "dark"]) for (const [w, h] of [[1440, 900], [390, 844]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, colorScheme: theme });
  await ctx.addInitScript(() => { if (!localStorage.getItem("consentchain.prefs.v1")) localStorage.setItem("consentchain.prefs.v1", JSON.stringify({ onboarded: true })); });
  const p = await ctx.newPage(); const tag = `${theme}-${w}`;
  const shot = async (name) => { await p.waitForTimeout(400); await p.screenshot({ path: `${OUT}/${tag}-${name}.png`, fullPage: true }); };
  await p.goto(`${BASE}/#/app/assistant`); await p.locator("#ns-input").waitFor();
  await p.getByRole("button", { name: "Arrange my check-up" }).click();
  for (let t0 = Date.now(); Date.now() - t0 < 30000 && !(await p.locator(".rcard").count());) { const a = p.locator("#agent-app button", { hasText: /^Allow$/ }); if (await a.count()) await a.first().click(); await p.waitForTimeout(200); }
  await p.getByRole("link", { name: /^Requests/ }).first().click(); await shot("requests-pending");
  await p.getByRole("link", { name: /^Assistant/ }).first().click();
  for (let t0 = Date.now(); Date.now() - t0 < 60000;) {
    const allow = p.locator("#agent-app button", { hasText: /^Allow$/ }); if (await allow.count()) { await allow.first().click(); await p.waitForTimeout(200); continue; }
    const card = p.locator(".rcard").first();
    if (await card.count()) { const s = card.getByRole("button", { name: /^Share/ }); if (await s.count()) await s.click(); else await card.getByRole("button", { name: /Send now/ }).click(); await p.waitForTimeout(300); continue; }
    if ((await p.locator(".ns-inputbar").getAttribute("data-turn-active")) === "false" && Date.now() - t0 > 5000) break; await p.waitForTimeout(200);
  }
  for (const [name, path] of [["wallet", "wallet"], ["requests", "requests"], ["agents", "agents"], ["rules", "rules"], ["activity", "activity"], ["permissions", "permissions"], ["settings", "settings"]]) { await p.goto(`${BASE}/#/app/${path}`); await shot(name); }
  await p.goto(`${BASE}/#/app`); await shot("home");
  await ctx.close();
}
await b.close(); console.log("screenshots in", OUT);
