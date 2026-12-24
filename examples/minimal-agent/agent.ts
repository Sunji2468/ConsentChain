/**
 * A minimal third-party agent using only the public consentchain-sdk API.
 * It plays an assistant that asks a scheduling service for a name, tries to overreach, loses its grant, and tries to widen a delegation.
 * Run: npm run example   (or import `run` in a test)
 */
import { ConsentEngine, DisclosureBroker, ReceiptLog, idKey, type DisclosureSink, type FieldDefinition } from "consentchain-sdk";

const catalog: FieldDefinition[] = [
  { id: "identity.name", label: "Name", category: "Identity", sensitivity: "ordinary" },
  { id: "insurance.policy_ref", label: "Policy reference", category: "Insurance", sensitivity: "sensitive" },
  { id: "credential.password", label: "Password", category: "Credentials", sensitivity: "credential" },
];
const assistant = { origin: "https://assistant.example", network: "assistant" };
const helper = { origin: "https://assistant.example", network: "helper" };
const desk = { origin: "https://desk.example", network: "scheduling" };
const VALUES: Record<string, string> = { "identity.name": "Avery Quinn", "insurance.policy_ref": "POL-0001", "credential.password": "never-released" };

export async function run() {
  const received: string[] = [];
  const sink: DisclosureSink = { async deliver(_dest, payload) { received.push(...Object.keys(payload)); } };
  const engine = new ConsentEngine({ catalog });
  const broker = new DisclosureBroker({ engine, vault: { read: (f) => VALUES[f] }, sinks: { [idKey(desk)]: sink }, receipts: new ReceiptLog() });
  const base = { principal: assistant, destination: desk, operation: "book", purpose: "Book a slot", sessionId: "s1" };
  let n = 0;
  const ask = (fields: string[], extra: object = {}) => broker.request({ ...base, requestId: `r${++n}`, fields, ...extra });

  const first = await ask(["identity.name"]);                       // no grant yet
  const grant = engine.issueGrant({ ...base, operations: ["book"], fields: ["identity.name"], mode: "session", delegation: { allowed: true, maxDepth: 1 } });
  if (!grant.ok) throw new Error(grant.reasons.join());
  const allowed = await ask(["identity.name"]);                      // permitted and delivered
  const overreach = await ask(["identity.name", "insurance.policy_ref"]); // denied as a whole
  const secret = await ask(["credential.password"]);                  // never released
  const wide = engine.delegate(grant.value.id, { delegatedBy: assistant, delegate: helper, fields: ["identity.name", "insurance.policy_ref"] }); // refused
  engine.revoke(grant.value.id);
  const after = await ask(["identity.name"]);                         // denied after revoke
  return {
    steps: { first: first.summary, allowed: allowed.summary, overreach: overreach.summary, secret: secret.summary, widenDelegation: wide.ok ? "created" : wide.reasons, afterRevoke: after.summary },
    receivedByRecipient: received,
    receipts: broker.receipts.list().map((r) => ({ id: r.id, decision: r.decision, disclosed: r.disclosed, reason: r.policyReason.code })),
  };
}

if (process.argv[1]?.endsWith("agent.ts")) console.log(JSON.stringify(await run(), null, 2));
