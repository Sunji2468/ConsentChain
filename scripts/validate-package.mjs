// Validates the SDK as an outside user would meet it: pack the tarball, install it into clean temp projects, and use it.
// Writes evidence/results/package-validation.json. Publishes nothing.
import { execSync } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os"; import { join } from "node:path";
const root = process.cwd(); const checks = []; const add = (name, ok, detail = "") => { checks.push({ name, ok: !!ok, detail: String(detail).slice(0, 600) }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  " + String(detail).slice(0, 300)}`); };
const sh = (cmd, cwd) => { try { return { ok: true, out: execSync(cmd, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 240000 }) }; } catch (e) { return { ok: false, out: `${e.stdout ?? ""}${e.stderr ?? ""}` }; } };
const tmp = mkdtempSync(join(tmpdir(), "cc-validate-"));
sh("npm run build:sdk", root);
const pk = sh(`npm pack -w consentchain-sdk --pack-destination ${tmp} --json`, root); const tar = join(tmp, JSON.parse(pk.out)[0].filename); const files = JSON.parse(pk.out)[0].files.map((f) => f.path);
add("tarball has only dist, README, LICENSE, CHANGELOG, package.json", files.every((f) => /^(dist\/|README\.md|LICENSE|CHANGELOG\.md|package\.json)/.test(f)), files.filter((f) => !/^(dist\/|README\.md|LICENSE|CHANGELOG\.md|package\.json)/.test(f)).join());
add("tarball has no tests, sources, maps or env files", files.every((f) => !/(\.test\.|\/test\/|^src\/|\.map$|\.env)/.test(f)));
const pj = JSON.parse(readFileSync("packages/consentchain-sdk/package.json", "utf8"));
add("one runtime dependency (zod)", JSON.stringify(Object.keys(pj.dependencies)) === '["zod"]', JSON.stringify(pj.dependencies));
add("no install scripts", !["preinstall", "install", "postinstall"].some((s) => pj.scripts?.[s]));
const mk = (name, pkgJson) => { const d = join(tmp, name); mkdirSync(d); writeFileSync(join(d, "package.json"), JSON.stringify({ name, private: true, ...pkgJson }, null, 2)); return d; };
const QUICK = `import { ConsentEngine, DisclosureBroker, ReceiptLog, idKey, ConsentPersistence, MemoryStateStore } from "consentchain-sdk";
const catalog = [{ id: "identity.name", label: "Name", category: "Identity", sensitivity: "ordinary" }, { id: "credential.pw", label: "Password", category: "Credentials", sensitivity: "credential" }];
const me = { origin: "https://assistant.example", network: "assistant" }, desk = { origin: "https://desk.example", network: "scheduling" };
const got = [];
function setup(store) {
  const engine = new ConsentEngine({ catalog }); const receipts = new ReceiptLog();
  const persistence = new ConsentPersistence({ store, engine, receipts });
  const broker = new DisclosureBroker({ engine, vault: { read: (f) => ({ "identity.name": "Avery Quinn" })[f] }, sinks: { [idKey(desk)]: { async deliver(_d, payload) { got.push(...Object.keys(payload)); } } }, receipts });
  const req = (id, fields) => persistence.request(broker, { requestId: id, principal: me, destination: desk, operation: "book", purpose: "Book a slot", fields, sessionId: "s1" });
  return { engine, persistence, req };
}
const store = new MemoryStateStore();
const one = setup(store); await one.persistence.open();
await one.persistence.mutate((e) => e.issueGrant({ principal: me, destination: desk, operations: ["book"], purpose: "Book a slot", fields: ["identity.name"], mode: "one_time", sessionId: "s1" }));
const a = await one.req("r1", ["identity.name"]); const b = await one.req("r2", ["identity.name"]); const c = await one.req("r3", ["credential.pw"]);
if (a.summary.decision !== "permit" || got.join() !== "identity.name") throw new Error("first request should deliver");
if (b.summary.decision === "permit") throw new Error("one-time grant must not be reusable");
if (c.summary.decision === "permit") throw new Error("credential must never be released");
if (JSON.stringify([a.summary, b.summary, c.summary]).includes("Avery")) throw new Error("summary leaked a value");
// Restart: a second instance loads the same store. The used one-time grant must not come back.
const two = setup(store); await two.persistence.open(); const d = await two.req("r4", ["identity.name"]);
if (d.summary.decision === "permit" || got.length !== 1) throw new Error("a consumed grant came back after restart");
console.log("ok", a.summary.decision, b.summary.decision, c.summary.decision, d.summary.decision);
`;
const TS = (q) => q.replace("const got = [];", "const got: string[] = [];").replace("function setup(store)", "function setup(store: MemoryStateStore)").replace("(f) => ({ \"identity.name\"", "(f: string) => ({ \"identity.name\"").replace("deliver(_d, payload)", "deliver(_d: unknown, payload: Record<string, unknown>)").replace("const req = (id, fields)", "const req = (id: string, fields: string[])").replace("const catalog =", "const catalog: FieldDefinition[] =").replace("import { ConsentEngine,", "import type { FieldDefinition } from \"consentchain-sdk\";\nimport { ConsentEngine,");
const install = (d, extra = "") => sh(`npm install --no-audit --no-fund ${tar} ${extra}`, d);
// A. plain Node ESM
{ const d = mk("esm-node", { type: "module" }); const i = install(d); add("A. clean project installs the tarball", i.ok, i.out); writeFileSync(join(d, "main.mjs"), QUICK); const r = sh("node main.mjs", d); add("A. README-style quickstart runs in Node ESM", r.ok && /^ok permit/.test(r.out), r.out); }
// B. strict TypeScript, both resolution modes
for (const [mod, res] of [["NodeNext", "NodeNext"], ["ESNext", "Bundler"]]) {
  const d = mk(`ts-${res}`, { type: "module" }); install(d, "typescript@5 @types/node@22");
  writeFileSync(join(d, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: false, module: mod, moduleResolution: res, target: "ES2022", lib: ["ES2022", "DOM"], skipLibCheck: false, noEmit: true, types: ["node"] }, include: ["main.ts"] }));
  writeFileSync(join(d, "main.ts"), TS(QUICK) + `\nimport { IndexedDbStateStore, EncryptedIndexedDbStateStore } from "consentchain-sdk/web-storage";\nimport { createDisclosureAction } from "consentchain-sdk/nsdeploy";\nvoid IndexedDbStateStore; void EncryptedIndexedDbStateStore; void createDisclosureAction;\n`);
  const r = sh("npx tsc -p tsconfig.json", d); add(`B. strict TypeScript compiles (${res}, skipLibCheck off), subpaths resolve`, r.ok, r.out);
}
// C. bundler (Vite)
{ const d = mk("vite-app", { type: "module" }); install(d, "vite@5"); writeFileSync(join(d, "index.html"), `<script type="module" src="/m.js"></script>`);
  writeFileSync(join(d, "m.js"), `import { ConsentEngine } from "consentchain-sdk";\nimport { IndexedDbStateStore } from "consentchain-sdk/web-storage";\nconsole.log(typeof ConsentEngine, typeof IndexedDbStateStore);\n`);
  const r = sh("npx vite build", d); add("C. Vite bundles the root and web-storage subpath", r.ok, r.out.slice(-400)); }
// D. CommonJS consumer: the package is ESM only; state what happens.
{ const d = mk("cjs", {}); install(d); writeFileSync(join(d, "m.cjs"), `try { const m = require("consentchain-sdk"); console.log("require ok", typeof m.ConsentEngine); } catch (e) { console.log("require failed:", e.code); }`); const r = sh("node m.cjs", d); add("D. CommonJS require() behavior recorded (package is ESM only)", r.ok, r.out.trim()); }
// E. publint and are-the-types-wrong
{ const d = mk("lint", { type: "module" }); const r1 = sh(`npx --yes publint@0.3 ${tar}`, d); add("E. publint", r1.ok && !/error/i.test(r1.out.replace(/0 errors/i, "")), r1.out.trim().slice(-500));
  const r2 = sh(`npx --yes @arethetypeswrong/cli@0.18 ${tar} --profile esm-only`, d); add("E. are-the-types-wrong (esm-only profile)", r2.ok, r2.out.slice(-600)); }
// F. audit
{ const d = mk("audit", { type: "module" }); install(d); const r = sh("npm audit --omit=dev", d); add("F. npm audit (production deps of an installed copy)", r.ok && /found 0 vulnerabilities/.test(r.out), r.out.slice(-300)); }
rmSync(tmp, { recursive: true, force: true });
mkdirSync("evidence/results", { recursive: true });
const failed = checks.filter((c) => !c.ok);
writeFileSync("evidence/results/package-validation.json", JSON.stringify({ status: failed.length ? "failed" : "passed", ranAt: new Date().toISOString(), node: process.version, sdkVersion: pj.version, published: false, checks }, null, 1));
console.log(failed.length ? `FAILED: ${failed.map((f) => f.name).join("; ")}` : "all checks passed"); process.exit(failed.length ? 1 : 0);
