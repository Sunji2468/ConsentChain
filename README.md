# ConsentChain

Field-level consent, delegation limits, revocation and inspectable receipts for AI agents on the Open Agentic Web. All demonstration data is fictional.

A model proposes a request. Deterministic code decides. The user owns the grants.
ConsentChain extends the reference runtime's consent, private-context and origin protections. It defines no new wire protocol.

**Status:** working prototype for the Open Agentic Web Challenge. Not independently audited. No public deployment yet. Real-model behavior is unverified (see LIMITATIONS.md).

## What is here
| Path | What |
|---|---|
| `packages/consentchain-sdk` | Reusable policy engine, broker, receipts, durable storage, runtime adapter (79 tests). Not published to npm |
| `apps/web` | React site. It is also an agentic site: manifest, resolved network, site actions, unmodified reference runtime |
| `peers/` | Three separately published fictional peer sites (four networks, one with a controlled over-asking test fixture) |
| `bench/` | ConsentBench: 160 cases, baseline comparison, mutation checks |
| `tests/e2e`, `tests/interop` | Chrome tests against the real runtime and real peer origins |
| `evidence/` | Recorded results, organizer conformance output, screenshots |
| `docs/` | ARCHITECTURE, SDK_GUIDE, INTEROPERABILITY_GUIDE, DEMO_GUIDE, BENCHMARK_METHODOLOGY, SECURITY_AUDIT, DEPLOYMENT |

Root documents: THREAT_MODEL.md, SPEC_COMPLIANCE.md, LIMITATIONS.md, SECURITY.md.

## Run it
```bash
npm install
node scripts/dev-peers.mjs        # peer origins 8101-8103 and the scripted dev provider on 8790 (NOT a language model)
npm run dev                        # http://localhost:5173 (set PORT=5180 if 5173 is taken)
```
Open the site, choose **Launch interactive demo**, then **Start scenario** and press **Run this step**. To run the real agent network without a key, use the scripted dev provider (enabled by `apps/web/.env.development`). For a real model, run with `VITE_DEV_PROVIDER=` empty and enter your own provider and key in the runtime's *AI model settings*.

## Verify it
```bash
npm test                                   # SDK (79) + ConsentLab harness incl. mutation tests (3)
npm run bench && npm run bench:mutation    # 160 cases; 8 deliberately broken engines must be caught
npm run secret-scan
BASE=http://localhost:5180 node tests/e2e/runtime.e2e.mjs     # also: delegation lab playground interop confirm privacy-audit persistence private-mode a11y
scripts/build-networks.sh --check          # organizer build script; REF=/path/to/agentic-web clone
```

License: Apache-2.0 (matches the reference runtime, which keeps its own LICENSE). The reference runtime in `apps/web/public/runtime` is copied unchanged from `cognizant-ai-labs/agentic-web` commit `287d599`.

## Two workspaces

- **Consumer workspace (`/app`)**: plain-language wallet, request inbox with field-level approval, connected agents, privacy rules, activity, permissions and settings. Starts with an onboarding page that states what is and is not protected.
- **Developer workspace** (`/flow`, `/grants`, `/receipts`, `/directory`, `/lab`, `/benchmark`, `/developers`): traces, ConsentLab, ConsentBench and the SDK playground.

Both run on the same enforcement engine. The public site is a fictional-data demonstration.

## Licensing and attribution
ConsentChain's original code is Apache-2.0 (approved by the project owner). Third-party material keeps its own license and attribution: the vendored reference runtime (Apache-2.0, `apps/web/public/runtime/LICENSE.txt`), fonts (SIL OFL 1.1), and npm dependencies. See `THIRD_PARTY_NOTICES.md` (regenerate with `node scripts/gen-notices.mjs`).
