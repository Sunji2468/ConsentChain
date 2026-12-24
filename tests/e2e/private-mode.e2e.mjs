// Private mode: values and state encrypted at rest, wrong passphrase rejected, lock discards memory, demo data stays separate.
// Needs a server built with VITE_ENABLE_PRIVATE_MODE=1 (PRIVATE_BASE) and one without (PUBLIC_BASE).
import { chromium } from "playwright";
import { writeFileSync, mkdirSync } from "node:fs";
const PRIVATE_BASE = process.env.PRIVATE_BASE || "http://localhost:5182", PUBLIC_BASE = process.env.BASE || "http://localhost:5180";
const SECRET = "PRIVATE-TEST-VALUE-4f9c1a"; const PASS = "correct horse battery staple 2027";
const b = await chromium.launch({ channel: "chrome", headless: true });
const out = { ranAt: new Date().toISOString() };
// A. public build ignores a private-mode flag
{ const c = await b.newContext(); const p = await c.newPage(); await p.addInitScript(() => localStorage.setItem("consentchain.mode", "private"));
  await p.goto(`${PUBLIC_BASE}/#/passport`); await p.waitForTimeout(900);
  out.publicBuildStaysDemo = (await p.locator("body").innerText()).includes("My Privacy Passport") && !(await p.locator("text=private vault").count()); await c.close(); }
// B. private build
const c = await b.newContext(); const p = await c.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await p.addInitScript(() => { if (!sessionStorage.getItem("seeded")) { localStorage.setItem("consentchain.mode", "private"); sessionStorage.setItem("seeded", "1"); } });
await p.goto(`${PRIVATE_BASE}/#/passport`); await p.getByRole("heading", { name: /Create your private vault/ }).waitFor();
await p.fill("#pw", "short"); await p.fill("#pw2", "short"); await p.getByRole("button", { name: /Create vault/ }).click();
out.shortPassphraseRejected = /at least 12/i.test(await p.locator("[role=alert]").innerText());
await p.fill("#pw", PASS); await p.fill("#pw2", PASS); await p.getByRole("button", { name: /Create vault/ }).click();
out.mustAcknowledgeNoRecovery = /no recovery|cannot be recovered|confirm/i.test(await p.locator("[role=alert]").innerText());
await p.getByLabel(/forgotten passphrase cannot be recovered/).check(); await p.getByRole("button", { name: /Create vault/ }).click();
await p.getByRole("heading", { name: "My Privacy Passport" }).waitFor({ timeout: 15000 });
out.startsEmpty = !(await p.locator("body").innerText()).includes("Avery") && /Fields stored\s*0/.test((await p.locator(".wallet").innerText()).replace(/\n/g, " "));
// store a value
await p.locator(".wrow", { hasText: "Display name" }).locator("summary").click(); await p.locator(".wrow", { hasText: "Display name" }).getByRole("button", { name: "Edit" }).click();
await p.locator("input[id^=edit-]").fill(SECRET); await p.getByRole("button", { name: "Save" }).click(); await p.waitForTimeout(1500);
// what is on disk?
const disk = await p.evaluate(async () => { const dump = {}; const dbs = await indexedDB.databases(); for (const d of dbs) { dump[d.name] = await new Promise((res) => { const r = indexedDB.open(d.name); r.onsuccess = () => { const db = r.result; const names = [...db.objectStoreNames]; if (!names.length) return res([]); const tx = db.transaction(names[0]); const all = tx.objectStore(names[0]).getAll(); const keys = tx.objectStore(names[0]).getAllKeys(); tx.oncomplete = () => res(keys.result.map((k, i) => [k, all.result[i]])); }; }); } return { idb: JSON.stringify(dump), ls: JSON.stringify({ ...localStorage }) }; });
out.onDisk = { databases: [...disk.idb.matchAll(/"(consentchain-[a-z0-9-]+)":/g)].map((m) => m[1]), plaintextValueInIndexedDb: disk.idb.includes(SECRET), plaintextValueInLocalStorage: disk.ls.includes(SECRET), demoProfileValuesInLocalStorage: /Avery|FMA-DEMO/.test(disk.ls) };
// lock by reload, wrong then right passphrase
await p.reload(); await p.getByRole("heading", { name: /Unlock your private vault/ }).waitFor();
out.lockedAfterReload = true;
await p.fill("#pw", "wrong wrong wrong wrong"); await p.getByRole("button", { name: /Unlock/ }).click(); await p.waitForTimeout(1500);
out.wrongPassphraseRejected = /does not open/i.test(await p.locator("[role=alert]").innerText());
await p.fill("#pw", PASS); await p.getByRole("button", { name: /Unlock/ }).click(); await p.getByRole("heading", { name: "My Privacy Passport" }).waitFor({ timeout: 15000 });
out.valueRestoredAfterUnlock = (await p.locator(".wrow", { hasText: "Display name" }).innerText()).includes(SECRET);
// demo namespace untouched
out.demoStateNotMixed = !(await p.evaluate(async () => (await indexedDB.databases()).some((d) => d.name === "consentchain-demo-v1")));
out.pageErrors = errs;
mkdirSync("evidence/results", { recursive: true }); writeFileSync("evidence/results/private-mode-e2e.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1)); await b.close();
const ok = out.publicBuildStaysDemo && out.shortPassphraseRejected && out.mustAcknowledgeNoRecovery && out.startsEmpty && !out.onDisk.plaintextValueInIndexedDb && !out.onDisk.plaintextValueInLocalStorage && !out.onDisk.demoProfileValuesInLocalStorage && out.wrongPassphraseRejected && out.valueRestoredAfterUnlock && out.demoStateNotMixed && errs.length === 0;
console.log(ok ? "PASS" : "FAIL"); process.exit(ok ? 0 : 1);
