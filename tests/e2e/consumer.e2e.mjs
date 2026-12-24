// The personal workspace: onboarding, centralized request inbox with field-level approval, connected agents, rules, activity, permissions, settings.
import { chromium } from "playwright";
import { writeFileSync, mkdirSync } from "node:fs";
const BASE = process.env.BASE || "http://localhost:5180";
const b = await chromium.launch({ channel: "chrome", headless: true });
const p = await b.newPage({ viewport: { width: 1280, height: 1000 } }); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
const out = { ranAt: new Date().toISOString() };
await p.goto(`${BASE}/#/app`); await p.waitForTimeout(700);
out.onboardingShownFirst = /Agents ask\. You decide\./.test(await p.locator("main").innerText());
await p.getByRole("button", { name: "Next" }).click(); out.explainsProtects = /What ConsentChain protects/.test(await p.locator("main").innerText());
await p.getByRole("button", { name: "Next" }).click(); const last = await p.locator("main").innerText();
out.explainsLimits = /What it cannot protect/.test(last) && /already delivered/i.test(last) && /fictional/i.test(last);
await p.getByRole("button", { name: /Open my wallet/ }).click(); await p.waitForTimeout(500);
out.walletOpen = /Privacy Passport/.test(await p.locator("h1").innerText());
// Assistant: requests arrive as inline cards, never as modal dialogs
await p.getByRole("link", { name: /^Assistant/ }).first().click(); await p.locator("#ns-input").waitFor();
await p.getByRole("button", { name: "Arrange my check-up" }).click();
const seen = []; let modalSeen = false, narrowed = false;
for (let t0 = Date.now(); Date.now() - t0 < 60000;) {
  const allow = p.locator("#agent-app button", { hasText: /^Allow$/ }); if (await allow.count()) { await allow.first().click(); await p.waitForTimeout(200); continue; }
  if (await p.locator("dialog[open]").count()) modalSeen = true;
  const card = p.locator(".rcard").first();
  if (await card.count()) {
    const text = (await card.innerText()).replace(/\s+/g, " "); seen.push(text);
    if (!narrowed && /Choose what to share/.test(text)) { // narrow the first request: untick one field
      const boxes = card.locator("input[type=checkbox]:not([disabled])"); if ((await boxes.count()) > 2) { await boxes.first().uncheck(); narrowed = true; }
    }
    const share = card.getByRole("button", { name: /^Share/ }); if (await share.count()) await share.click(); else await card.getByRole("button", { name: /Send now/ }).click();
    await p.waitForTimeout(300); continue;
  }
  if ((await p.locator(".ns-inputbar").getAttribute("data-turn-active")) === "false" && Date.now() - t0 > 5000) break;
  await p.waitForTimeout(200);
}
out.requestCards = seen.length; out.noModalDialogInWorkspace = !modalSeen;
out.cardIsPlainLanguage = seen.some((x) => /wants your .* to /i.test(x)) && seen.every((x) => !/\{|"|schema|sly_data/.test(x));
out.cardShowsDestinationPurposeDuration = seen.some((x) => /Where it would go/.test(x) && /Why/.test(x) && /For how long/.test(x) && /pass part of this to a helper/.test(x));
out.narrowedSharedFewerThanAsked = narrowed;
await p.getByRole("link", { name: /^Requests/ }).first().click(); await p.waitForTimeout(300);
out.inboxEmptyAfterDeciding = /Nothing is waiting/.test(await p.locator("main").innerText());
await p.getByRole("link", { name: /Information activity/ }).first().click(); await p.waitForTimeout(300);
const act = await p.locator("main").innerText(); out.activityPlain = /received your/.test(act) && !/FIELD_NOT_GRANTED|grant_/.test(act);
await p.getByRole("link", { name: /^Permissions/ }).first().click(); await p.waitForTimeout(300);
const perm = await p.locator("main").innerText(); out.permissionsListed = /Clinic scheduling|clinic_scheduling/.test(perm) && !(await p.getByRole("button", { name: /Delegate/ }).count());
await p.getByRole("button", { name: /^Revoke/ }).first().click(); await p.waitForTimeout(500);
out.revokedFromPermissions = /REVOKED/i.test(await p.locator("main").innerText());
await p.getByRole("link", { name: /Connected agents/ }).first().click(); await p.waitForTimeout(300);
out.agentsShowReceived = /Has received/.test(await p.locator("main").innerText());
await p.getByRole("link", { name: /Privacy rules/ }).first().click(); await p.waitForTimeout(300);
out.rulesAlwaysOn = /Passwords and tokens are never shared/.test(await p.locator("main").innerText());
await p.getByRole("link", { name: /Account and privacy/ }).first().click(); await p.waitForTimeout(300);
const st = await p.locator("main").innerText(); out.settingsExplainPrivateModeOff = /Private mode is turned off in this build/.test(st) && /Demo mode: fictional data only/.test(st);
out.pageErrors = errs;
mkdirSync("evidence/results", { recursive: true }); writeFileSync("evidence/results/consumer-e2e.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1)); await b.close();
const need = ["onboardingShownFirst", "explainsProtects", "explainsLimits", "walletOpen", "noModalDialogInWorkspace", "cardIsPlainLanguage", "cardShowsDestinationPurposeDuration", "narrowedSharedFewerThanAsked", "inboxEmptyAfterDeciding", "activityPlain", "permissionsListed", "revokedFromPermissions", "agentsShowReceived", "rulesAlwaysOn", "settingsExplainPrivateModeOff"];
const ok = need.every((k) => out[k]) && out.requestCards >= 3 && errs.length === 0;
console.log(ok ? "PASS" : "FAIL", need.filter((k) => !out[k])); process.exit(ok ? 0 : 1);
