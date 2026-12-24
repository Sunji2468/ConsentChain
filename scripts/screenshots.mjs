// Captures real browser screenshots (no mock-ups) into evidence/screens. Requires `npm run dev` and system Chrome.
import { chromium } from "playwright";
const BASE = process.env.BASE || "http://localhost:5173";
const OUT = process.env.OUT || "evidence/screens/v2";
const sizes = [[1440, 900, "1440"], [768, 1024, "768"], [390, 844, "390"], [320, 700, "320"]];
const themes = ["light", "dark"];
import { mkdirSync } from "node:fs"; mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true });
const errors = [];
for (const theme of themes) for (const [w, h, tag] of sizes) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, colorScheme: theme });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(`${tag}/${theme}: ${e.message}`));
  await p.addInitScript((t) => localStorage.setItem("consentchain.theme", t), theme);
  // Landing: run the interactive scenario through the real engine.
  await p.goto(`${BASE}/#/`); await p.waitForTimeout(800);
  await p.screenshot({ path: `${OUT}/landing-initial-${tag}-${theme}.png` });
  await p.getByRole("button", { name: /1 Grant access/ }).click();
  await p.getByRole("button", { name: /2 Agent requests it/ }).click();
  await p.waitForTimeout(300);
  await p.getByRole("button", { name: /Ask for a field not granted/ }).click();
  await p.getByRole("button", { name: /3 Revoke/ }).click();
  await p.getByRole("button", { name: /4 Request again/ }).click();
  await p.waitForTimeout(1300);
  await p.locator(".hn").scrollIntoViewIfNeeded();
  await p.locator(".hn").screenshot({ path: `${OUT}/landing-demo-${tag}-${theme}.png` });
  await p.screenshot({ path: `${OUT}/landing-full-${tag}-${theme}.png`, fullPage: true });
  // Flow
  await p.goto(`${BASE}/#/flow`); await p.waitForTimeout(500);
  await p.getByRole("button", { name: /Start scenario/ }).click();
  for (let i = 0; i < 7; i++) {
    await p.getByRole("button", { name: /Run this step|Run again/ }).click();
    await p.waitForTimeout(250);
    const dlg = p.locator("dialog[open]");
    if (await dlg.count()) { await dlg.locator("button", { hasText: /^Approve/ }).click(); await p.waitForTimeout(250); }
  }
  await p.waitForTimeout(1300);
  if (w >= 1000) { await p.locator(".fn-peer", { hasText: "Ride desk" }).first().click(); await p.waitForTimeout(300); }
  await p.screenshot({ path: `${OUT}/flow-${tag}-${theme}.png`, fullPage: true });
  await ctx.close();
}
await b.close();
console.log(errors.length ? "PAGE ERRORS:\n" + errors.join("\n") : "screens done, no page errors");
