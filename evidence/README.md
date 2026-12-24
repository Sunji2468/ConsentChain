# Evidence

Recorded outputs. Regenerate with the commands in the README. Files record what was observed at the time and the commit when available.

| File | Produced by | What it shows |
|---|---|---|
| `results/consentbench-results.json`, `consentbench-summary.md` | `npm run bench` | 160 cases, metrics, baseline, overhead, failures |
| `results/consentbench-mutation-check.json` | `npm run bench:mutation` | Each deliberately broken rule is caught |
| `results/runtime-e2e.json` | `tests/e2e/runtime.e2e.mjs` | Real runtime and peers: consent cards, sheets, no value in 86 provider messages |
| `results/confirm-e2e.json` | `confirm.e2e.mjs` | Per-disclosure confirmation, decline stops delivery |
| `results/delegation-e2e.json` | `delegation.e2e.mjs` | Delegation, refusal, cascade, receipts |
| `results/consentlab-e2e.json` | `lab.e2e.mjs` | Ten scenarios matched expectations |
| `results/interop-e2e.json`, `interop/foreign-site-trace.json` | `interop.e2e.mjs` | Foreign origin ran our network; consent first; error cases |
| `results/privacy-audit-e2e.json` | `privacy-audit.e2e.mjs` | No sensitive value in DOM, storage, console, or other origins; bypass attempts denied |
| `results/a11y-e2e.json` | `a11y.e2e.mjs` | axe (36 runs), overflow at 6 sizes, 200% text, keyboard, reduced motion |
| `results/real-model-e2e.json` | `real-model.e2e.mjs` | `skipped`: no credentials. Real-model behavior is unverified |
| `interop/check_*.txt` | organizer `check_site.mjs`, `check_partner.mjs` | Stage 1 file checks and page check on the main site |
| `screens/v2`, `screens/v3` | `scripts/screenshots*.mjs` | Real Chrome screenshots, 1440/768/390/320 px, light and dark |
