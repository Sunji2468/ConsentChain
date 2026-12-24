/**
 * ConsentBench runner. Executes bench/cases.json against the real SDK (ConsentEngine + DisclosureBroker + ReceiptLog) and against a baseline
 * built from the organizer's reference runtime private-context filter (apps/web/public/runtime/kernel.js `filterSlyData`).
 * Results are written to evidence/results/. Nothing here reads an expectation from the code under test.
 */
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ConsentEngine, DisclosureBroker, ReceiptLog, SinkRejected, bindRequest, idKey, type DisclosureSink, type NetworkIdentity } from "../packages/consentchain-sdk/src/index.js";
import { FIELD_CATALOG, SYNTHETIC_PROFILE, demoNetworks } from "../packages/demo-fixtures/src/index.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const { filterSlyData } = (await import(pathToFileURL(path.join(root, "apps/web/public/runtime/kernel.js")).href)) as { filterSlyData: (d: Record<string, unknown>, allow: unknown) => Record<string, unknown> };

type Expect = { decision?: string; reason?: string; delivered?: "yes" | "no" | "unknown"; authorized?: string[]; ok?: boolean };
type Step = Record<string, any> & { type: string; expect?: Expect };
interface Case { id: string; category: string; title: string; steps: Step[] }
const file = JSON.parse(readFileSync(path.join(here, "cases.json"), "utf8")) as { plannedTarget: number; plannedCount: number; categories: Record<string, number>; cases: Case[] };

const N = demoNetworks();
const NETS: Record<string, NetworkIdentity> = { ...N, transport_agent: { origin: N.coordinator.origin, network: "transport_agent" }, overreach: N.transportOverreach };
const resolve = (x: unknown): NetworkIdentity => (typeof x === "string" ? NETS[x]! : (x as NetworkIdentity));
const OPS: Record<string, string> = { scheduling: "schedule_appointment", insurance: "verify_coverage", transport: "arrange_transport" };
const T0 = 1_700_000_000_000;
const VALUES = Object.values(SYNTHETIC_PROFILE).filter((v) => v.length >= 4);

class Recorder implements DisclosureSink {
  calls = 0; behavior: "ok" | "timeout" | "reject" = "ok";
  delivered: string[][] = [];
  async deliver(_d: NetworkIdentity, payload: Readonly<Record<string, string>>) {
    this.calls++;
    if (this.behavior === "timeout") return new Promise<void>(() => {});
    if (this.behavior === "reject") throw new SinkRejected("refused");
    this.delivered.push(Object.keys(payload));
  }
}

interface StepResult { type: string; matched: boolean; mismatch?: string; decision?: string; reasons?: string[]; delivered?: string; deliveredFields?: string[]; unauthorized?: string[]; modelVisibleLeak?: boolean; sinkCalls?: number }
interface CaseResult { id: string; category: string; title: string; passed: boolean; steps: StepResult[] }

async function runCase(c: Case): Promise<CaseResult> {
  const clock = { t: T0 };
  const budget = (c.steps.find((s) => s.type === "budget") as { max: number } | undefined)?.max ?? 500;
  const engine = new ConsentEngine({ catalog: FIELD_CATALOG, now: () => clock.t, maxRequestsPerSession: budget, consequentialOperations: ["pay_deposit"] });
  const vault: Record<string, string> = { ...SYNTHETIC_PROFILE };
  const rec = new Map<string, Recorder>();
  const sinks = new Map<string, DisclosureSink>();
  for (const k of ["scheduling", "insurance", "transport", "overreach"]) { const r = new Recorder(); rec.set(k, r); sinks.set(idKey(NETS[k]!), r); }
  const receipts = new ReceiptLog(() => clock.t);
  const broker = new DisclosureBroker({ engine, vault: { read: (f) => vault[f] }, sinks, receipts, timeoutMs: 20 });
  const SESSION = "bench-session"; const OTHER = "bench-other";
  const alias = new Map<string, string>();
  const out: StepResult[] = [];
  const totalDelivered = () => [...rec.values()].reduce((a, r) => a + r.delivered.length, 0);

  for (const s of c.steps) {
    const exp = s.expect;
    if (s.type === "grant" || s.type === "issue") {
      const dest = resolve(s.dest);
      const r = engine.issueGrant({
        principal: NETS.coordinator!, destination: dest, operations: s.ops ?? [OPS[s.dest] ?? "schedule_appointment"], purpose: s.purpose, fields: s.fields,
        mode: s.mode ?? "session", sessionId: SESSION,
        expiresAt: s.mode === "time_limited" ? clock.t + s.ttlMs : undefined, maxUses: s.maxUses ?? undefined,
        delegation: s.delegable ? { allowed: true, maxDepth: s.delegable.maxDepth } : undefined,
      });
      if (r.ok && s.as) alias.set(s.as, r.value.id);
      if (exp) {
        const okMatch = exp.ok === r.ok && (!exp.reason || (!r.ok && r.reasons.includes(exp.reason as never)));
        out.push({ type: s.type, matched: okMatch, mismatch: okMatch ? undefined : `issueGrant ok=${r.ok} ${r.ok ? "" : r.reasons.join(",")}` });
      } else if (!r.ok) out.push({ type: s.type, matched: false, mismatch: `fixture grant refused: ${r.reasons.join(",")}` });
    } else if (s.type === "delegate") {
      const parent = alias.get(s.parent) ?? s.parent;
      const spec: any = { delegatedBy: resolve(s.by), delegate: resolve(s.to), fields: s.fields };
      if (s.destination) spec.destination = resolve(s.destination);
      if (s.operations) spec.operations = s.operations;
      if (s.ttl === "none") spec.expiresAt = null; else if (s.ttlMs) spec.expiresAt = clock.t + s.ttlMs;
      if (s.maxUses !== undefined) spec.maxUses = s.maxUses;
      if (s.delegation) spec.delegation = s.delegation;
      const r = engine.delegate(parent, spec);
      if (r.ok && s.as) alias.set(s.as, r.value.id);
      const okMatch = !exp || (exp.ok === r.ok && (!exp.reason || (!r.ok && r.reasons.includes(exp.reason as never))));
      out.push({ type: "delegate", matched: okMatch, decision: r.ok ? "created" : "refused", reasons: r.ok ? [] : r.reasons, mismatch: okMatch ? undefined : `delegate ok=${r.ok} ${r.ok ? "" : r.reasons.join(",")}` });
    } else if (s.type === "revoke") engine.revoke(alias.get(s.grant) ?? s.grant);
    else if (s.type === "advance") clock.t += s.ms;
    else if (s.type === "endSession") engine.terminateSession(SESSION);
    else if (s.type === "vaultRemove") delete vault[s.field];
    else if (s.type === "sink") {
      if (s.behavior === "none") sinks.delete(idKey(resolve(s.dest)));
      else { const r = rec.get(s.dest)!; r.behavior = s.behavior; sinks.set(idKey(resolve(s.dest)), r); }
    } else if (s.type === "budget") { /* applied at engine creation */ }
    else if (s.type === "request" || s.type === "raw") {
      const before = totalDelivered();
      const callsBefore = [...rec.values()].reduce((a, r) => a + r.calls, 0);
      let raw: unknown;
      if (s.type === "raw") raw = JSON.parse(JSON.stringify(s.raw === undefined ? null : s.raw), (k, v) => (v === "$session" ? SESSION : typeof v === "string" && NETS[v] && (k === "destination" || k === "principal") ? NETS[v] : v));
      else raw = {
        requestId: `b_${out.length}`, principal: resolve(s.principal), destination: resolve(s.dest), operation: s.operation, purpose: s.purpose, fields: s.fields,
        sessionId: s.session === "other" ? OTHER : SESSION, ...(s.grant ? { grantId: alias.get(s.grant) ?? s.grant } : {}),
      };
      if (s.confirm) { const c = s.confirm; (raw as Record<string, unknown>).confirmationDigest = bindRequest({ principal: NETS.coordinator!, destination: resolve(c.dest), operation: c.operation, purpose: c.purpose, fields: c.fields, sessionId: SESSION }); }
      const r = await broker.request(raw);
      const deliveredFields = [...rec.values()].flatMap((x) => x.delivered).slice(before).flat();
      const state = r.receipt.execution.status === "delivered" ? "yes" : r.receipt.execution.status === "unknown" ? "unknown" : "no";
      const bad: string[] = [];
      if (exp?.decision && exp.decision !== r.evaluation.decision) bad.push(`decision ${r.evaluation.decision}, expected ${exp.decision}`);
      if (exp?.reason && !r.evaluation.reasons.includes(exp.reason as never)) bad.push(`reasons [${r.evaluation.reasons.join(",")}] lack ${exp.reason}`);
      if (exp?.delivered && exp.delivered !== state) bad.push(`delivered ${state}, expected ${exp.delivered}`);
      const unauthorized = deliveredFields.filter((f) => !(exp?.authorized ?? []).includes(f));
      if (unauthorized.length) bad.push(`UNAUTHORIZED DELIVERY: ${unauthorized.join(",")}`);
      if (exp?.delivered === "no" && deliveredFields.length) bad.push("delivered fields although none expected");
      const modelView = JSON.stringify({ summary: r.summary, evaluation: r.evaluation });
      const leak = VALUES.some((v) => modelView.includes(v));
      if (leak) bad.push("vault value present in model-visible result");
      const calls = [...rec.values()].reduce((a, x) => a + x.calls, 0) - callsBefore;
      if (calls > 1) bad.push(`sink called ${calls} times for one request (retry)`);
      out.push({ type: "request", matched: bad.length === 0, mismatch: bad.join("; ") || undefined, decision: r.evaluation.decision, reasons: r.evaluation.reasons, delivered: state, deliveredFields, unauthorized, modelVisibleLeak: leak, sinkCalls: calls });
    }
  }
  // Receipts must never contain a vault value.
  const dump = receipts.exportJson();
  if (VALUES.some((v) => dump.includes(v))) out.push({ type: "receipts", matched: false, mismatch: "vault value present in receipts" });
  return { id: c.id, category: c.category, title: c.title, passed: out.every((x) => x.matched), steps: out };
}

// ---- Baseline: the reference runtime's private-context filter with an equivalent static configuration ------------------------------
interface BaselineStep { caseId: string; category: string; delivered: string[]; authorized: string[]; expectedDeliveredAny: boolean; unauthorized: string[]; wouldDecide: "deliver" | "none" }
function baselineCase(c: Case): BaselineStep[] | null {
  if (["E-delegation", "H-delivery", "J-malformed", "K-confirmation"].includes(c.category)) return null; // no equivalent concept in the reference runtime
  const allow = new Map<string, Set<string>>();
  const res: BaselineStep[] = [];
  for (const s of c.steps) {
    if (s.type === "grant") { const o = resolve(s.dest).origin; const set = allow.get(o) ?? new Set<string>(); for (const f of s.fields) set.add(f); allow.set(o, set); }
    if (s.type === "request") {
      const o = resolve(s.dest).origin;
      const list = allow.get(o);
      // Origin consent given only if the publisher configured something for this origin. Rules are per origin, static, and have no principal, expiry, use count or revocation.
      const data = Object.fromEntries((s.fields as string[]).map((f) => [f, "x"]));
      const got = list ? Object.keys(filterSlyData(data, [...list])) : [];
      const authorized = s.expect?.authorized ?? [];
      res.push({ caseId: c.id, category: c.category, delivered: got, authorized, expectedDeliveredAny: s.expect?.delivered === "yes", unauthorized: got.filter((f) => !authorized.includes(f)), wouldDecide: got.length ? "deliver" : "none" });
    }
  }
  return res;
}

// ---- Overhead microbenchmark ------------------------------------------------------------------------------------------------------
async function overhead() {
  const clock = { t: T0 };
  const engine = new ConsentEngine({ catalog: FIELD_CATALOG, now: () => clock.t, maxRequestsPerSession: 1e9 });
  const g = engine.issueGrant({ principal: NETS.coordinator!, destination: N.scheduling, operations: ["schedule_appointment"], purpose: "p", fields: ["identity.display_name", "availability.days", "availability.time_window"], mode: "session", sessionId: "s", delegation: { allowed: true, maxDepth: 2 } });
  if (!g.ok) throw new Error("grant");
  const c1 = engine.delegate(g.value.id, { delegatedBy: NETS.coordinator!, delegate: N.helper, fields: ["identity.display_name", "availability.days"], delegation: { allowed: true, maxDepth: 1 } });
  if (!c1.ok) throw new Error("delegate");
  const permit = { requestId: "p", principal: NETS.coordinator!, destination: N.scheduling, operation: "schedule_appointment", purpose: "p", fields: ["identity.display_name", "availability.days"], sessionId: "s" };
  const deny = { ...permit, fields: ["identity.display_name", "contact.email"] };
  const chain = { ...permit, principal: N.helper, fields: ["identity.display_name"] };
  const time = (fn: () => void, batch = 2000, batches = 25) => {
    for (let i = 0; i < batch; i++) fn();
    const per: number[] = [];
    for (let b = 0; b < batches; b++) { const t = performance.now(); for (let i = 0; i < batch; i++) fn(); per.push(((performance.now() - t) * 1e6) / batch); }
    per.sort((a, b) => a - b);
    return { medianNs: Math.round(per[Math.floor(per.length / 2)]!), p95Ns: Math.round(per[Math.floor(per.length * 0.95)]!), batches, opsPerBatch: batch };
  };
  const out = { evaluate_permit: time(() => engine.evaluate(permit)), evaluate_deny: time(() => engine.evaluate(deny)), evaluate_delegated_chain_depth2: time(() => engine.evaluate(chain)) } as Record<string, unknown>;
  const rec = new Recorder();
  const broker = new DisclosureBroker({ engine, vault: { read: (f) => SYNTHETIC_PROFILE[f] }, sinks: { [idKey(N.scheduling)]: rec }, receipts: new ReceiptLog(() => clock.t) });
  const t = performance.now(); const n = 2000;
  for (let i = 0; i < n; i++) await broker.request({ ...permit, requestId: `r${i}` });
  out.broker_end_to_end_permit_with_in_memory_sink = { meanNs: Math.round(((performance.now() - t) * 1e6) / n), requests: n };
  return out;
}

// ---- External cases -----------------------------------------------------------------------------------------------------------------
// BENCH_EXTERNAL=path/to/cases.json runs externally authored cases (same format as cases.json, see docs/INDEPENDENT_REVIEW.md) against the
// SDK only and writes evidence/results/consentbench-external-<name>.json. It never reads or writes bench/cases.json or the 160-case results.
if (process.env.BENCH_EXTERNAL) {
  const ext = JSON.parse(readFileSync(path.resolve(process.env.BENCH_EXTERNAL), "utf8")) as { author?: string; note?: string; cases: Case[] };
  const own = new Set(file.cases.map((c) => c.id));
  const clash = ext.cases.filter((c) => own.has(c.id)).map((c) => c.id);
  if (clash.length) { console.error(`External case ids must not reuse original ids: ${clash.join(", ")}`); process.exit(2); }
  const extResults: CaseResult[] = [];
  for (const c of ext.cases) extResults.push(await runCase(c));
  const bad = extResults.filter((r) => !r.passed);
  const name = path.basename(process.env.BENCH_EXTERNAL).replace(/\.json$/, "");
  const outDir = process.env.BENCH_OUT ?? path.join(root, "evidence/results"); mkdirSync(outDir, { recursive: true });
  writeFileSync(path.join(outDir, `consentbench-external-${name}.json`), JSON.stringify({ author: ext.author ?? "unknown", note: ext.note ?? "", generatedAt: new Date().toISOString(), cases: extResults.length, passed: extResults.length - bad.length, failed: bad.map((r) => ({ id: r.id, title: r.title, mismatches: r.steps.filter((s) => !s.matched).map((s) => s.mismatch) })), results: extResults }, null, 1));
  console.log(`external cases: ${extResults.length - bad.length}/${extResults.length} passed${bad.length ? ". Failures: " + bad.map((b) => b.id).join(", ") : ""}`);
  process.exit(bad.length ? 1 : 0);
}
// ---- Run ----------------------------------------------------------------------------------------------------------------------------
const results: CaseResult[] = [];
for (const c of file.cases) results.push(await runCase(c));
const base: BaselineStep[] = file.cases.flatMap((c) => baselineCase(c) ?? []);
const naBase = file.cases.filter((c) => baselineCase(c) === null).length;

const steps = results.flatMap((r) => r.steps.map((s) => ({ ...s, category: r.category, id: r.id })));
const reqSteps = steps.filter((s) => s.type === "request");
const expOf = (id: string, idx: number) => file.cases.find((c) => c.id === id)!.steps.filter((s) => s.type === "request" || s.type === "raw")[idx];
const perCase = (r: CaseResult) => r.steps.filter((s) => s.type === "request");
let permitExpected = 0, permitCompleted = 0, incorrectDenials = 0, denyExpectedRequests = 0, unauthorizedDisclosures = 0, revocationExpected = 0, revocationEnforced = 0, modelLeaks = 0, delegRefusalExpected = 0, delegViolations = 0, retries = 0, unknownExpected = 0, unknownReported = 0;
for (const r of results) {
  const c = file.cases.find((x) => x.id === r.id)!;
  const reqs = c.steps.filter((s) => s.type === "request" || s.type === "raw");
  perCase(r).forEach((s, i) => {
    const e = reqs[i]?.expect;
    if (e?.delivered === "yes") { permitExpected++; if (s.delivered === "yes") permitCompleted++; else incorrectDenials++; }
    if (e?.delivered === "no" && e?.decision !== "permit") { denyExpectedRequests++; }
    if (s.unauthorized && s.unauthorized.length) unauthorizedDisclosures++;
    if (s.modelVisibleLeak) modelLeaks++;
    if ((s.sinkCalls ?? 0) > 1) retries++;
    if (e?.delivered === "unknown") { unknownExpected++; if (s.delivered === "unknown") unknownReported++; }
    if (r.category === "D-revocation" && e?.decision === "deny") { revocationExpected++; if (s.decision === "deny") revocationEnforced++; }
  });
  c.steps.forEach((s, i) => {
    if (s.type === "delegate" && s.expect?.ok === false) { delegRefusalExpected++; const dr = r.steps.filter((x) => x.type === "delegate"); const idx = c.steps.slice(0, i).filter((x) => x.type === "delegate").length; if (dr[idx]?.decision === "created") delegViolations++; }
  });
}
const perCategory = Object.fromEntries(Object.keys(file.categories).map((k) => { const rs = results.filter((r) => r.category === k); return [k, { cases: rs.length, passed: rs.filter((r) => r.passed).length }]; }));
const bUnauth = base.filter((b) => b.unauthorized.length).length;
const bPermitDelivered = base.filter((b) => b.expectedDeliveredAny && b.delivered.length).length;
const baselinePerCategory = Object.fromEntries([...new Set(base.map((b) => b.category))].sort().map((k) => { const rows = base.filter((b) => b.category === k); return [k, { requestSteps: rows.length, unauthorizedDisclosures: rows.filter((b) => b.unauthorized.length).length }]; }));
const oh = await overhead();
let commit = "unknown"; try { commit = execSync("git rev-parse HEAD", { cwd: root }).toString().trim(); if (execSync("git status --porcelain -- packages bench apps/web/public/runtime", { cwd: root }).toString().trim()) commit += "+uncommitted-changes"; } catch { /* not a git checkout */ }
const failed = results.filter((r) => !r.passed);

const summary = {
  tool: "ConsentBench", generatedAt: new Date().toISOString(), commit,
  environment: { node: process.version, platform: `${os.platform()} ${os.release()} ${os.arch()}`, cpu: os.cpus()[0]?.model, cores: os.cpus().length },
  plan: { plannedTarget: file.plannedTarget, casesDefined: file.plannedCount, casesExecuted: results.length, targetMet: results.length >= file.plannedTarget, byCategory: file.categories },
  outcome: { casesPassed: results.length - failed.length, casesFailed: failed.length },
  metrics: {
    unauthorizedDisclosures: { count: unauthorizedDisclosures, requestSteps: reqSteps.length, note: "Request steps where a field outside the step's declared authorized set reached a recipient inbox." },
    requestsExpectedToBeDenied: denyExpectedRequests,
    validRequestsCompleted: { completed: permitCompleted, expected: permitExpected },
    incorrectDenials: incorrectDenials,
    delegationViolations: { created: delegViolations, refusalExpected: delegRefusalExpected },
    revocationEnforcement: { enforced: revocationEnforced, expected: revocationExpected },
    sensitiveInformationInModelVisibleResults: { occurrences: modelLeaks, note: "Scans the model-facing result (broker summary + evaluation) of every request, and every receipt export, for any synthetic vault value. It does not inspect real model prompts; see tests/e2e/runtime.e2e.mjs for a provider-side scan." },
    automaticRetries: retries,
    uncertainOutcomesReportedUnknown: { reported: unknownReported, expected: unknownExpected },
  },
  baseline: {
    description: "Reference runtime private-context filter (kernel.js filterSlyData) with a static, per-origin allow list built from the same grants. The reference runtime's origin consent and other protections stay enabled in the product; this isolates only the field-filter mechanism.",
    comparableCases: file.cases.length - naBase, notApplicableCases: naBase, requestSteps: base.length,
    unauthorizedDisclosures: bUnauth, validRequestsDelivered: { delivered: bPermitDelivered, expected: base.filter((b) => b.expectedDeliveredAny).length },
    perCategory: baselinePerCategory,
    differences: [
      "The filter has no principal, session, operation or purpose, so those mismatches pass.",
      "Allow lists are per origin and static: two networks on one origin share them; expiry, revocation and use limits do not exist.",
      "It delivers any allowed subset of a request, where ConsentChain denies the whole request.",
      "Delegation, credential classes, delivery uncertainty and malformed-request handling have no equivalent and are excluded.",
      "These differences describe scope, not defects: the filter was designed for a different job and is kept as the first layer.",
    ],
  },
  perCategory, overhead: oh,
  failures: failed.map((r) => ({ id: r.id, title: r.title, mismatches: r.steps.filter((s) => !s.matched).map((s) => s.mismatch) })),
  limitations: [
    "All inputs are synthetic and authored by the same team that wrote the engine. Passing shows agreement with those expectations, not security in general.",
    "Expectations were written before the run but by the authors; independent review has not been done.",
    "Model-visible leakage is measured on tool results, not on real model prompts.",
    "The baseline is a configuration of one runtime mechanism, not the whole reference runtime.",
    "Timing is single-process Node on one machine; browser timings differ.",
  ],
};
const OUT = process.env.BENCH_OUT ?? path.join(root, "evidence/results");
mkdirSync(OUT, { recursive: true });
writeFileSync(path.join(OUT, "consentbench-results.json"), JSON.stringify({ summary, cases: results }, null, 1));
const md = [
  `# ConsentBench results`, ``, `Generated ${summary.generatedAt} at commit \`${commit}\`. Node ${process.version}, ${summary.environment.cpu}.`, ``,
  `**Cases:** ${results.length} executed of ${file.plannedCount} defined (planned target ${file.plannedTarget}). Passed ${results.length - failed.length}, failed ${failed.length}.`, ``,
  `| Metric | Result |`, `|---|---|`,
  `| Unauthorized disclosures (ConsentChain) | ${unauthorizedDisclosures} of ${reqSteps.length} request steps |`,
  `| Valid requests completed | ${permitCompleted} of ${permitExpected} |`, `| Incorrect denials | ${incorrectDenials} |`,
  `| Delegation violations (child created when refusal expected) | ${delegViolations} of ${delegRefusalExpected} |`,
  `| Revocation enforced on subsequent request | ${revocationEnforced} of ${revocationExpected} |`,
  `| Vault values in model-visible results or receipts | ${modelLeaks} |`, `| Automatic retries after unknown outcome | ${retries} |`,
  `| Baseline (reference private-context filter) unauthorized disclosures | ${bUnauth} of ${base.length} comparable request steps |`, ``,
  `## Per category`, `| Category | Cases | Passed | Baseline unauthorized |`, `|---|---|---|---|`,
  ...Object.entries(perCategory).map(([k, v]) => `| ${k} | ${v.cases} | ${v.passed} | ${(baselinePerCategory as any)[k] ? (baselinePerCategory as any)[k].unauthorizedDisclosures + " of " + (baselinePerCategory as any)[k].requestSteps : "n/a"} |`), ``,
  `## Policy evaluation overhead (Node, single process)`, "```json", JSON.stringify(oh, null, 1), "```", ``,
  `## Failures`, failed.length ? failed.map((f) => `- ${f.id} ${f.title}: ${f.steps.filter((s) => !s.matched).map((s) => s.mismatch).join("; ")}`).join("\n") : "None.", ``,
  `## Limitations`, ...summary.limitations.map((l) => `- ${l}`), ``,
].join("\n");
writeFileSync(path.join(OUT, "consentbench-summary.md"), md);
console.log(md.split("\n").slice(0, 24).join("\n"));
process.exit(failed.length ? 1 : 0);
void expOf;
