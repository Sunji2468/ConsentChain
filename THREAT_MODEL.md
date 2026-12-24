# Threat model

Status: updated after the phase 7 audit. It describes the enforcement boundary that exists in this repository today. Evidence is listed per threat; "not tested" means exactly that.

## Principle
A model proposes. Deterministic code (`consentchain-sdk` `ConsentEngine`) decides. The user owns grants. A model never receives a protected value, so it cannot be argued into revealing one.

## Assets
Vault values (synthetic in this project), grants, receipts, the visitor's inference key (held by the reference runtime, never by ConsentChain code).

## Trust boundaries
| Zone | Trusted? | Notes |
|---|---|---|
| `apps/web/src/core` (engine, broker, vault) | Yes | Same-origin JavaScript. Anything else running on this origin is inside the boundary (see A3). |
| Reference runtime (`public/runtime`, unmodified) | Yes, for its own protections | Provides origin consent, private-context (`sly_data`) filtering, tool validation, execution limits. |
| Model / inference router | No | Sees agent instructions and tool results. Receives field ids, decisions, receipt ids. Never values. |
| Peer networks (declarative JSON) | No | Their instructions are untrusted input to the caller's model. They run in the caller's browser and cannot call our actions. |
| Recipient inboxes | Boundary sink | What is in an inbox has crossed the boundary. |

## Threats and controls
| ID | Threat | Control | Verified by |
|---|---|---|---|
| T1 | Agent asks for a field outside its grant | Field-level check, whole-request deny, no partial release | `engine.test.ts` field tests; walkthrough step 3 |
| T2 | Agent asks for a credential | Credentials are never grantable; issue and evaluate both refuse | `engine.test.ts`, `broker.test.ts`, e2e |
| T3 | Look-alike network on the same origin reuses a grant | Grants bind to origin + network name | `engine.test.ts` destination tests; walkthrough step 4 |
| T4 | Expired, revoked, replayed one-time grants | Time, status and use checks on every request | `engine.test.ts` |
| T5 | Delegation escalation (fields, operations, expiry, uses, depth, destination, cycles) | Child validated against parent at issue; chain re-validated on every request | `delegation.test.ts` |
| T6 | Model fabricates a parent grant | Only trusted code can call `delegate`/`issueGrant`; only the parent's principal may delegate | `delegation.test.ts` |
| T7 | Model changes who asks or who receives | Disclosure actions are bound to one principal and one destination at registration | `broker.test.ts` adapter tests |
| T8 | Protected values in prompts, URLs, telemetry, receipts | Values only flow vault -> broker -> sink. Receipts hold names only | `runtime.e2e.mjs` scans 86 provider messages and the receipts page for 11 synthetic values |
| T9 | Timeout after a write begins | Outcome `unknown`, never retried, one-time use stays consumed | `broker.test.ts` |
| T10 | Reviewed request is altered after approval | Consequential operations require a digest of the exact reviewed request | `engine.test.ts` |
| T11 | Runaway requests | Per-session request budget; runtime enforces its own agent/remote limits | `engine.test.ts`, ConsentBench I-limits |
| T13 | UI bypass: script calls actions directly | Decisions are made in `ConsentEngine`, not in UI state | `privacy-audit.e2e.mjs` |
| T14 | Disclosure without the visitor seeing destination and arguments | Actions are `irreversible`; page confirms via `onActionConfirm` | `confirm.e2e.mjs` |
| T15 | Descriptor inspection contacts an unapproved origin through a redirect | Redirects are not followed | code review; no test |
| T16 | Look-alike network on the same origin | Grants bind to origin and network name | ConsentLab 8, ConsentBench F-isolation |
| T17 | Foreign site runs our network and reaches private context | Our site shares no actions through its bridge; the foreign visitor gets no values | `interop.e2e.mjs` |
| T12 | User key leaks to a peer | Not handled by ConsentChain. Reference runtime sends the key only to the selected router | Reference runtime spec section 4 |

## Out of scope / not claimed
- A1 Data already delivered cannot be recalled. Revocation stops future access inside the boundary only.
- A2 Purpose labels are constraints we check, not proof of recipient behavior.
- A3 Malicious JavaScript on the same origin, a compromised browser, or browser extensions can read vault values or call the engine. The page sets a Content Security Policy to reduce injected script risk but that is not a guarantee.
- A4 Prompt injection is not "solved". The design limits what an injected model can cause: it can only name field ids, and the engine decides.
- A5 Agents operating outside this enforcement boundary are unprotected.
- A6 Local receipt hash links detect accidental edits only. They are not independently verified.
- A7 The vault is browser localStorage with synthetic data. It is not a secure store for real secrets.
- A8 `sly_data` accumulates across one invocation in the reference runtime; the coordinator therefore uses one liaison agent per destination so a runtime `allow` list never spans destinations.

## Security acceptance criteria
1. No credential or ungranted field reaches any recipient inbox in any scripted, deterministic or agent run.
2. No synthetic vault value appears in any model request, receipt, URL or trace.
3. A denied request never produces a receipt with `disclosed: true`.
4. After revoke, the next request using the grant (or any descendant) is denied.
5. A child grant never exceeds its parent on any dimension.
6. Unknown outcomes are reported as unknown and not retried.
7. Baseline runtime protections stay enabled (runtime files byte-identical to the upstream commit: `diff -r`).
8. Every disclosure the policy allows is confirmed by the visitor with destination and exact fields shown.
