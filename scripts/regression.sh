#!/usr/bin/env bash
# Full regression. Needs: peers + dev provider (node scripts/dev-peers.mjs), foreign site (npm run foreign),
# BASE (dev server with the scripted provider), HOSTED_LIKE (dev server with VITE_DEV_PROVIDER empty), PRIVATE_BASE (VITE_ENABLE_PRIVATE_MODE=1),
# RELEASE (a static production build, e.g. node tools/vendor/serve_site.mjs apps/web/dist --port 5195). REF = organizer repo clone.
# Writes a one-line status per step to evidence/results/regression-summary.txt.
set -uo pipefail
cd "$(dirname "$0")/.."
BASE="${BASE:-http://localhost:5180}"; HOSTED_LIKE="${HOSTED_LIKE:-http://localhost:5181}"; PRIVATE_BASE="${PRIVATE_BASE:-http://localhost:5182}"
RELEASE="${RELEASE:-http://127.0.0.1:5195}"; REF="${REF:-/tmp/agentic-web}"
OUT=evidence/results/regression-summary.txt; mkdir -p evidence/results; : > "$OUT"
LOG="${LOG:-/tmp/cc-regression}"; mkdir -p "$LOG"
step() { local name="$1"; shift; local t0=$SECONDS; "$@" > "$LOG/$name.log" 2>&1; local rc=$?; printf "%-28s %s  (%ss)\n" "$name" "$([ $rc = 0 ] && echo PASS || echo "FAIL rc=$rc")" "$((SECONDS-t0))" | tee -a "$OUT"; }
step unit                npm test
step typecheck           npm run typecheck
step bench               npm run bench
step bench-cases-frozen  npm run bench:check-cases
step bench-mutation      npm run bench:mutation
step bench-external      env BENCH_EXTERNAL=bench/external/format-example.json npx tsx bench/run.ts
step sdk-example         npm run example
step schemas             npm run schemas
step secret-scan         npm run secret-scan
step runtime-unchanged   diff -r "$REF/skills/agentify-website/runtime" apps/web/public/runtime
step networks-current    scripts/build-networks.sh --check
step package-validation  node scripts/validate-package.mjs
for t in runtime delegation lab playground confirm privacy-audit persistence consumer travel a11y; do step "e2e-$t" env BASE="$BASE" node "tests/e2e/$t.e2e.mjs"; done
step e2e-private-mode    env BASE="$BASE" PRIVATE_BASE="$PRIVATE_BASE" node tests/e2e/private-mode.e2e.mjs
step e2e-interop         env BASE="$HOSTED_LIKE" node tests/e2e/interop.e2e.mjs
step e2e-browsers        env BASE="${BROWSER_BASE:-http://127.0.0.1:5183}" node tests/e2e/browsers.e2e.mjs
step real-model-harness  env BASE="$HOSTED_LIKE" CONSENTCHAIN_TEST_KEY=harness-fake-key-0001 CONSENTCHAIN_TEST_ROUTER=http://localhost:8790/v1 CONSENTCHAIN_TEST_MODEL=scripted node tests/e2e/real-model.e2e.mjs
step real-model-skips-without-key env BASE="$HOSTED_LIKE" node tests/e2e/real-model.e2e.mjs
step organizer-release   bash -c "cd '$REF' && node conformance/check_site.mjs '$RELEASE' --local-site | tee /dev/stderr | grep -q '^Result: PASS'"
step deploy-rehearsal    env SITE_URL="$RELEASE" PEER_SCHEDULING=http://localhost:8101 PEER_INSURANCE=http://localhost:8102 PEER_TRANSPORT=http://localhost:8103 PEER_HOTEL=http://localhost:8104 node scripts/verify-deployment.mjs --rehearsal
node scripts/sync-evidence.mjs > /dev/null
echo "logs in $LOG"; grep -c FAIL "$OUT" | xargs -I{} echo "{} failing step(s)"
