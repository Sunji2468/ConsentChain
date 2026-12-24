# consentchain-sdk

Deterministic, field-level consent for AI agent networks. A model proposes a request; this code decides; the user owns the grants.
It extends the Open Agentic Web reference runtime's consent, private-context and origin protections. It does not replace them and defines no new wire protocol.

Status: **0.1.0, not published to npm.** Install from a checkout:

```bash
npm run build:sdk && npm pack -w consentchain-sdk   # produces consentchain-sdk-0.1.0.tgz
npm install ./consentchain-sdk-0.1.0.tgz
```

## Minimal use

```ts
import { ConsentEngine, DisclosureBroker, ReceiptLog, idKey } from "consentchain-sdk";

const engine = new ConsentEngine({ catalog: [{ id: "identity.name", label: "Name", category: "Identity", sensitivity: "ordinary" }] });
const me = { origin: "https://assistant.example", network: "assistant" };
const desk = { origin: "https://desk.example", network: "scheduling" };

engine.issueGrant({ principal: me, destination: desk, operations: ["book"], purpose: "Book a slot", fields: ["identity.name"], mode: "session", sessionId: "s1" });

const broker = new DisclosureBroker({
  engine, vault: { read: (f) => ({ "identity.name": "Avery Quinn" })[f] },
  sinks: { [idKey(desk)]: { async deliver(dest, payload) { /* send to the recipient; throw on refusal */ } } },
  receipts: new ReceiptLog(),
});
const r = await broker.request({ requestId: "r1", principal: me, destination: desk, operation: "book", purpose: "Book a slot", fields: ["identity.name"], sessionId: "s1" });
// r.summary is safe to show a model: decision, field names, reason, receipt id. It never contains values.
```

## API

| Export | Purpose |
|---|---|
| `ConsentEngine` | Holds grants. `issueGrant`, `delegate`, `revoke`, `terminateSession`, `evaluate` (pure), `authorize` (reserves a use), `settle`, `grantStatus`, `listGrants`, `subscribe` |
| `DisclosureBroker` | `request(raw)`: authorize, read the vault only after a permit, deliver to the sink registered for the exact destination, record a receipt. Timeouts give `unknown` and are never retried |
| `ReceiptLog` | `append`, `appendDelegation`, `list`, `exportJson`, `readableReport`, `verifyLocalChain`. Receipts hold field names, never values |
| `bindRequest` | Digest of the exact reviewed request, for consequential operations |
| `HandleTable` | Opaque field handles scoped to a session |
| `ConsentReceiptSchema`, `Grant`, `ConsentRequest`, `NetworkIdentity` | zod schemas |
| `consentchain-sdk/nsdeploy` | `createDisclosureAction` for the reference runtime's site actions, `allowBlockFor` for `allow.to_downstream.sly_data` |

Decisions: `permit`, `deny`, `needs_consent`. Only `permit` releases anything, and only the whole request: there is no partial release. Reason codes are listed in `REASONS`.

## Guarantees and limits
- Enforced in code at the point where values are read. UI state does not matter.
- Grants bind to origin AND network name, one operation set, one purpose label, an exact field list, expiry and use limits.
- A delegated grant can never exceed its parent in fields, destination, operations, expiry, uses or delegation rights, and falls when any ancestor is revoked, expires or its session ends.
- Credential-class fields are never grantable, requestable or delegable.
- It cannot recall data already delivered. Purpose labels are checked constraints, not proof of recipient behavior.
- It protects only requests that pass through the enforcement boundary you build with it. Same-origin malicious script, a compromised browser or agents outside the boundary are out of scope.
- Local receipt hash links expose accidental edits only. They are not an independent audit record.
- State is in memory. Persistence, multi-tab coordination and a trusted clock are the integrator's job.
