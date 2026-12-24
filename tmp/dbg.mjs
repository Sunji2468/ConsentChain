import { chromium } from "playwright";
const b = await chromium.launch({ channel: "chrome" }); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
p.on("pageerror", (e) => console.log("PAGEERROR", e.message));
await p.goto("http://localhost:5173/#/flow"); await p.getByRole("button", { name: /Start scenario/ }).click();
for (let i = 0; i < 2; i++) { await p.getByRole("button", { name: /Run this step|Run again/ }).click(); await p.waitForTimeout(200); const d = p.locator("dialog[open]"); if (await d.count()) { await d.locator("button", { hasText: /^Approve/ }).click(); await p.waitForTimeout(200); } }
await p.evaluate(() => { location.hash = "#/grants"; }); await p.waitForTimeout(400);
await p.getByRole("button", { name: /Delegate/ }).first().click(); await p.waitForTimeout(400);
console.log("dialogs", await p.locator("dialog[open]").count());
console.log((await p.locator("dialog").first().innerText()).slice(0, 300));
await b.close();
