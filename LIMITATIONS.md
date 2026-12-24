# Limitations

## Not verified
- Behavior with a real language model. `tests/e2e/real-model.e2e.mjs` covers six scenarios and inspects every request body sent to the router; it skips without credentials. Its harness has run only against the scripted provider.
- A public HTTPS deployment, and cross-site execution against it. Interop and the deployment verifier were run across localhost origins only (a rehearsal).
- Screen readers, touch devices, and real Safari or Firefox releases. Accessibility testing is axe-core plus scripted keyboard and reflow checks; cross-browser testing uses Playwright engine builds.
- Independent review of ConsentBench expectations, of the storage design, and of the code.


## What the results do and do not show
- ConsentBench: 160 synthetic cases written by the engine's authors, all passing. It is not a statistical estimate of security and does not show the absence of vulnerabilities. Eight deliberately broken engines are detected, which shows the benchmark can fail on the rules it covers.
- The baseline is one mechanism of the reference runtime (its `sly_data` field filter) with an equivalent static configuration, not the whole runtime.
- Model-visible leakage is measured on tool results and, in the Chrome tests, on the messages a scripted provider received. Real model prompts were not inspected.

## Design limits
- Revocation stops future disclosure inside the enforcement boundary. It cannot recall delivered data.
- Purpose labels are checked constraints, not proof of recipient behavior.
- Only requests that pass through the boundary are protected. Same-origin script, a compromised browser or agents outside it are out of scope.
- Demo mode keeps a plain `localStorage` vault with synthetic data and unencrypted IndexedDB state. Private mode (encrypted at rest, opt-in builds only) is implemented but not independently reviewed and is off in public builds. See docs/STORAGE_ARCHITECTURE.md for what encryption does not protect (same-page script, rollback, weak passphrases) and for the absence of recovery.
- Receipt hash links detect accidental edits only.
- Grants from an earlier browser session are kept but cannot be used by a new session.
- Consequential-operation confirmation binding exists in the SDK, tests and benchmark but no demo flow uses a consequential operation.
- The scripted dev provider is a deterministic script, not a model. It is enabled only in development servers (`apps/web/.env.development`) and is compiled out of production builds.
- The SDK is unpublished. The names `consentchain-sdk` and `@consentchain/sdk` were unclaimed (HTTP 404) on 2026-12-24.
- Peers are fictional and declarative. They publish which fields they would like; delivery goes to an in-page recipient inbox that stands in for their backend.
- The reference runtime fetches `<router>/agent-manifest.json` and logs a 404 against the dev provider. Harmless.

## Test environment and tooling
- The organizer's page check (`check_site.mjs`) drives a real browser. On a loaded machine it sometimes stalled at "opening the page" for the main site and the hotel peer, then passed when run again. `scripts/verify-deployment.mjs` retries once and keeps both outputs.
- Firefox resolves `localhost` to 127.0.0.1 and Chromium to ::1. If another program listens on the same port on the other address, tests can reach the wrong site. Bind the dev server to one address (`--host 127.0.0.1`) for cross-browser runs.
- Cross-browser results are from Playwright's Chromium, Firefox and WebKit builds, not from Safari or Firefox releases on real devices.

## SDK package
- ESM only. `require()` fails with `ERR_PACKAGE_PATH_NOT_EXPORTED`. Subpath exports need `node16`, `nodenext` or `bundler` module resolution.
- Depends on zod 4. The zod 3 line carries GHSA-mrhx-c7xc-m3w5 with no 3.x fix.
- Not published to npm.
