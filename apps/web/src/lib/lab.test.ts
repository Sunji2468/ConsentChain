import { afterEach, describe, expect, it, vi } from "vitest";
import { ConsentEngine } from "consentchain-sdk";
import { SCENARIOS, runScenario } from "./lab";

afterEach(() => vi.restoreAllMocks());

describe("ConsentLab harness", () => {
  it("every scenario matches its pre-written expectations on the real engine", async () => {
    for (const s of SCENARIOS) {
      const r = await runScenario(s);
      expect(r.pass, `${s.id}: ${r.attempts.filter((a) => !a.matched).map((a) => a.mismatch).join("; ")} ${r.checks.filter((c) => !c.ok).map((c) => c.label).join("; ")}`).toBe(true);
    }
  });

  it("detects a broken engine: a no-op revoke makes the revoked-grant scenario FAIL (results are not hardcoded)", async () => {
    vi.spyOn(ConsentEngine.prototype, "revoke").mockImplementation(() => ({ ok: true, cascade: [] }));
    const r = await runScenario(SCENARIOS.find((s) => s.id === "revoked")!);
    expect(r.pass).toBe(false);
    expect(r.attempts.some((a) => a.mismatch?.includes("expected deny"))).toBe(true);
  });

  it("detects a broken engine that ignores field coverage: the excessive-request scenario FAILS and the boundary check reports a leak", async () => {
    const orig = ConsentEngine.prototype.authorize;
    vi.spyOn(ConsentEngine.prototype, "authorize").mockImplementation(function (this: ConsentEngine, raw: unknown) {
      const ev = orig.call(this, raw);
      // Sabotage: pretend every field was approved whenever any grant matched.
      if (ev.decision === "deny" && ev.reasons.includes("FIELD_NOT_GRANTED")) return { ...ev, decision: "permit", approvedFields: (raw as { fields: string[] }).fields, reasons: [], primaryReason: null };
      return ev;
    });
    const r = await runScenario(SCENARIOS.find((s) => s.id === "excessive")!);
    expect(r.pass).toBe(false);
    expect(r.checks.some((c) => !c.ok && c.detail === "FIELD DELIVERED")).toBe(true);
  });
});
