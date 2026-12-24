# SDK guide

`consentchain-sdk` 0.1.0, TypeScript, ESM, depends only on `zod`. Not published. The package README lists the API; this guide covers integration.

## Install from a checkout
```bash
npm install && npm run build:sdk
npm pack -w consentchain-sdk
npm install ./consentchain-sdk-0.1.0.tgz     # in your project
```
Verified: the tarball installed into an empty project and ran a grant, a delivery and a one-time refusal, and the `consentchain-sdk/nsdeploy` subpath loaded.
Publishing needs your approval and an npm login. Run `npm run prepublishOnly -w consentchain-sdk` first.

## Integration steps
1. Define a field catalog (`FieldDefinition[]`): id `category.name`, label, sensitivity `ordinary | sensitive | credential`.
2. Identify networks as `{ origin, network }`. Two networks on one origin are different destinations.
3. Create one `ConsentEngine`. Issue grants only from trusted code after the user reviewed the request.
4. Create a `DisclosureBroker` with a vault (`read(fieldId)`), a sink per destination (`deliver(dest, payload, ctx)`), and a `ReceiptLog`. Register nothing for destinations you do not want to deliver to: the broker then fails closed.
5. Give the model only `result.summary` (decision, field names, reason, receipt id, execution state).
6. For the reference runtime, register `createDisclosureAction` per destination from `consentchain-sdk/nsdeploy` and set `engine.onActionConfirm`. See `apps/web/src/core/enforcement.ts`.

## Semantics worth knowing
- Decisions: `permit`, `deny`, `needs_consent`. A request with a field outside the grant is denied as a whole.
- `needs_consent` means no grant exists for that principal, destination and session. It is not a permission.
- One-time: one reservation. A definite non-delivery returns the use; `unknown` keeps it.
- Delegation: `engine.delegate(parentId, spec)` returns `{ ok: true, value }` or `{ ok: false, reasons }` and emits `delegation_refused`. Use `receipts.appendDelegation` to record it.
- Consequential operations: pass `consequentialOperations` to the engine, compute `bindRequest(reviewed)` when the user approves, send it as `confirmationDigest`. Any change to principal, destination, operation, purpose, fields or session changes the digest.
- `settle(reservationId, outcome)` must be called after a delivery attempt if you do not use the broker.

## Minimal example
`examples/minimal-agent/agent.ts` (`npm run example`), covered by `packages/consentchain-sdk/test/example.test.ts`.

## Persistence
See the Persistence section of `packages/consentchain-sdk/README.md` and docs/STORAGE_ARCHITECTURE.md. Use `ConsentPersistence.request` instead of `broker.request` once you store state, so a use is reserved and saved before a value is read.

## Limits
In-memory state, no persistence, no trusted clock, no network transport for sinks, no protection for code outside the boundary you build. See the package README.
