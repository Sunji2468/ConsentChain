import { chromium } from "playwright";
const b = await chromium.launch({ channel: "chrome" });
for (const [path, zoom] of [["/flow", false], ["/directory", false], ["/", true], ["/passport", true], ["/grants", true], ["/lab", true], ["/developers", true], ["/benchmark", true]]) {
  const p = await b.newPage({ viewport: { width: 320, height: 700 } });
  await p.goto("http://localhost:5180/#" + path); await p.waitForTimeout(500);
  if (zoom) await p.evaluate(() => { document.documentElement.style.fontSize = "200%"; }); await p.waitForTimeout(300);
  const bad = await p.evaluate(() => { const iw = window.innerWidth; return [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.right > iw + 1 && r.width > 0 && getComputedStyle(e).position !== "fixed"; }).slice(0, 4).map((e) => `${e.tagName.toLowerCase()}.${(e.className?.toString?.() || "").split(" ")[0]} w=${Math.round(e.getBoundingClientRect().width)} right=${Math.round(e.getBoundingClientRect().right)}`); });
  console.log(path, zoom ? "200%" : "", bad.join(" ; ")); await p.close();
}
await b.close();
