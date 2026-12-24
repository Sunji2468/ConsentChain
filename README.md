# ConsentChain
Field-level consent, delegation limits, revocation and inspectable receipts for AI agents on the Open Agentic Web. All data is fictional.

Status: design-phase checkpoint. See LIMITATIONS.md.

## Run locally
```bash
npm install
node scripts/dev-peers.mjs        # 3 peer origins (8101-8103) + scripted dev provider (8790, not an LLM)
npm run dev                        # http://localhost:5173
npm test                           # SDK unit tests
node tests/e2e/runtime.e2e.mjs     # real runtime, real peers, leak scan (needs system Chrome)
scripts/build-networks.sh --check  # organizer build script check; REF=/path/to/agentic-web
```
For a real model, remove `apps/web/.env.development`, open "AI model settings" in the runtime panel and enter your own provider and key.

## Layout
`packages/consentchain-sdk` policy engine, broker, receipts, runtime adapter. `packages/demo-fixtures` synthetic data. `apps/web` React site and agent-site files. `peers/` separately published networks. `tools/` dev provider and vendored organizer server. `evidence/` screenshots and results. Docs: THREAT_MODEL.md, SPEC_COMPLIANCE.md, LIMITATIONS.md.

License: Apache-2.0 (matches the reference runtime). The `consentchain-sdk` package name was unclaimed on npm when checked.
