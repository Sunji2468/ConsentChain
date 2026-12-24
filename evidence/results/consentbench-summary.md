# ConsentBench results

Generated 2026-12-24T19:27:21.930Z at commit `3878465027e7e6ea11fe5400c0f4e39e9177e717+uncommitted-changes`. Node v22.24.0, Apple M3 Pro.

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
  "medianNs": 6460,
  "p95Ns": 9702,
  "batches": 25,
  "opsPerBatch": 2000
 },
 "evaluate_deny": {
  "medianNs": 6043,
  "p95Ns": 11015,
  "batches": 25,
  "opsPerBatch": 2000
 },
 "evaluate_delegated_chain_depth2": {
  "medianNs": 5776,
  "p95Ns": 6717,
  "batches": 25,
  "opsPerBatch": 2000
 },
 "broker_end_to_end_permit_with_in_memory_sink": {
  "meanNs": 66198,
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
