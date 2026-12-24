// Captures the design-phase screenshots into evidence/screens. Requires the dev server (npm run dev) and system Chrome.
import { chromium } from "playwright";
const BASE = process.env.BASE || "http://localhost:5173";
const sizes = [[1440, 900, "1440"], [1024, 768, "1024"], [768, 1024, "768"], [390, 844, "390"], [375, 812, "375"], [320, 700, "320"]];
const b = await chromium.launch({ channel: "chrome", headless: true });
for (const theme of ["light", "dark"]) {
  for (const [w, h, tag] of sizes) {
    if (theme === "dark" && !["1440", "390"].includes(tag)) continue;
    const ctx = await b.newContext({ viewport: { width: w, height: h }, colorScheme: theme, reducedMotion: "no-preference" });
    const p = await ctx.newPage();
    await p.addInitScript((t) => localStorage.setItem("consentchain.theme", t), theme);
    await p.goto(`${BASE}/#/`); await p.waitForTimeout(6500);
    await p.screenshot({ path: `evidence/screens/landing-${tag}-${theme}.png`, fullPage: tag !== "1440" || theme === "light" });
    await p.goto(`${BASE}/#/passport`); await p.waitForTimeout(500);
    await p.screenshot({ path: `evidence/screens/passport-${tag}-${theme}.png`, fullPage: true });
    await p.goto(`${BASE}/#/flow`); await p.waitForTimeout(500);
    // Run walkthrough steps 1-5 approving consent sheets, so the diagram has real recorded events.
    for (let i = 0; i < 5; i++) {
      await p.locator("button", { hasText: /Run this step|Run again/ }).click();
      await p.waitForTimeout(250);
      const dlg = p.locator("dialog[open]");
      if (await dlg.count()) { await dlg.locator("button", { hasText: /^Approve/ }).click(); await p.waitForTimeout(250); }
    }
    await p.waitForTimeout(400);
    await p.screenshot({ path: `evidence/screens/flow-${tag}-${theme}.png`, fullPage: true });
    await ctx.close();
  }
}
await b.close();
console.log("screens done");
