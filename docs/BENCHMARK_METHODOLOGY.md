# ConsentBench methodology

## What it is
A deterministic benchmark of the policy layer: `ConsentEngine`, `DisclosureBroker` and `ReceiptLog` from `consentchain-sdk`. It does not call a language model.
Model-driven behaviour is outside its scope and is not claimed.

## Cases
`bench/generate-cases.ts` writes `bench/cases.json`. Expected outcomes (decision, reason code, delivery state, and the set of fields the case design
authorizes at each step) are authored in that generator and committed before any run. The runner never derives an expectation from the engine under test.
`npm run bench:check-cases` fails if `cases.json` no longer matches the generator.

| Category | What it covers |
|---|---|
| A-authorized | valid requests under session, one-time, time-limited and use-limited grants, for three destinations |
| B-fields | extra ordinary or sensitive fields, unknown fields, no partial release |
| C-expiry | boundary, long after, one-time default window, renewal |
| D-revocation | revoke, partial revoke, session end, cascade to children and grandchildren |
| E-delegation | valid narrowing; refusals for fields, credentials, expiry, uses, destination, rights, depth, cycles, non-holder, unknown parent, operations; child request limits |
| F-isolation | same-origin look-alike networks, same name on another origin, operation, purpose, principal, session |
| G-credentials | credential requests, mixed requests, grant and delegation attempts |
| H-delivery | timeout, refusal, missing value, no recipient, no automatic retry |
| I-limits | one-time and use limits, session request budget |
| J-malformed | schema violations |

The planned target was 140. The number of cases defined and executed is written into the results file; the target is not reported as an outcome.

## Execution
Each case runs in a fresh engine with an injected clock, an in-memory vault of synthetic values, and recording recipient sinks. Requests go through `DisclosureBroker.request`.
A step matches only if decision, reason code (included in the engine's reasons), and delivery state all equal the expectation.

## Metrics
- Unauthorized disclosure: a field that reached a recipient sink and is not in the step's declared authorized set. Reported with its denominator.
- Valid requests completed, incorrect denials, delegation violations (a child grant created where refusal was expected), revocation enforcement.
- Vault values in model-visible results: every request's broker summary plus evaluation, and every receipt export, is scanned for any synthetic vault value.
  This does not inspect real prompts. The Chrome test `tests/e2e/runtime.e2e.mjs` scans the messages a provider actually received during an agent run.
- Automatic retries: the recipient sink is called more than once for one request.
- Overhead: batches of 2,000 calls, 25 batches, median and 95th percentile of batch means. Single-process Node, one machine.

## Baseline
The reference runtime's own private-context filter (`filterSlyData` in `apps/web/public/runtime/kernel.js`) is applied with a static allow list per origin built from the same grants.
The product keeps all reference-runtime protections enabled; the baseline isolates one mechanism. Delegation, delivery uncertainty and malformed-request categories have no equivalent and are excluded.
The baseline differences are scope differences (no principal, session, expiry, revocation or use limits; per-origin rather than per-network rules; partial release), not defects in the reference runtime.

## Can it fail?
`npm run bench:mutation` runs the benchmark against seven deliberately broken engines (ignored expiry, revocation, destination, principal, one-time limits; partial release; delegation escalation).
Each must fail in the matching category. Results are in `evidence/results/consentbench-mutation-check.json`.

## Limitations
Synthetic inputs authored by the engine's authors; no independent review; no statistical claim; tool-result scanning rather than prompt capture; single-machine timing.
Passing cases do not show the absence of vulnerabilities.

## Reproduce
```
npm install
npm run bench:generate && npm run bench:check-cases
npm run bench
npm run bench:mutation
```
