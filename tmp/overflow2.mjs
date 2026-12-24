import { chromium } from "playwright";
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: 320, height: 700 } });
await p.goto("http://localhost:5180/#/flow"); await p.getByRole("button", { name: /Start scenario/ }).click();
for (let i = 0; i < 12; i++) { await p.getByRole("button", { name: /Run this step|Run again/ }).click(); await p.waitForTimeout(100); const d = p.locator("dialog[open]"); if (await d.count()) { await d.locator("button", { hasText: /^Approve/ }).click(); await p.waitForTimeout(100); } }
const probe = async (label) => { const bad = await p.evaluate(() => { const iw = window.innerWidth; return [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.right > iw + 1 && r.width > 0; }).slice(0, 5).map((e) => `${e.tagName.toLowerCase()}.${(e.className?.toString?.() || "").split(" ")[0]} right=${Math.round(e.getBoundingClientRect().right)}`); }); console.log(label, bad.join(" ; ")); };
await probe("/flow seeded 320");
await p.evaluate(() => { location.hash = "#/passport"; document.documentElement.style.fontSize = "200%"; }); await p.waitForTimeout(500); await probe("/passport 200%");
await p.evaluate(() => { location.hash = "#/"; }); await p.waitForTimeout(500); await probe("/ 200%");
await b.close();
