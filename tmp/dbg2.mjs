import { chromium } from "playwright";
const b = await chromium.launch({ channel: "chrome" }); const p = await b.newPage();
p.on("pageerror", (e) => console.log("PAGEERROR", e.message)); p.on("console", (m) => m.type()==="error" && console.log("CONSOLE", m.text().slice(0,300)));
await p.goto("http://localhost:5173/#/lab"); await p.waitForTimeout(1500);
console.log((await p.locator("body").innerText()).slice(0,300)); await b.close();
