# Limitations (current)
- Phase: design approval. Landing, passport, directory, grants, receipts, live flow and the policy SDK exist. ConsentLab, the developer playground and ConsentBench are not built yet (their routes say so).
- The key-free development path uses `tools/dev-provider`, a deterministic script, not a language model. A hosted demo with a real model and the visitor's own key has not been run.
- Peer networks are served locally on ports 8101-8103. A public multi-origin deployment is not done, so "another site can run our network" is untested outside localhost.
- No public deployment, no Lighthouse/axe accessibility run, no 320-1440px Playwright assertions yet (screenshots only).
- `consentchain-sdk` is unpublished. The npm names `consentchain-sdk` and `@consentchain/sdk` returned 404 on 2026-12-24.
- The disclosure action is registered with effect `write` so the runtime does not add a second prompt; ConsentChain's own consent review gates it. See SPEC_COMPLIANCE.md.
- Delegation has SDK support and tests but no UI to create delegations yet.
- The reference runtime fetches `<router>/agent-manifest.json`, producing a harmless 404 on the dev provider.
See THREAT_MODEL.md for security limits.
