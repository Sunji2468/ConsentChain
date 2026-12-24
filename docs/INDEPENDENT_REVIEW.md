# Independent review request

**Status: NOT DONE.** No one outside the project has reviewed the benchmark, the storage design or the accessibility of the app. This page tells a reviewer what to look at and how to contribute without changing the original results.

## 1. ConsentBench
The 160 cases in `bench/cases.json` and their recorded results (`evidence/results/consentbench-results.json`) were written by the same people who wrote the engine. Passing 160/160 shows that the engine agrees with its authors' expectations. It does not show the engine is secure in general.

Please check:
- Are the expectations right? A wrong expectation that the engine matches is a bug in both.
- What is missing? Propose categories or attacks the cases do not cover.
- Is the baseline comparison fair (see Baseline denominators below)?

### Adding external cases without touching the originals
Write a JSON file in the format of `bench/external/format-example.json` (same step types as `bench/cases.json`; ids must not reuse original ids) and run:
```bash
BENCH_EXTERNAL=path/to/your-cases.json npx tsx bench/run.ts
```
Results go to `evidence/results/consentbench-external-<file name>.json`. `bench/cases.json` and the 160-case results are not read for writing or modified. Please write the expectation for each step before running it, and put your name or handle in `author`. `format-example.json` is written by the project authors and is not independent.

### Baseline denominators
The comparison is not like for like. Numbers from the recorded run:

| | ConsentChain | Baseline (reference `filterSlyData`, static per-origin allow list) |
|---|---|---|
| Cases counted | 160 | 113 (47 have no equivalent: delegation, delivery uncertainty, malformed input, confirmation) |
| Request steps | 174 | 137 |
| Unauthorized disclosures | 0 of 174 | 40 of 137 |
| Valid requests delivered | 54 of 54 | 54 of 54 |

The baseline's 40 come from C-expiry (11 of 16), D-revocation (15 of 24), F-isolation (6 of 16) and I-limits (8 of 21). Those are features the filter was never designed to have: expiry, revocation, per-network isolation and use limits. The baseline is one mechanism of the reference runtime, configured by us, not the whole runtime. Do not read "40 vs 0" as "the reference runtime leaks". It shows which jobs this layer adds.

## 2. Storage and key management
Read `docs/STORAGE_ARCHITECTURE.md` (threat model, trusted execution boundary, key management) and `packages/consentchain-sdk/src/web-storage.ts`. Private mode stays compiled out of public builds until this review is done.

## 3. Manual accessibility testing
Automated checks (axe on 20 routes in light and dark at 1440 and 390 px, reflow at 320 px and 200 % text, keyboard path, focus trap) pass. Automated tools find only part of the problems. These manual checks have **not** been done:

| Check | Screen reader and browser | Steps | Result |
|---|---|---|---|
| Onboarding is understandable | VoiceOver + Safari (macOS) | Open `/app`, go through the 3 steps by keyboard | not run |
| A request can be answered without sight | VoiceOver + Safari; NVDA + Firefox (Windows) | Assistant, "Arrange my check-up", answer each request card with field checkboxes, duration and helper option | not run |
| Status changes are announced | same | Check that new requests and "Shared"/"Not shared" are announced (live region on the request stack) | not run |
| Activity and permissions | same | Read the activity list; revoke a permission; confirm the new status is read out | not run |
| Mobile | VoiceOver + iOS Safari; TalkBack + Chrome (Android) | Bottom navigation, "More" menu, a request card | not run |
| Zoom and contrast | Browser zoom 400 %, Windows high contrast | All `/app` pages | not run |
| Developer workspace dialog | VoiceOver, NVDA | `/flow`, run the scenario, use the consent dialog | not run |

Record the tester, date, versions and every problem found in this table, and open an issue for each.

## 4. What reviewers should not need to trust
- The organizer's runtime is vendored byte-for-byte (`diff -r` against upstream commit `287d599e`).
- Every result file in `evidence/results/` is produced by a script in this repo and can be regenerated.
