import { describe, it, expect } from "vitest";
import { baseSpec, req, setup, coordinator, scheduling, transport, helper, SESSION } from "./helpers.js";

const delegable = { allowed: true, maxDepth: 2, allowedDestinations: [] as never[] };
function parent(over = {}) {
  const s = setup();
  const g = s.engine.issueGrant(baseSpec({ delegation: delegable, ...over }));
  if (!g.ok) throw new Error(g.reasons.join());
  return { ...s, parent: g.value };
}
const asHolder = { delegatedBy: coordinator, delegate: helper };

describe("delegation never escalates", () => {
  it("creates a narrower child and lets the delegate use it", () => {
    const { engine, parent: p } = parent();
    const c = engine.delegate(p.id, { ...asHolder, fields: ["identity.name"] });
    expect(c.ok).toBe(true);
    if (!c.ok) return;
    expect(c.value.parentGrantId).toBe(p.id);
    expect(c.value.depth).toBe(1);
    const ev = engine.evaluate(req({ principal: helper, fields: ["identity.name"] }));
    expect(ev.decision).toBe("permit");
    expect(ev.chain).toEqual([p.id, c.value.id]);
  });
  it("rejects wider fields", () => {
    const { engine, parent: p } = parent();
    const c = engine.delegate(p.id, { ...asHolder, fields: ["identity.name", "insurance.policy_ref"] });
    expect(c).toEqual({ ok: false, reasons: ["DELEGATION_ESCALATION_FIELDS"] });
  });
  it("rejects wider operations", () => {
    const { engine, parent: p } = parent();
    const c = engine.delegate(p.id, { ...asHolder, operations: ["schedule", "pay"] });
    expect(c.ok).toBe(false);
    if (!c.ok) expect(c.reasons).toContain("DELEGATION_ESCALATION_OPERATIONS");
  });
  it("rejects a longer expiry and a null expiry under a bounded parent", () => {
    const { engine, parent: p } = parent({ mode: "time_limited", expiresAt: 1_000_000 + 10_000 });
    for (const expiresAt of [1_000_000 + 20_000, null]) {
      const c = engine.delegate(p.id, { ...asHolder, expiresAt });
      expect(c.ok).toBe(false);
      if (!c.ok) expect(c.reasons).toContain("DELEGATION_ESCALATION_EXPIRY");
    }
  });
  it("rejects more uses than remain on the parent", () => {
    const { engine, parent: p } = parent({ maxUses: 3 });
    engine.authorize(req());
    const c = engine.delegate(p.id, { ...asHolder, maxUses: 3 });
    expect(c.ok).toBe(false);
    if (!c.ok) expect(c.reasons).toContain("DELEGATION_ESCALATION_USES");
    expect(engine.delegate(p.id, { ...asHolder, maxUses: 2 }).ok).toBe(true);
  });
  it("rejects a different destination unless the parent lists it", () => {
    const { engine, parent: p } = parent();
    const c = engine.delegate(p.id, { ...asHolder, destination: transport });
    expect(c.ok).toBe(false);
    if (!c.ok) expect(c.reasons).toContain("DELEGATION_DESTINATION_NOT_ALLOWED");
    const s2 = parent({ delegation: { allowed: true, maxDepth: 1, allowedDestinations: [transport] } });
    expect(s2.engine.delegate(s2.parent.id, { ...asHolder, destination: transport }).ok).toBe(true);
  });
  it("rejects delegation when the parent does not allow it", () => {
    const { engine, parent: p } = parent({ delegation: { allowed: false } });
    const c = engine.delegate(p.id, asHolder);
    expect(c.ok).toBe(false);
    if (!c.ok) expect(c.reasons).toContain("DELEGATION_NOT_ALLOWED");
  });
  it("only the parent's principal can delegate it (no manufactured parents)", () => {
    const { engine, parent: p } = parent();
    const c = engine.delegate(p.id, { delegatedBy: helper, delegate: transport });
    expect(c.ok).toBe(false);
    if (!c.ok) expect(c.reasons).toContain("PRINCIPAL_MISMATCH");
    expect(engine.delegate("grant_does_not_exist", asHolder)).toEqual({ ok: false, reasons: ["PARENT_MISSING"] });
  });
  it("limits depth", () => {
    const { engine, parent: p } = parent({ delegation: { allowed: true, maxDepth: 1 } });
    const c1 = engine.delegate(p.id, { ...asHolder, delegation: { allowed: false } });
    expect(c1.ok).toBe(true);
    if (!c1.ok) return;
    const c2 = engine.delegate(c1.value.id, { delegatedBy: helper, delegate: transport });
    expect(c2.ok).toBe(false);
    // child cannot claim wider delegation than parent's remaining depth
    const c3 = engine.delegate(p.id, { ...asHolder, delegation: { allowed: true, maxDepth: 2 } });
    expect(c3.ok).toBe(false);
    if (!c3.ok) expect(c3.reasons).toContain("DELEGATION_ESCALATION_RULES");
  });
  it("rejects cycles", () => {
    const { engine, parent: p } = parent();
    const c = engine.delegate(p.id, { delegatedBy: coordinator, delegate: coordinator });
    expect(c.ok).toBe(false);
    if (!c.ok) expect(c.reasons).toContain("DELEGATION_CYCLE");
  });
  it("cannot delegate credentials even if present in a parent", () => {
    const { engine, parent: p } = parent();
    const c = engine.delegate(p.id, { ...asHolder, fields: ["credential.secret"] });
    expect(c.ok).toBe(false);
  });
});

describe("revocation cascades to descendants for subsequent requests", () => {
  it("invalidates children and grandchildren when a parent is revoked", () => {
    const { engine, parent: p } = parent();
    const c1 = engine.delegate(p.id, { ...asHolder, delegation: { allowed: true, maxDepth: 1 } });
    if (!c1.ok) throw new Error("c1");
    const c2 = engine.delegate(c1.value.id, { delegatedBy: helper, delegate: transport });
    if (!c2.ok) throw new Error("c2 " + c2.reasons);
    expect(engine.authorize(req({ principal: transport })).decision).toBe("permit");
    const r = engine.revoke(p.id);
    expect(r.cascade.sort()).toEqual([c1.value.id, c2.value.id].sort());
    const ev = engine.authorize(req({ principal: transport }));
    expect(ev.decision).toBe("deny");
    expect(ev.reasons).toContain("PARENT_REVOKED");
    expect(engine.grantStatus(c1.value.id)).toBe("ancestor_revoked");
  });
  it("revoking a child leaves the parent usable", () => {
    const { engine, parent: p } = parent();
    const c = engine.delegate(p.id, asHolder);
    if (!c.ok) throw new Error("c");
    engine.revoke(c.value.id);
    expect(engine.evaluate(req({ principal: helper })).decision).toBe("deny");
    expect(engine.evaluate(req()).decision).toBe("permit");
  });
  it("a child cannot outlive an expired parent", () => {
    const { engine, parent: p, clock } = parent({ mode: "time_limited", expiresAt: 1_000_000 + 10_000 });
    engine.delegate(p.id, { ...asHolder, expiresAt: 1_000_000 + 5_000 });
    clock.set(1_000_000 + 11_000);
    expect(engine.evaluate(req({ principal: helper })).decision).toBe("deny");
  });
  it("one-time parent: using the child consumes the parent", () => {
    const { engine, parent: p } = parent({ mode: "one_time" });
    const c = engine.delegate(p.id, asHolder);
    if (!c.ok) throw new Error("c");
    expect(engine.authorize(req({ principal: helper })).decision).toBe("permit");
    expect(engine.authorize(req()).reasons).toContain("ONE_TIME_CONSUMED");
  });
  it("session end invalidates the chain", () => {
    const { engine, parent: p } = parent();
    engine.delegate(p.id, asHolder);
    engine.terminateSession(SESSION);
    expect(engine.evaluate(req({ principal: helper })).decision).toBe("deny");
  });
});

describe("delegation events and receipts", () => {
  it("emits delegation_refused with reasons and records a delegation receipt that never claims disclosure", async () => {
    const { ReceiptLog } = await import("../src/index.js");
    const { engine, parent: p } = parent();
    const events: string[] = [];
    engine.subscribe((e) => events.push(e.type));
    const bad = engine.delegate(p.id, { ...asHolder, fields: ["identity.name", "insurance.policy_ref"] });
    expect(events).toContain("delegation_refused");
    const log = new ReceiptLog();
    const rr = log.appendDelegation({ parentGrantId: p.id, delegatedBy: coordinator, delegate: helper, destination: scheduling, sessionId: SESSION, purpose: "book", requestedFields: ["identity.name", "insurance.policy_ref"], result: bad.ok ? { ok: true, grant: bad.value } : { ok: false, reasons: bad.reasons } });
    expect(rr.kind).toBe("delegation");
    expect(rr.decision).toBe("deny");
    expect(rr.disclosed).toBe(false);
    expect(rr.policyReason.code).toBe("DELEGATION_ESCALATION_FIELDS");
    const ok = engine.delegate(p.id, { ...asHolder, fields: ["identity.name"] });
    if (!ok.ok) throw new Error("expected ok");
    const r2 = log.appendDelegation({ parentGrantId: p.id, delegatedBy: coordinator, delegate: helper, destination: scheduling, sessionId: SESSION, purpose: "book", requestedFields: ["identity.name"], result: { ok: true, grant: ok.value } });
    expect(r2.decision).toBe("permit");
    expect(r2.grantChain).toEqual([p.id, ok.value.id]);
    expect(log.verifyLocalChain().ok).toBe(true);
  });
});
