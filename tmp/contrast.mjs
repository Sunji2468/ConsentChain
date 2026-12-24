import { chromium } from "playwright";
const b = await chromium.launch({ channel: "chrome" }); const ctx = await b.newContext({ colorScheme: "dark", viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage();
await p.addInitScript(() => localStorage.setItem("consentchain.theme", "dark"));
await p.goto("http://localhost:5180/#/"); await p.waitForTimeout(2500);
console.log(await p.evaluate(() => { const e = document.querySelector(".ns-aname"); if (!e) return "none"; const cs = getComputedStyle(e); let bg = e, c = ""; while (bg && (c = getComputedStyle(bg).backgroundColor) === "rgba(0, 0, 0, 0)") bg = bg.parentElement; return { color: cs.color, opacity: cs.opacity, bg: c, parent: e.parentElement?.className }; }));
await b.close();
