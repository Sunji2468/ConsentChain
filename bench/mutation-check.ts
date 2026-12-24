/**
 * Proves ConsentBench is capable of failing. Each mutation breaks one rule in the engine; the benchmark must then report failures in the
 * expected categories. If a mutation produced zero failures, the benchmark would not be testing that rule and this script exits non-zero.
 */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
const muts: Record<string, string[]> = {
  ignore_expiry: ["C-expiry"], ignore_revocation: ["D-revocation"], ignore_destination: ["F-isolation"],
  ignore_principal: ["F-isolation"], ignore_one_time: ["I-limits"], partial_release: ["B-fields"], allow_delegation_escalation: ["E-delegation"], ignore_confirmation: ["K-confirmation"],
};
const rows: Array<{ mutation: string; failedCases: number; categories: string[]; detected: boolean }> = [];
for (const [m, expectCats] of Object.entries(muts)) {
  const out = path.join(os.tmpdir(), `cb-${m}`); mkdirSync(out, { recursive: true });
  const r = spawnSync("npx", ["tsx", "--import", "./bench/mutations/preload.ts", "bench/run.ts"], { env: { ...process.env, MUTATION: m, BENCH_OUT: out }, encoding: "utf8" });
  const j = JSON.parse(readFileSync(path.join(out, "consentbench-results.json"), "utf8"));
  const cats = Object.entries(j.summary.perCategory as Record<string, { cases: number; passed: number }>).filter(([, v]) => v.passed < v.cases).map(([k]) => k);
  rows.push({ mutation: m, failedCases: j.summary.outcome.casesFailed, categories: cats, detected: j.summary.outcome.casesFailed > 0 && expectCats.every((c) => cats.includes(c)) });
  void r;
}
mkdirSync("evidence/results", { recursive: true });
writeFileSync("evidence/results/consentbench-mutation-check.json", JSON.stringify({ ranAt: new Date().toISOString(), note: "Each row breaks one engine rule. detected=true means the benchmark failed in the expected category.", rows }, null, 1));
console.table(rows);
process.exit(rows.every((r) => r.detected) ? 0 : 1);
