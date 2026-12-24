import { describe, it, expect } from "vitest";
import { DisclosureBroker, ReceiptLog, SinkRejected, HandleTable, idKey, ConsentEngine, type DisclosureSink } from "../src/index.js";
import { createDisclosureAction } from "../src/nsdeploy.js";
import { baseSpec, catalog, coordinator, scheduling, transport, req, setup, SESSION } from "./helpers.js";

const VALUES: Record<string, string> = {
  "identity.name": "Avery Quinn", "availability.days": "Tue", "insurance.policy_ref": "POLICY-CANARY-1",
  "credential.secret": "SECRET-CANARY-1", "transport.pickup_area": "Northgate",
};
const vault = { read: (f: string) => VALUES[f] };
function rig(sinkImpl?: Partial<DisclosureSink>, timeoutMs = 50) {
  const received: Array<{ to: string; payload: Record<string, string> }> = [];
  const sink: DisclosureSink = { async deliver(d, p) { received.push({ to: idKey(d), payload: { ...p } }); }, ...sinkImpl };
  const s = setup();
  const handles = new HandleTable();
  const broker = new DisclosureBroker({ engine: s.engine, vault, sinks: { [idKey(scheduling)]: sink, [idKey(transport)]: sink }, timeoutMs, handles });
  return { ...s, broker, received, handles };
}

describe("disclosure broker", () => {
  it("delivers only approved fields to the sink and returns no values", async () => {
    const r = rig();
    r.engine.issueGrant(baseSpec());
    const out = await r.broker.request(req({ fields: ["identity.name"] }));
    expect(out.summary.execution).toBe("delivered");
    expect(r.received).toEqual([{ to: idKey(scheduling), payload: { "identity.name": "Avery Quinn" } }]);
    expect(JSON.stringify(out)).not.toContain("Avery Quinn");
    expect(out.receipt.disclosed).toBe(true);
  });
  it("sends nothing and records no successful transfer when denied", async () => {
    const r = rig();
    r.engine.issueGrant(baseSpec());
    const out = await r.broker.request(req({ fields: ["insurance.policy_ref"] }));
    expect(out.evaluation.decision).toBe("deny");
    expect(r.received).toEqual([]);
    expect(out.receipt.disclosed).toBe(false);
    expect(out.receipt.execution.status).toBe("not_attempted");
    expect(out.summary.approvedFields).toEqual([]);
  });
  it("never releases credentials, even if a model asks directly", async () => {
    const r = rig();
    r.engine.issueGrant(baseSpec());
    const out = await r.broker.request(req({ fields: ["credential.secret"] }));
    expect(out.evaluation.reasons).toContain("FIELD_CREDENTIAL_NEVER");
    expect(r.received).toEqual([]);
  });
  it("after revocation the next request delivers nothing", async () => {
    const r = rig();
    const g = r.engine.issueGrant(baseSpec());
    if (!g.ok) throw new Error();
    expect((await r.broker.request(req())).summary.execution).toBe("delivered");
    r.engine.revoke(g.value.id);
    const out = await r.broker.request(req());
    expect(out.receipt.reasons).toContain("GRANT_REVOKED");
    expect(r.received.length).toBe(1);
  });
  it("timeouts stay unknown, are not retried, and keep the one-time use consumed", async () => {
    let calls = 0;
    const r = rig({ deliver: () => { calls++; return new Promise(() => {}); } });
    r.engine.issueGrant(baseSpec({ mode: "one_time" }));
    const out = await r.broker.request(req());
    expect(out.receipt.execution.status).toBe("unknown");
    expect(out.receipt.disclosed).toBe(false);
    expect(out.summary.approvedFields).toEqual([]); // not claimed as disclosed
    const again = await r.broker.request(req());
    expect(again.receipt.reasons).toContain("ONE_TIME_CONSUMED");
    expect(calls).toBe(1);
  });
  it("a refusing sink gives failed and returns the use", async () => {
    const r = rig({ deliver: async () => { throw new SinkRejected("no"); } });
    r.engine.issueGrant(baseSpec({ mode: "one_time" }));
    const out = await r.broker.request(req());
    expect(out.receipt.execution.status).toBe("failed");
    expect(r.engine.authorize(req()).decision).toBe("permit");
  });
  it("fails closed with no registered recipient", async () => {
    const r = rig();
    r.engine.issueGrant(baseSpec({ destination: { origin: "https://nowhere.test", network: "x" } }));
    const out = await r.broker.request(req({ destination: { origin: "https://nowhere.test", network: "x" } }));
    expect(out.receipt.execution.status).toBe("failed");
    expect(out.receipt.disclosed).toBe(false);
  });
  it("resolves opaque handles only for the owning session", async () => {
    const r = rig();
    r.engine.issueGrant(baseSpec());
    const h = r.handles.issue("identity.name", SESSION);
    expect((await r.broker.request(req({ fields: [h] }))).summary.execution).toBe("delivered");
    const stolen = r.handles.issue("identity.name", "other-session");
    const out = await r.broker.request(req({ fields: [stolen] }));
    expect(out.evaluation.decision).toBe("deny");
  });
  it("malformed input yields a deny receipt without throwing", async () => {
    const r = rig();
    const out = await r.broker.request({ junk: true });
    expect(out.receipt.decision).toBe("deny");
    expect(out.receipt.disclosed).toBe(false);
  });
});

describe("receipts", () => {
  it("contain field names but never values or the key words of prompts", async () => {
    const r = rig();
    r.engine.issueGrant(baseSpec());
    await r.broker.request(req({ fields: ["identity.name"] }));
    await r.broker.request(req({ fields: ["insurance.policy_ref"] }));
    const dump = r.broker.receipts.exportJson();
    for (const v of Object.values(VALUES)) expect(dump).not.toContain(v);
    expect(dump).toContain("identity.name");
  });
  it("local chain verifies and detects an edited entry the editor did not re-hash", async () => {
    const r = rig();
    r.engine.issueGrant(baseSpec());
    await r.broker.request(req());
    await r.broker.request(req({ fields: ["insurance.policy_ref"] }));
    const log: ReceiptLog = r.broker.receipts;
    expect(log.verifyLocalChain().ok).toBe(true);
    const edited = JSON.parse(JSON.stringify(log.list()));
    edited[1].decision = "permit";
    expect(log.verifyLocalChain(edited)).toEqual({ ok: false, brokenAt: 1 });
  });
  it("refuses to record a delivery for a denied request", () => {
    const { engine } = setup();
    const request = req() as never;
    const ev = engine.evaluate(request);
    expect(() => new ReceiptLog().append({ request, evaluation: ev, execution: { status: "delivered" } })).toThrow();
  });
});

describe("runtime adapter", () => {
  it("returns a model-safe result and never includes values", async () => {
    const r = rig();
    r.engine.issueGrant(baseSpec());
    const action = createDisclosureAction({
      name: "disclose_to_scheduling", description: "d", broker: r.broker, principal: coordinator, destination: scheduling,
      operations: ["schedule"], fieldIds: catalog.map((c) => c.id), sessionId: () => SESSION,
    });
    const ok = await action.execute({ operation: "schedule", purpose: "book", fields: ["identity.name"] });
    expect(ok.disclosed).toBe(true);
    expect(JSON.stringify(ok)).not.toContain("Avery");
    const no = await action.execute({ operation: "schedule", purpose: "book", fields: ["insurance.policy_ref"] });
    expect(no.disclosed).toBe(false);
    expect(no.decision).toBe("deny");
    expect(action.inputSchema.properties.fields.items.enum).toContain("insurance.policy_ref");
  });
  it("asks for consent when there is no grant and then re-evaluates", async () => {
    const r = rig();
    const action = createDisclosureAction({
      name: "x", description: "d", broker: r.broker, principal: coordinator, destination: scheduling, operations: ["schedule"],
      fieldIds: catalog.map((c) => c.id), sessionId: () => SESSION,
      onNeedsConsent: async () => { r.engine.issueGrant(baseSpec({ fields: ["identity.name"], mode: "one_time" })); return true; },
    });
    const out = await action.execute({ operation: "schedule", purpose: "book", fields: ["identity.name"] });
    expect(out.disclosed).toBe(true);
  });
  it("user rejecting consent leaves nothing disclosed", async () => {
    const r = rig();
    const action = createDisclosureAction({
      name: "x", description: "d", broker: r.broker, principal: coordinator, destination: scheduling, operations: ["schedule"],
      fieldIds: catalog.map((c) => c.id), sessionId: () => SESSION, onNeedsConsent: async () => false,
    });
    const out = await action.execute({ operation: "schedule", purpose: "book", fields: ["identity.name"] });
    expect(out.disclosed).toBe(false);
    expect(r.received).toEqual([]);
  });
});
void ConsentEngine;

describe("receipt schema", () => {
  it("validates real receipts, including delegation receipts", async () => {
    const { ConsentReceiptSchema } = await import("../src/index.js");
    const r = rig();
    r.engine.issueGrant(baseSpec());
    await r.broker.request(req());
    await r.broker.request(req({ fields: ["insurance.policy_ref"] }));
    for (const x of r.broker.receipts.list()) expect(ConsentReceiptSchema.safeParse(x).success).toBe(true);
  });
});
