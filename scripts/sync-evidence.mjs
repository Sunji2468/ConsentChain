// Copies published benchmark results into the web app's public folder so the Benchmark page shows exactly the recorded files.
import { copyFileSync, mkdirSync, existsSync } from "node:fs";
mkdirSync("apps/web/public/evidence", { recursive: true });
for (const f of ["consentbench-results.json", "consentbench-mutation-check.json", "runtime-e2e.json", "delegation-e2e.json", "consentlab-e2e.json", "interop-e2e.json", "real-model-e2e.json", "confirm-e2e.json", "privacy-audit-e2e.json", "a11y-e2e.json", "persistence-e2e.json", "private-mode-e2e.json", "consumer-e2e.json", "travel-e2e.json", "real-model-harness-validation.json", "package-validation.json", "public-interop-rehearsal.json", "browsers-e2e.json", "consentbench-external-format-example.json"]) {
  if (existsSync(`evidence/results/${f}`)) copyFileSync(`evidence/results/${f}`, `apps/web/public/evidence/${f}`);
}
console.log("evidence synced");
