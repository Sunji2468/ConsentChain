# Demo walkthrough (about 7 minutes)

Everything shown is fictional. Nothing is booked, paid or reserved.

## Setup
```bash
node scripts/dev-peers.mjs                       # four peer sites on 8101-8104 and the scripted provider on 8790
cd apps/web && PORT=5180 npx vite                # open http://localhost:5180
```
The scripted provider is a fixed script, not a language model. The page says so whenever it is active. To use your own model, see docs/REAL_MODEL.md.

## 1. What the user sees (consumer workspace, `/app`), about 3 minutes
1. **Onboarding.** Three short steps. The third says plainly what ConsentChain cannot protect: anything already delivered, how an agent uses data, agents outside ConsentChain, a compromised device.
2. **Privacy wallet.** A fictional profile. Agents see field names, never values.
3. **Assistant → Arrange my check-up.** Allow each origin card from the runtime. Three requests appear in turn, one per destination (clinic scheduling, insurance, ride desk). Each card shows who is asking, where the data goes, why, and for how long. Untick a field to see the request refused as a whole: a grant must cover every field asked for.
4. **Assistant → Plan my trip.** The hotel and the airport transfer desk ask separately. Each gets only its own fields.
5. **Assistant → Try an over-asking agent.** A test fixture asks for a credential. It gets nothing. The card never offers credentials.
6. **Connected agents, Information activity, Permissions.** What each agent has received, in plain language. Revoke a permission. The next request is refused.

## 2. How it works (developer workspace), about 3 minutes
1. **Live flow → Start scenario, steps 1 to 12.** Requested, Allowed and Delivered are separate states. Step 3 is blocked before the vault is read. Step 4: a look-alike network on the same origin is refused. Steps 8 to 12: delegation to a helper, a refused widening, and revocation that removes the helper's access too.
2. **Grants.** The delegation tree. **Delegate…** with an extra field or a longer expiry is refused with a reason.
3. **Receipts.** Delivered, allowed but not delivered, and blocked are recorded separately. Receipts hold field names only.
4. **ConsentLab → Run all scenarios.** Ten scenarios with expectations written before the run. Scenario 10 shows a delivery whose outcome is unknown, which is never retried.
5. **ConsentBench.** 160 cases, the baseline comparison with its different denominators (docs/INDEPENDENT_REVIEW.md), and mutation checks.

## 3. Interoperability, about 1 minute
Each peer is its own agentic site with its own page, runtime copy, manifest, network and read action. The organizer's `check_site.mjs` passes for the main site and all four peers (Stage 1, local). Show `evidence/interop/`.

## What to say plainly
- The policy decisions are real code. In this demo the agent replies come from a script.
- Real-model behavior is unverified until `tests/e2e/real-model.e2e.mjs` runs with a key.
- Public HTTPS interoperability is unverified until the sites are deployed and `scripts/verify-deployment.mjs` passes.
- No independent review or manual screen-reader testing has been done yet.
- Private (encrypted) mode is compiled out of public builds. Encryption does not protect against malicious script in the same page.

## Evidence
`tests/e2e/consumer.e2e.mjs`, `travel.e2e.mjs`, `delegation.e2e.mjs`, `runtime.e2e.mjs`, `browsers.e2e.mjs`, and the files in `evidence/results/`. Screenshots of the consumer pages, light and dark at 1440 and 390 px: `evidence/screenshots/consumer/`.

## Licensing and attribution
Original code is Apache-2.0. Third-party notices, including the vendored organizer runtime and the OFL fonts, are in `THIRD_PARTY_NOTICES.md`.
