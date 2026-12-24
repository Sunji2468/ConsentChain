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
| `results/a11y-e2e.json` | `a11y.e2e.mjs` | axe (80 runs over 20 routes, light and dark, 1440 and 390 px), overflow at 6 sizes, 320 px at 200% text, keyboard, reduced motion |
| `results/real-model-e2e.json` | `real-model.e2e.mjs` | `skipped`: no credentials. Real-model behavior is unverified |
| `results/real-model-harness-validation.json` | `real-model.e2e.mjs` with the router set to the scripted provider | Harness check only, labelled NOT a real model: 6 scenarios, every router request body scanned |
| `results/persistence-e2e.json`, `private-mode-e2e.json` | `persistence.e2e.mjs`, `private-mode.e2e.mjs` | State survives reload; revoked or used grants stay ended; encrypted mode in an opt-in build |
| `results/consumer-e2e.json` | `consumer.e2e.mjs` | Consumer workspace: onboarding, request cards, narrowing, activity, permissions, revocation |
| `results/travel-e2e.json` | `travel.e2e.mjs` | Travel scenario: separate destinations, prohibited request refused, limited delegation, expiry, revocation, session end |
| `results/browsers-e2e.json` | `browsers.e2e.mjs` | Chromium, Firefox and WebKit (Playwright builds) run the scenario and the real runtime |
| `results/package-validation.json` | `scripts/validate-package.mjs` | SDK tarball in clean projects, publint, attw, npm audit |
| `results/public-interop-rehearsal.json`, `interop/public-rehearsal/` | `scripts/verify-deployment.mjs --rehearsal` | Deployment verifier against localhost. A rehearsal, not public verification |
| `results/consentbench-external-format-example.json` | `BENCH_EXTERNAL=... bench/run.ts` | Format example for external cases, written by the authors (not independent) |
| `results/regression-summary.txt` | `scripts/regression.sh` | One line per step of the full regression, plus documented reruns |
| `interop/check_*.txt` | organizer `check_site.mjs`, `check_partner.mjs` | Stage 1 file checks and page check on the main site (dev and release build) and on all four peer sites, locally |
| `screens/v2`, `screens/v3` | `scripts/screenshots*.mjs` | Real Chrome screenshots, 1440/768/390/320 px, light and dark |
| `screenshots/consumer/` | `tests/e2e/screenshots.e2e.mjs` | Consumer pages with real engine state, light and dark, 1440 and 390 px |
