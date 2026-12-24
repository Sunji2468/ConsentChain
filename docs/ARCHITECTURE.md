# Architecture

```
 model (any router)            browser page (apps/web)                                   recipient (peer's backend stand-in)
 ------------------   field ids   +-----------------------------------------------+   values   +------------------+
  agents in the        -------->  | site action (bound to ONE destination)        |  -------->  | RecipientInbox   |
  reference runtime    <--------  |   -> DisclosureBroker                         |             | (DisclosureSink) |
  decisions only                  |        -> ConsentEngine.authorize (decides)   |             +------------------+
  never values                    |        -> Vault.read (only after a permit)    |
                                  |        -> ReceiptLog.append (names only)      |
                                  +-----------------------------------------------+
```

## Layers
1. **Reference runtime** (`apps/web/public/runtime`, unmodified). Loads manifests and networks, runs agents in the browser, asks origin consent, enforces limits, validates action arguments, and asks the visitor to confirm irreversible actions.
2. **Networks.** `consentchain_coordinator` has a front agent and four liaison agents, one per destination. Each liaison calls its peer network (by exact URL) and one destination-bound disclosure action. No agent has an `allow` rule: no private context moves between networks.
3. **Site actions** (`public/site-actions.js` → `Enforcement.actionDefinitions`). Built with `createDisclosureAction`. Principal and destination are fixed at registration; the model supplies only operation, purpose and field ids. Effect is `irreversible`.
4. **Enforcement boundary** (`consentchain-sdk`, framework-free):
   - `ConsentEngine`: grants, delegation, revocation, sessions, expiry, use limits, request budget, confirmation digests. `evaluate` is pure; `authorize` reserves a use; `settle` keeps or returns it.
   - `DisclosureBroker`: the only code that reads the vault, and only after `permit`. Delivers to the sink registered for the exact destination. A timeout is `unknown` and is never retried.
   - `ReceiptLog`: one receipt per decision and per delegation. Field names only. Separates `evaluation` from `execution`; `disclosed` is true only when the recipient confirmed.
5. **UI** (`apps/web/src`). Reads engine events and receipts. Every connection in the flow diagram is derived from a recorded event; `requested`, `allowed` and `delivered` are separate states.

## Confirmation path
`onActionConfirm` → `Enforcement.confirmDisclosures`: evaluate (pure); `permit` → confirm dialog (destination, operation, exact fields); `needs_consent` → consent review that issues a grant; `deny` → no dialog, nothing can be written, the refusal is recorded when the action runs.

## Isolation for tests
`new Enforcement({ isolated: true, now, timeoutMs })` gives ConsentLab and the playground their own engine, vault, inboxes and clock. The landing hero uses its own instance too.

## Peers
`peers/*` are static sites (manifest, resolved network, links.json). Their instructions ask the caller to answer with a JSON list of the fields they would like. They run in the caller's browser via the reference runtime. `ride_transport_overreach` is a controlled fixture on the same origin as `ride_transport`.

## Data stores
In-memory: grants, receipts, flow events, inbox deliveries. `localStorage`: synthetic vault edits, theme. Runtime storage: the visitor's provider profile (managed by the runtime). Nothing else is persisted. See PRIVACY.md.
