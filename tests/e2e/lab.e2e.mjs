// Runs every ConsentLab scenario in Chrome and records the results the page produced from real engine execution.
import { chromium } from "playwright";
import { writeFileSync, mkdirSync } from "node:fs";
const BASE = process.env.BASE || "http://localhost:5173";
const b = await chromium.launch({ channel: "chrome", headless: true });
const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await p.goto(`${BASE}/#/lab`);
await p.getByRole("button", { name: "Run all scenarios" }).click();
await p.getByText(/10 of 10 scenarios run/).waitFor({ timeout: 60000 });
const summary = await p.locator(".lab-summary").innerText();
const rows = await p.locator(".lab").evaluateAll((els) => els.map((e) => ({ title: e.querySelector("strong")?.textContent, status: e.querySelector(".lab-side .stamp")?.textContent, type: e.querySelector(".lab-side .tag")?.textContent })));
// Open the timeout scenario for its detail.
await p.locator(".lab-toggle", { hasText: "Delivery times out" }).click();
const timeoutText = await p.locator("#lab-timeout").innerText();
await p.screenshot({ path: "evidence/screens/v3/lab-1440.png", fullPage: true });
const out = { ranAt: new Date().toISOString(), summary, rows, timeoutUnknown: /unknown\. not retried/i.test(timeoutText), pageErrors: errs };
mkdirSync("evidence/results", { recursive: true });
writeFileSync("evidence/results/consentlab-e2e.json", JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 1));
await b.close();
const ok = rows.length === 10 && rows.every((r) => r.status === "Matched expectations") && out.timeoutUnknown && errs.length === 0;
console.log(ok ? "PASS" : "FAIL"); process.exit(ok ? 0 : 1);
