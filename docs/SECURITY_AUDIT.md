# Security and accessibility audit (phase 7)

Scope: this repository at the commit that contains this file. Method: code review of every path where a vault value, a grant, a receipt or a consent decision is handled, plus automated tests in real Chrome.
This is a self-review by the authors. It is not an independent audit.

## Flows reviewed
Vault read and delivery (`core/enforcement.ts`, SDK `broker.ts`), grant issue/delegate/revoke (`engine.ts`), consent and confirmation dialogs, receipt creation and export, descriptor inspection (`lib/inspect.ts`), runtime integration (`site-actions.js`, `RuntimeMount.tsx`), storage, console output, network requests.

## Findings fixed
| # | Finding | Fix | Evidence |
|---|---|---|---|
| 1 | Disclosure actions were classified `write`, so the reference runtime never asked the visitor to confirm destination and arguments (spec 3.1) | Classified `irreversible`; the page hooks `engine.onActionConfirm`. First disclosure shows the consent review, later ones show a per-disclosure confirmation. Requests the engine will refuse show no dialog because nothing can be written | `tests/e2e/confirm.e2e.mjs` |
| 2 | Descriptor inspection followed redirects, which could contact an origin the user had not approved (spec section 5) | `redirect: "manual"`; a redirect is reported, not followed | `lib/inspect.ts` |
| 3 | The organizer's page check (P1) could not find the chat: it lived on a sub-page inside a collapsed section | Assistant mounted on the root page, booted on idle | `evidence/interop/check_site-main-with-page-check.txt` (PASS) |
| 4 | Public agent files on our own host had no CORS headers | Vite plugin for dev/preview and `public/_headers` for static hosts | `check_partner` output |
| 5 | Credential and unknown-field reasons were hidden behind other reasons | They are now the headline reason | SDK tests |
| 6 | Delegate dialog closed itself under React StrictMode (functional bug) | Removed the close-event handler | `delegation` e2e |
| 7 | Accessibility: colour contrast (runtime accent, dark agent cards, primary buttons), label-in-name mismatches, unfocusable scroll regions, horizontal overflow at 320 px and at 200% text size | CSS and markup fixes | `tests/e2e/a11y.e2e.mjs`: 0 axe violations in 36 runs, 0 overflow |
| 8 | The receipts e2e check read only visible text | Reads full DOM text so collapsed content is scanned too | `runtime.e2e.mjs` |

## Verified by test
- No sensitive or credential value appears in the full HTML of any route (including collapsed sections), browser storage, console output, or any request to a non-app origin (peers, model provider): `tests/e2e/privacy-audit.e2e.mjs`.
- Calling the registered actions directly from page script, bypassing every button, is still decided by the policy engine and discloses nothing for credential or wrong-purpose requests: same file.
- Revocation, expiry, one-time use, destination and same-origin isolation, delegation limits and unknown delivery outcomes behave as specified: ConsentLab, ConsentBench (160 cases), 8 mutation checks proving the benchmark can fail.
- A foreign site on another origin ran the published network only after a consent card, was refused for an unpublished network name and for an unreachable origin, and a declined consent stopped all contact: `tests/e2e/interop.e2e.mjs`.
- No credential-looking string in tracked files: `npm run secret-scan`.

## Open issues and accepted limits
1. Script running on the same origin can call the registered actions and read `localStorage`. It sits inside the trust boundary. The CSP limits injected script but is not a guarantee.
2. Demo mode stores synthetic values in plain `localStorage`. Real data belongs only in private mode, which is encrypted at rest, opt-in, and not yet independently reviewed (docs/STORAGE_ARCHITECTURE.md).
3. CSP `connect-src` allows any `https:` origin because bring-your-own-key inference can target any router, and `style-src` allows inline styles (React). Hosts that fix their router should tighten both.
4. Confirmation binding for consequential operations (`bindRequest`) is implemented, unit-tested and benchmarked (K-confirmation) but no UI flow in this demo uses a consequential operation.
5. Receipts are now persisted (IndexedDB). Hash links detect accidental edits only; a profile-level rollback to an older valid copy is not detected.
6. The per-session request budget is 120 in this app; the reference runtime applies its own limits on top.
7. A `sly_data` allow list in the reference runtime is per agent, not per destination. This project avoids the issue by passing no private context between networks (values travel only through destination-bound actions).

## Not verified
- Behavior with a real language model (no credentials configured; `tests/e2e/real-model.e2e.mjs` is written and skips).
- A public HTTPS deployment, and cross-site execution against it. Interop was tested across localhost origins and ports only.
- Screen-reader behavior (VoiceOver, NVDA, TalkBack). Only automated axe rules and scripted keyboard checks ran.
- Browsers other than Chrome. Real touch devices.
- Independent expectation review of ConsentBench.
