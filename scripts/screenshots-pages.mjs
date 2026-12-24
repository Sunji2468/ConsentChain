// Real-browser screenshots of the redesigned pages after running the guided scenario. Needs `npm run dev`, peers (scripts/dev-peers.mjs) and system Chrome.
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const BASE = process.env.BASE || "http://localhost:5173", OUT = process.env.OUT || "evidence/screens/v3";
mkdirSync(OUT, { recursive: true });
const pages = (process.env.PAGES || "passport,grants,receipts,directory").split(",");
const b = await chromium.launch({ channel: "chrome", headless: true });
const errors = [];
for (const theme of ["light", "dark"]) for (const [w, h, tag] of [[1440, 900, "1440"], [390, 844, "390"], [320, 700, "320"]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, colorScheme: theme });
  const p = await ctx.newPage(); p.on("pageerror", (e) => errors.push(`${tag}/${theme}: ${e.message}`));
  await p.addInitScript((t) => localStorage.setItem("consentchain.theme", t), theme);
  await p.goto(`${BASE}/#/flow`); await p.waitForTimeout(400);
  await p.getByRole("button", { name: /Start scenario/ }).click();
  for (let i = 0; i < 7; i++) {
    await p.getByRole("button", { name: /Run this step|Run again/ }).click(); await p.waitForTimeout(200);
    const d = p.locator("dialog[open]"); if (await d.count()) { await d.locator("button", { hasText: /^Approve/ }).click(); await p.waitForTimeout(200); }
  }
  for (const name of pages) {
    await p.evaluate((n) => { location.hash = `#/${n}`; }, name); await p.waitForTimeout(500);
    if (name === "passport") { const h = p.locator(".wsec-btn").nth(2); if (await h.count()) await h.click(); }
    if (name === "directory") { const btn = p.getByRole("button", { name: /^Inspect$/ }).first(); await btn.click(); await p.waitForTimeout(600); }
    if (name === "receipts") { const s = p.locator(".rlist summary").first(); if (await s.count()) await s.click(); }
    await p.screenshot({ path: `${OUT}/${name}-${tag}-${theme}.png`, fullPage: true });
  }
  await ctx.close();
}
await b.close(); console.log(errors.length ? errors.join("\n") : "page screens done, no page errors");
