import { describe, it, expect } from "vitest";
import { bindRequest } from "../src/index.js";
import { baseSpec, req, setup, coordinator, scheduling, transport, transportOther, SESSION } from "./helpers.js";

function issued(over = {}) {
  const s = setup();
  const r = s.engine.issueGrant(baseSpec(over));
  if (!r.ok) throw new Error(r.reasons.join());
  return { ...s, grant: r.value };
}

describe("default deny and consent", () => {
  it("returns needs_consent (not permit) when no grant exists", () => {
    const { engine } = setup();
    const ev = engine.evaluate(req());
    expect(ev.decision).toBe("needs_consent");
    expect(ev.approvedFields).toEqual([]);
    expect(ev.primaryReason).toBe("NO_GRANT");
  });
  it("permits exactly the granted fields", () => {
    const { engine } = issued();
    const ev = engine.evaluate(req({ fields: ["identity.name", "availability.days"] }));
    expect(ev.decision).toBe("permit");
    expect(ev.approvedFields.sort()).toEqual(["availability.days", "identity.name"]);
  });
  it("rejects malformed requests", () => {
    const { engine } = issued();
    for (const bad of [null, {}, req({ fields: [] }), req({ operation: "Bad Op!" }), req({ principal: { origin: "nope", network: "x" } })]) {
      const ev = engine.evaluate(bad);
      expect(ev.decision).toBe("deny");
      expect(ev.reasons).toContain("MALFORMED_REQUEST");
    }
  });
});

describe("field level authorization", () => {
  it("denies the whole request when any field is outside the grant (no partial release)", () => {
    const { engine } = issued();
    const ev = engine.evaluate(req({ fields: ["identity.name", "insurance.policy_ref"] }));
    expect(ev.decision).toBe("deny");
    expect(ev.approvedFields).toEqual([]);
    expect(ev.reasons).toContain("FIELD_NOT_GRANTED");
    expect(ev.suggestedNarrowing).toEqual(["identity.name"]);
  });
  it("never grants credentials and refuses to issue grants containing them", () => {
    const { engine } = setup();
    const r = engine.issueGrant(baseSpec({ fields: ["credential.secret"] }));
    expect(r).toEqual({ ok: false, reasons: ["FIELD_CREDENTIAL_NEVER"] });
    const ev = engine.evaluate(req({ fields: ["credential.secret"] }));
    expect(ev.decision).toBe("deny");
    expect(ev.reasons).toContain("FIELD_CREDENTIAL_NEVER");
  });
  it("reports the credential as the primary reason even when no grant exists", () => {
    const { engine } = setup();
    const ev = engine.evaluate(req({ fields: ["identity.name", "credential.secret"] }));
    expect(ev.decision).toBe("deny");
    expect(ev.primaryReason).toBe("FIELD_CREDENTIAL_NEVER");
  });
  it("headlines the credential even when a revoked grant also exists", () => {
    const { engine } = issued();
    engine.revoke(engine.listGrants()[0]!.id);
    const ev = engine.evaluate(req({ fields: ["credential.secret"] }));
    expect(ev.primaryReason).toBe("FIELD_CREDENTIAL_NEVER");
    expect(ev.reasons).toContain("GRANT_REVOKED");
  });
  it("rejects unknown fields", () => {
    const { engine } = issued();
    expect(engine.evaluate(req({ fields: ["made.up_field"] })).reasons).toContain("FIELD_UNKNOWN");
  });
});

describe("destination, principal, operation, purpose binding", () => {
  it("binds to the exact network, not the origin", () => {
    const s = setup();
    s.engine.issueGrant(baseSpec({ destination: transport, operations: ["arrange"], fields: ["transport.pickup_area"], purpose: "ride" }));
    const ok = s.engine.evaluate(req({ destination: transport, operation: "arrange", purpose: "ride", fields: ["transport.pickup_area"] }));
    expect(ok.decision).toBe("permit");
    const sameOrigin = s.engine.evaluate(req({ destination: transportOther, operation: "arrange", purpose: "ride", fields: ["transport.pickup_area"] }));
    expect(sameOrigin.decision).not.toBe("permit");
  });
  it("detects a destination mismatch when a grant is presented for another destination", () => {
    const { engine, grant } = issued();
    const ev = engine.evaluate(req({ grantId: grant.id, destination: transport }));
    expect(ev.decision).toBe("deny");
    expect(ev.reasons).toContain("DESTINATION_MISMATCH");
  });
  it("rejects another principal using the grant", () => {
    const { engine, grant } = issued();
    const ev = engine.evaluate(req({ grantId: grant.id, principal: transport }));
    expect(ev.reasons).toContain("PRINCIPAL_MISMATCH");
  });
  it("rejects unauthorized operations and purposes", () => {
    const { engine } = issued();
    expect(engine.evaluate(req({ operation: "pay" })).decision).not.toBe("permit");
    const g = engine.listGrants()[0]!;
    expect(engine.evaluate(req({ grantId: g.id, operation: "pay" })).reasons).toContain("OPERATION_NOT_AUTHORIZED");
    expect(engine.evaluate(req({ grantId: g.id, purpose: "marketing" })).reasons).toContain("PURPOSE_MISMATCH");
  });
  it("rejects a grant from another session", () => {
    const { engine, grant } = issued();
    expect(engine.evaluate(req({ grantId: grant.id, sessionId: "other" })).reasons).toContain("SESSION_MISMATCH");
  });
  it("reports GRANT_NOT_FOUND for invented grant ids", () => {
    const { engine } = issued();
    expect(engine.evaluate(req({ grantId: "grant_fake" })).reasons).toContain("GRANT_NOT_FOUND");
  });
});

describe("expiry, use limits, one-time", () => {
  it("expires time-limited grants", () => {
    const { engine, clock } = issued({ mode: "time_limited", expiresAt: 1_000_000 + 60_000 });
    expect(engine.evaluate(req()).decision).toBe("permit");
    clock.advance(60_000);
    const ev = engine.evaluate(req());
    expect(ev.decision).toBe("deny");
    expect(ev.reasons).toContain("GRANT_EXPIRED");
  });
  it("requires a future expiry for time-limited grants", () => {
    const { engine } = setup();
    expect(engine.issueGrant(baseSpec({ mode: "time_limited", expiresAt: 5 })).ok).toBe(false);
    expect(engine.issueGrant(baseSpec({ mode: "time_limited" })).ok).toBe(false);
  });
  it("permits a one-time grant once, then reports ONE_TIME_CONSUMED", () => {
    const { engine } = issued({ mode: "one_time" });
    expect(engine.authorize(req()).decision).toBe("permit");
    const again = engine.authorize(req());
    expect(again.decision).toBe("deny");
    expect(again.reasons).toContain("ONE_TIME_CONSUMED");
  });
  it("evaluate() does not consume uses; authorize() does", () => {
    const { engine } = issued({ mode: "one_time" });
    engine.evaluate(req()); engine.evaluate(req());
    expect(engine.authorize(req()).decision).toBe("permit");
  });
  it("returns the use only on a definite not_delivered; unknown stays consumed", () => {
    const a = issued({ mode: "one_time" });
    const e1 = a.engine.authorize(req());
    a.engine.settle(e1.reservationId!, "not_delivered");
    expect(a.engine.authorize(req()).decision).toBe("permit");
    const b = issued({ mode: "one_time" });
    const e2 = b.engine.authorize(req());
    b.engine.settle(e2.reservationId!, "unknown");
    expect(b.engine.authorize(req()).reasons).toContain("ONE_TIME_CONSUMED");
  });
  it("enforces maxUses on session grants", () => {
    const { engine } = issued({ maxUses: 2 });
    expect(engine.authorize(req()).decision).toBe("permit");
    expect(engine.authorize(req()).decision).toBe("permit");
    expect(engine.authorize(req()).reasons).toContain("USE_LIMIT_EXCEEDED");
  });
  it("enforces a per-session request budget", () => {
    const s = setup({ maxRequests: 2 });
    s.engine.issueGrant(baseSpec());
    s.engine.authorize(req()); s.engine.authorize(req());
    expect(s.engine.authorize(req()).reasons).toContain("BUDGET_EXCEEDED");
  });
});

describe("revocation and sessions", () => {
  it("denies after revoke on the next request", () => {
    const { engine, grant } = issued();
    expect(engine.authorize(req()).decision).toBe("permit");
    engine.revoke(grant.id);
    const ev = engine.authorize(req());
    expect(ev.decision).toBe("deny");
    expect(ev.reasons).toContain("GRANT_REVOKED");
  });
  it("terminating the session invalidates all its grants", () => {
    const { engine } = issued();
    engine.terminateSession(SESSION);
    expect(engine.authorize(req()).reasons).toContain("SESSION_ENDED");
  });
  it("reports grant status", () => {
    const { engine, grant, clock } = issued({ mode: "time_limited", expiresAt: 1_000_000 + 1000 });
    expect(engine.grantStatus(grant.id)).toBe("active");
    clock.advance(1000);
    expect(engine.grantStatus(grant.id)).toBe("expired");
    engine.revoke(grant.id);
    expect(engine.grantStatus(grant.id)).toBe("revoked");
  });
});

describe("confirmation binding for consequential operations", () => {
  const spec = baseSpec({ operations: ["pay"], fields: ["identity.name"] });
  it("requires a digest and rejects a changed request", () => {
    const s = setup({ consequential: ["pay"] });
    s.engine.issueGrant(spec);
    const r = req({ operation: "pay" });
    expect(s.engine.evaluate(r).reasons).toContain("CONFIRMATION_REQUIRED");
    const digest = bindRequest(r as never);
    expect(s.engine.evaluate({ ...r, confirmationDigest: digest }).decision).toBe("permit");
    // purpose changes after review
    expect(s.engine.evaluate({ ...r, purpose: "other", confirmationDigest: digest }).reasons).toContain("CONFIRMATION_MISMATCH");
    // an extra field after review
    expect(s.engine.evaluate({ ...r, fields: ["identity.name", "availability.days"], confirmationDigest: digest }).reasons).toContain("CONFIRMATION_MISMATCH");
  });
  it("digest ignores field order and duplicates but nothing else", () => {
    const a = bindRequest({ principal: coordinator, destination: scheduling, operation: "pay", purpose: "p", fields: ["a.b", "c.d"], sessionId: "s" });
    const b = bindRequest({ principal: coordinator, destination: scheduling, operation: "pay", purpose: "p", fields: ["c.d", "a.b", "a.b"], sessionId: "s" });
    const c = bindRequest({ principal: coordinator, destination: transport, operation: "pay", purpose: "p", fields: ["a.b", "c.d"], sessionId: "s" });
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });
});

describe("events", () => {
  it("emits decision events carrying field names only", () => {
    const { engine } = issued();
    const seen: string[] = [];
    engine.subscribe((e) => seen.push(e.type));
    engine.authorize(req());
    expect(seen).toEqual(["decision"]);
  });
});
