# ConsentBench results

Generated 2026-12-24T21:39:38.619Z at commit `160c72bb40ed66e95db56771148502e3d249fb90`. Node v22.24.0, Apple M3 Pro.

**Cases:** 160 executed of 160 defined (planned target 140). Passed 160, failed 0.

| Metric | Result |
|---|---|
| Unauthorized disclosures (ConsentChain) | 0 of 174 request steps |
| Valid requests completed | 64 of 64 |
| Incorrect denials | 0 |
| Delegation violations (child created when refusal expected) | 0 of 15 |
| Revocation enforced on subsequent request | 15 of 15 |
| Vault values in model-visible results or receipts | 0 |
| Automatic retries after unknown outcome | 0 |
| Baseline (reference private-context filter) unauthorized disclosures | 40 of 137 comparable request steps |

## Per category
| Category | Cases | Passed | Baseline unauthorized |
|---|---|---|---|
| A-authorized | 24 | 24 | 0 of 24 |
| B-fields | 24 | 24 | 0 of 27 |
| C-expiry | 14 | 14 | 11 of 16 |
| D-revocation | 15 | 15 | 15 of 24 |
| E-delegation | 24 | 24 | n/a |
| F-isolation | 16 | 16 | 6 of 16 |
| G-credentials | 12 | 12 | 0 of 9 |
| H-delivery | 9 | 9 | n/a |
| I-limits | 8 | 8 | 8 of 21 |
| J-malformed | 8 | 8 | n/a |
| K-confirmation | 6 | 6 | n/a |

## Policy evaluation overhead (Node, single process)
```json
{
 "evaluate_permit": {
  "medianNs": 3448,
  "p95Ns": 5332,
  "batches": 25,
  "opsPerBatch": 2000
 },
 "evaluate_deny": {
  "medianNs": 3923,
  "p95Ns": 5099,
  "batches": 25,
  "opsPerBatch": 2000
 },
 "evaluate_delegated_chain_depth2": {
  "medianNs": 3390,
  "p95Ns": 3647,
  "batches": 25,
  "opsPerBatch": 2000
 },
 "broker_end_to_end_permit_with_in_memory_sink": {
  "meanNs": 56741,
  "requests": 2000
 }
}
```

## Failures
None.

## Limitations
- All inputs are synthetic and authored by the same team that wrote the engine. Passing shows agreement with those expectations, not security in general.
- Expectations were written before the run but by the authors; independent review has not been done.
- Model-visible leakage is measured on tool results, not on real model prompts.
- The baseline is a configuration of one runtime mechanism, not the whole reference runtime.
- Timing is single-process Node on one machine; browser timings differ.
