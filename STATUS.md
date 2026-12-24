# Status

What is verified, what is not, and what is needed to close each gap. "Verified" means a script in this repo ran and passed; the result file is named.

## Verified
| Area | Evidence |
|---|---|
| Policy engine, delegation, revocation, receipts, persistence (79 SDK tests) | `npm test` |
| ConsentBench, 160 of 160 cases; 8 deliberately broken engines caught | `evidence/results/consentbench-results.json`, `consentbench-mutation-check.json` |
| Organizer `check_site.mjs` Stage 1 on the release build of the main site and on all four peer sites, locally (S2 HTTPS is a warning because local) | `evidence/interop/check_site-main-release-build-with-page-check.txt`, `check_site-peer-*-with-page-check.txt` |
| Organizer `check_partner.mjs` for all six networks, locally | `evidence/interop/public-rehearsal/` |
| Consumer workspace flows | `evidence/results/consumer-e2e.json` |
| Travel scenario: separate destinations, prohibited request refused, limited delegation, expiry, revocation, session end | `evidence/results/travel-e2e.json` |
| Persistence across reload; encrypted private mode (local, opt-in build) | `persistence-e2e.json`, `private-mode-e2e.json` |
| No vault value in requests to peers or the model provider, storage, console or URLs (with the scripted provider) | `privacy-audit-e2e.json`, `travel-e2e.json` |
| Automated accessibility: axe on 20 routes, light and dark, 1440 and 390 px; reflow at 320 px and 200 % text; keyboard path and dialog focus | `a11y-e2e.json` |
| Chromium, Firefox and WebKit engines (Playwright builds) | `browsers-e2e.json` |
| SDK tarball in clean Node ESM, strict TypeScript (NodeNext, Bundler) and Vite projects; publint; attw; npm audit | `package-validation.json` |
| Release build contains no scripted provider, no test hook, no private mode | `scripts/build-deploy.mjs` checks, `public-interop-rehearsal.json` |

## Not verified
| Area | Why | What closes it |
|---|---|---|
| **Real language model** | No credentials were provided. Only the deterministic scripted provider has run; that run is labelled and stored separately (`real-model-harness-validation.json`). `real-model-e2e.json` says `skipped`. | Credentials in `.env.local`, then `tests/e2e/real-model.e2e.mjs` (docs/REAL_MODEL.md) |
| **Public HTTPS interoperability** | Nothing is deployed. Only a local rehearsal has passed. `public-interop.json` does not exist yet. | Five HTTPS origins, `scripts/build-deploy.mjs`, upload, `scripts/verify-deployment.mjs` (docs/DEPLOYMENT.md) |
| Declined consent and prompt injection on the public site | Need a model and a deployment | Both of the above, then `real-model.e2e.mjs` with `BASE` set to the public URL |
| Independent benchmark review | Needs outside reviewers | docs/INDEPENDENT_REVIEW.md |
| Manual screen-reader testing | Needs human testers | Test plan in docs/INDEPENDENT_REVIEW.md, section 3 |
| Storage and key management review | Needs a security reviewer | docs/STORAGE_ARCHITECTURE.md. Private mode stays out of public builds until then |
| Real Safari, Firefox release and mobile devices | Playwright engine builds only | Manual runs on devices |
| npm release | Waiting for the owner's approval | docs/RELEASE_CHECKLIST.md |

## Known limitations
See LIMITATIONS.md. The most important: ConsentChain cannot recall data already delivered, cannot control what a recipient does with it, protects only requests that pass through it, and does not defend against malicious script in the same page.
