import { chromium } from "playwright"; import { mkdirSync } from "node:fs";
const BASE = process.env.BASE || "http://localhost:5173", OUT = "evidence/screens/v3"; mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true });
for (const [w, h, tag, theme] of [[1440, 900, "1440", "light"], [390, 844, "390", "dark"]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, colorScheme: theme }); const p = await ctx.newPage();
  await p.addInitScript((t) => localStorage.setItem("consentchain.theme", t), theme);
  await p.goto(`${BASE}/#/flow`); await p.getByRole("button", { name: /Start scenario/ }).click();
  const run = async (n) => { for (let i = 0; i < n; i++) { await p.getByRole("button", { name: /Run this step|Run again/ }).click(); await p.waitForTimeout(200); const d = p.locator("dialog[open]"); if (await d.count()) { await d.locator("button", { hasText: /^Approve/ }).click(); await p.waitForTimeout(200); } } };
  await run(9);
  await p.evaluate(() => { location.hash = "#/grants"; }); await p.waitForTimeout(400);
  await p.getByRole("button", { name: "Simulate one outside its grant" }).click(); await p.waitForTimeout(300);
  await p.screenshot({ path: `${OUT}/grants-tree-${tag}-${theme}.png`, fullPage: true });
  await p.getByRole("button", { name: /Delegate…/ }).first().click(); await p.waitForTimeout(300);
  const dlg = p.locator("dialog[open]");
  await dlg.getByLabel("Expiry").selectOption("longer").catch(() => {});
  await dlg.getByLabel(/Insurance policy reference/).check(); await dlg.getByLabel("Allow it to delegate further").check();
  await dlg.getByRole("button", { name: /Create delegated grant/ }).click(); await p.waitForTimeout(300);
  await dlg.locator(".notice").scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${OUT}/delegate-refused-${tag}-${theme}.png` });
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  await p.evaluate(() => { location.hash = "#/flow"; }); await p.waitForTimeout(300); await p.getByRole("button", { name: /Start scenario/ }).click(); await p.getByRole("button", { name: /^Step 10/ }).click(); await run(3);
  await p.waitForTimeout(1200); await p.screenshot({ path: `${OUT}/flow-delegation-${tag}-${theme}.png`, fullPage: true });
  await ctx.close();
}
await b.close(); console.log("done");
