import { chromium } from "playwright";
const b = await chromium.launch({ channel: "chrome", headless: true });
const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
p.on("console", (m) => { if (m.type()==="error") console.log("CONSOLE", m.text().slice(0,200)); });
p.on("response", (r) => { if (r.status() === 404) console.log("404", r.url()); });
p.on("pageerror", (e) => console.log("PAGEERROR", e.message.slice(0,300)));
await p.goto("http://localhost:5173/#/flow");
await p.locator("summary", { hasText: "Run the real agent network" }).click();
await p.locator("#ns-input").waitFor();
await p.waitForTimeout(1000);
await p.fill("#ns-input", "Arrange my check-up with scheduling, insurance and transport.");
await p.click("#ns-send");
const t0 = Date.now();
let seen = new Set();
while (Date.now() - t0 < 60000) {
  // runtime origin consent cards
  const allow = p.locator("#agent-app button", { hasText: /^Allow( once)?$/ });
  if (await allow.count()) { const txt = await p.locator("#agent-app .ns-consent, #agent-app [class*=consent]").first().innerText().catch(()=>"?"); console.log("RUNTIME CONSENT CARD:", txt.replace(/\s+/g," ").slice(0,200)); await allow.first().click(); await p.waitForTimeout(300); continue; }
  const dlg = p.locator("dialog[open]");
  if (await dlg.count()) { const t = await dlg.innerText(); const k = t.slice(0,80); if(!seen.has(k)){seen.add(k); console.log("CONSENT SHEET:", t.replace(/\s+/g," ").slice(0,300));} await dlg.locator("button", { hasText: /^Approve/ }).click(); await p.waitForTimeout(300); continue; }
  const busy = await p.locator(".ns-inputbar").getAttribute("data-turn-active");
  if (busy === "false" && Date.now() - t0 > 4000) break;
  await p.waitForTimeout(250);
}
console.log("---- CHAT ----");
console.log((await p.locator("#ns-msgs").innerText()).slice(0, 2500));
await p.screenshot({ path: "evidence/screens/e2e1-after.png", fullPage: true });
const tl = await p.locator(".timeline").innerText();
console.log("---- TIMELINE ----\n" + tl.slice(0, 2000));
await b.close();
