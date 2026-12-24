# Security

ConsentChain is a prototype for the Open Agentic Web Challenge. Public builds handle only synthetic data: do not enter real personal information into any public deployment. Private mode (encrypted at rest) exists for self-hosted builds but has not had independent review.

## Reporting a problem
Open a private security advisory on the GitHub repository (Security tab), or an issue if the problem does not involve a live deployment. Include steps to reproduce. There is no bug bounty and no response-time commitment.

## Model
See THREAT_MODEL.md for the boundary, threats and non-goals, and docs/SECURITY_AUDIT.md for what was reviewed, fixed and left open. In one line: a model only names field ids; `ConsentEngine` decides; values are read from the vault only after a permit and go only to the sink registered for the exact destination network.

## Rules for contributors
- Never commit credentials. Run `npm run secret-scan` before pushing. The visitor's inference key lives in the reference runtime's own storage and must not enter prompts, URLs, logs, receipts or peer requests.
- Do not edit `apps/web/public/runtime`. Update it by copying the upstream folder.
- Any change to `packages/consentchain-sdk` needs a unit test, and a ConsentBench case if it changes a rule.
- Tests must be able to fail. Add a mutation (`bench/mutations/preload.ts`) when you add a rule.
