// Accessibility, keyboard, responsive, zoom and reduced-motion checks in Chrome. axe-core covers a subset of WCAG; this is not a full audit.
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";
import { writeFileSync, mkdirSync } from "node:fs";
const BASE = process.env.BASE || "http://localhost:5180";
const PAGES = ["/", "/flow", "/passport", "/directory", "/grants", "/receipts", "/lab", "/benchmark", "/developers", "/app/welcome", "/app", "/app/requests", "/app/agents", "/app/permissions", "/app/rules", "/app/activity", "/app/settings", "/app/assistant", "/app/wallet", "/app/receipts"];
const SIZES = [[320, 700], [375, 812], [390, 844], [768, 1024], [1024, 768], [1440, 900]];
const b = await chromium.launch({ channel: "chrome", headless: true });
const result = { ranAt: new Date().toISOString(), axe: [], overflow: [], zoom: [], keyboard: {}, reducedMotion: {}, notes: "axe-core automated rules only; manual screen-reader testing not done." };
const seed = async (p) => { // put some real state in so pages are not empty
  await p.goto(`${BASE}/#/flow`); await p.getByRole("button", { name: /Start scenario/ }).click();
  for (let i = 0; i < 12; i++) { await p.getByRole("button", { name: /Run this step|Run again/ }).click(); await p.waitForTimeout(120); const d = p.locator("dialog[open]"); if (await d.count()) { await d.locator("button", { hasText: /^Approve/ }).click(); await p.waitForTimeout(120); } }
};
// 1. axe, both themes, desktop and mobile
for (const theme of ["light", "dark"]) for (const [w, h] of [[1440, 900], [390, 844]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, colorScheme: theme }); const p = await ctx.newPage();
  await p.addInitScript((t) => localStorage.setItem("consentchain.theme", t), theme);
  await seed(p);
  for (const path of PAGES) {
    await p.evaluate((x) => { location.hash = `#${x}`; }, path); await p.waitForTimeout(700);
    if (path === "/benchmark") await p.waitForTimeout(500);
    const r = await new AxeBuilder({ page: p }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    result.axe.push({ path, theme, width: w, violations: r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, help: v.help, sample: v.nodes[0]?.target?.join(" ") })) });
  }
  await ctx.close();
}
// 2. no horizontal overflow at each size, and at 200% text size at 320px
for (const [w, h] of SIZES) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage(); await seed(p);
  for (const path of PAGES) { await p.evaluate((x) => { location.hash = `#${x}`; }, path); await p.waitForTimeout(400); const o = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth })); result.overflow.push({ path, width: w, scrollWidth: o.sw, ok: o.sw <= o.iw + 1 }); }
  await ctx.close();
}
{ const ctx = await b.newContext({ viewport: { width: 320, height: 700 } }); const p = await ctx.newPage(); await seed(p);
  for (const path of PAGES) { await p.evaluate((x) => { location.hash = `#${x}`; document.documentElement.style.fontSize = "200%"; }, path); await p.waitForTimeout(400); const o = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth })); result.zoom.push({ path, scrollWidth: o.sw, ok: o.sw <= o.iw + 1 }); }
  await ctx.close(); }
// 3. keyboard: skip link, tab order reaches nav and main controls, dialog traps focus and Escape closes, no keyboard trap
{ const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage(); await p.goto(`${BASE}/#/flow`); await p.waitForTimeout(500);
  await p.keyboard.press("Tab"); result.keyboard.skipLinkFirst = (await p.evaluate(() => document.activeElement?.textContent ?? "")).includes("Skip");
  const seen = new Set(); for (let i = 0; i < 40; i++) { await p.keyboard.press("Tab"); seen.add(await p.evaluate(() => (document.activeElement?.getAttribute("aria-label") || document.activeElement?.textContent || "").trim().slice(0, 30))); }
  result.keyboard.distinctFocusStopsIn40Tabs = seen.size; result.keyboard.reachesStartScenario = [...seen].some((x) => /Start scenario/.test(x));
  await p.getByRole("button", { name: /Start scenario/ }).focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(150);
  await p.getByRole("button", { name: /Run this step/ }).focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(400);
  result.keyboard.dialogOpensFromKeyboard = (await p.locator("dialog[open]").count()) === 1;
  const inside = []; /* body means focus left to browser UI, which is normal for a modal dialog */ for (let i = 0; i < 25; i++) { await p.keyboard.press("Tab"); inside.push(await p.evaluate(() => { const a = document.activeElement; return !a || a === document.body || !!a.closest("dialog"); })); }
  result.keyboard.focusStaysInDialog = inside.every(Boolean);
  await p.keyboard.press("Escape"); await p.waitForTimeout(250);
  result.keyboard.escapeClosesDialog = (await p.locator("dialog[open]").count()) === 0;
  await ctx.close(); }
// 4. reduced motion: no animated traces
{ const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }); const p = await ctx.newPage(); await seed(p);
  await p.evaluate(() => { location.hash = "#/flow"; }); await p.waitForTimeout(500);
  result.reducedMotion.flowTracesVisible = await p.evaluate(() => [...document.querySelectorAll(".e-trace")].filter((e) => getComputedStyle(e).display !== "none").length);
  await p.evaluate(() => { location.hash = "#/"; }); await p.waitForTimeout(500);
  result.reducedMotion.heroTracesVisible = await p.evaluate(() => [...document.querySelectorAll(".hn-trace")].filter((e) => getComputedStyle(e).animationName !== "none" && getComputedStyle(e).display !== "none").length);
  await ctx.close(); }
await b.close();
const serious = result.axe.flatMap((a) => a.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => ({ ...v, path: a.path, theme: a.theme, width: a.width })));
result.summary = { axeRuns: result.axe.length, axeViolationInstances: result.axe.reduce((n, a) => n + a.violations.length, 0), seriousOrCritical: serious.length, overflowFailures: result.overflow.filter((o) => !o.ok).length, zoomOverflowFailures: result.zoom.filter((o) => !o.ok).length };
mkdirSync("evidence/results", { recursive: true }); writeFileSync("evidence/results/a11y-e2e.json", JSON.stringify(result, null, 1));
console.log(result.summary, result.keyboard, result.reducedMotion);
const rollup = {}; for (const a of result.axe) for (const v of a.violations) { const k = `${v.id} [${v.impact}]`; rollup[k] = (rollup[k] ?? 0) + v.nodes; } console.log("axe rules hit:", rollup);
const bad = [...result.overflow.filter((o) => !o.ok), ...result.zoom.filter((o) => !o.ok)]; if (bad.length) console.log("overflow:", bad.slice(0, 12));
process.exit(serious.length || bad.length || !result.keyboard.skipLinkFirst || !result.keyboard.focusStaysInDialog || !result.keyboard.escapeClosesDialog || result.reducedMotion.flowTracesVisible || result.reducedMotion.heroTracesVisible ? 1 : 0);
