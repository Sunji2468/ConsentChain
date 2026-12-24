import { chromium } from "playwright";
const b = await chromium.launch({ channel: "chrome" }); const p = await b.newPage({ viewport: { width: 320, height: 700 } });
await p.goto("http://localhost:5180/#/flow"); await p.getByRole("button", { name: /Start scenario/ }).click();
for (let i = 0; i < 12; i++) { await p.getByRole("button", { name: /Run this step|Run again/ }).click(); await p.waitForTimeout(80); const d = p.locator("dialog[open]"); if (await d.count()) { await d.locator("button", { hasText: /^Approve/ }).click(); await p.waitForTimeout(80); } }
for (const path of ["/passport", "/receipts", "/lab"]) {
  await p.evaluate((x) => { location.hash = "#" + x; document.documentElement.style.fontSize = "200%"; }, path); await p.waitForTimeout(500);
  const bad = await p.evaluate(() => { const iw = window.innerWidth; return [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.right > iw + 1 && r.width > 0 && !e.closest(".tscroll, pre, .react-flow"); }).slice(0, 4).map((e) => `${e.tagName.toLowerCase()}.${(e.className?.toString?.() || "").split(" ")[0]} w=${Math.round(e.getBoundingClientRect().width)} r=${Math.round(e.getBoundingClientRect().right)}`); });
  console.log(path, bad.join(" ; "));
}
await b.close();
