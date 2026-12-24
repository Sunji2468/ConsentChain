# ConsentChain

Field-level consent, delegation limits, revocation and inspectable receipts for AI agents on the Open Agentic Web. All demonstration data is fictional.

A model proposes a request. Deterministic code decides. The user owns the grants.
ConsentChain extends the reference runtime's consent, private-context and origin protections. It defines no new wire protocol.

**Status:** working prototype for the Open Agentic Web Challenge. See [STATUS.md](STATUS.md) for exactly what is verified and what is not. In short: not independently reviewed, not publicly deployed, real-model behavior unverified, SDK not published to npm.

## What is here
| Path | What |
|---|---|
| `packages/consentchain-sdk` | Reusable policy engine, broker, receipts, durable storage, runtime adapter (79 tests). Validated in clean projects; not published to npm |
| `apps/web` | React site with a consumer workspace and a developer workspace. It is also an agentic site: manifest, resolved network, site actions, unmodified reference runtime |
| `peers/` | Four separately published fictional peer sites (clinic scheduling, insurance, ride desk with airport transfer, harbor hotel), each with its own page, runtime copy and read action. Two over-asking test fixtures |
| `bench/` | ConsentBench: 160 cases, baseline comparison, mutation checks, runner for externally authored cases |
| `tests/e2e`, `tests/interop` | Browser tests against the real runtime and real peer origins |
| `evidence/` | Recorded results, organizer conformance output, screenshots |
| `docs/` | DEMO_GUIDE, ARCHITECTURE, SDK_GUIDE, STORAGE_ARCHITECTURE, INTEROPERABILITY_GUIDE, DEPLOYMENT, REAL_MODEL, BENCHMARK_METHODOLOGY, INDEPENDENT_REVIEW, SECURITY_AUDIT, RELEASE_CHECKLIST, LIMITATIONS |

Root documents: STATUS.md, THREAT_MODEL.md, SPEC_COMPLIANCE.md, LIMITATIONS.md, SECURITY.md.

## Two workspaces
- **Consumer workspace (`/app`)**: privacy wallet, request inbox with field-level approval, connected agents, privacy rules, information activity, permissions, account and privacy settings. Onboarding states what is and is not protected.
- **Developer workspace** (`/flow`, `/grants`, `/receipts`, `/directory`, `/lab`, `/benchmark`, `/developers`): traces, ConsentLab, ConsentBench and the SDK playground.

Both run on the same enforcement engine.

## Run it
```bash
npm install
node scripts/dev-peers.mjs        # peer sites on 8101-8104 and the scripted dev provider on 8790 (NOT a language model)
npm run dev                        # http://localhost:5173 (set PORT=5180 if 5173 is taken)
```
Open the site and choose **Open app**, or follow [docs/DEMO_GUIDE.md](docs/DEMO_GUIDE.md). For a real model, see [docs/REAL_MODEL.md](docs/REAL_MODEL.md). To deploy, see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Verify it
```bash
npm test                                   # SDK (79) + ConsentLab harness incl. mutation tests (3)
npm run bench && npm run bench:mutation    # 160 cases; 8 deliberately broken engines must be caught
npm run secret-scan
node scripts/validate-package.mjs          # SDK tarball in clean Node, strict TypeScript and Vite projects; publint; attw; audit
BASE=http://localhost:5180 node tests/e2e/travel.e2e.mjs      # also: runtime delegation lab playground confirm privacy-audit persistence consumer a11y browsers
scripts/regression.sh                      # everything, with a one-line summary per step in evidence/results/regression-summary.txt
```

## Licensing and attribution
ConsentChain's original code is Apache-2.0 (approved by the project owner). Third-party material keeps its own license and attribution: the vendored reference runtime (Apache-2.0, `apps/web/public/runtime/LICENSE.txt`, copied unchanged from `cognizant-ai-labs/agentic-web` commit `287d599`), fonts (SIL OFL 1.1), and npm dependencies. See `THIRD_PARTY_NOTICES.md` (regenerate with `node scripts/gen-notices.mjs`).
